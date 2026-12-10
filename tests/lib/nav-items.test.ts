import { describe, expect, it } from "vitest";
import { isMorePath, MORE_ITEMS, PRIMARY_ITEMS } from "@/components/nav-items";

describe("sidebar items", () => {
  it("shows seven primary items", () => {
    expect(PRIMARY_ITEMS.map((i) => [i.label, i.href])).toEqual([
      ["Leads", "/"],
      ["Agent", "/agent"],
      ["Today", "/today"],
      ["Outbound", "/outbound"],
      ["Watchlists", "/watchlists"],
      ["Analytics", "/analytics"],
      ["Settings", "/settings"],
    ]);
  });

  it("keeps every other page under More", () => {
    expect(MORE_ITEMS.map((i) => i.href)).toEqual([
      "/numbers",
      "/scrapers",
      "/tiktok",
      "/linkedin",
      "/signals",
      "/competitors",
      "/stores",
      "/templates",
    ]);
    expect(isMorePath("/tiktok")).toBe(true);
    expect(isMorePath("/")).toBe(false);
  });
});
