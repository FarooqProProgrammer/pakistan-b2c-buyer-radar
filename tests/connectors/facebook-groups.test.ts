import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { getConnector } from "@/connectors/registry";
import {
  mapRidyPostsToSignals,
  parseFbGroupUrls,
} from "@/lib/ridy-fb-scraper";

describe("facebook_groups (Ridy) connector helpers", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.FB_GROUP_URLS;
    delete process.env.APIFY_FB_GROUP_URLS;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("parseFbGroupUrls accepts only facebook.com/groups links", () => {
    expect(
      parseFbGroupUrls(
        "https://www.facebook.com/groups/pktechbuyers/\nhttps://x.com/foo, https://facebook.com/groups/123"
      )
    ).toEqual([
      "https://www.facebook.com/groups/pktechbuyers/",
      "https://facebook.com/groups/123",
    ]);
  });

  it("mapRidyPostsToSignals filters by keyword and maps fields", () => {
    const mapped = mapRidyPostsToSignals(
      [
        {
          url: "https://www.facebook.com/groups/1/posts/99/",
          group_url: "https://www.facebook.com/groups/1/",
          author_name: "Ali",
          created_at: "2026-12-01T10:00:00.000Z",
          text: "Looking for mechanical keyboard under 15k in Lahore",
          reaction_count: 2,
          comment_count: 1,
          share_count: 0,
        },
        {
          url: "https://www.facebook.com/groups/1/posts/100/",
          group_url: "https://www.facebook.com/groups/1/",
          author_name: "Seller",
          created_at: "2026-12-01T11:00:00.000Z",
          text: "Available stock DM for price",
          reaction_count: 0,
          comment_count: 0,
          share_count: 0,
        },
      ],
      ["keyboard"],
      []
    );

    expect(mapped).toHaveLength(1);
    expect(mapped[0].externalId).toBe("fbgrp_99");
    expect(mapped[0].authorHandle).toBe("Ali");
    expect(mapped[0].url).toContain("/posts/99/");
  });

  it("skips when FB_GROUP_URLS is unset", async () => {
    const res = await getConnector("facebook_groups").fetchSignals({
      keywords: ["laptop"],
      cities: ["Lahore"],
    });
    expect(res.status).toBe("skipped");
    expect(res.signals).toEqual([]);
  });

  it("reports configured when FB_GROUP_URLS is set", () => {
    process.env.FB_GROUP_URLS =
      "https://www.facebook.com/groups/pakistan.tech.buy.sell/";
    expect(getConnector("facebook_groups").isConfigured()).toBe(true);
  });
});
