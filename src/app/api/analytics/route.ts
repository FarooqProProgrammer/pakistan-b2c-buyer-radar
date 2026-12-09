import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals } from "@/db/schema";

export async function GET() {
  const db = getDb();
  const totalSignals = db.select({ id: rawSignals.id }).from(rawSignals).all().length;

  const allLeads = db
    .select({
      id: leads.id,
      status: leads.status,
      intentScore: leads.intentScore,
      budgetPkr: leads.budgetPkr,
      city: leads.extractedCity,
      product: leads.extractedProduct,
      source: rawSignals.source,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .all();

  const totalLeads = allLeads.length;
  const wonLeads = allLeads.filter((l) => l.status === "won").length;
  const contactedLeads = allLeads.filter((l) => l.status === "contacted").length;
  const totalBudgetPkr = allLeads.reduce((acc, l) => acc + (l.budgetPkr ?? 0), 0);
  const avgScore =
    totalLeads > 0
      ? Math.round(
          allLeads.reduce((acc, l) => acc + l.intentScore, 0) / totalLeads
        )
      : 0;

  const byCityMap = new Map<
    string,
    { city: string; total: number; won: number; budgetPkr: number }
  >();
  const bySourceMap = new Map<
    string,
    { source: string; total: number; won: number; scoreSum: number }
  >();
  const byProductMap = new Map<
    string,
    { product: string; count: number; avgScoreSum: number }
  >();

  for (const l of allLeads) {
    const city = l.city ?? "Unspecified";
    const c = byCityMap.get(city) ?? { city, total: 0, won: 0, budgetPkr: 0 };
    c.total++;
    if (l.status === "won") c.won++;
    c.budgetPkr += l.budgetPkr ?? 0;
    byCityMap.set(city, c);

    const s = bySourceMap.get(l.source) ?? {
      source: l.source,
      total: 0,
      won: 0,
      scoreSum: 0,
    };
    s.total++;
    if (l.status === "won") s.won++;
    s.scoreSum += l.intentScore;
    bySourceMap.set(l.source, s);

    if (l.product) {
      const key = l.product.toLowerCase();
      const p = byProductMap.get(key) ?? {
        product: l.product,
        count: 0,
        avgScoreSum: 0,
      };
      p.count++;
      p.avgScoreSum += l.intentScore;
      byProductMap.set(key, p);
    }
  }

  return NextResponse.json({
    summary: {
      totalSignals,
      totalLeads,
      wonLeads,
      contactedLeads,
      avgScore,
      totalBudgetPkr,
    },
    byCity: Array.from(byCityMap.values()).sort((a, b) => b.total - a.total),
    bySource: Array.from(bySourceMap.values())
      .map((s) => ({
        source: s.source,
        total: s.total,
        won: s.won,
        avgScore: s.total > 0 ? Math.round(s.scoreSum / s.total) : 0,
      }))
      .sort((a, b) => b.total - a.total),
    topProducts: Array.from(byProductMap.values())
      .map((p) => ({
        product: p.product,
        count: p.count,
        avgScore: Math.round(p.avgScoreSum / p.count),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10),
  });
}
