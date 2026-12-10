import { describe, expect, it } from "vitest";
import { getConnector, listConnectorStatuses } from "@/connectors/registry";

describe("tiktok_scrape (tokscrape) connector", () => {
  it("is registered and marked configured", () => {
    expect(getConnector("tiktok_scrape").isConfigured()).toBe(true);
    const row = listConnectorStatuses().find((s) => s.name === "tiktok_scrape");
    expect(row?.label).toMatch(/tokscrape/i);
  });
});
