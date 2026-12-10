import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { campaigns, outboxMessages, prospects } from "@/db/schema";
import { readTargetWebsite } from "@/lib/sellbird/website-reader";
import { verifyEmail } from "@/lib/sellbird/email-verifier";
import { personalizeOutreach } from "@/ai/sellbird-skills";

export async function GET() {
  const db = getDb();
  const rows = db
    .select()
    .from(campaigns)
    .orderBy(desc(campaigns.createdAt))
    .all();
  return NextResponse.json({ campaigns: rows });
}

export async function POST(req: Request) {
  const body = await req.json();
  const action = body?.action as string | undefined;

  const db = getDb();

  if (action === "add_prospect") {
    const campaignId = Number(body.campaignId);
    const companyName = String(body.companyName ?? "").trim();
    const websiteUrl = String(body.websiteUrl ?? "").trim();
    const decisionMakerName = String(body.decisionMakerName ?? "").trim();
    const decisionMakerRole = String(body.decisionMakerRole ?? "").trim();
    let email = String(body.email ?? "").trim();

    if (!Number.isInteger(campaignId) || !companyName) {
      return NextResponse.json(
        { error: "campaignId and companyName are required" },
        { status: 400 }
      );
    }

    const campaign = db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, campaignId))
      .get();
    if (!campaign) {
      return NextResponse.json({ error: "Campaign not found" }, { status: 404 });
    }

    const site = websiteUrl
      ? await readTargetWebsite(websiteUrl)
      : { websiteUrl: "", summary: "", emails: [], pagesRead: 0 };

    if (!email && site.emails.length > 0) {
      email = site.emails[0];
    }

    const verification = email
      ? await verifyEmail(email)
      : { email: "", status: "unverified" as const, reason: "No email provided" };

    const draft = await personalizeOutreach({
      companyName,
      websiteSummary: site.summary,
      decisionMakerName,
      decisionMakerRole,
      offerSummary: campaign.offerSummary,
    });

    const prospect = db
      .insert(prospects)
      .values({
        campaignId,
        companyName,
        websiteUrl: site.websiteUrl || websiteUrl,
        websiteSummary: site.summary,
        decisionMakerName,
        decisionMakerRole,
        email: verification.email,
        emailStatus: verification.status,
        pickedReason: draft.pickedReason,
        source: websiteUrl ? "website_reader" : "manual",
      })
      .returning()
      .get();

    const outbox = db
      .insert(outboxMessages)
      .values({
        campaignId,
        prospectId: prospect.id,
        subject: draft.subject,
        body: draft.body,
        status: "pending_approval",
      })
      .returning()
      .get();

    return NextResponse.json(
      { prospect, outbox, pagesRead: site.pagesRead, aiProvider: draft.provider },
      { status: 201 }
    );
  }

  const name = String(body.name ?? "").trim();
  const offerSummary = String(body.offerSummary ?? "").trim();
  const targetAudience = String(body.targetAudience ?? "").trim();
  const dailyLimit = Math.max(1, Math.min(200, Number(body.dailyLimit ?? 20)));

  if (!name || !offerSummary) {
    return NextResponse.json(
      { error: "name and offerSummary are required" },
      { status: 400 }
    );
  }

  const created = db
    .insert(campaigns)
    .values({
      name,
      offerSummary,
      targetAudience,
      dailyLimit,
      status: "active",
    })
    .returning()
    .get();

  return NextResponse.json({ campaign: created }, { status: 201 });
}
