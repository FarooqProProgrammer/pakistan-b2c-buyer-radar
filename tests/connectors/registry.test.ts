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

  it("listConnectorStatuses reports reddit and public_web as configured", () => {
    const statuses = listConnectorStatuses();
    const reddit = statuses.find((s) => s.name === "reddit");
    const publicWeb = statuses.find((s) => s.name === "public_web");
    const serp = statuses.find((s) => s.name === "serpapi");
    expect(reddit?.configured).toBe(true);
    expect(publicWeb?.configured).toBe(true);
    expect(serp?.configured).toBe(false);
  });
});
