import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";
import {
  isLinkedInScraperInstalled,
  runLinkedInScraperBridge,
} from "@/modules/linkedin-scraper";

export const linkedinScrapeConnector: SourceConnector = {
  name: "linkedin_scrape",
  label: "LinkedIn Scraper (joeyism/linkedin_scraper)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities }): Promise<ConnectorFetchResult> {
    const installed = await isLinkedInScraperInstalled();
    if (!installed) {
      return {
        status: "skipped",
        signals: [],
        reason:
          "Install vendored LinkedIn scraper: pnpm run li-scraper:install",
      };
    }

    const query = keywords.slice(0, 3).join(" ").trim() || "software developer";
    const location = cities[0]?.trim() || "Pakistan";

    const res = await runLinkedInScraperBridge({
      mode: "jobs",
      keywords: query,
      location,
      limit: Number(process.env.LINKEDIN_SCRAPE_LIMIT ?? 10) || 10,
    });

    if (!res.ok && res.items.length === 0) {
      return {
        status: "error",
        signals: [],
        reason: res.errors[0] || "LinkedIn scrape failed",
      };
    }

    const signals: RawSignalInput[] = res.items.map((item) => ({
      source: "linkedin_scrape",
      externalId: item.externalId,
      url: item.url,
      authorHandle: item.author || "linkedin",
      title: item.title,
      body: item.body || item.title,
      publishedAt: item.publishedAt || new Date().toISOString(),
    }));

    return {
      status: "success",
      signals,
      reason: res.errors.length > 0 ? res.errors[0] : undefined,
    };
  },
};
