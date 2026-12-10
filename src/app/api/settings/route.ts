import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { alertConfigs, jobRuns, leads, rawSignals } from "@/db/schema";
import { listConnectorStatuses } from "@/connectors/registry";
import { getPaidSearchStatus } from "@/connectors/paid-search";

export async function GET() {
  const db = getDb();
  const connectors = listConnectorStatuses();
  const recentRuns = db
    .select()
    .from(jobRuns)
    .orderBy(desc(jobRuns.startedAt))
    .limit(20)
    .all();
  const alerts = db
    .select()
    .from(alertConfigs)
    .orderBy(desc(alertConfigs.createdAt))
    .all();

  const allLeads = db
    .select({
      status: leads.status,
      city: leads.extractedCity,
      source: rawSignals.source,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .all();

  const bySource = new Map<string, { total: number; won: number }>();
  const byCity = new Map<string, { total: number; won: number }>();

  for (const row of allLeads) {
    const src = bySource.get(row.source) ?? { total: 0, won: 0 };
    src.total++;
    if (row.status === "won") src.won++;
    bySource.set(row.source, src);

    const cityName = row.city ?? "Unspecified";
    const c = byCity.get(cityName) ?? { total: 0, won: 0 };
    c.total++;
    if (row.status === "won") c.won++;
    byCity.set(cityName, c);
  }

  return NextResponse.json({
    connectors,
    paidSearch: getPaidSearchStatus(),
    jobRuns: recentRuns,
    alertConfigs: alerts,
    inngestMode: process.env.INNGEST_EVENT_KEY?.trim()
      ? "inngest"
      : "inline_fallback",
    leadStats: {
      bySource: Array.from(bySource.entries()).map(([source, counts]) => ({
        source,
        ...counts,
      })),
      byCity: Array.from(byCity.entries()).map(([city, counts]) => ({
        city,
        ...counts,
      })),
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const channel = typeof body.channel === "string" ? body.channel.trim() : "";
    const target = typeof body.target === "string" ? body.target.trim() : "";
    const minScore =
      typeof body.minScore === "number"
        ? Math.min(100, Math.max(0, Math.round(body.minScore)))
        : 70;
    const isEnabled = body.isEnabled !== false;

    if (!["telegram", "webhook"].includes(channel) || !target) {
      return NextResponse.json(
        { error: "channel (telegram|webhook) and target are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .select()
      .from(alertConfigs)
      .where(eq(alertConfigs.channel, channel))
      .get();

    if (existing) {
      const updated = db
        .update(alertConfigs)
        .set({ target, minScore, isEnabled })
        .where(eq(alertConfigs.id, existing.id))
        .returning()
        .get();
      return NextResponse.json({ alertConfig: updated });
    }

    const created = db
      .insert(alertConfigs)
      .values({ channel, target, minScore, isEnabled })
      .returning()
      .get();
    return NextResponse.json({ alertConfig: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
