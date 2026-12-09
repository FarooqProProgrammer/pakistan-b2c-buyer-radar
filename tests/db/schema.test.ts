import { describe, it, expect } from "vitest";
import { createDb } from "@/db";
import { watchlists, rawSignals } from "@/db/schema";

describe("database schema", () => {
  it("creates tables and enforces unique (source, externalId) on raw_signals", () => {
    const { db, sqlite } = createDb(":memory:");
    const wl = db
      .insert(watchlists)
      .values({
        name: "Laptops PK",
        keywordsJson: JSON.stringify(["laptop", "macbook"]),
        citiesJson: JSON.stringify(["Lahore"]),
        sourcesJson: JSON.stringify(["reddit"]),
        minIntentScore: 65,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    expect(wl.id).toBeGreaterThan(0);

    db.insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_abc123",
        url: "https://reddit.com/r/pakistan/comments/abc123",
        authorHandle: "u/buyer1",
        title: "Need laptop under 80k in Lahore",
        body: "Looking for ThinkPad or Dell",
        publishedAt: new Date().toISOString(),
      })
      .run();

    const dup = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_abc123",
        url: "https://reddit.com/r/pakistan/comments/abc123",
        authorHandle: "u/buyer1",
        title: "Need laptop under 80k in Lahore",
        body: "Looking for ThinkPad or Dell",
        publishedAt: new Date().toISOString(),
      })
      .onConflictDoNothing()
      .returning()
      .all();

    expect(dup).toHaveLength(0);
    sqlite.close();
  });
});
