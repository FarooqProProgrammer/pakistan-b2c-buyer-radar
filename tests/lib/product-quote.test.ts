import { describe, it, expect } from "vitest";
import { matchProduct, type CatalogProduct } from "@/lib/dropship";
import { withProductQuote } from "@/lib/product-quote";

const earbuds: CatalogProduct = {
  id: 1, name: "M10 Earbuds", keywords: ["ear", "earbuds"], inStock: true,
  costPkr: 800, sellPricePkr: 1800, shippingCostPkr: 250, returnRatePct: 20,
};
const lead = {
  title: "Need earbuds in Lahore", body: "", extractedProduct: "earbuds",
  extractedCategory: null, extractedCity: "Lahore", budgetPkr: 2000,
};

describe("product matching", () => {
  it("matches whole words only", () => {
    expect(matchProduct({ title: "laptop 3 years old", extractedProduct: null, budgetPkr: null }, [earbuds])).toBeNull();
    expect(matchProduct(lead, [earbuds])?.productId).toBe(1);
  });

  it("quotes the price and city in the reply", () => {
    const r = withProductQuote(lead, [earbuds], "English");
    expect(r.match?.sellPricePkr).toBe(1800);
    expect(r.productReply).toContain("M10 Earbuds is PKR 1,800");
    expect(r.productReply).toContain("in Lahore");
  });

  it("uses Roman Urdu when the store tone asks for it", () => {
    expect(withProductQuote(lead, [earbuds], "Roman Urdu").productReply).toContain("ka price PKR 1,800 hai");
  });

  it("never quotes a product to a software-services lead, or with no match", () => {
    expect(withProductQuote({ ...lead, extractedCategory: "software_services" }, [earbuds]).productReply).toBeNull();
    expect(withProductQuote(lead, []).match).toBeNull();
  });
});
