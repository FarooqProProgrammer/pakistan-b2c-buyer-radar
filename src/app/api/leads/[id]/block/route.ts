import { NextResponse } from "next/server";
import { eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals, suppressionRules } from "@/db/schema";
import { isBlockableAuthor, normalizeAuthor, sameAuthor } from "@/lib/authors";

/**
 * "Not a buyer": dismiss the lead and, when the author is a real handle, block them.
 * Returns what changed so the client can undo it.
 */
export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const leadId = Number((await context.params).id);
  if (!Number.isInteger(leadId) || leadId <= 0) {
    return NextResponse.json({ error: "Invalid lead id" }, { status: 400 });
  }

  const db = getDb();
  const rows = db
    .select({ id: leads.id, status: leads.status, author: rawSignals.authorHandle })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .all();
  const target = rows.find((r) => r.id === leadId);
  if (!target) return NextResponse.json({ error: "Lead not found" }, { status: 404 });

  const blocked = isBlockableAuthor(target.author);
  let ruleId: number | null = null;
  if (blocked) {
    const pattern = normalizeAuthor(target.author);
    const existing = db
      .select()
      .from(suppressionRules)
      .all()
      .find((r) => r.ruleType === "author_exact" && r.pattern === pattern);
    // ruleId stays null for an existing rule, so undo never removes an older block.
    if (!existing) {
      ruleId = db
        .insert(suppressionRules)
        .values({ ruleType: "author_exact", pattern, reason: "Marked not a buyer" })
        .returning()
        .get().id;
    }
  }

  const dismissed = rows
    .filter(
      (r) =>
        r.id === leadId ||
        (blocked && r.status === "new" && sameAuthor(r.author, target.author))
    )
    .map(({ id, status }) => ({ id, status }));
  db.update(leads)
    .set({ status: "dismissed" })
    .where(inArray(leads.id, dismissed.map((d) => d.id)))
    .run();

  return NextResponse.json({ blocked, author: target.author, ruleId, dismissed });
}
