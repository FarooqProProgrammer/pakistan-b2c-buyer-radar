import { describe, expect, it } from "vitest";
import type { LeadItem } from "@/components/leads/types";
import {
  applyClientFilters,
  buildLeadQuery,
  countActiveFilters,
  DEFAULT_FILTERS,
  leadFlags,
  type LoadReason,
  resolveSelection,
  summaryLine,
} from "@/lib/inbox";

const sel = (
  reason: LoadReason,
  selectedId: number | null,
  nextIds: number[],
  prevIds = [1, 2, 3]
) => resolveSelection({ prevIds, nextIds, selectedId, reason });

describe("resolveSelection", () => {
  it("selects the first lead on load", () => {
    expect(sel("load", null, [1, 2])).toBe(1);
  });
  it("keeps a lead a background refresh dropped", () => {
    expect(sel("refresh", 2, [1, 3])).toBe(2);
  });
  it("moves to the first match after a filter change", () => {
    expect(sel("filter", 2, [3])).toBe(3);
    expect(sel("filter", 2, [3, 2])).toBe(2);
  });
  it("moves to the next lead after an action removes one", () => {
    expect(sel("action", 2, [1, 3])).toBe(3);
  });
  it("moves back when the removed lead was last", () => {
    expect(sel("action", 3, [1, 2])).toBe(2);
  });
  it("selects nothing in an empty view", () => {
    expect(sel("action", 1, [], [1])).toBeNull();
  });
});

describe("buildLeadQuery", () => {
  it("builds the hot view query", () => {
    expect(buildLeadQuery("hot", DEFAULT_FILTERS, "hot").toString()).toBe(
      "status=new&maxAgeHours=24&sortBy=hot&minScore=50"
    );
  });
  it("uses the stage filter only in Everything", () => {
    const f = { ...DEFAULT_FILTERS, status: "won" };
    expect(buildLeadQuery("all", f, "hot").get("status")).toBe("won");
    expect(buildLeadQuery("new", f, "hot").get("status")).toBe("new");
  });
  it("sends every server filter", () => {
    const query = buildLeadQuery(
      "followups",
      {
        ...DEFAULT_FILTERS,
        city: "Lahore",
        source: "reddit",
        watchlist: "4",
        assignee: "Ali",
        dateFrom: "2026-12-01",
        dateTo: "2026-12-10",
        minBudget: "100",
        maxBudget: "900",
        hasBudgetOnly: true,
        minScore: 70,
      },
      "newest"
    );
    expect(query.toString()).toBe(
      "followUpDue=true&city=Lahore&source=reddit&watchlistId=4&assignedTo=Ali&dateFrom=2026-12-01&dateTo=2026-12-10&minBudget=100&maxBudget=900&hasBudget=true&sortBy=newest&minScore=70"
    );
  });
});

describe("countActiveFilters", () => {
  it("counts active filters once per control", () => {
    expect(countActiveFilters("all", DEFAULT_FILTERS)).toBe(0);
    expect(
      countActiveFilters("all", {
        ...DEFAULT_FILTERS,
        status: "won",
        city: "Lahore",
        datePreset: "7d",
        dateFrom: "2026-12-03",
        dateTo: "2026-12-10",
      })
    ).toBe(3);
    expect(
      countActiveFilters("hot", { ...DEFAULT_FILTERS, status: "won" })
    ).toBe(0);
  });
});

describe("applyClientFilters", () => {
  const lead = (over: Partial<LeadItem>) =>
    ({
      title: "",
      body: "",
      source: "reddit",
      authorHandle: "u/a",
      watchlistName: "Phones",
      extractedProduct: null,
      extractedCategory: null,
      extractedCity: null,
      ...over,
    }) as LeadItem;
  const leads = [
    lead({ id: 1, source: "youtube_scrape", extractedCategory: "phones" }),
    lead({ id: 2, source: "facebook_groups", title: "Need a laptop" }),
    lead({ id: 3, watchlistName: "Social Lead Finder" }),
  ];
  const ids = (f: Partial<typeof DEFAULT_FILTERS>, search = "") =>
    applyClientFilters(leads, { ...DEFAULT_FILTERS, ...f }, search).map(
      (l) => l.id
    );

  it("filters by category", () => {
    expect(ids({ category: "phones" })).toEqual([1]);
  });
  it("filters by source group", () => {
    expect(ids({ sourceGroup: "youtube" })).toEqual([1]);
    expect(ids({ sourceGroup: "facebook" })).toEqual([2]);
    expect(ids({ sourceGroup: "social" })).toEqual([3]);
  });
  it("searches the lead text", () => {
    expect(ids({}, "  LAPTOP ")).toEqual([2]);
  });
});

describe("summaryLine", () => {
  it("writes the summary line", () => {
    expect(
      summaryLine({
        fresh: 1,
        slaOverdue: 3,
        highIntent: 2,
        winRatePct: 20,
        revenuePkr: 45000,
      })
    ).toBe(
      "1 posted in the last hour · 3 waiting over 2h · 2 high intent · win rate 20%, PKR 45,000"
    );
  });
});

describe("leadFlags", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  const flags = (status: string, createdAt: string, followUpAt?: string) =>
    leadFlags({ status, createdAt, followUpAt }, now);

  it("flags a new lead waiting over two hours", () => {
    expect(flags("new", "2026-12-10T09:00:00Z").waiting).toBe(true);
    expect(flags("new", "2026-12-10T11:00:00Z").waiting).toBe(false);
  });
  it("flags a contacted lead whose follow-up time has passed", () => {
    expect(flags("contacted", "2026-12-01T00:00:00Z", "2026-12-10T11:00:00Z")).toEqual({
      waiting: false,
      followUpDue: true,
    });
    expect(flags("contacted", "2026-12-01T00:00:00Z", "2026-12-11T00:00:00Z").followUpDue).toBe(false);
  });
});