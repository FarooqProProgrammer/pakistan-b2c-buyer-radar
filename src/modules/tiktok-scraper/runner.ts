import { and, desc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { zernioConnector } from "@/connectors/zernio";
import { runSignalScore } from "@/inngest/pipeline";

export const TIKTOK_SCRAPER_WATCHLIST_NAME = "TikTok Scraper (Zernio)";

export interface TikTokAccountSummary {
  id: string;
  username: string;
  displayName?: string;
  profileUrl?: string;
  isActive: boolean;
}

export interface TikTokScraperStatus {
  configured: boolean;
  platforms: string;
  maxPosts: number;
  maxComments: number;
  accounts: TikTokAccountSummary[];
  reason?: string;
}

export interface TikTokScrapeItem {
  externalId: string;
  url: string;
  title: string;
  authorHandle: string;
  body: string;
  publishedAt: string;
}

export interface TikTokScrapeOptions {
  saveToLeads?: boolean;
  keywords?: string[];
  cities?: string[];
  maxPosts?: number;
  maxComments?: number;
}

export interface TikTokScrapeResult {
  ok: boolean;
  items: TikTokScrapeItem[];
  errors: string[];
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
  const configured = zernioConnector.isConfigured();
  const platforms = process.env.ZERNIO_PLATFORMS?.trim() || "tiktok";
  const maxPosts = envInt("ZERNIO_MAX_POSTS", 10);
  const maxComments = envInt("ZERNIO_MAX_COMMENTS", 25);

  if (!configured) {
    return {
      configured: false,
      platforms,
      maxPosts,
      maxComments,
      accounts: [],
      reason: "ZERNIO_API_KEY is not set",
    };
  }

  const apiKey = process.env.ZERNIO_API_KEY!.trim();
  try {
    const res = await fetch("https://zernio.com/api/v1/accounts", {
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      return {
        configured: true,
        platforms,
        maxPosts,
        maxComments,
        accounts: [],
        reason: `Zernio accounts HTTP ${res.status}`,
      };
    }
    const json = (await res.json()) as {
      accounts?: Array<{
        _id?: string;
        id?: string;
        platform?: string;
        username?: string;
        displayName?: string;
        profileUrl?: string;
        isActive?: boolean;
      }>;
    };
    const accounts = (json.accounts ?? [])
      .filter((a) => (a.platform ?? "").toLowerCase() === "tiktok")
      .map((a) => ({
        id: a._id ?? a.id ?? "",
        username: a.username ?? "unknown",
        displayName: a.displayName,
        profileUrl: a.profileUrl,
        isActive: a.isActive !== false,
      }))
      .filter((a) => a.id);

    return {
      configured: true,
      platforms,
      maxPosts,
      maxComments,
      accounts,
      reason:
        accounts.length === 0
          ? "No TikTok account connected in Zernio"
          : undefined,
    };
  } catch (err) {
    return {
      configured: true,
      platforms,
      maxPosts,
      maxComments,
      accounts: [],
      reason: err instanceof Error ? err.message : "Failed to reach Zernio",
    };
  }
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
        sourcesJson: JSON.stringify(["zernio"]),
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
      sourcesJson: JSON.stringify(["zernio"]),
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
  const prevPosts = process.env.ZERNIO_MAX_POSTS;
  const prevComments = process.env.ZERNIO_MAX_COMMENTS;
  const prevPlatforms = process.env.ZERNIO_PLATFORMS;

  if (options.maxPosts) process.env.ZERNIO_MAX_POSTS = String(options.maxPosts);
  if (options.maxComments) {
    process.env.ZERNIO_MAX_COMMENTS = String(options.maxComments);
  }
  if (!process.env.ZERNIO_PLATFORMS?.trim()) {
    process.env.ZERNIO_PLATFORMS = "tiktok";
  }

  try {
    const fetchRes = await zernioConnector.fetchSignals({
      keywords: options.keywords ?? [],
      cities: options.cities ?? [],
    });

    if (fetchRes.status === "skipped") {
      return {
        ok: false,
        items: [],
        errors: [fetchRes.reason ?? "Zernio TikTok scrape skipped"],
        signalsCreated: 0,
        leadsCreated: 0,
        startedAt,
        finishedAt: new Date().toISOString(),
      };
    }
    if (fetchRes.status === "error") {
      return {
        ok: false,
        items: [],
        errors: [fetchRes.reason ?? "Zernio TikTok scrape failed"],
        signalsCreated: 0,
        leadsCreated: 0,
        startedAt,
        finishedAt: new Date().toISOString(),
      };
    }

    const items: TikTokScrapeItem[] = fetchRes.signals.map((s) => ({
      externalId: s.externalId,
      url: s.url,
      title: s.title,
      authorHandle: s.authorHandle,
      body: s.body,
      publishedAt: s.publishedAt,
    }));

    let signalsCreated = 0;
    let leadsCreated = 0;
    let watchlistId: number | undefined;

    if (options.saveToLeads !== false && items.length > 0) {
      watchlistId = ensureTikTokWatchlist(
        db,
        options.keywords?.length
          ? options.keywords
          : ["laptop", "phone", "shopify", "skincare"],
        options.cities?.length
          ? options.cities
          : ["Karachi", "Lahore", "Islamabad"]
      );

      for (const item of items) {
        const existingSignal = db
          .select({ id: rawSignals.id })
          .from(rawSignals)
          .where(
            and(
              eq(rawSignals.source, "zernio"),
              eq(rawSignals.externalId, item.externalId)
            )
          )
          .get();

        let rawSignalId = existingSignal?.id;
        if (!rawSignalId) {
          const inserted = db
            .insert(rawSignals)
            .values({
              source: "zernio",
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

    return {
      ok: true,
      items,
      errors:
        items.length === 0
          ? [
              "No TikTok comments found. Zernio only returns comments on videos from your connected account — publish videos or wait for new comments.",
            ]
          : [],
      watchlistId,
      signalsCreated,
      leadsCreated,
      startedAt,
      finishedAt: new Date().toISOString(),
    };
  } finally {
    if (prevPosts === undefined) delete process.env.ZERNIO_MAX_POSTS;
    else process.env.ZERNIO_MAX_POSTS = prevPosts;
    if (prevComments === undefined) delete process.env.ZERNIO_MAX_COMMENTS;
    else process.env.ZERNIO_MAX_COMMENTS = prevComments;
    if (prevPlatforms === undefined) delete process.env.ZERNIO_PLATFORMS;
    else process.env.ZERNIO_PLATFORMS = prevPlatforms;
  }
}

export function listRecentTikTokLeads(db: AppDatabase, limit = 25) {
  return db
    .select({
      id: leads.id,
      intentScore: leads.intentScore,
      product: leads.extractedProduct,
      city: leads.extractedCity,
      status: leads.status,
      createdAt: leads.createdAt,
      title: rawSignals.title,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      source: rawSignals.source,
      body: rawSignals.body,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .where(eq(rawSignals.source, "zernio"))
    .orderBy(desc(leads.id))
    .limit(limit)
    .all();
}
