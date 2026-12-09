import { parseDepth } from "@/lib/scrape-depth";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { watchlists } from "@/db/schema";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const watchlistId = Number(id);
  if (!Number.isInteger(watchlistId) || watchlistId <= 0) {
    return NextResponse.json({ error: "Invalid watchlist id" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const updates: Partial<typeof watchlists.$inferInsert> = {};

    if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
    if (typeof body.scrapeDepth === "string") {
      updates.scrapeDepth = parseDepth(body.scrapeDepth);
    }
    if (typeof body.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body.minIntentScore === "number") {
      updates.minIntentScore = Math.min(
        100,
        Math.max(0, Math.round(body.minIntentScore))
      );
    }

    const db = getDb();
    const updated = db
      .update(watchlists)
      .set(updates)
      .where(eq(watchlists.id, watchlistId))
      .returning()
      .get();

    if (!updated) {
      return NextResponse.json({ error: "Watchlist not found" }, { status: 404 });
    }
    return NextResponse.json({ watchlist: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const watchlistId = Number(id);
  if (!Number.isInteger(watchlistId) || watchlistId <= 0) {
    return NextResponse.json({ error: "Invalid watchlist id" }, { status: 400 });
  }

  const db = getDb();
  const deleted = db
    .delete(watchlists)
    .where(eq(watchlists.id, watchlistId))
    .returning()
    .get();

  if (!deleted) {
    return NextResponse.json({ error: "Watchlist not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
