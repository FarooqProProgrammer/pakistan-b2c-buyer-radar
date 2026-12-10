/** One place that changes a lead, used by the API route and the agent. */
import { eq, sql } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { leads } from "@/db/schema";

const ALLOWED_STATUSES = new Set(["new", "contacted", "won", "lost", "dismissed"]);

export type LeadUpdateResult =
  | { lead: typeof leads.$inferSelect }
  | { error: string; status: 400 | 404 };

export function updateLead(
  db: AppDatabase,
  leadId: number,
  body: Record<string, unknown>
): LeadUpdateResult {
  const updates: Partial<typeof leads.$inferInsert> = {};
  const text = (value: unknown) => (value ? String(value).trim() : null);

  if (body.status !== undefined) {
    const status = typeof body.status === "string" ? body.status.trim() : "";
    if (!ALLOWED_STATUSES.has(status)) {
      return { error: "Invalid status. Must be new, contacted, won, lost, or dismissed.", status: 400 };
    }
    updates.status = status;
    updates.remindedAt = null;
    const nowIso = new Date().toISOString();
    if (status === "contacted") updates.contactedAt = nowIso;
    if (status === "won" || status === "lost") updates.closedAt = nowIso;
    if (status === "new" || status === "contacted") updates.closedAt = null;
  }

  if (body.dealValuePkr === null || Number.isFinite(Number(body.dealValuePkr))) {
    updates.dealValuePkr =
      body.dealValuePkr === null || body.dealValuePkr === ""
        ? null
        : Math.max(0, Math.round(Number(body.dealValuePkr)));
  }
  if (typeof body.lostReason === "string") {
    updates.lostReason = body.lostReason.trim().slice(0, 200) || null;
  }
  if (typeof body.notes === "string") updates.notes = body.notes;
  if (body.followUpAt === null || typeof body.followUpAt === "string") {
    updates.followUpAt = body.followUpAt;
    updates.remindedAt = null;
  }
  if (body.assignedTo === null || typeof body.assignedTo === "string") {
    updates.assignedTo = text(body.assignedTo);
    updates.assignedAt = body.assignedTo ? new Date().toISOString() : null;
  }
  if (body.contactPhone === null || typeof body.contactPhone === "string") {
    updates.contactPhone = text(body.contactPhone);
  }
  if (body.contactEmail === null || typeof body.contactEmail === "string") {
    updates.contactEmail = text(body.contactEmail)?.toLowerCase() ?? null;
  }
  if (body.contactHandle === null || typeof body.contactHandle === "string") {
    updates.contactHandle = text(body.contactHandle);
  }

  const handoff = body.recordHandoff === true;
  if (!handoff && Object.keys(updates).length === 0) {
    return {
      error:
        "Provide status, notes, followUpAt, assignedTo, dealValuePkr, lostReason, contactPhone, contactEmail, contactHandle, or recordHandoff",
      status: 400,
    };
  }

  const lead = db
    .update(leads)
    .set(
      handoff
        ? {
            ...updates,
            handoffCount: sql`${leads.handoffCount} + 1`,
            lastHandoffAt: new Date().toISOString(),
            ...(Number.isInteger(body.replyTemplateId)
              ? { replyTemplateId: body.replyTemplateId as number }
              : {}),
          }
        : updates
    )
    .where(eq(leads.id, leadId))
    .returning()
    .get();

  return lead ? { lead } : { error: "Lead not found", status: 404 };
}
