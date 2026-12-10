import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";
import { updateLead } from "@/lib/lead-update";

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

  return NextResponse.json({ lead });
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
    const result = updateLead(getDb(), leadId, body);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ lead: result.lead });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
