/**
 * Dropshipping economics for Pakistan COD.
 *
 * profit per delivered parcel = sell - cost - shipping
 * a returned COD parcel earns nothing and still costs shipping both ways
 * expected profit = (1 - r) * profit - r * (2 * shipping)
 */

export interface PricedProduct {
  costPkr: number;
  sellPricePkr: number;
  shippingCostPkr: number;
  returnRatePct: number;
}

export interface Economics {
  profitPkr: number;
  marginPct: number;
  expectedProfitPkr: number;
  breakEvenReturnRatePct: number;
}

export function calcEconomics(p: PricedProduct, qty = 1): Economics {
  const profit = (p.sellPricePkr - p.costPkr) * qty - p.shippingCostPkr;
  const marginPct =
    p.sellPricePkr > 0 ? Math.round((profit / (p.sellPricePkr * qty)) * 100) : 0;
  const r = Math.min(100, Math.max(0, p.returnRatePct)) / 100;
  const returnLoss = 2 * p.shippingCostPkr;
  const expected = Math.round((1 - r) * profit - r * returnLoss);
  // return rate at which expected profit hits zero: (1-r)P = r L  =>  r = P / (P + L)
  const breakEven =
    profit > 0 ? Math.round((profit / (profit + returnLoss)) * 100) : 0;
  return {
    profitPkr: profit,
    marginPct,
    expectedProfitPkr: expected,
    breakEvenReturnRatePct: breakEven,
  };
}

/** Lowest sell price that still reaches a target margin on delivered parcels. */
export function priceForMargin(
  p: Pick<PricedProduct, "costPkr" | "shippingCostPkr">,
  targetMarginPct: number
): number {
  const m = Math.min(90, Math.max(0, targetMarginPct)) / 100;
  return Math.ceil((p.costPkr + p.shippingCostPkr) / (1 - m) / 10) * 10;
}

export type ProfitHealth = "good" | "thin" | "loss";

export function profitHealth(e: Economics): ProfitHealth {
  if (e.expectedProfitPkr <= 0) return "loss";
  if (e.marginPct < 15) return "thin";
  return "good";
}

export interface CatalogProduct extends PricedProduct {
  id: number;
  name: string;
  keywords: string[];
  inStock: boolean;
  leadTimeDays?: number;
}

export interface CatalogMatch {
  productId: number;
  name: string;
  sellPricePkr: number;
  inStock: boolean;
  withinBudget: boolean | null;
  economics: Economics;
  health: ProfitHealth;
}

const norm = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9؀-ۿ\s]/g, " ").replace(/\s+/g, " ").trim();

/** Best catalog product for a lead, by keyword/name overlap. In-stock wins ties. */
export function matchProduct(
  lead: { title: string; body?: string; extractedProduct: string | null; budgetPkr: number | null },
  catalog: CatalogProduct[]
): CatalogMatch | null {
  // Padded so a term only matches whole words ("ear" must not match "year").
  const hay = ` ${norm(`${lead.extractedProduct ?? ""} ${lead.title} ${lead.body ?? ""}`)} `;
  let best: { p: CatalogProduct; score: number } | null = null;
  for (const p of catalog) {
    const terms = [p.name, ...p.keywords].map(norm).filter(Boolean);
    let score = 0;
    for (const t of terms) {
      if (hay.includes(` ${t} `)) score += t.split(/\s+/).length + 1;
    }
    if (score === 0) continue;
    if (p.inStock) score += 0.5;
    if (!best || score > best.score) best = { p, score };
  }
  if (!best) return null;
  const e = calcEconomics(best.p);
  return {
    productId: best.p.id,
    name: best.p.name,
    sellPricePkr: best.p.sellPricePkr,
    inStock: best.p.inStock,
    withinBudget: lead.budgetPkr ? best.p.sellPricePkr <= lead.budgetPkr * 1.1 : null,
    economics: e,
    health: profitHealth(e),
  };
}

export const ORDER_STATUSES = [
  "pending_supplier",
  "ordered",
  "dispatched",
  "delivered",
  "returned",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_LABELS: Record<OrderStatus, string> = {
  pending_supplier: "Needs supplier order",
  ordered: "Ordered from supplier",
  dispatched: "With courier",
  delivered: "Delivered (COD collected)",
  returned: "Returned",
  cancelled: "Cancelled",
};

export const COURIERS = ["TCS", "Leopards", "PostEx", "Trax", "M&P", "Call Courier", "Other"];

export function quoteReply(
  m: Pick<CatalogMatch, "name" | "sellPricePkr" | "inStock">,
  opts: { city?: string | null; eta: string; tone?: string; leadTimeDays?: number }
): string {
  const city = opts.city ? ` in ${opts.city}` : "";
  const wait = opts.leadTimeDays ? ` Dispatch in ${opts.leadTimeDays} day${opts.leadTimeDays > 1 ? "s" : ""}.` : "";
  const stock = m.inStock ? "" : " Currently on pre-order.";
  if (opts.tone === "Roman Urdu") {
    return `Assalam-o-Alaikum! ${m.name} ka price PKR ${m.sellPricePkr.toLocaleString()} hai, COD available${city}. Delivery ${opts.eta}.${wait}${stock} Order confirm karna hai toh naam aur address bhej dein.`;
  }
  return `Assalam-o-Alaikum! ${m.name} is PKR ${m.sellPricePkr.toLocaleString()} with cash on delivery${city}, delivery ${opts.eta}.${wait}${stock} Send your name and address to confirm the order.`;
}
