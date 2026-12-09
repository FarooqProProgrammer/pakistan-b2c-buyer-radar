import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads } from "@/db/schema";

const ALLOWED_STATUSES = new Set(["new", "contacted", "won", "dismissed"]);

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const leadId = Number(id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const status = typeof body.status === "string" ? body.status.trim() : "";
    if (!ALLOWED_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Invalid status. Must be new, contacted, won, or dismissed." },
        { status: 400 }
      );
    }

    const db = getDb();
    const updated = db
      .update(leads)
      .set({ status })
      .where(eq(leads.id, leadId))
      .returning()
      .get();

    if (!updated) {
      return NextResponse.json({ error: "Lead not found" }, { status: 404 });
    }

    return NextResponse.json({ lead: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
