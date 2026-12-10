import { beforeEach, describe, expect, it, vi } from "vitest";

describe("tiktok-scraper module", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("reports installed status from vendor bridge presence", async () => {
    vi.doMock("@/lib/tokscrape-bridge", () => ({
      isTtScrapeInstalled: async () => true,
      runTtScrapeBridge: async () => ({ ok: true, signals: [] }),
    }));
    const { getTikTokScraperStatus } = await import("@/modules/tiktok-scraper");
    const status = await getTikTokScraperStatus();
    expect(status.installed).toBe(true);
    expect(status.vendorRepo).toContain("tokscrape");
  });

  it("returns install error when vendor missing", async () => {
    vi.doMock("@/lib/tokscrape-bridge", () => ({
      isTtScrapeInstalled: async () => false,
      runTtScrapeBridge: async () => ({ ok: false, signals: [] }),
    }));
    const { runTikTokScraper } = await import("@/modules/tiktok-scraper");
    const db = {} as never;
    const res = await runTikTokScraper(db, { saveToLeads: false });
    expect(res.ok).toBe(false);
    expect(res.errors[0]).toMatch(/tt-scraper:install/);
  });
});
