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
});
