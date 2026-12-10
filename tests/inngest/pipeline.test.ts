import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { createDb } from "@/db";
import { alertConfigs, jobRuns, leads, rawSignals, watchlists } from "@/db/schema";
import * as registry from "@/connectors/registry";
import {
  computeClusterKey,
  runLeadAlert,
  runSignalScore,
  runWatchlistPoll,
} from "@/inngest/pipeline";

describe("inngest pipeline helpers", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
    process.env.TELEGRAM_BOT_TOKEN = "test-bot-token";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("runWatchlistPoll inserts signals, skips duplicates, logs job_runs, and returns unscored signal IDs", async () => {
    const { db, sqlite } = createDb(":memory:");
    const wl = db
      .insert(watchlists)
      .values({
        name: "Keyboards PK",
        keywordsJson: JSON.stringify(["keyboard"]),
        citiesJson: JSON.stringify(["Lahore"]),
        sourcesJson: JSON.stringify(["reddit", "serpapi"]),
        minIntentScore: 60,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    vi.spyOn(registry, "getConnector").mockImplementation((name) => {
      if (name === "reddit") {
        return {
          name: "reddit",
          label: "Reddit",
          isConfigured: () => true,
          fetchSignals: async () => ({
            status: "success",
            signals: [
              {
                source: "reddit",
                externalId: "t3_dup1",
                url: "https://reddit.com/r/pakistan/1",
                authorHandle: "u/buyer",
                title: "Need mechanical keyboard in Lahore",
                body: "Budget 15k",
                publishedAt: new Date().toISOString(),
              },
            ],
          }),
        };
      }
      return {
        name: "serpapi",
        label: "SerpAPI",
        isConfigured: () => false,
        fetchSignals: async () => ({
          status: "skipped",
          signals: [],
          reason: "Missing key",
        }),
      };
    });

    const first = await runWatchlistPoll(db, wl.id);
    expect(first.rawSignalIds).toHaveLength(1);
    expect(first.jobRunIds).toHaveLength(2);

    const second = await runWatchlistPoll(db, wl.id);
    expect(second.rawSignalIds).toHaveLength(1);
    expect(db.select().from(rawSignals).all()).toHaveLength(1);

    const runs = db.select().from(jobRuns).all();
    expect(runs.some((r) => r.status === "skipped")).toBe(true);
    sqlite.close();
  });

  it("runSignalScore creates lead for buyer post matching city and ignores seller post", async () => {
    const { db, sqlite } = createDb(":memory:");
    const wl = db
      .insert(watchlists)
      .values({
        name: "Keyboards PK",
        keywordsJson: JSON.stringify(["keyboard"]),
        citiesJson: JSON.stringify(["Lahore"]),
        sourcesJson: JSON.stringify(["reddit"]),
        minIntentScore: 60,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    const buyerSig = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_buyer",
        url: "https://reddit.com/r/pakistan/buyer",
        authorHandle: "u/b1",
        title: "Need mechanical keyboard under 15000 in Lahore",
        body: "Looking for red switches",
        publishedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    const sellerSig = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_seller",
        url: "https://reddit.com/r/pakistan/seller",
        authorHandle: "u/s1",
        title: "Mechanical keyboard available in stock DM for price",
        body: "Order now wholesale",
        publishedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    const buyerRes = await runSignalScore(db, {
      watchlistId: wl.id,
      rawSignalId: buyerSig.id,
    });
    const sellerRes = await runSignalScore(db, {
      watchlistId: wl.id,
      rawSignalId: sellerSig.id,
    });

    expect(buyerRes.leadId).not.toBeNull();
    expect(sellerRes.leadId).toBeNull();
    expect(db.select().from(leads).all()).toHaveLength(1);

    // Re-polling the same rejected seller signal must not queue it for re-scoring
    vi.spyOn(registry, "getConnector").mockImplementation(() => ({
      name: "reddit",
      label: "Reddit PK",
      isConfigured: () => true,
      fetchSignals: async () => ({
        status: "success",
        signals: [
          {
            source: "reddit",
            externalId: "t3_seller",
            url: "https://reddit.com/r/pakistan/seller",
            authorHandle: "u/s1",
            title: "Mechanical keyboard available in stock DM for price",
            body: "Order now wholesale",
            publishedAt: new Date().toISOString(),
          },
        ],
      }),
    }));
    const repoll = await runWatchlistPoll(db, wl.id);
    expect(repoll.rawSignalIds).toHaveLength(0);
    sqlite.close();
  });

  it("runLeadAlert leaves alertedAt null on dispatch failure and sets it on success", async () => {
    const { db, sqlite } = createDb(":memory:");
    const wl = db
      .insert(watchlists)
      .values({
        name: "Test",
        keywordsJson: JSON.stringify(["laptop"]),
        citiesJson: JSON.stringify([]),
        sourcesJson: JSON.stringify(["reddit"]),
        minIntentScore: 60,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    const sig = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_alert1",
        url: "https://reddit.com/r/pakistan/alert1",
        authorHandle: "u/a1",
        title: "Need laptop in Karachi",
        body: "Budget 80k",
        publishedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    const lead = db
      .insert(leads)
      .values({
        watchlistId: wl.id,
        rawSignalId: sig.id,
        intentScore: 88,
        extractedProduct: "laptop",
        extractedCity: "Karachi",
        budgetPkr: 80000,
        intentReason: "Buyer intent",
        suggestedReply: "Hello!",
        status: "new",
      })
      .returning()
      .get();

    db.insert(alertConfigs)
      .values({
        channel: "webhook",
        target: "https://hooks.example.com/test",
        minScore: 70,
        isEnabled: true,
      })
      .run();

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: false, status: 500 })
    );
    const failRes = await runLeadAlert(db, lead.id);
    expect(failRes).toEqual({ sent: 0, failed: 1 });
    expect(db.select().from(leads).all()[0].alertedAt).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: true }));
    const okRes = await runLeadAlert(db, lead.id);
    expect(okRes).toEqual({ sent: 1, failed: 0 });
    expect(db.select().from(leads).all()[0].alertedAt).not.toBeNull();
    sqlite.close();
  });
});

describe("computeClusterKey", () => {
  it("tells different Urdu titles apart", () => {
    const phone = computeClusterKey(null, "Lahore", "مجھے فون چاہیے");
    const laptop = computeClusterKey(null, "Lahore", "لیپ ٹاپ کہاں ملے گا");
    expect(phone).not.toBe(laptop);
    expect(computeClusterKey(null, "Lahore", "مجھے فون چاہیے")).toBe(phone);
  });

  it("keeps the same key for English titles", () => {
    expect(
      computeClusterKey("Phone", "Lahore", "Need a phone, under 30k!")
    ).toBe("phone|lahore|need-a-phone-under-30k");
  });
});
