import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { competitorMonitors } from "@/db/schema";

const DEFAULT_COMPETITORS = [
  {
    competitorName: "PriceOye",
    keywords: ["priceoye out of stock", "priceoye alternative", "priceoye delivery delay"],
  },
  {
    competitorName: "Daraz",
    keywords: ["daraz fake seller", "daraz cancelled order", "better than daraz"],
  },
];

export async function GET() {
  const db = getDb();
  let rows = db
    .select()
    .from(competitorMonitors)
    .orderBy(desc(competitorMonitors.createdAt))
    .all();

  if (rows.length === 0) {
    for (const item of DEFAULT_COMPETITORS) {
      db.insert(competitorMonitors)
        .values({
          competitorName: item.competitorName,
          keywordsJson: JSON.stringify(item.keywords),
          isActive: true,
        })
        .run();
    }
    rows = db
      .select()
      .from(competitorMonitors)
      .orderBy(desc(competitorMonitors.createdAt))
      .all();
  }

  return NextResponse.json({ competitors: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const competitorName =
      typeof body.competitorName === "string"
        ? body.competitorName.trim()
        : "";
    const keywords = Array.isArray(body.keywords)
      ? body.keywords.map((k: unknown) => String(k).trim()).filter(Boolean)
      : [];

    if (!competitorName || keywords.length === 0) {
      return NextResponse.json(
        { error: "competitorName and keywords are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = db
      .insert(competitorMonitors)
      .values({
        competitorName,
        keywordsJson: JSON.stringify(keywords),
        isActive: true,
      })
      .returning()
      .get();

    return NextResponse.json({ competitor: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid competitor id" }, { status: 400 });
  }
  const db = getDb();
  db.delete(competitorMonitors).where(eq(competitorMonitors.id, id)).run();
  return NextResponse.json({ deleted: true });
}
