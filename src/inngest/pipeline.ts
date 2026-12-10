import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  alertConfigs,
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

  const candidateSignalIds = new Set<number>();
  const jobRunIds: number[] = [];

  for (const source of sources) {
    const connector = getConnector(source);
    if (!connector) continue;

    const startedAt = new Date().toISOString();
    const result = await connector.fetchSignals({ keywords, cities });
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

        if (signalId) {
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
    { title: signal.title, body: signal.body, source: signal.source },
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
      contactPhone: contact.contactPhone,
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

  const summaryText = [
    `*Pakistan B2C Buyer Radar — Daily Digest*`,
    `• Total Qualified Leads: ${totalLeads}`,
    `• New (Uncontacted): ${newLeads} (${slaOverdue} SLA > 2h)`,
    `• Won Deals: ${wonLeads}`,
    `• Detected Buyer Budget: PKR ${totalBudgetPkr.toLocaleString()}`,
  ].join("\n");

  return {
    totalLeads,
    newLeads,
    wonLeads,
    totalBudgetPkr,
    slaOverdue,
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
