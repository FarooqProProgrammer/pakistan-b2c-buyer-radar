import { describe, it, expect } from "vitest";
import { createDb } from "@/db";
import { executeAgentTool, runPlatformAgent } from "@/ai/platform-agent";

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

  it("runPlatformAgent falls back cleanly to local_router when AI gateway is unavailable", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;

    const { db, sqlite } = createDb(":memory:");
    try {
      const res = await runPlatformAgent(db, {
        message: "What needs me today?",
      });
      expect(res.provider).toBe("local_router");
      expect(res.toolCalls[0]?.tool).toBe("get_platform_summary");
      expect(res.reply).toContain("active watchlists");
    } finally {
      process.env.OPENAI_API_KEY = prevKey;
      sqlite.close();
    }
  });
});
