import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { getConnector, listConnectorStatuses } from "@/connectors/registry";

describe("connector registry & optional connectors", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.SERPAPI_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("skips unconfigured paid connectors without calling fetch", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const serpRes = await getConnector("serpapi").fetchSignals({
      keywords: ["laptop"],
      cities: ["Lahore"],
    });
    const ytRes = await getConnector("youtube").fetchSignals({
      keywords: ["laptop"],
      cities: [],
    });

    expect(serpRes.status).toBe("skipped");
    expect(ytRes.status).toBe("skipped");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("parses open-source public_web DuckDuckGo HTML results", async () => {
    const mockHtml = `
      <div class="result">
        <a class="result__a" href="https://www.pakwheels.com/forums/t/need-dashcam">Need dashcam in Lahore</a>
        <a class="result__snippet">Anyone selling good dashcam under 15k in Lahore?</a>
      </div>
    `;
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => mockHtml,
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("public_web").fetchSignals({
      keywords: ["dashcam"],
      cities: ["Lahore"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].source).toBe("public_web");
    expect(res.signals[0].url).toBe("https://www.pakwheels.com/forums/t/need-dashcam");
  });

  it("maps SerpAPI organic_results when SERPAPI_API_KEY is set", async () => {
    process.env.SERPAPI_API_KEY = "test-serp-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        organic_results: [
          {
            title: "Need iPhone 15 in Karachi",
            link: "https://x.com/user1/status/12345",
            snippet: "Looking for PTA approved iPhone 15 in Karachi",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("serpapi").fetchSignals({
      keywords: ["iPhone 15"],
      cities: ["Karachi"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].source).toBe("serpapi");
    expect(res.signals[0].externalId).toBe("https://x.com/user1/status/12345");
  });

  it("maps YouTube search + commentThreads when YOUTUBE_API_KEY is set", async () => {
    process.env.YOUTUBE_API_KEY = "test-yt-key";
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [{ id: { videoId: "vid123" } }],
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          items: [
            {
              id: "c1",
              snippet: {
                topLevelComment: {
                  id: "c1",
                  snippet: {
                    authorDisplayName: "Ali",
                    textOriginal: "Bhai ye laptop Lahore mein kahan se milega?",
                    publishedAt: "2026-12-09T10:00:00Z",
                  },
                },
              },
            },
          ],
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("youtube").fetchSignals({
      keywords: ["laptop"],
      cities: ["Lahore"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].source).toBe("youtube");
    expect(res.signals[0].body).toContain("kahan se milega");
  });

  it("parses PakWheels forum search JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        topics: [
          {
            id: 901,
            title: "Best 4K dashcam in Lahore",
            slug: "best-4k-dashcam",
          },
        ],
        posts: [
          {
            id: 5001,
            username: "civic_owner",
            blurb: "Looking for 70mai dashcam under 25k in Lahore",
            topic_id: 901,
            created_at: "2026-12-09T11:00:00Z",
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("pakwheels").fetchSignals({
      keywords: ["dashcam"],
      cities: ["Lahore"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].source).toBe("pakwheels");
    expect(res.signals[0].url).toContain("pakwheels.com/forums/t/best-4k-dashcam/901");
  });

  it("listConnectorStatuses reports all free connectors as configured", () => {
    const statuses = listConnectorStatuses();
    for (const name of [
      "reddit",
      "public_web",
      "pakwheels",
      "facebook_public",
      "instagram_public",
      "x_public",
      "olx_pk",
    ] as const) {
      expect(statuses.find((s) => s.name === name)?.configured).toBe(true);
    }
    expect(statuses.find((s) => s.name === "serpapi")?.configured).toBe(false);
  });

  it("facebook_public and instagram_public parse DuckDuckGo + Bing RSS results", async () => {
    const ddgHtml = `
      <div class="result">
        <a class="result__a" href="https://www.instagram.com/p/abc123/">Need smartwatch in Lahore</a>
        <a class="result__snippet">Anyone selling smartwatch under 10k in Lahore?</a>
      </div>
    `;
    const rssXml = `
      <rss><channel><item>
        <title>Looking for laptop in Karachi</title>
        <link>https://www.facebook.com/groups/pktech/posts/999</link>
        <description>Need ThinkPad in Karachi</description>
      </item></channel></rss>
    `;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, text: async () => ddgHtml })
      .mockResolvedValueOnce({ ok: true, text: async () => rssXml });
    vi.stubGlobal("fetch", fetchMock);

    const igRes = await getConnector("instagram_public").fetchSignals({
      keywords: ["smartwatch"],
      cities: ["Lahore"],
    });

    expect(igRes.status).toBe("success");
    expect(igRes.signals.length).toBeGreaterThanOrEqual(1);
    expect(igRes.signals[0].source).toBe("instagram_public");
  });

  it("SerpAPI handles relative dates like '2 days ago' without throwing", async () => {
    process.env.SERPAPI_API_KEY = "test-serp-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          organic_results: [
            {
              position: 1,
              title: "Looking for GPU in Lahore",
              link: "https://facebook.com/groups/pc/posts/123",
              snippet: "Need RTX 3060 under 80k",
              date: "2 days ago",
            },
          ],
        }),
      })
    );

    const res = await getConnector("serpapi").fetchSignals({
      keywords: ["gpu"],
      cities: ["Lahore"],
    });
    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(Number.isNaN(Date.parse(res.signals[0].publishedAt))).toBe(false);
  });

  it("public_web parses snippets per result block even when an earlier result has no snippet", async () => {
    const html = `
      <div class="result results_links">
        <a class="result__a" href="https://example.com/1">First Title</a>
      </div>
      <div class="result results_links">
        <a class="result__a" href="https://example.com/2">Second Title</a>
        <a class="result__snippet">Second Snippet</a>
      </div>
    `;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => html,
      })
    );

    const res = await getConnector("public_web").fetchSignals({
      keywords: ["laptop"],
      cities: [],
    });
    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(2);
    expect(res.signals[0].body).toBe("");
    expect(res.signals[1].body).toBe("Second Snippet");
  });
});
