import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products } from "@/db/schema";
import { parseKeywords } from "@/lib/catalog";

type Values = Partial<typeof products.$inferInsert>;
type Row = typeof products.$inferSelect;

const view = (p: Row) => ({ ...p, keywords: parseKeywords(p.keywordsJson) });
const bad = (error: string) => NextResponse.json({ error }, { status: 400 });

/** Returns the fields present in the body, or an error message. */
function parseFields(body: Record<string, unknown>): Values | string {
  const out: Values = {};
  if (body.name !== undefined) {
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : "";
    if (!name) return "Product name is required";
    out.name = name;
  }
  for (const key of ["sellPricePkr", "costPkr"] as const) {
    if (body[key] === undefined) continue;
    const n = body[key] === "" || body[key] === null ? NaN : Number(body[key]);
    const min = key === "sellPricePkr" ? 1 : 0;
    if (!Number.isFinite(n) || n < min) return "Price must be a positive number";
    out[key] = Math.round(n);
  }
  if (body.keywords !== undefined) {
    const list = Array.isArray(body.keywords) ? body.keywords : String(body.keywords).split(",");
    out.keywordsJson = JSON.stringify(list.map((k) => String(k).trim()).filter(Boolean));
  }
  if (body.inStock !== undefined) out.inStock = Boolean(body.inStock);
  return out;
}

export async function GET() {
  const rows = getDb().select().from(products).orderBy(desc(products.createdAt)).all();
  return NextResponse.json({ products: rows.map(view) });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  if (!body) return bad("Invalid request body");
  const fields = parseFields(body);
  if (typeof fields === "string") return bad(fields);
  const { name, sellPricePkr } = fields;
  if (!name || !sellPricePkr) return bad("Product name and price are required");
  const created = getDb()
    .insert(products)
    .values({ ...fields, name, sellPricePkr, costPkr: fields.costPkr ?? 0 })
    .returning()
    .get();
  return NextResponse.json({ product: view(created) }, { status: 201 });
}

export async function PATCH(req: Request) {
  const body = await req.json().catch(() => null);
  const id = Number(body?.id);
  if (!Number.isInteger(id) || id <= 0) return bad("Invalid product id");
  const fields = parseFields(body);
  if (typeof fields === "string") return bad(fields);
  if (Object.keys(fields).length === 0) return bad("Nothing to update");
  const updated = getDb().update(products).set(fields).where(eq(products.id, id)).returning().get();
  if (!updated) return NextResponse.json({ error: "Product not found" }, { status: 404 });
  return NextResponse.json({ product: view(updated) });
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id <= 0) return bad("Invalid product id");
  getDb().delete(products).where(eq(products.id, id)).run();
  return NextResponse.json({ deleted: true });
}
