import { describe, it, expect, afterEach, vi } from "vitest";
import { getConnector, listConnectorStatuses } from "@/connectors/registry";
import { buildYtScrapeQueries } from "@/lib/ytscrape-bridge";

describe("youtube_scrape (ytscrape) connector", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("builds ecommerce + software discovery queries", () => {
    const qs = buildYtScrapeQueries(["shopify"], ["Lahore"], [
      "ecommerce",
      "software",
    ]);
    expect(qs.some((q) => /buy review price/i.test(q))).toBe(true);
    expect(qs.some((q) => /developer OR freelance/i.test(q))).toBe(true);
    expect(qs.every((q) => /shopify/i.test(q))).toBe(true);
  });

  it("is always configured (free connector)", () => {
    expect(getConnector("youtube_scrape").isConfigured()).toBe(true);
  });

  it("maps through registry label", () => {
    const row = listConnectorStatuses().find((s) => s.name === "youtube_scrape");
    expect(row?.label).toMatch(/ytscrape/i);
  });
});
