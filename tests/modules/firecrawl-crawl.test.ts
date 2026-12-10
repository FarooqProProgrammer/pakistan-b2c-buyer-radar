import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  listOpenSourceScraperStatuses,
  runOpenSourceQuickScrape,
} from "@/modules/open-source-scrapers";

const BASE = "http://localhost:3002";
const db = {} as never;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

function page(path: string) {
  return {
    markdown: `content of ${path}`,
    metadata: { title: `Title ${path}`, sourceURL: `https://shop.pk${path}` },
  };
}

/** Fake Firecrawl server: answers requests in order, repeating the last reply. */
function fakeFirecrawl(...replies: Array<() => Response>) {
  const calls: Array<{ url: string; method: string; body?: unknown }> = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push({
      url,
      method: init?.method ?? "GET",
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    return replies[Math.min(calls.length, replies.length) - 1]();
  });
  return calls;
}

async function crawl() {
  const pending = runOpenSourceQuickScrape(db, {
    scraperId: "firecrawl",
    target: "https://shop.pk/",
    saveToLeads: false,
  });
  await vi.runAllTimersAsync();
  return pending;
}

const started = () => json({ success: true, id: "job-1" });

describe("firecrawl crawl", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubEnv("FIRECRAWL_API_URL", `${BASE}/`);
    vi.stubEnv("FIRECRAWL_API_KEY", "");
    vi.stubEnv("FIRECRAWL_CRAWL_LIMIT", "");
    vi.stubEnv("FIRECRAWL_TIMEOUT_MS", "");
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("returns one item per crawled page once the crawl completes", async () => {
    const calls = fakeFirecrawl(
      started,
      () => json({ success: true, status: "scraping", data: [] }),
      () =>
        json({
          success: true,
          status: "completed",
          data: [page("/a"), page("/b")],
        })
    );

    const res = await crawl();

    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.items.map((i) => [i.url, i.title, i.body])).toEqual([
      ["https://shop.pk/a", "Title /a", "content of /a"],
      ["https://shop.pk/b", "Title /b", "content of /b"],
    ]);
    expect(new Set(res.items.map((i) => i.externalId)).size).toBe(2);
    expect(calls[0]).toEqual({
      url: `${BASE}/v2/crawl`,
      method: "POST",
      body: {
        url: "https://shop.pk/",
        limit: 10,
        scrapeOptions: { formats: ["markdown"] },
      },
    });
    expect(calls[1].url).toBe(`${BASE}/v2/crawl/job-1`);
  });

  it("follows pagination, staying on the configured server", async () => {
    const calls = fakeFirecrawl(
      started,
      () =>
        json({
          success: true,
          status: "completed",
          data: [page("/a")],
          next: "http://api:3002/v2/crawl/job-1?skip=1",
        }),
      () => json({ success: true, status: "completed", data: [page("/b")] })
    );

    const res = await crawl();

    expect(res.items).toHaveLength(2);
    expect(calls[2].url).toBe(`${BASE}/v2/crawl/job-1?skip=1`);
  });

  it("reports the server error when the crawl cannot start", async () => {
    fakeFirecrawl(() => json({ success: false, error: "Invalid URL" }, 400));

    const res = await crawl();

    expect(res.ok).toBe(false);
    expect(res.errors).toEqual(["Invalid URL"]);
  });

  it("reports a failed crawl", async () => {
    fakeFirecrawl(started, () =>
      json({ success: true, status: "failed", data: [] })
    );

    const res = await crawl();

    expect(res.ok).toBe(false);
    expect(res.errors).toEqual(["Firecrawl crawl failed"]);
  });

  it("cancels the crawl and keeps partial pages on timeout", async () => {
    vi.stubEnv("FIRECRAWL_TIMEOUT_MS", "5000");
    const calls = fakeFirecrawl(started, () =>
      json({ success: true, status: "scraping", data: [page("/a")] })
    );

    const res = await crawl();

    expect(res.items).toHaveLength(1);
    expect(res.errors[0]).toMatch(/timed out/);
    expect(calls.at(-1)).toMatchObject({
      url: `${BASE}/v2/crawl/job-1`,
      method: "DELETE",
    });
  });

  it("is not Ready with only an API key and no server URL", async () => {
    vi.useRealTimers();
    vi.stubEnv("FIRECRAWL_API_URL", "");
    vi.stubEnv("FIRECRAWL_API_KEY", "key");

    const statuses = await listOpenSourceScraperStatuses();

    expect(statuses.find((s) => s.id === "firecrawl")?.installed).toBe(false);
  });
});
