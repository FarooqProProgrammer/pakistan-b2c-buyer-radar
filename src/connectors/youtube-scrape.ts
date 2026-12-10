import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";
import {
  isYtScrapeInstalled,
  runYtScrapeBridge,
} from "@/lib/ytscrape-bridge";

function parseRelativePublished(raw: string | null | undefined): string {
  if (!raw?.trim()) return new Date().toISOString();
  // ytscrape often returns relative strings like "2 days ago"
  const iso = Date.parse(raw);
  if (!Number.isNaN(iso)) return new Date(iso).toISOString();
  return new Date().toISOString();
}

export const youtubeScrapeConnector: SourceConnector = {
  name: "youtube_scrape",
  label: "YouTube Comments (ytscrape · software + ecommerce)",
  isConfigured() {
    // Free connector: always listed as available; fetch skips if Python/vendor missing.
    return true;
  },
  async fetchSignals({ keywords, cities }) {
    const installed = await isYtScrapeInstalled();
    if (!installed) {
      return {
        status: "skipped",
        signals: [],
        reason:
          "Install ytscrape: pnpm run yt-scraper:install (needs Python 3.10+)",
      };
    }

    try {
      const result = await runYtScrapeBridge({
        keywords,
        cities,
        niches: (process.env.YT_SCRAPE_NICHES || "ecommerce,software")
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean),
      });

      if (!result.ok && result.signals.length === 0) {
        return {
          status: "error",
          signals: [],
          reason: result.error || result.errors?.join(" | ") || "ytscrape failed",
        };
      }

      const signals: RawSignalInput[] = result.signals.map((s) => ({
        source: "youtube_scrape",
        externalId: s.externalId,
        url: s.url,
        authorHandle: s.authorHandle,
        title: s.videoTitle
          ? `${s.title} — ${s.videoTitle}`.slice(0, 160)
          : s.title,
        body: s.body,
        publishedAt: parseRelativePublished(s.publishedAt),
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
        reason: err instanceof Error ? err.message : "ytscrape bridge failed",
      };
    }
  },
};
