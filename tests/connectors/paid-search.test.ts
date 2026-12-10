import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { getConnector } from "@/connectors/registry";
import {
  configuredPaidProviders,
  getPaidSearchStatus,
  paidSearchEnabledFor,
  resetPaidSearchUsage,
  runPaidSearch,
} from "@/connectors/paid-search";

const KEYS = [
  "SERPER_API_KEY",
  "BRAVE_SEARCH_API_KEY",
  "TAVILY_API_KEY",
  "GOOGLE_CSE_API_KEY",
  "GOOGLE_CSE_ID",
  "SERPAPI_API_KEY",
  "PAID_SEARCH_PROVIDERS",
  "PAID_SEARCH_SOURCES",
  "PAID_SEARCH_DAILY_LIMIT",
];

describe("free-tier paid search providers", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    for (const k of KEYS) delete process.env[k];
    resetPaidSearchUsage();
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reports no providers and makes no calls when no key is set", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(configuredPaidProviders()).toEqual([]);
    const res = await runPaidSearch("q");
    expect(res.provider).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("serper: POSTs with the API key and maps organic results", async () => {
    process.env.SERPER_API_KEY = "serper-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        organic: [
          { title: "T", link: "https://x.com/a", snippet: "S", date: "2026-12-01" },
          { title: "bad", link: "not-a-url" },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await runPaidSearch("hello");
    expect(res.provider).toBe("serper");
    expect(res.hits).toHaveLength(1);
    expect(res.hits[0]).toMatchObject({ title: "T", url: "https://x.com/a", snippet: "S" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://google.serper.dev/search");
    expect(init.headers["X-API-KEY"]).toBe("serper-key");
  });

  it("falls through to the next provider when one fails", async () => {
    process.env.SERPER_API_KEY = "s";
    process.env.BRAVE_SEARCH_API_KEY = "b";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 429 })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          web: { results: [{ title: "B", url: "https://upwork.com/jobs/~1", description: "d" }] },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const res = await runPaidSearch("q");
    expect(res.provider).toBe("brave");
    expect(res.hits[0].url).toBe("https://upwork.com/jobs/~1");
    expect(fetchMock.mock.calls[1][1].headers["X-Subscription-Token"]).toBe("b");
  });

  it("honours PAID_SEARCH_PROVIDERS order and ignores unconfigured names", () => {
    process.env.SERPER_API_KEY = "s";
    process.env.TAVILY_API_KEY = "t";
    process.env.PAID_SEARCH_PROVIDERS = "tavily,bogus,serper,brave";
    expect(configuredPaidProviders()).toEqual(["tavily", "serper"]);
  });

  it("google_cse needs both key and cx", () => {
    process.env.GOOGLE_CSE_API_KEY = "k";
    expect(configuredPaidProviders()).toEqual([]);
    process.env.GOOGLE_CSE_ID = "cx";
    expect(configuredPaidProviders()).toEqual(["google_cse"]);
  });

  it("tavily strips site: operators and sends include_domains instead", async () => {
    process.env.TAVILY_API_KEY = "t";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ results: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await runPaidSearch('(site:linkedin.com) ("react native") hiring', ["linkedin.com"]);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.include_domains).toEqual(["linkedin.com"]);
    expect(body.query).not.toContain("site:");
    expect(body.query).toContain("react native");
  });

  it("stops calling a provider after PAID_SEARCH_DAILY_LIMIT", async () => {
    process.env.SERPER_API_KEY = "s";
    process.env.PAID_SEARCH_DAILY_LIMIT = "2";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ organic: [] }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await runPaidSearch("q");
    await runPaidSearch("q");
    const third = await runPaidSearch("q");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(third.provider).toBeNull();
    expect(third.error).toContain("daily limit");
  });

  it("paid search is on for linkedin/upwork by default, off for others, and configurable", () => {
    expect(paidSearchEnabledFor("linkedin_public")).toBe(true);
    expect(paidSearchEnabledFor("upwork_public")).toBe(true);
    expect(paidSearchEnabledFor("x_public")).toBe(false);
    process.env.PAID_SEARCH_SOURCES = "*";
    expect(paidSearchEnabledFor("x_public")).toBe(true);
    process.env.PAID_SEARCH_SOURCES = "";
    expect(paidSearchEnabledFor("linkedin_public")).toBe(false);
  });

  it("getPaidSearchStatus reports usage, order and errors, and never leaks key values", async () => {
    process.env.SERPER_API_KEY = "super-secret-serper";
    process.env.BRAVE_SEARCH_API_KEY = "super-secret-brave";
    process.env.PAID_SEARCH_DAILY_LIMIT = "10";
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 429 }) // serper fails
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ web: { results: [] } }),
        })
    );

    await runPaidSearch("q");
    const status = getPaidSearchStatus();

    const serper = status.providers.find((p) => p.name === "serper")!;
    const brave = status.providers.find((p) => p.name === "brave")!;
    const tavily = status.providers.find((p) => p.name === "tavily")!;
    expect(serper).toMatchObject({ configured: true, order: 1, usedToday: 1, dailyLimit: 10 });
    expect(serper.lastError).toBe("HTTP 429");
    expect(brave).toMatchObject({ configured: true, order: 2, usedToday: 1, lastError: null });
    expect(brave.lastUsedAt).not.toBeNull();
    expect(tavily).toMatchObject({ configured: false, order: null, usedToday: 0 });
    expect(status.enabledSources).toEqual(["linkedin_public", "upwork_public"]);
    expect(JSON.stringify(status)).not.toContain("super-secret");
  });

  it("upwork_public uses paid results first and skips free scraping when there are enough", async () => {
    process.env.SERPER_API_KEY = "s";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        organic: [
          { title: "A - Upwork", link: "https://www.upwork.com/jobs/~01a", snippet: "need dev" },
          { title: "B - Upwork", link: "https://www.upwork.com/jobs/~01b", snippet: "need app" },
          { title: "C - Upwork", link: "https://www.upwork.com/jobs/~01c", snippet: "need web" },
          { title: "off-site", link: "https://example.com/x", snippet: "ignored" },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("upwork_public").fetchSignals({
      keywords: ["developer"],
      cities: [],
    });

    expect(res.status).toBe("success");
    expect(res.signals.map((s) => s.url)).toEqual([
      "https://www.upwork.com/jobs/~01a",
      "https://www.upwork.com/jobs/~01b",
      "https://www.upwork.com/jobs/~01c",
    ]);
    expect(res.signals[0].title).toBe("Hiring: A");
    // Only the single paid call; DuckDuckGo/Bing were never hit.
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("falls back to free scraping when the paid provider errors", async () => {
    process.env.SERPER_API_KEY = "s";
    const ddg = `<div class="result"><a class="result__a" href="https://www.linkedin.com/posts/sam_need-dev-activity-1">Need dev | LinkedIn</a><a class="result__snippet">hiring a developer</a></div>`;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500 })
      .mockResolvedValue({ ok: true, text: async () => ddg });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("linkedin_public").fetchSignals({
      keywords: ["developer"],
      cities: [],
    });
    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].authorHandle).toBe("linkedin:sam");
  });
});
