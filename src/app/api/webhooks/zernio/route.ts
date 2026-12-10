import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { rawSignals, watchlists } from "@/db/schema";
import { parseZernioComments } from "@/connectors/zernio";
import { runSignalScore } from "@/inngest/pipeline";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const comment = body?.data ?? body?.comment ?? body;
    const signals = parseZernioComments({ data: [comment] });
    if (signals.length === 0) {
      return NextResponse.json({ ok: true, processed: 0 });
    }

    const db = getDb();
    const sig = signals[0];
    const inserted = db
      .insert(rawSignals)
      .values({
        source: sig.source,
        externalId: sig.externalId,
        url: sig.url,
        authorHandle: sig.authorHandle,
        title: sig.title,
        body: sig.body,
        publishedAt: sig.publishedAt,
      })
      .onConflictDoNothing()
      .returning({ id: rawSignals.id })
      .get();

    const rawSignalId =
      inserted?.id ??
      db
        .select({ id: rawSignals.id })
        .from(rawSignals)
        .where(eq(rawSignals.externalId, sig.externalId))
        .get()?.id;

    if (!rawSignalId) {
      return NextResponse.json({ ok: true, processed: 0 });
    }

    const activeWatchlists = db
      .select({ id: watchlists.id })
      .from(watchlists)
      .where(eq(watchlists.isActive, true))
      .all();

    let leadsCreated = 0;
    for (const wl of activeWatchlists) {
      const res = await runSignalScore(db, {
        watchlistId: wl.id,
        rawSignalId,
      });
      if (res.leadId) leadsCreated++;
    }

    return NextResponse.json({ ok: true, rawSignalId, leadsCreated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid webhook payload" },
      { status: 400 }
    );
  }
}
