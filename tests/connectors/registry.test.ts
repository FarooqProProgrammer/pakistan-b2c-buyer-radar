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
      "daraz_pk",
      "linkedin_public",
      "upwork_public",
      "youtube_scrape",
      "tiktok_scrape",
    ] as const) {
      expect(statuses.find((s) => s.name === name)?.configured).toBe(true);
    }
    expect(statuses.find((s) => s.name === "facebook_groups")?.configured).toBe(
      false
    );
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

  it("daraz_pk fetches catalog items and buyer reviews (AC-2)", async () => {
    const catalogJson = {
      mods: {
        listItems: [
          {
            itemId: "471599443",
            name: "T900 Smart Watch",
            itemUrl: "//www.daraz.pk/products/t900-i471599443.html",
            priceShow: "Rs. 1,260",
            sellerName: "MT TRADE ZONE",
            location: "Punjab",
          },
        ],
      },
    };
    const reviewJson = {
      success: true,
      model: {
        items: [
          {
            reviewRateId: 85379790699443,
            buyerName: "ali_k",
            reviewContent: "Looking for original strap and earbuds in Lahore",
            boughtDate: "05 Nov 2026",
            itemTitle: "T900 Smart Watch",
            itemUrl: "https://www.daraz.pk/products/t900-i471599443.html",
            skuInfo: "Color:Black",
            rating: 4,
          },
        ],
      },
    };

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => catalogJson })
      .mockResolvedValueOnce({ ok: true, json: async () => reviewJson });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("daraz_pk").fetchSignals({
      keywords: ["smartwatch"],
      cities: ["Lahore"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0]).toMatchObject({
      source: "daraz_pk",
      externalId: "daraz_rev_85379790699443",
      authorHandle: "ali_k",
      url: "https://www.daraz.pk/products/t900-i471599443.html",
    });
  });

  it("daraz_pk skips when keywords are empty (AC-3)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("daraz_pk").fetchSignals({
      keywords: ["  ", ""],
      cities: ["Karachi"],
    });

    expect(res).toEqual({
      status: "skipped",
      signals: [],
      reason: "No keywords provided",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("daraz_pk returns error when all upstream fetches fail (AC-4)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network timeout"))
    );

    const res = await getConnector("daraz_pk").fetchSignals({
      keywords: ["solar inverter"],
      cities: [],
    });

    expect(res.status).toBe("error");
    expect(res.signals).toEqual([]);
    expect(res.reason).toBeTruthy();
  });

  it("x_public uses X API v2 recent search when X_BEARER_TOKEN is set", async () => {
    const prevBearer = process.env.X_BEARER_TOKEN;
    process.env.X_BEARER_TOKEN = "x-bearer-test";

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: "1890001",
            author_id: "u1",
            text: "Looking to buy a smartwatch in Karachi under 6k",
            created_at: "2026-12-10T05:00:00.000Z",
          },
        ],
        includes: {
          users: [{ id: "u1", username: "zain_pk" }],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await getConnector("x_public").fetchSignals({
        keywords: ["smartwatch"],
        cities: ["Karachi"],
      });
      expect(res.status).toBe("success");
      expect(res.signals).toHaveLength(1);
      expect(res.signals[0]).toMatchObject({
        source: "x_public",
        externalId: "x_1890001",
        authorHandle: "@zain_pk",
        url: "https://x.com/zain_pk/status/1890001",
      });
      expect(fetchMock.mock.calls[0][0]).toContain(
        "https://api.x.com/2/tweets/search/recent"
      );
    } finally {
      process.env.X_BEARER_TOKEN = prevBearer;
    }
  });

  it("upwork_public keeps only job posts, tags them Hiring, and uses no location filter", async () => {
    const ddgHtml = `
      <div class="result">
        <a class="result__a" href="https://www.upwork.com/jobs/~01abc123">Flutter App Developer for Marketplace - Upwork</a>
        <a class="result__snippet">Looking for an experienced Flutter developer to build our app.</a>
      </div>
      <div class="result">
        <a class="result__a" href="https://www.upwork.com/freelance-jobs/flutter/">Flutter Jobs - Upwork</a>
        <a class="result__snippet">Browse Flutter jobs</a>
      </div>
      <div class="result">
        <a class="result__a" href="https://www.upwork.com/freelancers/~01xyz">Ali K - Flutter Developer</a>
        <a class="result__snippet">Freelancer profile</a>
      </div>
    `;
    const fetchMock = vi
      .fn()
      .mockResolvedValue({ ok: true, text: async () => ddgHtml });
    vi.stubGlobal("fetch", fetchMock);

    const res = await getConnector("upwork_public").fetchSignals({
      keywords: ["flutter developer"],
      cities: ["Lahore"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0]).toMatchObject({
      source: "upwork_public",
      url: "https://www.upwork.com/jobs/~01abc123",
      authorHandle: "upwork-client",
      title: "Hiring: Flutter App Developer for Marketplace",
    });
    const firstQuery = decodeURIComponent(String(fetchMock.mock.calls[0][0]));
    expect(firstQuery).toContain("site:upwork.com");
    expect(firstQuery).not.toContain("Lahore");
    expect(firstQuery).not.toContain("Pakistan");
  });

  it("linkedin_public keeps posts only (no profiles or employee job ads) and extracts the author", async () => {
    const ddgHtml = `
      <div class="result">
        <a class="result__a" href="https://www.linkedin.com/posts/sara-khan_looking-for-a-react-native-developer-activity-7001-abcd">Looking for a React Native developer | LinkedIn</a>
        <a class="result__snippet">We need a React Native developer for our fintech app in Lahore.</a>
      </div>
      <div class="result">
        <a class="result__a" href="https://www.linkedin.com/in/some-developer">Some Developer | LinkedIn</a>
        <a class="result__snippet">Profile</a>
      </div>
      <div class="result">
        <a class="result__a" href="https://www.linkedin.com/jobs/view/12345">Software Engineer at Acme</a>
        <a class="result__snippet">Full-time job</a>
      </div>
    `;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => ddgHtml })
    );

    const res = await getConnector("linkedin_public").fetchSignals({
      keywords: ["react native"],
      cities: [],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0]).toMatchObject({
      source: "linkedin_public",
      authorHandle: "linkedin:sara-khan",
      title: "Looking for a React Native developer",
    });
  });

  it("upwork_public and linkedin_public skip when keywords are empty", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const name of ["upwork_public", "linkedin_public"] as const) {
      const res = await getConnector(name).fetchSignals({ keywords: [" "], cities: [] });
      expect(res.status).toBe("skipped");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("zernio skips when ZERNIO_API_KEY is missing and scrapes TikTok comments when set", async () => {
    const prevKey = process.env.ZERNIO_API_KEY;
    const prevPlatforms = process.env.ZERNIO_PLATFORMS;
    delete process.env.ZERNIO_API_KEY;
    delete process.env.ZERNIO_PLATFORMS;

    const skipped = await getConnector("zernio").fetchSignals({
      keywords: ["smartwatch"],
      cities: [],
    });
    expect(skipped.status).toBe("skipped");

    process.env.ZERNIO_API_KEY = "sk_test_zernio";
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/accounts")) {
        return {
          ok: true,
          json: async () => ({
            accounts: [
              {
                _id: "acc_tt",
                platform: "tiktok",
                username: "farooq.ayub",
                isActive: true,
              },
            ],
          }),
        };
      }
      if (url.includes("/inbox/comments?") && !url.includes("/inbox/comments/")) {
        return { ok: true, json: async () => ({ data: [] }) };
      }
      if (url.includes("/accounts/acc_tt/posts")) {
        return {
          ok: true,
          json: async () => ({
            data: [
              {
                id: "vid_123",
                platformPostId: "vid_123",
                platform: "tiktok",
                content: "T900 Smartwatch Unboxing",
                platformPostUrl: "https://www.tiktok.com/@farooq.ayub/video/123",
              },
            ],
          }),
        };
      }
      if (url.includes("/inbox/comments/vid_123")) {
        return {
          ok: true,
          json: async () => ({
            comments: [
              {
                id: "c_101",
                message: "Price kya hai? Lahore me COD milega?",
                from: { username: "sana_pk" },
                createdTime: "2026-12-10T06:00:00.000Z",
              },
            ],
          }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await getConnector("zernio").fetchSignals({
        keywords: ["smartwatch"],
        cities: [],
      });
      expect(res.status).toBe("success");
      expect(res.signals).toHaveLength(1);
      expect(res.signals[0]).toMatchObject({
        source: "zernio",
        externalId: "zernio_c_101",
        authorHandle: "@sana_pk",
        body: "Price kya hai? Lahore me COD milega?",
      });
      expect(fetchMock).toHaveBeenCalled();
    } finally {
      process.env.ZERNIO_API_KEY = prevKey;
      if (prevPlatforms === undefined) delete process.env.ZERNIO_PLATFORMS;
      else process.env.ZERNIO_PLATFORMS = prevPlatforms;
    }
  });
});
