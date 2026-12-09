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

  try {
    await inngest.send({
      name: "radar/watchlist.poll",
      data: { watchlistId },
    });
    return NextResponse.json({ mode: "inngest", queued: true, watchlistId });
  } catch {
    // Graceful local-dev fallback when Inngest Dev Server isn't running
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
}
