import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import {
  campaigns,
  outboxMessages,
  outreachReplies,
  prospects,
} from "@/db/schema";
import { detectSellbirdProvider } from "@/ai/sellbird-runner";

export async function GET() {
  const db = getDb();
  const allCampaigns = db.select().from(campaigns).all();
  const allProspects = db.select().from(prospects).all();
  const allOutbox = db
    .select()
    .from(outboxMessages)
    .orderBy(desc(outboxMessages.createdAt))
    .all();
  const allReplies = db
    .select()
    .from(outreachReplies)
    .orderBy(desc(outreachReplies.receivedAt))
    .all();

  const awaitingApproval = allOutbox.filter(
    (m) => m.status === "pending_approval"
  ).length;
  const emailsSent = allOutbox.filter(
    (m) => m.status === "sent" || m.status === "approved"
  ).length;
  const interestedReplies = allReplies.filter(
    (r) => r.classification === "interested"
  ).length;

  const provider = detectSellbirdProvider();
  const mailConfigured = Boolean(process.env.RESEND_API_KEY?.trim());

  const summarySentence =
    allProspects.length === 0
      ? "No outbound campaigns run yet — add a campaign and target website to generate your first personalized drafts."
      : `Found ${allProspects.length} prospects across ${allCampaigns.length} campaigns, drafted ${allOutbox.length} outreach messages, and ${awaitingApproval} ${awaitingApproval === 1 ? "is" : "are"} waiting for your approval.`;

  return NextResponse.json({
    summarySentence,
    metrics: {
      prospectsFound: allProspects.length,
      emailsSent,
      repliesReceived: allReplies.length,
      interestedReplies,
      awaitingApproval,
    },
    setup: {
      aiProvider: provider,
      mailMode: mailConfigured ? "resend" : "dry_run",
      campaignsCount: allCampaigns.length,
    },
    recentCampaigns: allCampaigns.slice(0, 5),
  });
}
