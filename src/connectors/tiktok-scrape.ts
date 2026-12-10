import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";
import {
  isTtScrapeInstalled,
  runTtScrapeBridge,
} from "@/lib/tokscrape-bridge";

function parsePublished(raw: string | null | undefined): string {
  if (!raw?.trim()) return new Date().toISOString();
  const iso = Date.parse(raw);
  if (!Number.isNaN(iso)) return new Date(iso).toISOString();
  return new Date().toISOString();
}

export const tiktokScrapeConnector: SourceConnector = {
  name: "tiktok_scrape",
  label: "TikTok Comments (tokscrape · public search)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities }) {
    const installed = await isTtScrapeInstalled();
    if (!installed) {
      return {
        status: "skipped",
        signals: [],
        reason:
          "Install tokscrape: pnpm run tt-scraper:install (needs Python 3.11+)",
      };
    }

    try {
      const result = await runTtScrapeBridge({
        keywords,
        cities,
        niches: (process.env.TT_SCRAPE_NICHES || "ecommerce,software")
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      });

      if (!result.ok && result.signals.length === 0) {
        return {
          status: "error",
          signals: [],
          reason:
            result.error || result.errors?.join(" | ") || "tokscrape failed",
        };
      }

      const signals: RawSignalInput[] = result.signals.map((s) => ({
        source: "tiktok_scrape",
        externalId: s.externalId,
        url: s.url,
        authorHandle: s.authorHandle,
        title: s.videoTitle
          ? `${s.title} — ${s.videoTitle}`.slice(0, 160)
          : s.title,
        body: s.body,
        publishedAt: parsePublished(s.publishedAt),
      }));

      return {
        status: "success",
        signals,
        reason:
          result.errors && result.errors.length > 0
            ? `Partial: ${result.errors[0]}`
            : undefined,
      };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "tokscrape bridge failed",
      };
    }
  },
};
