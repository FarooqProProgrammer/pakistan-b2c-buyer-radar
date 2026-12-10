import { and, desc, eq, inArray } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { runSignalScore } from "@/inngest/pipeline";
import {
  isTtScrapeInstalled,
  runTtScrapeBridge,
} from "@/lib/tokscrape-bridge";

export const TIKTOK_SCRAPER_WATCHLIST_NAME = "TikTok Scraper (tokscrape)";

export interface TikTokScraperStatus {
  installed: boolean;
  vendorRepo: string;
  maxVideos: number;
  maxComments: number;
  maxQueries: number;
  reason?: string;
}

export interface TikTokScrapeItem {
  externalId: string;
  url: string;
  title: string;
  authorHandle: string;
  body: string;
  publishedAt: string;
  videoId?: string;
  videoTitle?: string | null;
}

export interface TikTokScrapeOptions {
  saveToLeads?: boolean;
  keywords?: string[];
  cities?: string[];
  maxVideos?: number;
  maxComments?: number;
  maxQueries?: number;
  headed?: boolean;
}

export interface TikTokScrapeResult {
  ok: boolean;
  items: TikTokScrapeItem[];
  errors: string[];
  queries?: string[];
  videosTouched?: number;
  watchlistId?: number;
  signalsCreated: number;
  leadsCreated: number;
  startedAt: string;
  finishedAt: string;
}

function envInt(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export async function getTikTokScraperStatus(): Promise<TikTokScraperStatus> {
  const installed = await isTtScrapeInstalled();
  return {
    installed,
    vendorRepo: "https://github.com/AntoinePaix/tokscrape",
    maxVideos: envInt("TT_SCRAPE_MAX_VIDEOS", 5),
    maxComments: envInt("TT_SCRAPE_MAX_COMMENTS", 20),
    maxQueries: envInt("TT_SCRAPE_MAX_QUERIES", 3),
    reason: installed
      ? undefined
      : "Run: pnpm run tt-scraper:install (Python 3.11+)",
  };
}

export function ensureTikTokWatchlist(
  db: AppDatabase,
  keywords: string[] = ["laptop", "phone", "shopify", "skincare"],
  cities: string[] = ["Karachi", "Lahore", "Islamabad"]
): number {
  const existing = db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(eq(watchlists.name, TIKTOK_SCRAPER_WATCHLIST_NAME))
    .get();

  if (existing) {
    db.update(watchlists)
      .set({
        keywordsJson: JSON.stringify(keywords),
        citiesJson: JSON.stringify(cities),
        sourcesJson: JSON.stringify(["tiktok_scrape"]),
        isActive: true,
      })
      .where(eq(watchlists.id, existing.id))
      .run();
    return existing.id;
  }

  const created = db
    .insert(watchlists)
    .values({
      name: TIKTOK_SCRAPER_WATCHLIST_NAME,
      keywordsJson: JSON.stringify(keywords),
      citiesJson: JSON.stringify(cities),
      sourcesJson: JSON.stringify(["tiktok_scrape"]),
      minIntentScore: 50,
      isActive: true,
      pollIntervalMinutes: 30,
    })
    .returning({ id: watchlists.id })
    .get();

  return created.id;
}

export async function runTikTokScraper(
  db: AppDatabase,
  options: TikTokScrapeOptions = {}
): Promise<TikTokScrapeResult> {
  const startedAt = new Date().toISOString();
  const installed = await isTtScrapeInstalled();
  if (!installed) {
    return {
      ok: false,
      items: [],
      errors: [
        "Vendored tokscrape not found. Run: pnpm run tt-scraper:install",
      ],
      signalsCreated: 0,
      leadsCreated: 0,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  }

  const keywords =
    options.keywords && options.keywords.length > 0
      ? options.keywords
      : ["laptop", "phone", "shopify", "skincare"];
  const cities =
    options.cities && options.cities.length > 0
      ? options.cities
      : ["Karachi", "Lahore", "Islamabad"];

  const bridgeRes = await runTtScrapeBridge({
    keywords,
    cities,
    maxVideos: options.maxVideos,
    maxComments: options.maxComments,
    maxQueries: options.maxQueries,
    headed: options.headed,
  });

  const items: TikTokScrapeItem[] = bridgeRes.signals.map((s) => ({
    externalId: s.externalId,
    url: s.url,
    title: s.videoTitle
      ? `${s.title} — ${s.videoTitle}`.slice(0, 160)
      : s.title,
    authorHandle: s.authorHandle,
    body: s.body,
    publishedAt: s.publishedAt || new Date().toISOString(),
    videoId: s.videoId,
    videoTitle: s.videoTitle,
  }));

  let signalsCreated = 0;
  let leadsCreated = 0;
  let watchlistId: number | undefined;
  const errors = [
    ...(bridgeRes.error ? [bridgeRes.error] : []),
    ...(bridgeRes.errors ?? []),
  ];

  if (options.saveToLeads !== false && items.length > 0) {
    watchlistId = ensureTikTokWatchlist(db, keywords, cities);

    for (const item of items) {
      const existingSignal = db
        .select({ id: rawSignals.id })
        .from(rawSignals)
        .where(
          and(
            eq(rawSignals.source, "tiktok_scrape"),
            eq(rawSignals.externalId, item.externalId)
          )
        )
        .get();

      let rawSignalId = existingSignal?.id;
      if (!rawSignalId) {
        const inserted = db
          .insert(rawSignals)
          .values({
            source: "tiktok_scrape",
            externalId: item.externalId,
            url: item.url,
            authorHandle: item.authorHandle,
            title: item.title,
            body: item.body,
            publishedAt: item.publishedAt,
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

  if (bridgeRes.ok && items.length === 0 && errors.length === 0) {
    errors.push(
      "No buyer-intent comments matched. Try different keywords/cities, or set TT_SCRAPE_HEADED=1 if TikTok is blocking headless."
    );
  }

  return {
    ok: bridgeRes.ok || items.length > 0,
    items,
    errors,
    queries: bridgeRes.queries,
    videosTouched: bridgeRes.videosTouched,
    watchlistId,
    signalsCreated,
    leadsCreated,
    startedAt,
    finishedAt: new Date().toISOString(),
  };
}

export function listRecentTikTokLeads(db: AppDatabase, limit = 25) {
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
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      source: rawSignals.source,
      body: rawSignals.body,
      publishedAt: rawSignals.publishedAt,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .where(inArray(rawSignals.source, ["tiktok_scrape", "zernio"]))
    .orderBy(desc(leads.id))
    .limit(limit)
    .all();
}
