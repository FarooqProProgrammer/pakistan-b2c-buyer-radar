import { describe, it, expect } from "vitest";
import { createDb } from "@/db";
import { campaigns } from "@/db/schema";
import { executeAgentTool } from "@/ai/platform-agent";

describe("langchain platform agent", () => {
  it("executes create_watchlist, get_platform_summary, and draft_sellbird_outreach tools", async () => {
    const { db, sqlite } = createDb(":memory:");
    try {
      const created = await executeAgentTool(db, "create_watchlist", {
        name: "Agent Smartwatch Watchlist",
        keywords: ["smartwatch", "earbuds"],
        cities: ["Lahore"],
      });
      expect(created.mutated).toBe(true);
      expect(created.summary).toContain("Agent Smartwatch Watchlist");

      db.insert(campaigns).values({ name: "c", offerSummary: "o" }).run();
      const drafted = await executeAgentTool(db, "draft_sellbird_outreach", {
        companyName: "PakCraft Studio",
        decisionMakerName: "Bilal",
      });
      expect(drafted.mutated).toBe(true);
      expect(drafted.summary).toContain("PakCraft Studio");

      const summary = await executeAgentTool(db, "get_platform_summary", {});
      expect(summary.data).toMatchObject({
        activeWatchlists: 1,
        sellbirdProspects: 1,
        pendingOutboxApprovals: 1,
      });
    } finally {
      sqlite.close();
    }
  });
});
