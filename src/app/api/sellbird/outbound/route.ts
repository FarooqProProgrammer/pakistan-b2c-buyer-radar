import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, outboxMessages, prospects } from "@/db/schema";
import { approveOutboxDraft } from "@/lib/sellbird/outbox";

export async function GET() {
  const db = getDb();
  const rows = db
    .select({
      id: outboxMessages.id,
      campaignId: outboxMessages.campaignId,
      campaignName: campaigns.name,
      prospectId: outboxMessages.prospectId,
      companyName: prospects.companyName,
      websiteUrl: prospects.websiteUrl,
      decisionMakerName: prospects.decisionMakerName,
      decisionMakerRole: prospects.decisionMakerRole,
      email: prospects.email,
      emailStatus: prospects.emailStatus,
      pickedReason: prospects.pickedReason,
      subject: outboxMessages.subject,
      body: outboxMessages.body,
      status: outboxMessages.status,
      sentAt: outboxMessages.sentAt,
      errorMessage: outboxMessages.errorMessage,
      createdAt: outboxMessages.createdAt,
    })
    .from(outboxMessages)
    .innerJoin(prospects, eq(outboxMessages.prospectId, prospects.id))
    .innerJoin(campaigns, eq(outboxMessages.campaignId, campaigns.id))
    .orderBy(desc(outboxMessages.createdAt))
    .all();

  return NextResponse.json({ items: rows });
}

export async function POST(req: Request) {
  const payload = await req.json();
  const id = Number(payload?.id);
  const action = String(payload?.action ?? "");

  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid outbox id" }, { status: 400 });
  }

  const db = getDb();
  const existing = db
    .select()
    .from(outboxMessages)
    .where(eq(outboxMessages.id, id))
    .get();

  if (!existing) {
    return NextResponse.json({ error: "Draft not found" }, { status: 404 });
  }

  if (action === "skip") {
    const updated = db
      .update(outboxMessages)
      .set({ status: "skipped" })
      .where(eq(outboxMessages.id, id))
      .returning()
      .get();
    return NextResponse.json({ item: updated });
  }

  if (action === "edit") {
    const subject = String(payload?.subject ?? existing.subject).trim();
    const body = String(payload?.body ?? existing.body).trim();
    const updated = db
      .update(outboxMessages)
      .set({ subject, body })
      .where(eq(outboxMessages.id, id))
      .returning()
      .get();
    return NextResponse.json({ item: updated });
  }

  if (action === "approve") {
    const result = await approveOutboxDraft(db, id, {
      subject: payload?.subject,
      body: payload?.body,
    });
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
