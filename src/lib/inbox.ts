/** Decisions behind the Leads inbox, kept free of React so they can be tested. */
import type { LeadItem } from "@/components/leads/types";

export type ViewId = "hot" | "new" | "followups" | "won" | "lost" | "all";

export const VIEWS: Array<{ id: ViewId; label: string; hint: string }> = [
  { id: "hot", label: "Hot now", hint: "Uncontacted, posted in the last 24h, freshest first" },
  { id: "new", label: "All new", hint: "Every uncontacted lead" },
  { id: "followups", label: "Follow-ups due", hint: "Contacted leads whose follow-up time has passed" },
  { id: "won", label: "Won", hint: "Closed deals" },
  { id: "lost", label: "Lost", hint: "Closed without a sale" },
  { id: "all", label: "Everything", hint: "No view restriction" },
];

export const CITIES = [
  "all",
  "Lahore",
  "Karachi",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
];

export const STAGES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
  { id: "dismissed", label: "Dismissed" },
] as const;

export interface LeadFilters {
  status: string;
  city: string;
  category: string;
  sourceGroup: string;
  source: string;
  watchlist: string;
  assignee: string;
  datePreset: string;
  dateFrom: string;
  dateTo: string;
  minBudget: string;
  maxBudget: string;
  minScore: number;
  hasBudgetOnly: boolean;
}

export const DEFAULT_FILTERS: LeadFilters = {
  status: "all",
  city: "all",
  category: "all",
  sourceGroup: "all",
  source: "all",
  watchlist: "all",
  assignee: "all",
  datePreset: "all",
  dateFrom: "",
  dateTo: "",
  minBudget: "",
  maxBudget: "",
  minScore: 50,
  hasBudgetOnly: false,
};

/** Query for GET /api/leads. Category and source group are filtered in the browser. */
export function buildLeadQuery(
  view: ViewId,
  f: LeadFilters,
  sortBy: string
): URLSearchParams {
  const params = new URLSearchParams();
  // The view drives status and freshness; the stage filter refines "Everything".
  if (view === "hot") {
    params.set("status", "new");
    params.set("maxAgeHours", "24");
  } else if (view === "new") params.set("status", "new");
  else if (view === "followups") params.set("followUpDue", "true");
  else if (view === "won" || view === "lost") params.set("status", view);
  else if (f.status !== "all") params.set("status", f.status);
  if (f.city !== "all") params.set("city", f.city);
  if (f.source !== "all") params.set("source", f.source);
  if (f.watchlist !== "all") params.set("watchlistId", f.watchlist);
  if (f.assignee !== "all") params.set("assignedTo", f.assignee);
  if (f.dateFrom) params.set("dateFrom", f.dateFrom);
  if (f.dateTo) params.set("dateTo", f.dateTo);
  if (f.minBudget) params.set("minBudget", f.minBudget);
  if (f.maxBudget) params.set("maxBudget", f.maxBudget);
  if (f.hasBudgetOnly) params.set("hasBudget", "true");
  params.set("sortBy", sortBy);
  params.set("minScore", String(f.minScore));
  return params;
}

export function applyClientFilters<T extends LeadItem>(
  leads: T[],
  f: LeadFilters,
  search: string
): T[] {
  const q = search.trim().toLowerCase();
  return leads.filter((l) => {
    if (f.category !== "all" && l.extractedCategory !== f.category) return false;
    if (f.sourceGroup === "youtube" && !l.source.startsWith("youtube")) return false;
    if (f.sourceGroup === "facebook" && !l.source.startsWith("facebook")) return false;
    if (
      f.sourceGroup === "social" &&
      !/social lead finder/i.test(l.watchlistName ?? "")
    ) {
      return false;
    }
    if (!q) return true;
    return `${l.title} ${l.body} ${l.extractedProduct ?? ""} ${l.extractedCategory ?? ""} ${l.extractedCity ?? ""} ${l.source} ${l.authorHandle}`
      .toLowerCase()
      .includes(q);
  });
}

/** Number shown on the Filters button: one per control that differs from default. */
export function countActiveFilters(view: ViewId, f: LeadFilters): number {
  return [
    view === "all" && f.status !== "all",
    f.city !== "all",
    f.category !== "all",
    f.sourceGroup !== "all" || f.source !== "all",
    f.watchlist !== "all",
    f.assignee !== "all",
    f.datePreset !== "all" || f.dateFrom !== "" || f.dateTo !== "",
    f.minBudget !== "",
    f.maxBudget !== "",
    f.minScore !== DEFAULT_FILTERS.minScore,
    f.hasBudgetOnly,
  ].filter(Boolean).length;
}

/** Why the list changed; it decides what happens to the open lead. */
export type LoadReason = "load" | "refresh" | "filter" | "action";

export function resolveSelection({
  prevIds,
  nextIds,
  selectedId,
  reason,
}: {
  prevIds: number[];
  nextIds: number[];
  selectedId: number | null;
  reason: LoadReason;
}): number | null {
  const first = nextIds[0] ?? null;
  if (reason === "load" || selectedId === null) return first;
  // A background refresh must never pull a lead away while it is being read.
  if (reason === "refresh" || nextIds.includes(selectedId)) return selectedId;
  if (reason === "filter") return first;

  const at = prevIds.indexOf(selectedId);
  const neighbours =
    at === -1 ? [] : [...prevIds.slice(at + 1), ...prevIds.slice(0, at).reverse()];
  return neighbours.find((id) => nextIds.includes(id)) ?? first;
}

export function summaryLine(c: {
  fresh: number;
  slaOverdue: number;
  highIntent: number;
  winRatePct: number;
  revenuePkr: number;
}): string {
  return `${c.fresh} posted in the last hour · ${c.slaOverdue} waiting over 2h · ${c.highIntent} high intent · win rate ${c.winRatePct}%, PKR ${c.revenuePkr.toLocaleString("en-US")}`;
}

const WAITING_MS = 2 * 60 * 60 * 1000;

export function leadFlags(
  lead: { status: string; createdAt: string; followUpAt?: string | null },
  now = Date.now()
): { waiting: boolean; followUpDue: boolean } {
  return {
    waiting: lead.status === "new" && now - Date.parse(lead.createdAt) > WAITING_MS,
    followUpDue:
      lead.status === "contacted" &&
      !!lead.followUpAt &&
      Date.parse(lead.followUpAt) <= now,
  };
}
