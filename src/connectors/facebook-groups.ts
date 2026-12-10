import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";
import {
  isRidyScraperInstalled,
  mapRidyPostsToSignals,
  parseFbGroupUrls,
  runRidyPublicGroupScrape,
} from "@/lib/ridy-fb-scraper";

function configuredGroupUrls(): string[] {
  return parseFbGroupUrls(
    process.env.FB_GROUP_URLS || process.env.APIFY_FB_GROUP_URLS || ""
  );
}

export const facebookGroupsConnector: SourceConnector = {
  name: "facebook_groups",
  label: "Facebook Public Groups (Ridy Playwright)",
  isConfigured() {
    return configuredGroupUrls().length > 0;
  },
  async fetchSignals({ keywords, cities }) {
    const urls = configuredGroupUrls();
    if (urls.length === 0) {
      return {
        status: "skipped",
        signals: [],
        reason: "Set FB_GROUP_URLS with public facebook.com/groups/... links",
      };
    }

    const installed = await isRidyScraperInstalled();
    if (!installed) {
      return {
        status: "skipped",
        signals: [],
        reason:
          "Install vendor scraper: npm install --prefix vendor/facebook-public-group-scraper && npx --prefix vendor/facebook-public-group-scraper playwright install chromium",
      };
    }

    const maxPosts = Math.max(
      1,
      Math.min(50, Number(process.env.FB_GROUP_MAX_POSTS ?? 15) || 15)
    );
    const cookiesFile = process.env.FB_GROUP_COOKIES_FILE?.trim() || null;
    const maxGroups = Math.max(
      1,
      Math.min(5, Number(process.env.FB_GROUP_MAX_GROUPS ?? 2) || 2)
    );

    const signals: RawSignalInput[] = [];
    const errors: string[] = [];

    for (const groupUrl of urls.slice(0, maxGroups)) {
      try {
        const { posts } = await runRidyPublicGroupScrape({
          groupUrl,
          maxPosts,
          cookiesFile,
          timeoutMs: Number(process.env.FB_GROUP_TIMEOUT_MS ?? 120_000) || 120_000,
        });
        const mapped = mapRidyPostsToSignals(posts, keywords, cities);
        for (const row of mapped) {
          signals.push({
            source: "facebook_groups",
            ...row,
          });
        }
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Failed scraping ${groupUrl}`
        );
      }
    }

    if (signals.length === 0 && errors.length > 0) {
      return {
        status: "error",
        signals: [],
        reason: errors.slice(0, 2).join(" | "),
      };
    }

    return {
      status: "success",
      signals,
      reason:
        errors.length > 0
          ? `Partial: ${errors.slice(0, 1).join(" | ")}`
          : undefined,
    };
  },
};
