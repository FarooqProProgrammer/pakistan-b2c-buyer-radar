import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { createDb } from "@/db";
import {
  alertConfigs,
  jobRuns,
  leads,
  rawSignals,
  watchlists,
} from "@/db/schema";
import {
  getSourceHealth,
  runReminders,
  runSignalScore,
  selectDueWatchlists,
} from "@/inngest/pipeline";
import { eq } from "drizzle-orm";

function mkWatchlist(db: ReturnType<typeof createDb>["db"], interval = 30) {
  return db
    .insert(watchlists)
    .values({
      name: "WL",
      keywordsJson: JSON.stringify(["dashcam"]),
      citiesJson: "[]",
      sourcesJson: JSON.stringify(["reddit"]),
      minIntentScore: 50,
      isActive: true,
      pollIntervalMinutes: interval,
    })
    .returning()
    .get();
}

function mkSignal(
  db: ReturnType<typeof createDb>["db"],
  o: { id: string; author?: string; published?: string; title?: string; body?: string }
) {
  return db
    .insert(rawSignals)
    .values({
      source: "reddit",
      externalId: o.id,
      url: `https://x.test/${o.id}`,
      authorHandle: o.author ?? "buyer_one",
      title: o.title ?? "Need a dashcam in Lahore under 20000",
      body: o.body ?? "Where can I buy? call 0300-1234567",
      publishedAt: o.published ?? new Date().toISOString(),
    })
    .returning()
    .get();
}

describe("growth pipeline features", () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
  });
  afterEach(() => vi.restoreAllMocks());

  it("extracts a contact phone and creates the lead", async () => {
    const { db } = createDb(":memory:");
    const wl = mkWatchlist(db);
    const sig = mkSignal(db, { id: "a" });
    const { leadId } = await runSignalScore(db, {
      watchlistId: wl.id,
      rawSignalId: sig.id,
    });
    const lead = db.select().from(leads).where(eq(leads.id, leadId!)).get();
    expect(lead?.contactPhone).toBe("+923001234567");
  });

  it("skips stale posts", async () => {
    const { db } = createDb(":memory:");
    const wl = mkWatchlist(db);
    const old = mkSignal(db, {
      id: "old",
      published: new Date(Date.now() - 90 * 86_400_000).toISOString(),
    });
    const res = await runSignalScore(db, { watchlistId: wl.id, rawSignalId: old.id });
    expect(res.leadId).toBeNull();
    expect(db.select().from(leads).all()).toHaveLength(0);
  });

  it("merges the same buyer asking for the same product in another post", async () => {
    const { db } = createDb(":memory:");
    const wl = mkWatchlist(db);
    const a = mkSignal(db, { id: "a", author: "u/ali_k" });
    const b = mkSignal(db, {
      id: "b",
      author: "u/ali_k",
      title: "Anyone selling a dashcam? looking to buy in Lahore",
    });
    await runSignalScore(db, { watchlistId: wl.id, rawSignalId: a.id });
    const second = await runSignalScore(db, { watchlistId: wl.id, rawSignalId: b.id });
    expect(second.leadId).toBeNull();
    const all = db.select().from(leads).all();
    expect(all).toHaveLength(1);
    expect(all[0].duplicateCount).toBe(2);
  });

  it("selects only watchlists whose poll interval has elapsed", () => {
    const { db } = createDb(":memory:");
    const due = mkWatchlist(db, 10);
    const recent = mkWatchlist(db, 60);
    const now = Date.now();
    db.insert(jobRuns).values({
      watchlistId: due.id, source: "reddit", status: "success",
      startedAt: new Date(now - 20 * 60_000).toISOString(),
    }).run();
    db.insert(jobRuns).values({
      watchlistId: recent.id, source: "reddit", status: "success",
      startedAt: new Date(now - 20 * 60_000).toISOString(),
    }).run();
    expect(selectDueWatchlists(db, now)).toEqual([due.id]);
  });

  it("reports down and degraded sources", () => {
    const { db } = createDb(":memory:");
    const wl = mkWatchlist(db);
    const t = (m: number) => new Date(Date.now() - m * 60_000).toISOString();
    db.insert(jobRuns).values({ watchlistId: wl.id, source: "olx_pk", status: "error", errorMessage: "HTTP 429", startedAt: t(1) }).run();
    for (const m of [1, 2, 3, 4]) {
      db.insert(jobRuns).values({ watchlistId: wl.id, source: "reddit", status: "success", signalsFound: 0, startedAt: t(m) }).run();
    }
    db.insert(jobRuns).values({ watchlistId: wl.id, source: "pakwheels", status: "success", signalsFound: 5, startedAt: t(1) }).run();
    const h = Object.fromEntries(getSourceHealth(db).map((s) => [s.source, s.status]));
    expect(h).toEqual({ olx_pk: "down", reddit: "degraded", pakwheels: "healthy" });
  });

  it("sends each SLA / follow-up reminder only once", async () => {
    process.env.TELEGRAM_BOT_TOKEN = "t";
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);
    const { db } = createDb(":memory:");
    const wl = mkWatchlist(db);
    db.insert(alertConfigs).values({ channel: "telegram", target: "1", minScore: 0, isEnabled: true }).run();
    const sig = mkSignal(db, { id: "r" });
    db.insert(leads).values({
      watchlistId: wl.id, rawSignalId: sig.id, intentScore: 80,
      createdAt: new Date(Date.now() - 3 * 3600_000).toISOString(),
    }).run();

    const first = await runReminders(db);
    expect(first.slaDue).toBe(1);
    expect(first.sent).toBe(1);
    const second = await runReminders(db);
    expect(second.slaDue).toBe(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
