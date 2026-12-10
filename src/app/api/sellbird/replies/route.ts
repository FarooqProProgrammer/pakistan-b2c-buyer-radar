import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import {
  campaigns,
  outboxMessages,
  outreachReplies,
  prospects,
} from "@/db/schema";
import { classifyReply } from "@/ai/sellbird-skills";

export async function GET() {
  const db = getDb();
  const rows = db
    .select({
      id: outreachReplies.id,
      prospectId: outreachReplies.prospectId,
      companyName: prospects.companyName,
      fromEmail: outreachReplies.fromEmail,
      body: outreachReplies.body,
      classification: outreachReplies.classification,
      suggestedFollowup: outreachReplies.suggestedFollowup,
      receivedAt: outreachReplies.receivedAt,
    })
    .from(outreachReplies)
    .innerJoin(prospects, eq(outreachReplies.prospectId, prospects.id))
    .orderBy(desc(outreachReplies.receivedAt))
    .all();

  return NextResponse.json({ replies: rows });
}

export async function POST(req: Request) {
  const payload = await req.json();
  const prospectId = Number(payload?.prospectId);
  const body = String(payload?.body ?? "").trim();
  const fromEmail = String(payload?.fromEmail ?? "").trim();

  if (!Number.isInteger(prospectId) || !body) {
    return NextResponse.json(
      { error: "prospectId and body are required" },
      { status: 400 }
    );
  }

  const db = getDb();
  const prospect = db
    .select()
    .from(prospects)
    .where(eq(prospects.id, prospectId))
    .get();
  if (!prospect) {
    return NextResponse.json({ error: "Prospect not found" }, { status: 404 });
  }

  const campaign = db
    .select()
    .from(campaigns)
    .where(eq(campaigns.id, prospect.campaignId))
    .get();

  const lastOutbox = db
    .select({ id: outboxMessages.id })
    .from(outboxMessages)
    .where(eq(outboxMessages.prospectId, prospectId))
    .orderBy(desc(outboxMessages.createdAt))
    .get();

  const classified = await classifyReply({
    replyBody: body,
    companyName: prospect.companyName,
    offerSummary: campaign?.offerSummary ?? "",
  });

  const saved = db
    .insert(outreachReplies)
    .values({
      outboxMessageId: lastOutbox?.id ?? null,
      prospectId,
      fromEmail: fromEmail || prospect.email || "unknown@prospect",
      body,
      classification: classified.classification,
      suggestedFollowup: classified.suggestedFollowup,
    })
    .returning()
    .get();

  return NextResponse.json({ reply: saved }, { status: 201 });
}
