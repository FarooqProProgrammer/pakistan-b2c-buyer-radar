import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { products, storeProfiles } from "@/db/schema";
import type { CatalogProduct } from "@/lib/dropship";
import { withProductQuote, type ProductQuote, type QuotableLead } from "@/lib/product-quote";

export function parseKeywords(json: string): string[] {
  try {
    const v = JSON.parse(json);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function listCatalog(): CatalogProduct[] {
  return getDb()
    .select()
    .from(products)
    .all()
    .map((p) => ({ ...p, keywords: parseKeywords(p.keywordsJson) }));
}

/** Attach the matching product and priced reply to leads, using the default store's tone. */
export function quoteLeads<T extends QuotableLead>(rows: T[]): Array<T & ProductQuote> {
  const catalog = listCatalog();
  const tone = getDb()
    .select({ tone: storeProfiles.tone })
    .from(storeProfiles)
    .where(eq(storeProfiles.isDefault, true))
    .get()?.tone;
  return rows.map((r) => ({ ...r, ...withProductQuote(r, catalog, tone) }));
}
