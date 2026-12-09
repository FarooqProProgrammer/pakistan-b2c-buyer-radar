import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  alertConfigs,
  jobRuns,
  leads,
  rawSignals,
  signalEvaluations,
  watchlists,
} from "@/db/schema";
import { getConnector } from "@/connectors/registry";
import type { SourceName } from "@/connectors/types";
import { matchesCityFilter, scoreBuyerIntent } from "@/ai/intent-scorer";
import { dispatchLeadAlerts } from "@/alerts/dispatcher";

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

  const scored = await scoreBuyerIntent(
    { title: signal.title, body: signal.body, source: signal.source },
    keywords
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
      status: "new",
    })
    .onConflictDoNothing()
    .returning({ id: leads.id })
    .get();

  return { leadId: inserted?.id ?? null };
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
