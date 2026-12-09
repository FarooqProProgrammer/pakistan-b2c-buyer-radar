import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { watchlists } from "@/db/schema";

export async function GET() {
  const db = getDb();
  const rows = db
    .select()
    .from(watchlists)
    .orderBy(desc(watchlists.createdAt))
    .all();
  return NextResponse.json({ watchlists: rows });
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
