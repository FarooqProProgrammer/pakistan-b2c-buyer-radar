import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals, replyTemplates } from "@/db/schema";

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
      createdAt: leads.createdAt,
      contactedAt: leads.contactedAt,
      dealValuePkr: leads.dealValuePkr,
      lostReason: leads.lostReason,
      handoffCount: leads.handoffCount,
      templateId: leads.replyTemplateId,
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

  const lostLeads = allLeads.filter((l) => l.status === "lost").length;
  const closed = wonLeads + lostLeads;
  const winRatePct = closed > 0 ? Math.round((wonLeads / closed) * 100) : 0;
  const revenuePkr = allLeads.reduce(
    (a, l) => a + (l.status === "won" ? (l.dealValuePkr ?? 0) : 0),
    0
  );
  const responseMins = allLeads
    .filter((l) => l.contactedAt)
    .map(
      (l) =>
        (new Date(l.contactedAt as string).getTime() -
          new Date(l.createdAt).getTime()) /
        60_000
    )
    .filter((m) => m >= 0);
  const avgResponseMinutes =
    responseMins.length > 0
      ? Math.round(responseMins.reduce((a, b) => a + b, 0) / responseMins.length)
      : null;
  const funnel = {
    found: totalLeads,
    contacted: allLeads.filter((l) =>
      ["contacted", "won", "lost"].includes(l.status)
    ).length,
    won: wonLeads,
    lost: lostLeads,
  };
  const lostReasonMap = new Map<string, number>();
  for (const l of allLeads) {
    if (l.status !== "lost") continue;
    const r = l.lostReason?.trim() || "No reason given";
    lostReasonMap.set(r, (lostReasonMap.get(r) ?? 0) + 1);
  }

  const templateRows = db.select().from(replyTemplates).all();
  const byTemplate = templateRows
    .map((t) => {
      const used = allLeads.filter((l) => l.templateId === t.id);
      const won = used.filter((l) => l.status === "won");
      const contacted = used.filter((l) =>
        ["contacted", "won", "lost"].includes(l.status)
      );
      return {
        templateId: t.id,
        name: t.name,
        language: t.language,
        sent: used.length,
        contacted: contacted.length,
        won: won.length,
        winRatePct: used.length > 0 ? Math.round((won.length / used.length) * 100) : 0,
        revenuePkr: won.reduce((a, l) => a + (l.dealValuePkr ?? 0), 0),
      };
    })
    .sort((a, b) => b.won - a.won || b.sent - a.sent);

  const byCityMap = new Map<
    string,
    { city: string; total: number; won: number; budgetPkr: number }
  >();
  const bySourceMap = new Map<
    string,
    {
      source: string;
      total: number;
      won: number;
      lost: number;
      scoreSum: number;
      revenuePkr: number;
    }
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
      lost: 0,
      scoreSum: 0,
      revenuePkr: 0,
    };
    s.total++;
    if (l.status === "won") {
      s.won++;
      s.revenuePkr += l.dealValuePkr ?? 0;
    }
    if (l.status === "lost") s.lost++;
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
      lostLeads,
      winRatePct,
      revenuePkr,
      avgResponseMinutes,
    },
    funnel,
    byTemplate,
    lostReasons: Array.from(lostReasonMap.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count),
    byCity: Array.from(byCityMap.values()).sort((a, b) => b.total - a.total),
    bySource: Array.from(bySourceMap.values())
      .map((s) => ({
        source: s.source,
        total: s.total,
        won: s.won,
        lost: s.lost,
        revenuePkr: s.revenuePkr,
        winRatePct:
          s.won + s.lost > 0 ? Math.round((s.won / (s.won + s.lost)) * 100) : 0,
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
