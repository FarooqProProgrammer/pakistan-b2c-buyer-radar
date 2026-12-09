import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { suppressionRules } from "@/db/schema";

const ALLOWED_TYPES = new Set(["author", "keyword", "domain"]);

export async function GET() {
  const db = getDb();
  const rules = db
    .select()
    .from(suppressionRules)
    .orderBy(desc(suppressionRules.createdAt))
    .all();
  return NextResponse.json({ rules });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const ruleType =
      typeof body.ruleType === "string" ? body.ruleType.trim() : "";
    const pattern =
      typeof body.pattern === "string" ? body.pattern.trim() : "";
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    if (!ALLOWED_TYPES.has(ruleType) || !pattern) {
      return NextResponse.json(
        { error: "ruleType (author|keyword|domain) and pattern are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = db
      .insert(suppressionRules)
      .values({ ruleType, pattern, reason })
      .returning()
      .get();

    return NextResponse.json({ rule: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid rule id" }, { status: 400 });
  }
  const db = getDb();
  db.delete(suppressionRules).where(eq(suppressionRules.id, id)).run();
  return NextResponse.json({ deleted: true });
}
