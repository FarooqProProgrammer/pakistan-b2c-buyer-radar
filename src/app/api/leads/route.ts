import { NextResponse } from "next/server";
import { and, desc, eq, gte, type SQL } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status")?.trim();
  const city = searchParams.get("city")?.trim();
  const source = searchParams.get("source")?.trim();
  const minScoreRaw = searchParams.get("minScore");
  const watchlistIdRaw = searchParams.get("watchlistId");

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
      status: leads.status,
      alertedAt: leads.alertedAt,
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

  const rows =
    conditions.length > 0
      ? query
          .where(and(...conditions))
          .orderBy(desc(leads.intentScore), desc(leads.createdAt))
          .all()
      : query.orderBy(desc(leads.intentScore), desc(leads.createdAt)).all();

  return NextResponse.json({ leads: rows });
}
