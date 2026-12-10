import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildRedditSearchQueries,
  parseRedditListing,
  redditConnector,
} from "@/connectors/reddit";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("reddit connector", () => {
  it("builds search queries with buyer-intent terms", () => {
    const queries = buildRedditSearchQueries(["laptop"]);
    expect(queries.length).toBeGreaterThan(0);
    expect(queries[0]).toContain('"laptop"');
    expect(queries[0]).toContain("looking for");
  });

  it("parses Reddit JSON listing and skips entries missing id or permalink", () => {
    const parsed = parseRedditListing({
      data: {
        children: [
          {
            data: {
              id: "abc123",
              name: "t3_abc123",
              permalink: "/r/pakistan/comments/abc123/need_laptop/",
              author: "buyer_pk",
              title: "Need laptop under 80k in Lahore",
              selftext: "Looking for ThinkPad",
              created_utc: 1700000000,
            },
          },
          {
            data: {
              id: "missing_link",
              title: "Broken post",
            },
          },
        ],
      },
    });

    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      source: "reddit",
      externalId: "t3_abc123",
      url: "https://www.reddit.com/r/pakistan/comments/abc123/need_laptop/",
      authorHandle: "u/buyer_pk",
      title: "Need laptop under 80k in Lahore",
      body: "Looking for ThinkPad",
    });
  });

  it("fetchSignals returns deduplicated signals from mocked fetch", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: {
          children: [
            {
              data: {
                id: "xyz789",
                name: "t3_xyz789",
                permalink: "/r/PakistaniTech/comments/xyz789/keyboard/",
                author: "techbuyer",
                title: "Looking for mechanical keyboard in Karachi",
                selftext: "Budget 15k",
                created_utc: 1700000100,
              },
            },
          ],
        },
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await redditConnector.fetchSignals({
      keywords: ["keyboard"],
      cities: ["Karachi"],
    });

    expect(res.status).toBe("success");
    expect(res.signals).toHaveLength(1);
    expect(res.signals[0].externalId).toBe("t3_xyz789");
  });

  it("includes Roman Urdu buyer modifiers in Reddit search queries", () => {
    const queries = buildRedditSearchQueries(["laptop"]);
    expect(queries.join(" ").toLowerCase()).toContain("chahiye");
    expect(queries.join(" ").toLowerCase()).toContain("kahan se");
  });

  it("uses oauth.reddit.com when REDDIT_CLIENT_ID and REDDIT_CLIENT_SECRET are set", async () => {
    const prevId = process.env.REDDIT_CLIENT_ID;
    const prevSecret = process.env.REDDIT_CLIENT_SECRET;
    process.env.REDDIT_CLIENT_ID = "test-id";
    process.env.REDDIT_CLIENT_SECRET = "test-secret";

    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes("access_token")) {
        return {
          ok: true,
          json: async () => ({ access_token: "oauth-token-123" }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          data: {
            children: [
              {
                data: {
                  id: "oauth1",
                  name: "t3_oauth1",
                  permalink: "/r/pakistan/comments/oauth1/smartwatch/",
                  author: "ali_buyer",
                  title: "Need smartwatch in Lahore",
                  selftext: "Budget 5k",
                  created_utc: 1700000200,
                },
              },
            ],
          },
        }),
      };
    });
    vi.stubGlobal("fetch", fetchMock);

    try {
      const res = await redditConnector.fetchSignals({
        keywords: ["smartwatch"],
        cities: ["Lahore"],
      });
      expect(res.status).toBe("success");
      expect(res.signals).toHaveLength(1);
      expect(fetchMock.mock.calls[0][0]).toContain("access_token");
      expect(fetchMock.mock.calls[1][0]).toContain("https://oauth.reddit.com/");
    } finally {
      process.env.REDDIT_CLIENT_ID = prevId;
      process.env.REDDIT_CLIENT_SECRET = prevSecret;
    }
  });
});
