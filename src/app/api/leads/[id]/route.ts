import { NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { quoteLeads } from "@/lib/catalog";
import { leads, rawSignals, watchlists } from "@/db/schema";

const ALLOWED_STATUSES = new Set(["new", "contacted", "won", "lost", "dismissed"]);

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  const db = getDb();
  const lead = db
    .select({
      id: leads.id,
      watchlistId: leads.watchlistId,
      watchlistName: watchlists.name,
      rawSignalId: leads.rawSignalId,
      intentScore: leads.intentScore,
      extractedProduct: leads.extractedProduct,
      extractedCategory: leads.extractedCategory,
      extractedCity: leads.extractedCity,
      budgetPkr: leads.budgetPkr,
      intentReason: leads.intentReason,
      suggestedReply: leads.suggestedReply,
      notes: leads.notes,
      followUpAt: leads.followUpAt,
      clusterKey: leads.clusterKey,
      duplicateCount: leads.duplicateCount,
      handoffCount: leads.handoffCount,
      lastHandoffAt: leads.lastHandoffAt,
      assignedTo: leads.assignedTo,
      assignedAt: leads.assignedAt,
      contactPhone: leads.contactPhone,
      contactEmail: leads.contactEmail,
      contactHandle: leads.contactHandle,
      status: leads.status,
      alertedAt: leads.alertedAt,
      createdAt: leads.createdAt,
      source: rawSignals.source,
      externalId: rawSignals.externalId,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      title: rawSignals.title,
      body: rawSignals.body,
      publishedAt: rawSignals.publishedAt,
      fetchedAt: rawSignals.fetchedAt,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .innerJoin(watchlists, eq(leads.watchlistId, watchlists.id))
    .where(eq(leads.id, leadId))
    .get();

  if (!lead) {
    return NextResponse.json({ error: "Lead not found" }, { status: 404 });
  }

  return NextResponse.json({ lead: quoteLeads([lead])[0] });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const updates: Partial<typeof leads.$inferInsert> = {};

    if (body.status !== undefined) {
      const status = typeof body.status === "string" ? body.status.trim() : "";
      if (!ALLOWED_STATUSES.has(status)) {
        return NextResponse.json(
          { error: "Invalid status. Must be new, contacted, won, lost, or dismissed." },
          { status: 400 }
        );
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

    if (body.contactPhone === null || typeof body.contactPhone === "string") {
      updates.contactPhone = body.contactPhone ? body.contactPhone.trim() : null;
    }

    if (typeof body.notes === "string") {
      updates.notes = body.notes;
    }

    if (body.followUpAt === null || typeof body.followUpAt === "string") {
      updates.followUpAt = body.followUpAt;
      updates.remindedAt = null;
    }

    if (body.assignedTo === null || typeof body.assignedTo === "string") {
      updates.assignedTo = body.assignedTo ? body.assignedTo.trim() : null;
      updates.assignedAt = body.assignedTo ? new Date().toISOString() : null;
    }

    if (body.contactPhone === null || typeof body.contactPhone === "string") {
      updates.contactPhone = body.contactPhone
        ? String(body.contactPhone).trim()
        : null;
    }
    if (body.contactEmail === null || typeof body.contactEmail === "string") {
      updates.contactEmail = body.contactEmail
        ? String(body.contactEmail).trim().toLowerCase()
        : null;
    }
    if (body.contactHandle === null || typeof body.contactHandle === "string") {
      updates.contactHandle = body.contactHandle
        ? String(body.contactHandle).trim()
        : null;
    }

    const db = getDb();

    if (body.recordHandoff === true) {
      const updated = db
        .update(leads)
        .set({
          ...updates,
          handoffCount: sql`${leads.handoffCount} + 1`,
          lastHandoffAt: new Date().toISOString(),
          ...(Number.isInteger(body.replyTemplateId)
            ? { replyTemplateId: body.replyTemplateId }
            : {}),
        })
        .where(eq(leads.id, leadId))
        .returning()
        .get();

      if (!updated) {
        return NextResponse.json({ error: "Lead not found" }, { status: 404 });
      }
      return NextResponse.json({ lead: updated });
    }

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        {
          error:
            "Provide status, notes, followUpAt, assignedTo, dealValuePkr, lostReason, contactPhone, contactEmail, contactHandle, or recordHandoff",
        },
        { status: 400 }
      );
    }

    const updated = db
      .update(leads)
      .set(updates)
      .where(eq(leads.id, leadId))
      .returning()
      .get();

    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ lead: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
