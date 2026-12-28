import { and, desc, eq, isNotNull, ne } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  alertConfigs,
  competitorMonitors,
  jobRuns,
  leads,
  rawSignals,
  signalEvaluations,
  storeProfiles,
  suppressionRules,
  watchlists,
} from "@/db/schema";
import { getConnector } from "@/connectors/registry";
import type { SourceName } from "@/connectors/types";
import {
  extractContactInfo,
  matchesCityFilter,
  scoreBuyerIntent,
} from "@/ai/intent-scorer";
import { dispatchDigestAlert, dispatchLeadAlerts } from "@/alerts/dispatcher";
import { isTooOld } from "@/lib/freshness";
import { mapLimit, parseDepth } from "@/lib/scrape-depth";
import { sameAuthor } from "@/lib/authors";
import { extractContactPhone, isIdentifiableAuthor } from "@/lib/lead-quality";
import { sourceLabel } from "@/lib/sources";

export function computeClusterKey(
  product: string | null,
  city: string | null,
  title: string
): string {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, "")
      .trim()
      .split(/\s+/)
      .slice(0, 6)
      .join("-");
  return `${norm(product ?? "item")}|${norm(city ?? "pk")}|${norm(title)}`;
}

function safeParseJsonArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export async function runWatchlistPoll(
  db: AppDatabase,
  watchlistId: number
): Promise<{ rawSignalIds: number[]; jobRunIds: number[] }> {
  const wl = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .get();

  if (!wl) {
    return { rawSignalIds: [], jobRunIds: [] };
  }

  const keywords = safeParseJsonArray(wl.keywordsJson);
  const cities = safeParseJsonArray(wl.citiesJson);
  const sources = safeParseJsonArray(wl.sourcesJson) as SourceName[];

  const competitors = db
    .select({ name: competitorMonitors.competitorName })
    .from(competitorMonitors)
    .where(eq(competitorMonitors.isActive, true))
    .all()
    .map((c) => c.name);

  const candidateSignalIds = new Set<number>();
  const jobRunIds: number[] = [];

  // Fetch sources in parallel (network bound), then persist sequentially.
  const depth = parseDepth(wl.scrapeDepth);
  const fetched = await mapLimit(sources, 3, async (source) => {
    const connector = getConnector(source);
    if (!connector) return null;
    const startedAt = new Date().toISOString();
    const result = await connector.fetchSignals({
      keywords,
      cities,
      competitors,
      depth,
    });
    return { source, startedAt, result };
  });

  for (const item of fetched) {
    if (!item) continue;
    const { source, startedAt, result } = item;
    let signalsFound = 0;

    if (result.status === "success") {
      for (const sig of result.signals) {
        signalsFound++;
        const inserted = db
          .insert(rawSignals)
          .values({
            source: sig.source,
            externalId: sig.externalId,
            url: sig.url,
            authorHandle: sig.authorHandle,
            title: sig.title,
            body: sig.body,
            publishedAt: sig.publishedAt,
          })
          .onConflictDoNothing()
          .returning({ id: rawSignals.id })
          .get();

        let signalId: number | undefined = inserted?.id;
        if (!signalId) {
          const existing = db
            .select({ id: rawSignals.id })
            .from(rawSignals)
            .where(
              and(
                eq(rawSignals.source, sig.source),
                eq(rawSignals.externalId, sig.externalId)
              )
            )
            .get();
          signalId = existing?.id;
        }

        if (signalId && !isTooOld(sig.publishedAt)) {
          const alreadyEvaluated = db
            .select({ id: signalEvaluations.id })
            .from(signalEvaluations)
            .where(
              and(
                eq(signalEvaluations.watchlistId, watchlistId),
                eq(signalEvaluations.rawSignalId, signalId)
              )
            )
            .get();

          if (!alreadyEvaluated) {
            candidateSignalIds.add(signalId);
          }
        }
      }
    }

    const jobRow = db
      .insert(jobRuns)
      .values({
        watchlistId,
        source,
        status: result.status,
        signalsFound,
        leadsCreated: 0,
        errorMessage: result.reason ?? null,
        startedAt,
        finishedAt: new Date().toISOString(),
      })
      .returning({ id: jobRuns.id })
      .get();

    jobRunIds.push(jobRow.id);
  }

  return {
    rawSignalIds: Array.from(candidateSignalIds),
    jobRunIds,
  };
}

export async function runSignalScore(
  db: AppDatabase,
  params: { watchlistId: number; rawSignalId: number }
): Promise<{ leadId: number | null }> {
  const { watchlistId, rawSignalId } = params;

  const wl = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .get();
  const signal = db
    .select()
    .from(rawSignals)
    .where(eq(rawSignals.id, rawSignalId))
    .get();

  if (!wl || !signal) return { leadId: null };

  if (isTooOld(signal.publishedAt)) {
    db.insert(signalEvaluations)
      .values({ watchlistId, rawSignalId, isQualified: false })
      .onConflictDoNothing()
      .run();
    return { leadId: null };
  }

  const keywords = safeParseJsonArray(wl.keywordsJson);
  const allowedCities = safeParseJsonArray(wl.citiesJson);

  // Check suppression / blocklist rules before scoring
  const rules = db.select().from(suppressionRules).all();
  const textLower = `${signal.title}\n${signal.body}`.toLowerCase();
  const authorLower = signal.authorHandle.toLowerCase();
  const urlLower = signal.url.toLowerCase();
  const isSuppressed = rules.some((r) => {
    const p = r.pattern.trim().toLowerCase();
    if (!p) return false;
    if (r.ruleType === "author_exact") return sameAuthor(signal.authorHandle, p);
    if (r.ruleType === "author") return authorLower.includes(p);
    if (r.ruleType === "domain") return urlLower.includes(p);
    return textLower.includes(p);
  });

  if (isSuppressed) {
    db.insert(signalEvaluations)
      .values({ watchlistId, rawSignalId, isQualified: false })
      .onConflictDoNothing()
      .run();
    return { leadId: null };
  }

  const defaultStore = db
    .select()
    .from(storeProfiles)
    .where(eq(storeProfiles.isDefault, true))
    .get();

  const scored = await scoreBuyerIntent(
    {
      title: signal.title,
      body: signal.body,
      source: signal.source,
      authorHandle: signal.authorHandle,
    },
    keywords,
    defaultStore
      ? {
          name: defaultStore.name,
          tone: defaultStore.tone,
          codTerms: defaultStore.codTerms,
          storeUrl: defaultStore.storeUrl,
          objectionHandler: defaultStore.objectionHandler,
        }
      : undefined
  );

  if (
    !scored.isBuyer ||
    scored.intentScore < wl.minIntentScore ||
    !matchesCityFilter(scored.extractedCity, allowedCities)
  ) {
    db.insert(signalEvaluations)
      .values({ watchlistId, rawSignalId, isQualified: false })
      .onConflictDoNothing()
      .run();
    return { leadId: null };
  }

  db.insert(signalEvaluations)
    .values({ watchlistId, rawSignalId, isQualified: true })
    .onConflictDoNothing()
    .run();

  const clusterKey = computeClusterKey(
    scored.extractedProduct,
    scored.extractedCity,
    signal.title
  );

  // Merge duplicate cross-source lead if same clusterKey already exists on this watchlist
  const existingCluster = db
    .select({ id: leads.id, duplicateCount: leads.duplicateCount })
    .from(leads)
    .where(
      and(eq(leads.watchlistId, watchlistId), eq(leads.clusterKey, clusterKey))
    )
    .get();

  // Same identifiable buyer asking for the same product in another source/post
  let existingByAuthor: { id: number; duplicateCount: number } | undefined;
  if (!existingCluster && isIdentifiableAuthor(signal.authorHandle)) {
    const productKey = (scored.extractedProduct ?? "").trim().toLowerCase();
    const sameAuthor = db
      .select({
        id: leads.id,
        duplicateCount: leads.duplicateCount,
        product: leads.extractedProduct,
      })
      .from(leads)
      .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
      .where(
        and(
          eq(leads.watchlistId, watchlistId),
          eq(rawSignals.authorHandle, signal.authorHandle)
        )
      )
      .all();
    existingByAuthor = sameAuthor.find(
      (l) => (l.product ?? "").trim().toLowerCase() === productKey
    );
  }

  if (existingByAuthor) {
    db.update(leads)
      .set({ duplicateCount: existingByAuthor.duplicateCount + 1 })
      .where(eq(leads.id, existingByAuthor.id))
      .run();
    return { leadId: null };
  }

  if (existingCluster) {
    db.update(leads)
      .set({ duplicateCount: existingCluster.duplicateCount + 1 })
      .where(eq(leads.id, existingCluster.id))
      .run();
    return { leadId: null };
  }

  const contact = extractContactInfo(
    `${signal.title}\n${signal.body}\n${signal.url}\n${signal.authorHandle}`
  );

  const genericAuthors = new Set([
    "unknown",
    "public-web",
    "daraz-buyer",
    "olx-pk",
    "fb-public",
    "fb-group",
    "ig-public",
    "x-public",
    "youtube-user",
  ]);
  const authorFallback =
    signal.authorHandle && !genericAuthors.has(signal.authorHandle.toLowerCase())
      ? signal.authorHandle.startsWith("@")
        ? signal.authorHandle
        : signal.authorHandle
      : null;

  const inserted = db
    .insert(leads)
    .values({
      watchlistId,
      rawSignalId,
      intentScore: scored.intentScore,
      extractedProduct: scored.extractedProduct,
      extractedCategory: scored.extractedCategory,
      extractedCity: scored.extractedCity,
      budgetPkr: scored.budgetPkr,
      intentReason: scored.intentReason,
      suggestedReply: scored.suggestedReply,
      contactPhone:
        contact.contactPhone ??
        extractContactPhone(`${signal.title}\n${signal.body}`),
      contactEmail: contact.contactEmail,
      contactHandle: contact.contactHandle ?? authorFallback,
      clusterKey,
      duplicateCount: 1,
      status: "new",
    })
    .onConflictDoNothing()
    .returning({ id: leads.id })
    .get();

  return { leadId: inserted?.id ?? null };
}

export function buildDailyDigest(db: AppDatabase): {
  totalLeads: number;
  newLeads: number;
  wonLeads: number;
  totalBudgetPkr: number;
  slaOverdue: number;
  followUpsDue: number;
  lostLeads: number;
  winRatePct: number;
  revenuePkr: number;
  summaryText: string;
} {
  const allLeads = db.select().from(leads).all();
  const totalLeads = allLeads.length;
  const newLeads = allLeads.filter((l) => l.status === "new").length;
  const wonLeads = allLeads.filter((l) => l.status === "won").length;
  const totalBudgetPkr = allLeads.reduce((acc, l) => acc + (l.budgetPkr ?? 0), 0);
  const twoHoursAgo = Date.now() - 2 * 60 * 60 * 1000;
  const slaOverdue = allLeads.filter(
    (l) => l.status === "new" && new Date(l.createdAt).getTime() < twoHoursAgo
  ).length;

  const lostLeads = allLeads.filter((l) => l.status === "lost").length;
  const closed = wonLeads + lostLeads;
  const winRatePct = closed > 0 ? Math.round((wonLeads / closed) * 100) : 0;
  const revenuePkr = allLeads.reduce(
    (acc, l) => acc + (l.status === "won" ? (l.dealValuePkr ?? 0) : 0),
    0
  );
  const now = Date.now();
  const followUpsDue = allLeads.filter(
    (l) =>
      l.status === "contacted" &&
      l.followUpAt &&
      new Date(l.followUpAt).getTime() <= now
  ).length;

  const summaryText = [
    `*Pakistan B2C Buyer Radar — Daily Digest*`,
    `• Total Qualified Leads: ${totalLeads}`,
    `• New (Uncontacted): ${newLeads} (${slaOverdue} SLA > 2h)`,
    `• Follow-ups due: ${followUpsDue}`,
    `• Won Deals: ${wonLeads} • Lost: ${lostLeads} • Win rate: ${winRatePct}%`,
    `• Closed Revenue: PKR ${revenuePkr.toLocaleString()}`,
    `• Detected Buyer Budget: PKR ${totalBudgetPkr.toLocaleString()}`,
  ].join("\n");

  return {
    totalLeads,
    newLeads,
    wonLeads,
    totalBudgetPkr,
    slaOverdue,
    followUpsDue,
    lostLeads,
    winRatePct,
    revenuePkr,
    summaryText,
  };
}

export async function runDailyDigest(db: AppDatabase) {
  const summary = buildDailyDigest(db);
  const configs = db.select().from(alertConfigs).all();
  const delivery = await dispatchDigestAlert({
    summaryText: summary.summaryText,
    configs,
  });
  return { ...delivery, summary };
}

export async function runLeadAlert(
  db: AppDatabase,
  leadId: number
): Promise<{ sent: number; failed: number }> {
  const lead = db.select().from(leads).where(eq(leads.id, leadId)).get();
  if (!lead) return { sent: 0, failed: 0 };

  const signal = db
    .select()
    .from(rawSignals)
    .where(eq(rawSignals.id, lead.rawSignalId))
    .get();
  if (!signal) return { sent: 0, failed: 0 };

  const configs = db.select().from(alertConfigs).all();
  const result = await dispatchLeadAlerts({
    lead: {
      id: lead.id,
      intentScore: lead.intentScore,
      extractedProduct: lead.extractedProduct,
      extractedCity: lead.extractedCity,
      budgetPkr: lead.budgetPkr,
      intentReason: lead.intentReason,
      suggestedReply: lead.suggestedReply,
      source: signal.source,
      url: signal.url,
      title: signal.title,
    },
    configs,
  });

  if (result.sent > 0) {
    db.update(leads)
      .set({ alertedAt: new Date().toISOString() })
      .where(eq(leads.id, leadId))
      .run();
  }

  return result;
}

/** Watchlists whose poll interval has elapsed since their last job run. */
export function selectDueWatchlists(
  db: AppDatabase,
  now: number = Date.now()
): number[] {
  const active = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.isActive, true))
    .all();

  return active
    .filter((wl) => {
      const last = db
        .select({ startedAt: jobRuns.startedAt })
        .from(jobRuns)
        .where(eq(jobRuns.watchlistId, wl.id))
        .orderBy(desc(jobRuns.startedAt))
        .get();
      if (!last) return true;
      const elapsedMin = (now - new Date(last.startedAt).getTime()) / 60_000;
      return elapsedMin >= Math.max(5, wl.pollIntervalMinutes);
    })
    .map((wl) => wl.id);
}

export interface SourceHealth {
  source: string;
  label: string;
  status: "healthy" | "degraded" | "down" | "idle";
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
  consecutiveEmpty: number;
  lastSignals: number;
}

/**
 * A source is "down" after an error, "degraded" after 3+ consecutive runs
 * that returned zero signals (usually a broken scraper), "idle" if never run.
 */
export function getSourceHealth(db: AppDatabase): SourceHealth[] {
  const runs = db
    .select()
    .from(jobRuns)
    .where(ne(jobRuns.status, "skipped"))
    .orderBy(desc(jobRuns.startedAt))
    .limit(500)
    .all();

  const bySource = new Map<string, typeof runs>();
  for (const r of runs) {
    const list = bySource.get(r.source) ?? [];
    list.push(r);
    bySource.set(r.source, list);
  }

  return Array.from(bySource.entries()).map(([source, list]) => {
    const latest = list[0];
    let consecutiveEmpty = 0;
    for (const r of list) {
      if (r.status === "success" && r.signalsFound === 0) consecutiveEmpty++;
      else break;
    }
    let status: SourceHealth["status"] = "healthy";
    if (latest.status === "error") status = "down";
    else if (consecutiveEmpty >= 3) status = "degraded";
    return {
      source,
      label: sourceLabel(source),
      status,
      lastRunAt: latest.startedAt,
      lastStatus: latest.status,
      lastError: latest.errorMessage ?? null,
      consecutiveEmpty,
      lastSignals: latest.signalsFound,
    };
  });
}

/**
 * Nudges the team about uncontacted leads past the 2h SLA and follow-ups that
 * came due. Each lead is reminded once (reminded_at) to avoid alert spam.
 */
export async function runReminders(db: AppDatabase) {
  const now = Date.now();
  const twoHoursAgo = new Date(now - 2 * 60 * 60 * 1000).toISOString();

  const candidates = db
    .select({
      id: leads.id,
      status: leads.status,
      createdAt: leads.createdAt,
      followUpAt: leads.followUpAt,
      product: leads.extractedProduct,
      city: leads.extractedCity,
      score: leads.intentScore,
      assignedTo: leads.assignedTo,
      url: rawSignals.url,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .where(and(ne(leads.status, "won"), ne(leads.status, "lost"), ne(leads.status, "dismissed")))
    .all();

  const reminded = new Set(
    db
      .select({ id: leads.id })
      .from(leads)
      .where(isNotNull(leads.remindedAt))
      .all()
      .map((r) => r.id)
  );

  const slaDue = candidates.filter(
    (l) => l.status === "new" && l.createdAt < twoHoursAgo && !reminded.has(l.id)
  );
  const followUpDue = candidates.filter(
    (l) =>
      l.status === "contacted" &&
      l.followUpAt &&
      new Date(l.followUpAt).getTime() <= now &&
      !reminded.has(l.id)
  );

  if (slaDue.length === 0 && followUpDue.length === 0) {
    return { sent: 0, failed: 0, slaDue: 0, followUpDue: 0 };
  }

  const line = (l: (typeof candidates)[number]) =>
    `- #${l.id} ${l.product ?? "lead"}${l.city ? ` (${l.city})` : ""} score ${l.score}${l.assignedTo ? ` -> ${l.assignedTo}` : ""}`;
  const text = [
    "Buyer Radar reminder",
    slaDue.length ? `${slaDue.length} new lead(s) waiting over 2h:` : "",
    ...slaDue.slice(0, 8).map(line),
    followUpDue.length ? `${followUpDue.length} follow-up(s) due:` : "",
    ...followUpDue.slice(0, 8).map(line),
  ]
    .filter(Boolean)
    .join("\n");

  const configs = db.select().from(alertConfigs).all();
  const result = await dispatchDigestAlert({
    summaryText: text,
    configs,
    event: "buyer_radar.reminder",
  });

  if (result.sent > 0) {
    const stamp = new Date().toISOString();
    for (const l of [...slaDue, ...followUpDue]) {
      db.update(leads).set({ remindedAt: stamp }).where(eq(leads.id, l.id)).run();
    }
  }

  return { ...result, slaDue: slaDue.length, followUpDue: followUpDue.length };
}
