import { describe, it, expect } from "vitest";
import {
  ageMinutes,
  formatAge,
  freshnessFactor,
  freshnessTier,
  hotScore,
  isTooOld,
} from "@/lib/freshness";
import { expandSearchTerms } from "@/lib/query-expansion";
import {
  deliveryEta,
  extractContactPhone,
  isIdentifiableAuthor,
  looksLikeSellerHandle,
  whatsappLink,
} from "@/lib/lead-quality";

describe("freshness", () => {
  const now = Date.parse("2026-01-10T12:00:00Z");
  it("computes age and formats it", () => {
    expect(ageMinutes("2026-01-10T11:30:00Z", now)).toBe(30);
    expect(formatAge(30)).toBe("30m ago");
    expect(formatAge(150)).toBe("2h ago");
    expect(formatAge(60 * 50)).toBe("2d ago");
  });
  it("tiers and decays", () => {
    expect(freshnessTier(20)).toBe("hot");
    expect(freshnessTier(200)).toBe("warm");
    expect(freshnessTier(3000)).toBe("cold");
    expect(freshnessFactor(0)).toBeCloseTo(1);
    expect(freshnessFactor(100000)).toBe(0.35);
  });
  it("hot score ranks a fresh mid lead above a stale high lead", () => {
    const fresh = hotScore(75, "2026-01-10T11:50:00Z", now);
    const stale = hotScore(90, "2026-01-05T12:00:00Z", now);
    expect(fresh).toBeGreaterThan(stale);
  });
  it("flags posts older than the cutoff", () => {
    expect(isTooOld("2025-11-01T00:00:00Z", 30, now)).toBe(true);
    expect(isTooOld("2026-01-09T00:00:00Z", 30, now)).toBe(false);
  });
});

describe("query expansion", () => {
  it("adds intent, city, budget and competitor variants without duplicates", () => {
    const q = expandSearchTerms({
      keywords: ["airfryer"],
      cities: ["Lahore"],
      competitors: ["Acme Mart"],
      maxQueries: 20,
    });
    expect(q.some((x) => x.includes("Lahore"))).toBe(true);
    expect(q.some((x) => x.includes("chahiye"))).toBe(true);
    expect(q.some((x) => x.includes("Acme Mart") && x.includes("alternative"))).toBe(true);
    expect(new Set(q).size).toBe(q.length);
  });
  it("respects the query budget", () => {
    expect(
      expandSearchTerms({ keywords: ["a", "b", "c"], cities: ["Karachi"], maxQueries: 3 })
    ).toHaveLength(3);
  });
});

describe("lead quality", () => {
  it("extracts and normalizes Pakistani mobile numbers", () => {
    expect(extractContactPhone("call 0300-1234567 now")).toBe("+923001234567");
    expect(extractContactPhone("+92 321 7654321")).toBe("+923217654321");
    expect(extractContactPhone("order 12345")).toBeNull();
  });
  it("detects seller handles", () => {
    expect(looksLikeSellerHandle("lahore_mobile_store")).toBe(true);
    expect(looksLikeSellerHandle("ali_khan")).toBe(false);
    expect(isIdentifiableAuthor("olx-pk")).toBe(false);
    expect(isIdentifiableAuthor("u/lahore_dev")).toBe(true);
  });
  it("builds wa.me links and delivery ETAs", () => {
    expect(whatsappLink("+923001234567", "hi there")).toBe(
      "https://wa.me/923001234567?text=hi%20there"
    );
    expect(whatsappLink(null, "hi")).toBe("https://wa.me/?text=hi");
    expect(deliveryEta("Lahore")).toContain("same-day");
    expect(deliveryEta(null)).toContain("2-4");
  });
});
