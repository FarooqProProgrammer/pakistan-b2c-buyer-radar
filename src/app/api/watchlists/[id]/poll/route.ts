import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { watchlists } from "@/db/schema";
import { inngest } from "@/inngest/client";
import {
  runLeadAlert,
  runSignalScore,
  runWatchlistPoll,
} from "@/inngest/pipeline";

async function isInngestReady(): Promise<boolean> {
  if (process.env.INNGEST_EVENT_KEY?.trim()) {
    return true;
  }

  try {
    const devUrl = process.env.INNGEST_BASE_URL?.trim() || "http://127.0.0.1:8288";
    const res = await fetch(devUrl, {
      signal: AbortSignal.timeout(500),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const watchlistId = Number(id);
  if (!Number.isInteger(watchlistId) || watchlistId <= 0) {
    return NextResponse.json({ error: "Invalid watchlist id" }, { status: 400 });
  }

  const db = getDb();
  const wl = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .get();

  if (!wl) {
    return NextResponse.json({ error: "Watchlist not found" }, { status: 404 });
  }

  if (await isInngestReady()) {
    try {
      await inngest.send({
        name: "radar/watchlist.poll",
        data: { watchlistId },
      });
      return NextResponse.json({ mode: "inngest", queued: true, watchlistId });
    } catch {
      // Fall through to inline execution
    }
  }

  const { rawSignalIds } = await runWatchlistPoll(db, watchlistId);
  let leadsCreated = 0;

  for (const rawSignalId of rawSignalIds) {
    const { leadId } = await runSignalScore(db, { watchlistId, rawSignalId });
    if (leadId) {
      leadsCreated++;
      await runLeadAlert(db, leadId);
    }
  }

  return NextResponse.json({
    mode: "inline",
    signalsEvaluated: rawSignalIds.length,
    leadsCreated,
  });
}
