import { matchProduct, quoteReply, type CatalogMatch, type CatalogProduct } from "@/lib/dropship";
import { deliveryEta } from "@/lib/lead-quality";

export interface QuotableLead {
  title: string;
  body: string;
  extractedProduct: string | null;
  extractedCategory: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
}

export interface ProductQuote {
  match: Pick<CatalogMatch, "productId" | "name" | "sellPricePkr" | "inStock" | "withinBudget"> | null;
  productReply: string | null;
}

export function withProductQuote(
  lead: QuotableLead,
  catalog: CatalogProduct[],
  tone?: string
): ProductQuote {
  const m = lead.extractedCategory === "software_services" ? null : matchProduct(lead, catalog);
  if (!m) return { match: null, productReply: null };
  const { productId, name, sellPricePkr, inStock, withinBudget } = m;
  return {
    match: { productId, name, sellPricePkr, inStock, withinBudget },
    productReply: quoteReply(m, {
      city: lead.extractedCity,
      eta: deliveryEta(lead.extractedCity),
      tone,
    }),
  };
}
