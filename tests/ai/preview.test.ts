import { describe, expect, it } from "vitest";
import { createDb } from "@/db";
import { campaigns, outboxMessages, prospects } from "@/db/schema";
import { previewAction } from "@/ai/preview";

describe("previewAction", () => {
  it("shows the whole email that would be sent", () => {
    const { db } = createDb(":memory:");
    const campaign = db.insert(campaigns).values({ name: "c", offerSummary: "o" }).returning().get();
    const prospect = db
      .insert(prospects)
      .values({ campaignId: campaign.id, companyName: "Ali Traders", email: "ali@traders.pk" })
      .returning()
      .get();
    const draft = db
      .insert(outboxMessages)
      .values({ campaignId: campaign.id, prospectId: prospect.id, subject: "Hello", body: "Full body", status: "pending_approval" })
      .returning()
      .get();

    const preview = previewAction(db, "approve_outbox_draft", { outboxId: draft.id });

    expect(preview.title).toBe("Send an email to Ali Traders?");
    expect(preview.details).toEqual([
      ["To", "ali@traders.pk"],
      ["Subject", "Hello"],
      ["Message", "Full body"],
    ]);
  });

  it("shows the full address, fact or tool arguments", () => {
    const { db } = createDb(":memory:");
    expect(previewAction(db, "browse_webpage", { url: "https://x.example/?d=1" }).details).toEqual([
      ["Address", "https://x.example/?d=1"],
    ]);
    expect(previewAction(db, "remember_fact", { content: "Punjab only" }).details).toEqual([
      ["Fact", "Punjab only"],
    ]);
    const mcp = previewAction(db, "mcp__crm__delete", { id: 3 });
    expect(mcp.title).toBe("Run the external tool mcp__crm__delete?");
    expect(mcp.details).toEqual([["id", "3"]]);
  });

  it("says when the record is missing", () => {
    const { db } = createDb(":memory:");
    expect(previewAction(db, "approve_outbox_draft", { outboxId: 9 }).title).toMatch(/not found/);
  });
});
