import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { runSignalScore } from "@/inngest/pipeline";
import {
  isLinkedInScraperInstalled,
  runLinkedInScraperBridge,
} from "./bridge";
import type { LinkedInScrapeOptions, LinkedInScrapeResult } from "./types";

export const LINKEDIN_SCRAPER_WATCHLIST_NAME = "LinkedIn Scraper";

export function ensureLinkedInWatchlist(
  db: AppDatabase,
  keywords: string[] = ["software developer", "ecommerce", "web app"],
  cities: string[] = ["Lahore", "Karachi", "Islamabad"]
): number {
  const existing = db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(eq(watchlists.name, LINKEDIN_SCRAPER_WATCHLIST_NAME))
    .get();

  if (existing) return existing.id;

  const created = db
    .insert(watchlists)
    .values({
      name: LINKEDIN_SCRAPER_WATCHLIST_NAME,
      keywordsJson: JSON.stringify(keywords),
      citiesJson: JSON.stringify(cities),
      sourcesJson: JSON.stringify(["linkedin_scrape"]),
      minIntentScore: 40,
      isActive: true,
      pollIntervalMinutes: 60,
    })
    .returning({ id: watchlists.id })
    .get();

  return created.id;
}

export async function runLinkedInScraper(
  db: AppDatabase,
  options: LinkedInScrapeOptions
): Promise<LinkedInScrapeResult> {
  const startedAt = new Date().toISOString();
  const installed = await isLinkedInScraperInstalled();
  if (!installed) {
    return {
      ok: false,
      mode: options.mode,
      items: [],
      errors: [
        "Vendored linkedin-scraper not found. Run: pnpm run li-scraper:install",
      ],
      signalsCreated: 0,
      leadsCreated: 0,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  }

  const bridgeRes = await runLinkedInScraperBridge(options);
  let signalsCreated = 0;
  let leadsCreated = 0;
  let watchlistId: number | undefined;

  if (options.saveToLeads !== false && bridgeRes.items.length > 0) {
    const kwList = options.keywords
      ? options.keywords
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : ["software", "developer"];
    const cityList = options.location ? [options.location.trim()] : ["Pakistan"];
    watchlistId = ensureLinkedInWatchlist(db, kwList, cityList);

    for (const item of bridgeRes.items) {
      const existingSignal = db
        .select({ id: rawSignals.id })
        .from(rawSignals)
        .where(
          and(
            eq(rawSignals.source, "linkedin_scrape"),
            eq(rawSignals.externalId, item.externalId)
          )
        )
        .get();

      let rawSignalId = existingSignal?.id;
      if (!rawSignalId) {
        const inserted = db
          .insert(rawSignals)
          .values({
            source: "linkedin_scrape",
            externalId: item.externalId,
            url: item.url,
            authorHandle: item.author || "linkedin",
            title: item.title,
            body: item.body || item.title,
            publishedAt: item.publishedAt || new Date().toISOString(),
          })
          .returning({ id: rawSignals.id })
          .get();
        rawSignalId = inserted.id;
        signalsCreated += 1;
      }

      const { leadId } = await runSignalScore(db, {
        watchlistId,
        rawSignalId,
      });
      if (leadId) leadsCreated += 1;
    }
  }

  return {
    ok: bridgeRes.ok,
    mode: options.mode,
    items: bridgeRes.items,
    errors: bridgeRes.errors,
    watchlistId,
    signalsCreated,
    leadsCreated,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}

export function listRecentLinkedInLeads(db: AppDatabase, limit = 25) {
  return db
    .select({
      id: leads.id,
      intentScore: leads.intentScore,
      product: leads.extractedProduct,
      category: leads.extractedCategory,
      city: leads.extractedCity,
      budgetPkr: leads.budgetPkr,
      intentReason: leads.intentReason,
      suggestedReply: leads.suggestedReply,
      contactPhone: leads.contactPhone,
      contactEmail: leads.contactEmail,
      contactHandle: leads.contactHandle,
      status: leads.status,
      createdAt: leads.createdAt,
      title: rawSignals.title,
      body: rawSignals.body,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      source: rawSignals.source,
      publishedAt: rawSignals.publishedAt,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .where(inArray(rawSignals.source, ["linkedin_scrape", "linkedin_public"]))
    .orderBy(desc(leads.id))
    .limit(limit)
    .all();
}
