import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/db";
import { leads, rawSignals } from "@/db/schema";
import { runOpenSourceQuickScrape } from "@/modules/open-source-scrapers";

const BUYERS = [
  {
    path: "/thread/1",
    title: "Looking for a Shopify developer in Lahore",
    markdown: "Need a Shopify developer in Lahore, budget 50000. Who can help?",
  },
  {
    path: "/thread/2",
    title: "Which Shopify theme should I get in Karachi?",
    markdown: "Looking for a Shopify theme. Please recommend one in Lahore?",
  },
];

/** Fake Firecrawl server that finishes every crawl with the same pages. */
function fakeFirecrawl(pages: typeof BUYERS) {
  vi.stubGlobal("fetch", async (_url: string, init?: RequestInit) =>
    new Response(
      JSON.stringify(
        init?.method === "POST"
          ? { success: true, id: "job-1" }
          : {
              success: true,
              status: "completed",
              data: pages.map((p) => ({
                markdown: p.markdown,
                metadata: {
                  title: p.title,
                  sourceURL: `https://forum.pk${p.path}`,
                },
              })),
            }
      )
    )
  );
}

describe("quick runner lead accuracy", () => {
  beforeEach(() => {
    vi.stubEnv("FIRECRAWL_API_URL", "http://localhost:3002");
    vi.stubEnv("OPENAI_API_KEY", "");
    fakeFirecrawl(BUYERS);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  function setup() {
    const { db } = createDb(":memory:");
    const crawl = () =>
      runOpenSourceQuickScrape(db, {
        scraperId: "firecrawl",
        target: "https://forum.pk/",
      });
    return { db, crawl };
  }

  it("keeps different buyer pages as separate leads", async () => {
    const { db, crawl } = setup();

    const res = await crawl();

    expect(res.leadsCreated).toBe(2);
    expect(db.select().from(leads).all()).toHaveLength(2);
  });

  it("does not name the scraper as author or contact", async () => {
    const { db, crawl } = setup();

    await crawl();

    expect(
      db.select().from(rawSignals).all().map((s) => s.authorHandle)
    ).toEqual(["public-web", "public-web"]);
    expect(db.select().from(leads).all().map((l) => l.contactHandle)).toEqual(
      db.select().from(leads).all().map(() => null)
    );
  });

  it("changes nothing when the same crawl runs again", async () => {
    const { db, crawl } = setup();
    await crawl();
    const before = db.select().from(leads).all();

    const second = await crawl();

    expect(second.signalsCreated).toBe(0);
    expect(second.leadsCreated).toBe(0);
    expect(db.select().from(leads).all()).toEqual(before);
  });
});
