import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { replyTemplates } from "@/db/schema";

const DEFAULT_TEMPLATES = [
  {
    name: "COD Quick Pitch (English)",
    language: "English",
    body: "Assalam-o-Alaikum! Saw you're looking for {{product}} in {{city}}. We have verified stock with Cash on Delivery (COD) across Pakistan. Happy to share specs and pricing if you're still looking.",
  },
  {
    name: "Roman Urdu Friendly Reply",
    language: "Roman Urdu",
    body: "Walaikum Assalam! {{product}} original warranty ke sath available hai aur {{city}} mein COD delivery mil jayegi. Agar aap interested hain toh details aur final rate share kar deta hoon.",
  },
  {
    name: "Same-Day Dispatch (Lahore / Karachi)",
    language: "English",
    body: "Hi! We deliver {{product}} same-day in {{city}} with inspection on delivery. Let me know your preferred variant and I can send the current price.",
  },
];

export async function GET() {
  const db = getDb();
  let rows = db
    .select()
    .from(replyTemplates)
    .orderBy(desc(replyTemplates.createdAt))
    .all();

  if (rows.length === 0) {
    for (const tpl of DEFAULT_TEMPLATES) {
      db.insert(replyTemplates).values(tpl).run();
    }
    rows = db
      .select()
      .from(replyTemplates)
      .orderBy(desc(replyTemplates.createdAt))
      .all();
  }

  return NextResponse.json({ templates: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim()
        : "English";
    const text = typeof body.body === "string" ? body.body.trim() : "";

    if (!name || !text) {
      return NextResponse.json(
        { error: "name and body are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = db
      .insert(replyTemplates)
      .values({ name, language, body: text })
      .returning()
      .get();

    return NextResponse.json({ template: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  const { searchParams } = new URL(req.url);
  const id = Number(searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid template id" }, { status: 400 });
  }

  const db = getDb();
  db.delete(replyTemplates).where(eq(replyTemplates.id, id)).run();
  return NextResponse.json({ deleted: true });
}
