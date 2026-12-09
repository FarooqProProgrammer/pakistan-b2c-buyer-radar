import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { parseDepth } from "@/lib/scrape-depth";
import { getDb } from "@/db";
import { jobRuns, leads, watchlists } from "@/db/schema";

async function checkInngestMode(): Promise<"inngest" | "inline_fallback"> {
  if (process.env.INNGEST_EVENT_KEY?.trim()) {
    return "inngest";
  }
  try {
    const devUrl = process.env.INNGEST_BASE_URL?.trim() || "http://127.0.0.1:8288";
    const res = await fetch(devUrl, { signal: AbortSignal.timeout(300) });
    return res.ok ? "inngest" : "inline_fallback";
  } catch {
    return "inline_fallback";
  }
}

export async function GET() {
  const db = getDb();
  const rows = db
    .select()
    .from(watchlists)
    .orderBy(desc(watchlists.createdAt))
    .all();

  const allLeads = db
    .select({ watchlistId: leads.watchlistId })
    .from(leads)
    .all();

  const leadCounts = new Map<number, number>();
  for (const l of allLeads) {
    leadCounts.set(l.watchlistId, (leadCounts.get(l.watchlistId) ?? 0) + 1);
  }

  const recentRuns = db
    .select()
    .from(jobRuns)
    .orderBy(desc(jobRuns.startedAt))
    .limit(100)
    .all();

  const enriched = rows.map((wl) => {
    const runsForWl = recentRuns.filter((r) => r.watchlistId === wl.id);
    const latestRun = runsForWl[0] ?? null;
    const totalSignalsLastBatch = latestRun
      ? runsForWl
          .filter(
            (r) =>
              Math.abs(
                new Date(r.startedAt).getTime() -
                  new Date(latestRun.startedAt).getTime()
              ) < 15_000
          )
          .reduce((acc, r) => acc + r.signalsFound, 0)
      : 0;

    return {
      ...wl,
      leadCount: leadCounts.get(wl.id) ?? 0,
      lastRun: latestRun
        ? {
            status: latestRun.status,
            signalsFound: totalSignalsLastBatch,
            finishedAt: latestRun.finishedAt ?? latestRun.startedAt,
          }
        : null,
    };
  });

  const inngestMode = await checkInngestMode();
  return NextResponse.json({ watchlists: enriched, inngestMode });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const keywords = Array.isArray(body.keywords)
      ? body.keywords.map((k: unknown) => String(k).trim()).filter(Boolean)
      : [];
    const cities = Array.isArray(body.cities)
      ? body.cities.map((c: unknown) => String(c).trim()).filter(Boolean)
      : [];
    const sources = Array.isArray(body.sources)
      ? body.sources.map((s: unknown) => String(s).trim()).filter(Boolean)
      : ["reddit", "public_web"];
    const minIntentScore =
      typeof body.minIntentScore === "number"
        ? Math.min(100, Math.max(0, Math.round(body.minIntentScore)))
        : 65;

    if (!name || keywords.length === 0 || sources.length === 0) {
      return NextResponse.json(
        { error: "name, keywords, and sources are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = db
      .insert(watchlists)
      .values({
        name,
        keywordsJson: JSON.stringify(keywords),
        citiesJson: JSON.stringify(cities),
        sourcesJson: JSON.stringify(sources),
        minIntentScore,
        scrapeDepth: parseDepth(body.scrapeDepth),
        isActive: body.isActive !== false,
        pollIntervalMinutes:
          typeof body.pollIntervalMinutes === "number"
            ? body.pollIntervalMinutes
            : 30,
      })
      .returning()
      .get();

    return NextResponse.json({ watchlist: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
