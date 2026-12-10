/** Approve and send one outreach draft, used by the API route and the agent. */
import { and, eq, gte } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { campaigns, outboxMessages, prospects } from "@/db/schema";
import { sendOutreachEmail } from "@/lib/sellbird/mailer";

export type ApproveOutboxResult =
  | { item: typeof outboxMessages.$inferSelect; mode: string }
  | { error: string; status: 404 | 409 | 429 };

export async function approveOutboxDraft(
  db: AppDatabase,
  id: number,
  edits: { subject?: unknown; body?: unknown } = {}
): Promise<ApproveOutboxResult> {
  const existing = db.select().from(outboxMessages).where(eq(outboxMessages.id, id)).get();
  if (!existing) return { error: "Draft not found", status: 404 };
  if (existing.status === "sent") return { error: "This email was already sent", status: 409 };

  const campaign = db.select().from(campaigns).where(eq(campaigns.id, existing.campaignId)).get();
  const prospect = db.select().from(prospects).where(eq(prospects.id, existing.prospectId)).get();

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
    return { error: `Daily send limit (${campaign.dailyLimit}) reached for this campaign`, status: 429 };
  }

  const subject = String(edits.subject ?? existing.subject).trim();
  const body = String(edits.body ?? existing.body).trim();
  const save = (patch: Partial<typeof outboxMessages.$inferInsert>) =>
    db
      .update(outboxMessages)
      .set({ subject, body, ...patch })
      .where(eq(outboxMessages.id, id))
      .returning()
      .get();

  if (!prospect?.email) return { item: save({ status: "approved" }), mode: "dry_run" };

  const sent = await sendOutreachEmail({ to: prospect.email, subject, body });
  const item = save({
    status: sent.sent ? "sent" : sent.mode === "dry_run" ? "approved" : "failed",
    sentAt: sent.sent ? new Date().toISOString() : null,
    errorMessage: sent.error ?? null,
  });
  return { item, mode: sent.mode };
}
