import { describe, it, expect } from "vitest";
import {
  DEFAULT_SOCIAL_SOURCES,
  resolveSocialLeadFinderOptions,
  SOCIAL_FINDER_WATCHLIST_NAME,
} from "@/modules/social-lead-finder";

describe("social-lead-finder config", () => {
  it("defaults to YT + Facebook sources", () => {
    const opts = resolveSocialLeadFinderOptions({ once: true });
    expect(opts.sources).toEqual(DEFAULT_SOCIAL_SOURCES);
    expect(opts.watchlistName).toBe(SOCIAL_FINDER_WATCHLIST_NAME);
    expect(opts.keywords.length).toBeGreaterThan(0);
    expect(opts.minIntentScore).toBeGreaterThanOrEqual(50);
  });

  it("accepts keyword and source overrides", () => {
    const opts = resolveSocialLeadFinderOptions({
      keywords: ["shopify", "laptop"],
      sources: ["youtube_scrape", "facebook_public"],
      minIntentScore: 70,
    });
    expect(opts.keywords).toEqual(["shopify", "laptop"]);
    expect(opts.sources).toEqual(["youtube_scrape", "facebook_public"]);
    expect(opts.minIntentScore).toBe(70);
  });
});
