import { NextResponse } from "next/server";
import { and, desc, eq, gte } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, outboxMessages, prospects } from "@/db/schema";
import { sendOutreachEmail } from "@/lib/sellbird/mailer";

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
    const campaign = db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, existing.campaignId))
      .get();
    const prospect = db
      .select()
      .from(prospects)
      .where(eq(prospects.id, existing.prospectId))
      .get();

    const todayStart = `${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`;
    const sentToday = db
      .select({ id: outboxMessages.id })
      .from(outboxMessages)
      .where(
        and(
          eq(outboxMessages.campaignId, existing.campaignId),
          eq(outboxMessages.status, "sent"),
          gte(outboxMessages.sentAt, todayStart)
        )
      )
      .all().length;

    if (campaign && sentToday >= campaign.dailyLimit) {
      return NextResponse.json(
        { error: `Daily send limit (${campaign.dailyLimit}) reached for this campaign` },
        { status: 429 }
      );
    }

    const subject = String(payload?.subject ?? existing.subject).trim();
    const body = String(payload?.body ?? existing.body).trim();

    if (!prospect?.email) {
      const updated = db
        .update(outboxMessages)
        .set({ subject, body, status: "approved" })
        .where(eq(outboxMessages.id, id))
        .returning()
        .get();
      return NextResponse.json({ item: updated, mode: "dry_run" });
    }

    const sendRes = await sendOutreachEmail({
      to: prospect.email,
      subject,
      body,
    });

    const nextStatus = sendRes.sent
      ? "sent"
      : sendRes.mode === "dry_run"
        ? "approved"
        : "failed";

    const updated = db
      .update(outboxMessages)
      .set({
        subject,
        body,
        status: nextStatus,
        sentAt: sendRes.sent ? new Date().toISOString() : null,
        errorMessage: sendRes.error ?? null,
      })
      .where(eq(outboxMessages.id, id))
      .returning()
      .get();

    return NextResponse.json({ item: updated, mode: sendRes.mode });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
