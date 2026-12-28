import { NextResponse } from "next/server";
import { and, desc, eq, gte, isNotNull, lte, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { quoteLeads } from "@/lib/catalog";
import { ageMinutes, freshnessTier, hotScore } from "@/lib/freshness";
import { leads, rawSignals, watchlists } from "@/db/schema";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status")?.trim();
  const city = searchParams.get("city")?.trim();
  const source = searchParams.get("source")?.trim();
  const minScoreRaw = searchParams.get("minScore");
  const watchlistIdRaw = searchParams.get("watchlistId");
  const assignedTo = searchParams.get("assignedTo")?.trim();
  const dateFrom = searchParams.get("dateFrom")?.trim();
  const dateTo = searchParams.get("dateTo")?.trim();
  const minBudgetRaw = searchParams.get("minBudget")?.trim();
  const maxBudgetRaw = searchParams.get("maxBudget")?.trim();
  const hasBudget = searchParams.get("hasBudget") === "true";
  const sortBy = searchParams.get("sortBy")?.trim() || "hot";
  const followUpDue = searchParams.get("followUpDue") === "true";
  const maxAgeHoursRaw = Number(searchParams.get("maxAgeHours"));

  const conditions: SQL[] = [];
  if (status && status !== "all") {
    conditions.push(eq(leads.status, status));
  }
  if (city && city !== "all") {
    conditions.push(eq(leads.extractedCity, city));
  }
  if (source && source !== "all") {
    conditions.push(eq(rawSignals.source, source));
  }
  if (minScoreRaw) {
    const minScore = Number(minScoreRaw);
    if (!Number.isNaN(minScore)) {
      conditions.push(gte(leads.intentScore, minScore));
    }
  }
  if (watchlistIdRaw && watchlistIdRaw !== "all") {
    const watchlistId = Number(watchlistIdRaw);
    if (Number.isInteger(watchlistId)) {
      conditions.push(eq(leads.watchlistId, watchlistId));
    }
  }
  if (assignedTo && assignedTo !== "all") {
    conditions.push(eq(leads.assignedTo, assignedTo));
  }
  if (dateFrom) {
    conditions.push(gte(leads.createdAt, `${dateFrom}T00:00:00.000Z`));
  }
  if (dateTo) {
    conditions.push(lte(leads.createdAt, `${dateTo}T23:59:59.999Z`));
  }
  if (hasBudget) {
    conditions.push(isNotNull(leads.budgetPkr));
  }
  if (minBudgetRaw) {
    const minBudget = Number(minBudgetRaw);
    if (!Number.isNaN(minBudget) && minBudget > 0) {
      conditions.push(gte(leads.budgetPkr, minBudget));
    }
  }
  if (maxBudgetRaw) {
    const maxBudget = Number(maxBudgetRaw);
    if (!Number.isNaN(maxBudget) && maxBudget > 0) {
      conditions.push(lte(leads.budgetPkr, maxBudget));
    }
  }

  const db = getDb();
  const query = db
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
      contactedAt: leads.contactedAt,
      closedAt: leads.closedAt,
      dealValuePkr: leads.dealValuePkr,
      lostReason: leads.lostReason,
      replyTemplateId: leads.replyTemplateId,
      createdAt: leads.createdAt,
      source: rawSignals.source,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      title: rawSignals.title,
      body: rawSignals.body,
      publishedAt: rawSignals.publishedAt,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .innerJoin(watchlists, eq(leads.watchlistId, watchlists.id));

  const orderClauses =
    sortBy === "newest"
      ? [desc(leads.createdAt), desc(leads.intentScore)]
      : sortBy === "budget_desc"
        ? [desc(leads.budgetPkr), desc(leads.intentScore)]
        : [desc(leads.intentScore), desc(leads.createdAt)];

  const rows =
    conditions.length > 0
      ? query
          .where(and(...conditions))
          .orderBy(...orderClauses)
          .all()
      : query.orderBy(...orderClauses).all();

  const now = Date.now();
  let enriched = rows.map((r) => {
    const age = ageMinutes(r.publishedAt, now);
    return {
      ...r,
      ageMinutes: Number.isFinite(age) ? age : null,
      freshness: freshnessTier(age),
      hotScore: hotScore(r.intentScore, r.publishedAt, now),
    };
  });

  if (followUpDue) {
    enriched = enriched.filter(
      (l) =>
        l.status === "contacted" &&
        l.followUpAt &&
        new Date(l.followUpAt).getTime() <= now
    );
  }
  if (Number.isFinite(maxAgeHoursRaw) && maxAgeHoursRaw > 0) {
    enriched = enriched.filter(
      (l) => l.ageMinutes !== null && l.ageMinutes <= maxAgeHoursRaw * 60
    );
  }
  if (sortBy === "hot") {
    enriched.sort(
      (a, b) => b.hotScore - a.hotScore || b.intentScore - a.intentScore
    );
  }

  return NextResponse.json({ leads: quoteLeads(enriched) });
}
