import { NextResponse } from "next/server";
import { eq, isNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals } from "@/db/schema";
import { extractContactInfo } from "@/ai/intent-scorer";

/** Re-scan lead text/URL and fill missing phone / email / handle. */
export async function POST() {
  const db = getDb();
  const rows = db
    .select({
      id: leads.id,
      contactPhone: leads.contactPhone,
      contactEmail: leads.contactEmail,
      contactHandle: leads.contactHandle,
      title: rawSignals.title,
      body: rawSignals.body,
      url: rawSignals.url,
      authorHandle: rawSignals.authorHandle,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .where(
      or(
        isNull(leads.contactPhone),
        isNull(leads.contactEmail),
        isNull(leads.contactHandle)
      )
    )
    .all();

  let updated = 0;
  for (const row of rows) {
    const extracted = extractContactInfo(
      `${row.title}\n${row.body}\n${row.url}\n${row.authorHandle}`
    );
    const nextPhone = row.contactPhone || extracted.contactPhone;
    const nextEmail = row.contactEmail || extracted.contactEmail;
    const nextHandle =
      row.contactHandle ||
      extracted.contactHandle ||
      (row.authorHandle &&
      !["unknown", "youtube-user", "fb-public", "fb-group"].includes(
        row.authorHandle.toLowerCase()
      )
        ? row.authorHandle
        : null);

    if (
      nextPhone === row.contactPhone &&
      nextEmail === row.contactEmail &&
      nextHandle === row.contactHandle
    ) {
      continue;
    }

    db.update(leads)
      .set({
        contactPhone: nextPhone,
        contactEmail: nextEmail,
        contactHandle: nextHandle,
      })
      .where(eq(leads.id, row.id))
      .run();
    updated++;
  }

  return NextResponse.json({
    scanned: rows.length,
    updated,
  });
}
