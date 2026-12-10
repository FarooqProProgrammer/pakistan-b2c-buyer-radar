import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { jobRuns, leads, watchlists } from "@/db/schema";
import { runSignalScore, runWatchlistPoll } from "@/inngest/pipeline";
import type { SourceName } from "@/connectors/types";
import {
  resolveSocialLeadFinderOptions,
  type SocialLeadFinderOptions,
} from "./config";

export interface SocialLeadFinderResult {
  watchlistId: number;
  sources: SourceName[];
  signalsQueued: number;
  leadsCreated: number;
  jobRunIds: number[];
  leadIds: number[];
  startedAt: string;
  finishedAt: string;
}

export function ensureSocialFinderWatchlist(
  db: AppDatabase,
  options: SocialLeadFinderOptions
): number {
  if (options.watchlistId) {
    const existing = db
      .select({ id: watchlists.id })
      .from(watchlists)
      .where(eq(watchlists.id, options.watchlistId))
      .get();
    if (existing) return existing.id;
  }

  const byName = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.name, options.watchlistName))
    .get();

  if (byName) {
    db.update(watchlists)
      .set({
        keywordsJson: JSON.stringify(options.keywords),
        citiesJson: JSON.stringify(options.cities),
        sourcesJson: JSON.stringify(options.sources),
        minIntentScore: options.minIntentScore,
        isActive: true,
        pollIntervalMinutes: Math.max(5, options.intervalMinutes),
      })
      .where(eq(watchlists.id, byName.id))
      .run();
    return byName.id;
  }

  const created = db
    .insert(watchlists)
    .values({
      name: options.watchlistName,
      keywordsJson: JSON.stringify(options.keywords),
      citiesJson: JSON.stringify(options.cities),
      sourcesJson: JSON.stringify(options.sources),
      minIntentScore: options.minIntentScore,
      isActive: true,
      pollIntervalMinutes: Math.max(5, options.intervalMinutes),
    })
    .returning({ id: watchlists.id })
    .get();

  return created.id;
}

export async function runSocialLeadFinder(
  db: AppDatabase,
  partial: Partial<SocialLeadFinderOptions> = {}
): Promise<SocialLeadFinderResult> {
  const options = resolveSocialLeadFinderOptions(partial);
  const startedAt = new Date().toISOString();
  const watchlistId = ensureSocialFinderWatchlist(db, options);

  const { rawSignalIds, jobRunIds } = await runWatchlistPoll(db, watchlistId);

  const leadIds: number[] = [];
  for (const rawSignalId of rawSignalIds) {
    const { leadId } = await runSignalScore(db, { watchlistId, rawSignalId });
    if (leadId) leadIds.push(leadId);
  }

  // Update job_runs with leadsCreated for observability
  if (leadIds.length > 0 && jobRunIds.length > 0) {
    for (const jobId of jobRunIds) {
      db.update(jobRuns)
        .set({ leadsCreated: Math.ceil(leadIds.length / jobRunIds.length) })
        .where(eq(jobRuns.id, jobId))
        .run();
    }
  }

  return {
    watchlistId,
    sources: options.sources,
    signalsQueued: rawSignalIds.length,
    leadsCreated: leadIds.length,
    jobRunIds,
    leadIds,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}

export function listRecentSocialLeads(db: AppDatabase, watchlistId: number, limit = 20) {
  return db
    .select({
      id: leads.id,
      intentScore: leads.intentScore,
      product: leads.extractedProduct,
      city: leads.extractedCity,
      status: leads.status,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .where(eq(leads.watchlistId, watchlistId))
    .all()
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}
