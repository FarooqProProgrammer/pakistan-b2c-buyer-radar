import { describe, it, expect, vi, afterEach } from "vitest";
import { DEPTHS, mapLimit, parseDepth } from "@/lib/scrape-depth";
import { expandSearchTerms } from "@/lib/query-expansion";
import { runFreeSiteSearch } from "@/connectors/free-web-search";
import { redditConnector } from "@/connectors/reddit";

// Skip the polite per-request jitter so deep-mode tests run instantly.
vi.mock("@/lib/scrape-depth", async (orig) => ({
  ...(await orig<typeof import("@/lib/scrape-depth")>()),
  sleep: async () => {},
}));

const ddgPage = (n: number) =>
  `<div class="result"><a class="result__a" href="https://olx.com.pk/item-${n}">Wanted item ${n}</a>
   <a class="result__snippet">need item ${n}</a></div>`;

describe("scrape depth", () => {
  afterEach(() => vi.restoreAllMocks());

  it("deeper modes scale up every limit", () => {
    expect(DEPTHS.max.queries).toBeGreaterThan(DEPTHS.deep.queries);
    expect(DEPTHS.deep.pages).toBeGreaterThan(DEPTHS.standard.pages);
    expect(parseDepth("nonsense")).toBe("standard");
    expect(parseDepth("max")).toBe("max");
  });

  it("mapLimit never exceeds the concurrency cap and keeps order", async () => {
    let active = 0;
    let peak = 0;
    const out = await mapLimit([1, 2, 3, 4, 5, 6], 2, async (n) => {
      active++;
      peak = Math.max(peak, active);
      await new Promise((r) => setTimeout(r, 5));
      active--;
      return n * 2;
    });
    expect(out).toEqual([2, 4, 6, 8, 10, 12]);
    expect(peak).toBeLessThanOrEqual(2);
  });

  it("max depth expands to many more queries than standard", () => {
    const base = { keywords: ["airfryer", "dashcam", "serum"], cities: ["Lahore", "Karachi", "Islamabad"] };
    const std = expandSearchTerms({ ...base, maxQueries: DEPTHS.standard.queries });
    const max = expandSearchTerms({ ...base, maxQueries: DEPTHS.max.queries, keywordLimit: 12, cityLimit: 5 });
    expect(std.length).toBe(5);
    expect(max.length).toBeGreaterThan(20);
  });

  it("web search fetches multiple pages per query and collects unique results", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        urls.push(u);
        const m = /[?&]s=(\d+)/.exec(u);
        const page = m ? Number(m[1]) / 30 : 0;
        if (u.includes("bing.com")) return { ok: true, status: 200, text: async () => "<rss></rss>" };
        return { ok: true, status: 200, text: async () => ddgPage(page * 10 + urls.length) };
      })
    );
    const res = await runFreeSiteSearch({
      source: "olx_pk",
      siteClause: "site:olx.com.pk",
      defaultAuthor: "olx-pk",
      keywords: ["airfryer"],
      cities: ["Lahore"],
      depth: "deep",
    });
    expect(res.status).toBe("success");
    expect(urls.some((u) => u.includes("&s=30"))).toBe(true);
    expect(res.signals.length).toBeGreaterThan(5);
  });

  it("stops hammering DuckDuckGo after a rate limit", async () => {
    const f = vi.fn(async () => ({ ok: false, status: 429, text: async () => "" }));
    vi.stubGlobal("fetch", f);
    const res = await runFreeSiteSearch({
      source: "public_web",
      siteClause: "",
      defaultAuthor: "public-web",
      keywords: ["airfryer"],
      cities: [],
      depth: "max",
    });
    expect(res.status).toBe("error");
    expect(res.reason).toContain("rate limit");
    // far fewer than the 3 pages x 30 queries it would otherwise attempt
    expect(f.mock.calls.length).toBeLessThan(20);
  });

  it("reddit follows the `after` cursor and searches sitewide in deep mode", async () => {
    const urls: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: string) => {
        urls.push(u);
        const hasAfter = u.includes("after=");
        const id = `${urls.length}`;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            data: {
              after: hasAfter ? null : "t3_next",
              children: [{ data: { id, name: `t3_${id}`, permalink: `/r/x/${id}`, title: "need airfryer" } }],
            },
          }),
        };
      })
    );
    const res = await redditConnector.fetchSignals({
      keywords: ["airfryer"],
      cities: ["Lahore"],
      depth: "deep",
    });
    expect(res.status).toBe("success");
    expect(urls.some((u) => u.includes("after=t3_next"))).toBe(true);
    expect(urls.some((u) => u.includes("reddit.com/search.json"))).toBe(true);
    expect(res.signals.length).toBeGreaterThan(20);
  });
});
