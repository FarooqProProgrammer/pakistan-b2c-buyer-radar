import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { watchlists } from "@/db/schema";
import { parseDepth } from "@/lib/scrape-depth";
import {
  runLeadAlert,
  runSignalScore,
  runWatchlistPoll,
} from "@/inngest/pipeline";

export const maxDuration = 300;

/**
 * Scrapes every active watchlist right now. Optional body: { depth } overrides
 * each watchlist's depth for this run (e.g. "max" for a one-off full sweep).
 */
export async function POST(req: Request) {
  let depthOverride: ReturnType<typeof parseDepth> | null = null;
  try {
    const body = await req.json();
    if (body?.depth) depthOverride = parseDepth(body.depth);
  } catch {
    // no body
  }

  const db = getDb();
  const active = db
    .select()
    .from(watchlists)
    .where(eq(watchlists.isActive, true))
    .all();

  const perWatchlist: Array<{
    id: number;
    name: string;
    signalsEvaluated: number;
    leadsCreated: number;
  }> = [];

  for (const wl of active) {
    if (depthOverride && depthOverride !== wl.scrapeDepth) {
      // run at the requested depth without changing the saved setting
      db.update(watchlists).set({ scrapeDepth: depthOverride }).where(eq(watchlists.id, wl.id)).run();
    }
    try {
      const { rawSignalIds } = await runWatchlistPoll(db, wl.id);
      let leadsCreated = 0;
      for (const rawSignalId of rawSignalIds) {
        const { leadId } = await runSignalScore(db, {
          watchlistId: wl.id,
          rawSignalId,
        });
        if (leadId) {
          leadsCreated++;
          await runLeadAlert(db, leadId);
        }
      }
      perWatchlist.push({
        id: wl.id,
        name: wl.name,
        signalsEvaluated: rawSignalIds.length,
        leadsCreated,
      });
    } finally {
      if (depthOverride && depthOverride !== wl.scrapeDepth) {
        db.update(watchlists).set({ scrapeDepth: wl.scrapeDepth }).where(eq(watchlists.id, wl.id)).run();
      }
    }
  }

  return NextResponse.json({
    watchlists: perWatchlist.length,
    signalsEvaluated: perWatchlist.reduce((a, w) => a + w.signalsEvaluated, 0),
    leadsCreated: perWatchlist.reduce((a, w) => a + w.leadsCreated, 0),
    perWatchlist,
  });
}
