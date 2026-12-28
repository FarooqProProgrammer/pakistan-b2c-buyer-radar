import { describe, it, expect, beforeEach } from "vitest";
import { createDb, resetDbForTests, type AppDatabase } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { GET, POST, PATCH, DELETE } from "@/app/api/products/route";
import { GET as getLeads } from "@/app/api/leads/route";

const send = (method: string, body: unknown) =>
  new Request("http://localhost/api/products", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });

function seedLead(db: AppDatabase) {
  const wl = db.insert(watchlists).values({
    name: "Audio", keywordsJson: "[]", citiesJson: "[]", sourcesJson: "[]",
  }).returning().get();
  const sig = db.insert(rawSignals).values({
    source: "reddit", externalId: "1", url: "https://x.test/1", authorHandle: "u/ali",
    title: "Need earbuds", body: "", publishedAt: new Date().toISOString(),
  }).returning().get();
  return db.insert(leads).values({
    watchlistId: wl.id, rawSignalId: sig.id, intentScore: 90, extractedProduct: "earbuds",
    suggestedReply: "scorer draft",
  }).returning().get();
}

const firstLead = async () =>
  (await (await getLeads(new Request("http://localhost/api/leads"))).json()).leads[0];

describe("products API", () => {
  let db: AppDatabase;
  beforeEach(() => {
    db = createDb(":memory:").db;
    resetDbForTests(db);
  });

  it("rejects a missing name or a bad price", async () => {
    for (const body of [
      { sellPricePkr: 100 },
      { name: "A" },
      { name: "A", sellPricePkr: -1 },
      { name: "A", sellPricePkr: "abc" },
      { name: "A", sellPricePkr: "" },
    ]) {
      expect((await POST(send("POST", body))).status).toBe(400);
    }
  });

  it("adds, edits and removes a product and leads follow", async () => {
    seedLead(db);
    const res = await POST(send("POST", { name: "Earbuds", sellPricePkr: 1800, keywords: "earbuds, tws" }));
    expect(res.status).toBe(201);
    const { product } = await res.json();
    expect(product.keywords).toEqual(["earbuds", "tws"]);
    expect((await firstLead()).productReply).toContain("PKR 1,800");

    await PATCH(send("PATCH", { id: product.id, sellPricePkr: 2000, inStock: false }));
    const edited = await firstLead();
    expect(edited.match).toMatchObject({ sellPricePkr: 2000, inStock: false });

    expect((await (await GET()).json()).products).toHaveLength(1);
    await DELETE(new Request(`http://localhost/api/products?id=${product.id}`, { method: "DELETE" }));
    const after = await firstLead();
    expect(after.productReply).toBeNull();
    expect(after.suggestedReply).toBe("scorer draft");
  });
});
