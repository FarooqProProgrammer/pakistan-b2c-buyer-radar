import { describe, it, expect, beforeEach } from "vitest";
import { createDb, resetDbForTests, type AppDatabase } from "@/db";
import { leads, rawSignals, suppressionRules, watchlists } from "@/db/schema";
import { POST } from "@/app/api/leads/[id]/block/route";
import { runSignalScore } from "@/inngest/pipeline";
import { isBlockableAuthor, sameAuthor } from "@/lib/authors";

let db: AppDatabase;
let n = 0;

const signal = (author: string, title = "Need a laptop in Lahore, budget 80k?") =>
  db.insert(rawSignals).values({
    source: "reddit", externalId: String(++n), url: `https://x.test/${n}`,
    authorHandle: author, title, body: "", publishedAt: new Date().toISOString(),
  }).returning().get();

const lead = (watchlistId: number, author: string) =>
  db.insert(leads).values({ watchlistId, rawSignalId: signal(author).id, intentScore: 90 }).returning().get();

const block = async (id: number) =>
  (await POST(new Request("http://localhost", { method: "POST" }), {
    params: Promise.resolve({ id: String(id) }),
  })).json();

describe("not a buyer", () => {
  let wl: number;
  beforeEach(() => {
    db = createDb(":memory:").db;
    resetDbForTests(db);
    wl = db.insert(watchlists).values({
      name: "w", keywordsJson: '["laptop"]', citiesJson: "[]", sourcesJson: "[]", minIntentScore: 50,
    }).returning().get().id;
  });

  it("treats shared placeholder names as unblockable and compares whole handles", () => {
    for (const h of ["public-web", "u/unknown", "youtube-user", "daraz-buyer", "linkedin", "upwork-client", "fb-group-post", ""]) {
      expect(isBlockableAuthor(h), h).toBe(false);
    }
    expect(isBlockableAuthor("u/ali_khan")).toBe(true);
    expect(sameAuthor("@Ali", "ali")).toBe(true);
    expect(sameAuthor("ali123", "ali")).toBe(false);
  });

  it("blocks the author, dismisses their new leads and leaves others alone", async () => {
    const a = lead(wl, "u/ali");
    const b = lead(wl, "u/ali");
    const c = lead(wl, "u/ali123");
    const json = await block(a.id);
    expect(json.blocked).toBe(true);
    expect(json.dismissed.map((d: { id: number }) => d.id).sort()).toEqual([a.id, b.id]);
    const status = (id: number) => db.select().from(leads).all().find((l) => l.id === id)!.status;
    expect([status(a.id), status(b.id), status(c.id)]).toEqual(["dismissed", "dismissed", "new"]);
    expect(db.select().from(suppressionRules).all()).toHaveLength(1);
  });

  it("only dismisses when the author is a placeholder", async () => {
    const a = lead(wl, "public-web");
    const b = lead(wl, "public-web");
    const json = await block(a.id);
    expect(json).toMatchObject({ blocked: false, ruleId: null });
    expect(json.dismissed).toEqual([{ id: a.id, status: "new" }]);
    expect(db.select().from(leads).all().find((l) => l.id === b.id)!.status).toBe("new");
    expect(db.select().from(suppressionRules).all()).toHaveLength(0);
  });

  it("stops new posts from a blocked author but not from a similar name", async () => {
    await block(lead(wl, "u/ali").id);
    expect((await runSignalScore(db, { watchlistId: wl, rawSignalId: signal("u/ali", "Looking for a laptop, price?").id })).leadId).toBeNull();
    expect((await runSignalScore(db, { watchlistId: wl, rawSignalId: signal("u/ali123", "Looking for a dell laptop in Karachi, price?").id })).leadId).not.toBeNull();
  });
});
