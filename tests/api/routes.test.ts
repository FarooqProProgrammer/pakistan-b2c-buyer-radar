import { describe, it, expect, beforeEach } from "vitest";
import { createDb, resetDbForTests } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { GET as getWatchlists, POST as postWatchlist } from "@/app/api/watchlists/route";
import { GET as getLeads } from "@/app/api/leads/route";
import { PATCH as patchLead } from "@/app/api/leads/[id]/route";

describe("API routes", () => {
  beforeEach(() => {
    const { db } = createDb(":memory:");
    resetDbForTests(db);
  });

  it("POST and GET /api/watchlists creates and lists watchlists", async () => {
    const postReq = new Request("http://localhost/api/watchlists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Laptops PK",
        keywords: ["laptop", "thinkpad"],
        cities: ["Lahore", "Karachi"],
        sources: ["reddit", "public_web"],
        minIntentScore: 65,
      }),
    });

    const postRes = await postWatchlist(postReq);
    expect(postRes.status).toBe(201);

    const getRes = await getWatchlists();
    const json = await getRes.json();
    expect(json.watchlists).toHaveLength(1);
    expect(json.watchlists[0].name).toBe("Laptops PK");
  });

  it("GET /api/leads filters by status and city, and PATCH /api/leads/[id] updates status", async () => {
    const { db } = createDb(":memory:");
    resetDbForTests(db);

    const wl = db
      .insert(watchlists)
      .values({
        name: "Tech PK",
        keywordsJson: JSON.stringify(["laptop"]),
        citiesJson: JSON.stringify([]),
        sourcesJson: JSON.stringify(["reddit"]),
        minIntentScore: 60,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    const sig1 = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_1",
        url: "https://reddit.com/1",
        authorHandle: "u/1",
        title: "Need laptop Lahore",
        body: "Looking for Dell",
        publishedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    const sig2 = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_2",
        url: "https://reddit.com/2",
        authorHandle: "u/2",
        title: "Need laptop Karachi",
        body: "Looking for HP",
        publishedAt: new Date().toISOString(),
      })
      .returning()
      .get();

    const lead1 = db
      .insert(leads)
      .values({
        watchlistId: wl.id,
        rawSignalId: sig1.id,
        intentScore: 85,
        extractedProduct: "laptop",
        extractedCity: "Lahore",
        intentReason: "Buyer",
        suggestedReply: "Hi",
        status: "new",
      })
      .returning()
      .get();

    db.insert(leads)
      .values({
        watchlistId: wl.id,
        rawSignalId: sig2.id,
        intentScore: 80,
        extractedProduct: "laptop",
        extractedCity: "Karachi",
        intentReason: "Buyer",
        suggestedReply: "Hi",
        status: "new",
      })
      .run();

    const filteredRes = await getLeads(
      new Request("http://localhost/api/leads?status=new&city=Lahore")
    );
    const filteredJson = await filteredRes.json();
    expect(filteredJson.leads).toHaveLength(1);
    expect(filteredJson.leads[0].extractedCity).toBe("Lahore");

    const patchRes = await patchLead(
      new Request(`http://localhost/api/leads/${lead1.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: "contacted",
          notes: "Quoted PKR 78,000 via DM",
          assignedTo: "Ali",
          recordHandoff: true,
        }),
      }),
      { params: Promise.resolve({ id: String(lead1.id) }) }
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.lead.status).toBe("contacted");
    expect(patchJson.lead.notes).toBe("Quoted PKR 78,000 via DM");
    expect(patchJson.lead.assignedTo).toBe("Ali");
    expect(patchJson.lead.handoffCount).toBe(1);

    const badPatch = await patchLead(
      new Request(`http://localhost/api/leads/${lead1.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "invalid_status" }),
      }),
      { params: Promise.resolve({ id: String(lead1.id) }) }
    );
    expect(badPatch.status).toBe(400);
  });
});

describe("win/loss tracking and hot ranking", () => {
  it("records deal value and lost reason, and ranks fresh leads first", async () => {
    const { db } = createDb(":memory:");
    resetDbForTests(db);
    const wl = db
      .insert(watchlists)
      .values({ name: "W", keywordsJson: "[]", sourcesJson: "[]" })
      .returning()
      .get();
    const mk = (id: string, published: string) =>
      db
        .insert(rawSignals)
        .values({ source: "reddit", externalId: id, url: `https://x/${id}`, publishedAt: published })
        .returning()
        .get();
    const stale = mk("s", new Date(Date.now() - 20 * 86_400_000).toISOString());
    const fresh = mk("f", new Date(Date.now() - 5 * 60_000).toISOString());
    const staleLead = db.insert(leads).values({ watchlistId: wl.id, rawSignalId: stale.id, intentScore: 95 }).returning().get();
    const freshLead = db.insert(leads).values({ watchlistId: wl.id, rawSignalId: fresh.id, intentScore: 70 }).returning().get();

    const list = await (await getLeads(new Request("http://localhost/api/leads"))).json();
    expect(list.leads[0].id).toBe(freshLead.id);
    expect(list.leads[0].freshness).toBe("hot");

    const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
    const won = await patchLead(
      new Request("http://x", { method: "PATCH", body: JSON.stringify({ status: "won", dealValuePkr: 14500 }) }),
      ctx(freshLead.id)
    );
    expect((await won.json()).lead).toMatchObject({ status: "won", dealValuePkr: 14500 });

    const lost = await patchLead(
      new Request("http://x", { method: "PATCH", body: JSON.stringify({ status: "lost", lostReason: "Price too high" }) }),
      ctx(staleLead.id)
    );
    const lostLead = (await lost.json()).lead;
    expect(lostLead.status).toBe("lost");
    expect(lostLead.lostReason).toBe("Price too high");
    expect(lostLead.closedAt).toBeTruthy();
  });
});
