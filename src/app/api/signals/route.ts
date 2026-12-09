import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals } from "@/db/schema";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const source = searchParams.get("source")?.trim();

  const db = getDb();
  const baseQuery = db
    .select({
      id: rawSignals.id,
      source: rawSignals.source,
      externalId: rawSignals.externalId,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
      title: rawSignals.title,
      body: rawSignals.body,
      publishedAt: rawSignals.publishedAt,
      fetchedAt: rawSignals.fetchedAt,
      leadId: leads.id,
      intentScore: leads.intentScore,
      leadStatus: leads.status,
    })
    .from(rawSignals)
    .leftJoin(leads, eq(rawSignals.id, leads.rawSignalId));

  const rows =
    source && source !== "all"
      ? baseQuery
          .where(eq(rawSignals.source, source))
          .orderBy(desc(rawSignals.fetchedAt))
          .limit(100)
          .all()
      : baseQuery.orderBy(desc(rawSignals.fetchedAt)).limit(100).all();

  return NextResponse.json({ signals: rows });
}
