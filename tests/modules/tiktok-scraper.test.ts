import { beforeEach, describe, expect, it, vi } from "vitest";

describe("tiktok-scraper module", () => {
  beforeEach(() => {
    vi.resetModules();
    delete process.env.ZERNIO_API_KEY;
  });

  it("reports unconfigured status when ZERNIO_API_KEY is missing", async () => {
    const { getTikTokScraperStatus } = await import(
      "@/modules/tiktok-scraper"
    );
    const status = await getTikTokScraperStatus();
    expect(status.configured).toBe(false);
    expect(status.accounts).toEqual([]);
    expect(status.reason).toMatch(/ZERNIO_API_KEY/);
  });

  it("skips run when API key missing", async () => {
    const { runTikTokScraper } = await import("@/modules/tiktok-scraper");
    const db = {
      select: () => ({ from: () => ({ where: () => ({ get: () => null }) }) }),
      insert: () => ({ values: () => ({ returning: () => ({ get: () => null }) }) }),
      update: () => ({ set: () => ({ where: () => ({ run: () => undefined }) }) }),
    } as never;

    const res = await runTikTokScraper(db, { saveToLeads: false });
    expect(res.ok).toBe(false);
    expect(res.items).toEqual([]);
    expect(res.errors[0]).toMatch(/ZERNIO_API_KEY|skipped/i);
  });
});
