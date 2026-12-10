import { desc, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  leads,
  rawSignals,
  watchlists,
  replyTemplates,
  storeProfiles,
} from "@/db/schema";

function csvCell(v: unknown): string {
  if (v === null || v === undefined) return "";
  const s = String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCsv(rows: Record<string, unknown>[], cols: string[]): string {
  return [
    cols.join(","),
    ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(",")),
  ].join("\n");
}

const LEAD_COLS = [
  "id",
  "status",
  "intentScore",
  "product",
  "city",
  "budgetPkr",
  "source",
  "author",
  "postUrl",
  "contactPhone",
  "contactEmail",
  "contactHandle",
  "dealValuePkr",
  "createdAt",
];

export function buildLeadsCsv(db: AppDatabase): string {
  const rows = db
    .select({
      id: leads.id,
      status: leads.status,
      intentScore: leads.intentScore,
      product: leads.extractedProduct,
      city: leads.extractedCity,
      budgetPkr: leads.budgetPkr,
      source: rawSignals.source,
      author: rawSignals.authorHandle,
      postUrl: rawSignals.url,
      contactPhone: leads.contactPhone,
      contactEmail: leads.contactEmail,
      contactHandle: leads.contactHandle,
      dealValuePkr: leads.dealValuePkr,
      createdAt: leads.createdAt,
    })
    .from(leads)
    .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
    .orderBy(desc(leads.createdAt))
    .all();
  return toCsv(rows, LEAD_COLS);
}

/** Full data backup. Deliberately excludes alert configs and anything credential-like. */
export function buildBackupJson(db: AppDatabase): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      watchlists: db.select().from(watchlists).all(),
      leads: db.select().from(leads).all(),
      signals: db.select().from(rawSignals).all(),
      templates: db.select().from(replyTemplates).all(),
      stores: db.select().from(storeProfiles).all(),
    },
    null,
    2
  );
}
