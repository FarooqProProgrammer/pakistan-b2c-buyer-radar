import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals } from "@/db/schema";
import { ageMinutes } from "@/lib/freshness";

/** Counts behind the Lead Feed quick-view chips and KPI strip. */
export async function GET() {
  const rows = getDb()
    .select({
      status: leads.status,
      score: leads.intentScore,
      createdAt: leads.createdAt,
      followUpAt: leads.followUpAt,
      publishedAt: rawSignals.publishedAt,
      dealValuePkr: leads.dealValuePkr,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .all();

  const now = Date.now();
  const twoHours = 2 * 60 * 60 * 1000;
  const count = (fn: (r: (typeof rows)[number]) => boolean) =>
    rows.filter(fn).length;

  const won = count((r) => r.status === "won");
  const lost = count((r) => r.status === "lost");

  return NextResponse.json({
    all: rows.length,
    hot: count(
      (r) => r.status === "new" && ageMinutes(r.publishedAt, now) <= 24 * 60
    ),
    fresh: count(
      (r) => r.status === "new" && ageMinutes(r.publishedAt, now) <= 60
    ),
    new: count((r) => r.status === "new"),
    slaOverdue: count(
      (r) => r.status === "new" && now - new Date(r.createdAt).getTime() > twoHours
    ),
    followUpsDue: count(
      (r) =>
        r.status === "contacted" &&
        !!r.followUpAt &&
        new Date(r.followUpAt).getTime() <= now
    ),
    contacted: count((r) => r.status === "contacted"),
    won,
    lost,
    highIntent: count((r) => r.score >= 80 && r.status === "new"),
    winRatePct: won + lost > 0 ? Math.round((won / (won + lost)) * 100) : 0,
    revenuePkr: rows.reduce(
      (a, r) => a + (r.status === "won" ? (r.dealValuePkr ?? 0) : 0),
      0
    ),
  });
}
