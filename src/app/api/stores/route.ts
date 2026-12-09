import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { storeProfiles } from "@/db/schema";

const DEFAULT_STORE = {
  name: "Pakistan Flagship Store",
  tone: "Bilingual",
  codTerms: "Cash on Delivery nationwide, same-day in Lahore & Karachi",
  storeUrl: "",
  objectionHandler: "100% original sealed with 7-day replacement warranty",
  isDefault: true,
};

export async function GET() {
  const db = getDb();
  let rows = db
    .select()
    .from(storeProfiles)
    .orderBy(desc(storeProfiles.isDefault), desc(storeProfiles.createdAt))
    .all();

  if (rows.length === 0) {
    db.insert(storeProfiles).values(DEFAULT_STORE).run();
    rows = db
      .select()
      .from(storeProfiles)
      .orderBy(desc(storeProfiles.isDefault), desc(storeProfiles.createdAt))
      .all();
  }

  return NextResponse.json({ stores: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const tone = typeof body.tone === "string" ? body.tone.trim() : "Bilingual";
    const codTerms =
      typeof body.codTerms === "string" && body.codTerms.trim()
        ? body.codTerms.trim()
        : "Cash on Delivery across Pakistan";
    const storeUrl =
      typeof body.storeUrl === "string" ? body.storeUrl.trim() : "";
    const objectionHandler =
      typeof body.objectionHandler === "string"
        ? body.objectionHandler.trim()
        : "";
    const isDefault = Boolean(body.isDefault);

    if (!name) {
      return NextResponse.json(
        { error: "Store name is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    if (isDefault) {
      db.update(storeProfiles).set({ isDefault: false }).run();
    }

    const created = db
      .insert(storeProfiles)
      .values({
        name,
        tone,
        codTerms,
        storeUrl,
        objectionHandler,
        isDefault,
      })
      .returning()
      .get();

    return NextResponse.json({ store: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const id = Number(body.id);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid store id" }, { status: 400 });
    }
    const db = getDb();
    db.update(storeProfiles).set({ isDefault: false }).run();
    const updated = db
      .update(storeProfiles)
      .set({ isDefault: true })
      .where(eq(storeProfiles.id, id))
      .returning()
      .get();
    return NextResponse.json({ store: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid store id" }, { status: 400 });
  }
  const db = getDb();
  db.delete(storeProfiles).where(eq(storeProfiles.id, id)).run();
  return NextResponse.json({ deleted: true });
}
