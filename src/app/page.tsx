"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  Calendar,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Kanban,
  LayoutList,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table as TableIcon,
  Trophy,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import {
  LeadCard,
  type LeadItem,
  type LeadOutcome,
  type TemplateOption,
} from "@/components/LeadCard";
import {
  FreshnessChip,
  ScoreMeter,
  SourceHealthBanner,
  type SourceHealthItem,
} from "@/components/lead-ui";
import { Skeleton } from "@/components/ui/skeleton";
import { SOURCE_OPTIONS, sourceLabel } from "@/lib/sources";
import { cn } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface WatchlistOption {
  id: number;
  name: string;
}

const CITIES = [
  "all",
  "Lahore",
  "Karachi",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
];

const STAGES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
  { id: "dismissed", label: "Dismissed" },
] as const;

const SORT_ITEMS = {
  hot: "Sort: Hottest (score x freshness)",
  score_desc: "Sort: Highest Intent Score",
  newest: "Sort: Newest First",
  budget_desc: "Sort: Highest Budget (PKR)",
};
const STAGE_ITEMS: Record<string, string> = {
  all: "All stages",
  new: "New",
  contacted: "Contacted",
  won: "Won",
  lost: "Lost",
  dismissed: "Dismissed",
};
const CITY_ITEMS: Record<string, string> = Object.fromEntries(
  CITIES.map((c) => [c, c === "all" ? "All cities" : c])
);
const SOURCE_ITEMS: Record<string, string> = {
  all: "All sources",
  ...Object.fromEntries(SOURCE_OPTIONS.map((o) => [o.id, o.label])),
};
const ASSIGNEE_ITEMS: Record<string, string> = {
  all: "All operators",
  Ali: "Ali",
  Sara: "Sara",
  Usman: "Usman",
};
const DATE_ITEMS: Record<string, string> = {
  all: "All time",
  today: "Today",
  "7d": "Last 7 days",
  "30d": "Last 30 days",
  custom: "Custom range",
};

type ViewId = "hot" | "new" | "followups" | "won" | "lost" | "all";

const VIEWS: Array<{ id: ViewId; label: string; hint: string }> = [
  { id: "hot", label: "Hot now", hint: "Uncontacted, posted in the last 24h, freshest first" },
  { id: "new", label: "All new", hint: "Every uncontacted lead" },
  { id: "followups", label: "Follow-ups due", hint: "Contacted leads whose follow-up time has passed" },
  { id: "won", label: "Won", hint: "Closed deals" },
  { id: "lost", label: "Lost", hint: "Closed without a sale" },
  { id: "all", label: "Everything", hint: "No view restriction" },
];

interface Counts {
  all: number;
  hot: number;
  fresh: number;
  new: number;
  slaOverdue: number;
  followUpsDue: number;
  contacted: number;
  won: number;
  lost: number;
  highIntent: number;
  winRatePct: number;
  revenuePkr: number;
}

export default function LeadFeedPage() {
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [watchlists, setWatchlists] = useState<WatchlistOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [watchlistFilter, setWatchlistFilter] = useState("all");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [minScore, setMinScore] = useState(50);
  const [datePreset, setDatePreset] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [minBudget, setMinBudget] = useState("");
  const [maxBudget, setMaxBudget] = useState("");
  const [hasBudgetOnly, setHasBudgetOnly] = useState(false);
  const [sortBy, setSortBy] = useState("hot");
  const [searchQuery, setSearchQuery] = useState("");
  const [view, setView] = useState<ViewId>("hot");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [healthProblems, setHealthProblems] = useState<SourceHealthItem[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);

  function applyDatePreset(preset: string) {
    setDatePreset(preset);
    if (preset === "all") {
      setDateFrom("");
      setDateTo("");
      return;
    }
    const now = new Date();
    const toStr = now.toISOString().slice(0, 10);
    const from = new Date(now);
    if (preset === "7d") from.setDate(now.getDate() - 7);
    if (preset === "30d") from.setDate(now.getDate() - 30);
    setDateFrom(from.toISOString().slice(0, 10));
    setDateTo(toStr);
  }

  function resetAllFilters() {
    setStatusFilter("all");
    setCityFilter("all");
    setSourceFilter("all");
    setWatchlistFilter("all");
    setAssigneeFilter("all");
    setMinScore(50);
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
    setMinBudget("");
    setMaxBudget("");
    setHasBudgetOnly(false);
    setSortBy("hot");
    setSearchQuery("");
    setView("hot");
  }

  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const params = new URLSearchParams();
      // The quick view drives status / freshness; the Stage filter refines "everything".
      if (view === "hot") {
        params.set("status", "new");
        params.set("maxAgeHours", "24");
      } else if (view === "new") params.set("status", "new");
      else if (view === "followups") params.set("followUpDue", "true");
      else if (view === "won" || view === "lost") params.set("status", view);
      else if (statusFilter !== "all") params.set("status", statusFilter);
      if (cityFilter !== "all") params.set("city", cityFilter);
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      if (watchlistFilter !== "all") params.set("watchlistId", watchlistFilter);
      if (assigneeFilter !== "all") params.set("assignedTo", assigneeFilter);
      if (dateFrom) params.set("dateFrom", dateFrom);
      if (dateTo) params.set("dateTo", dateTo);
      if (minBudget) params.set("minBudget", minBudget);
      if (maxBudget) params.set("maxBudget", maxBudget);
      if (hasBudgetOnly) params.set("hasBudget", "true");
      if (sortBy) params.set("sortBy", sortBy);
      params.set("minScore", String(minScore));

      const [leadsRes, wlRes, countsRes, healthRes, tplRes] = await Promise.all([
        fetch(`/api/leads?${params.toString()}`),
        fetch("/api/watchlists"),
        fetch("/api/leads/counts"),
        fetch("/api/health"),
        fetch("/api/templates"),
      ]);

      if (leadsRes.ok) {
        const data = await leadsRes.json();
        setLeads(data.leads ?? []);
      }
      if (wlRes.ok) {
        const wlData = await wlRes.json();
        setWatchlists(wlData.watchlists ?? []);
      }
      if (countsRes.ok) setCounts(await countsRes.json());
      if (healthRes.ok) {
        const h = await healthRes.json();
        setHealthProblems(h.problems ?? []);
      }
      if (tplRes.ok) {
        const t = await tplRes.json();
        setTemplates(t.templates ?? []);
      }
      setUpdatedAt(new Date());
    } finally {
      setLoading(false);
    }
  }, [
    view,
    statusFilter,
    cityFilter,
    sourceFilter,
    watchlistFilter,
    assigneeFilter,
    minScore,
    dateFrom,
    dateTo,
    minBudget,
    maxBudget,
    hasBudgetOnly,
    sortBy,
  ]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Intent decays fast, so keep the queue fresh without a manual refresh.
  useEffect(() => {
    const t = setInterval(() => loadData(true), 60_000);
    return () => clearInterval(t);
  }, [loadData]);

  async function handleStatusChange(id: number, status: string) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status } : l))
      );
      loadData(true);
    }
  }

  async function handleClose(id: number, outcome: LeadOutcome) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(outcome),
    });
    if (res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, ...outcome } : l))
      );
      loadData(true);
    }
  }

  async function handleNotesSave(id: number, notes: string) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ notes }),
    });
    if (res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, notes } : l))
      );
    }
  }

  async function handleFollowUpSchedule(id: number) {
    const followUpAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ followUpAt }),
    });
    if (res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, followUpAt } : l))
      );
    }
  }

  async function handleHandoff(id: number, templateId?: number) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordHandoff: true, replyTemplateId: templateId }),
    });
    if (res.ok) {
      const data = await res.json();
      setLeads((prev) =>
        prev.map((l) =>
          l.id === id
            ? { ...l, handoffCount: data.lead?.handoffCount ?? (l.handoffCount ?? 0) + 1 }
            : l
        )
      );
    }
  }

  async function handleAssign(id: number, assignedTo: string | null) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assignedTo }),
    });
    if (res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, assignedTo } : l))
      );
    }
  }

  async function handleCopyReply(lead: LeadItem) {
    if (!lead.suggestedReply) return;
    await navigator.clipboard.writeText(lead.suggestedReply);
    setCopiedId(lead.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return leads;
    return leads.filter((l) =>
      `${l.title} ${l.body} ${l.extractedProduct ?? ""} ${l.extractedCity ?? ""}`
        .toLowerCase()
        .includes(q)
    );
  }, [leads, searchQuery]);

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      if (res.ok) await loadData();
    } finally {
      setSeeding(false);
    }
  }

  function handleExportCsv() {
    const headers = [
      "ID",
      "Score",
      "Status",
      "Source",
      "City",
      "BudgetPKR",
      "Product",
      "Title",
      "URL",
    ];
    const escapeCell = (val: string | number | null | undefined) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredLeads.map((l) =>
      [
        l.id,
        l.intentScore,
        l.status,
        l.source,
        l.extractedCity,
        l.budgetPkr,
        l.extractedProduct,
        l.title,
        l.url,
      ]
        .map(escapeCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pakistan-buyer-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  const stats = useMemo(() => {
    const total = filteredLeads.length;
    const highIntent = filteredLeads.filter((l) => l.intentScore >= 80).length;
    const fresh = filteredLeads.filter((l) => l.status === "new").length;
    const contactedOrWon = filteredLeads.filter(
      (l) => l.status === "contacted" || l.status === "won"
    ).length;
    return { total, highIntent, fresh, contactedOrWon };
  }, [filteredLeads]);

  return (
    <Nav>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Lead Feed</h1>
            <p className="text-sm text-muted-foreground">
              Buyers asking for what you sell, ranked by intent and freshness.
              {updatedAt && (
                <span className="ml-1 text-xs">
                  Updated {updatedAt.toLocaleTimeString()} · auto-refreshes every minute
                </span>
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleExportCsv}
              disabled={filteredLeads.length === 0}
            >
              <Download className="mr-1.5 size-3.5" />
              Export CSV
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData()}
              disabled={loading}
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              Refresh
            </Button>
            <Button size="sm" render={<Link href="/watchlists" />}>
              Manage Watchlists
            </Button>
          </div>
        </div>

        <SourceHealthBanner problems={healthProblems} />

        {/* KPI strip: what needs action first */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className={cn((counts?.fresh ?? 0) > 0 && "border-emerald-500/40")}>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Flame className="size-3.5 text-emerald-600" />
                Posted in the last hour
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">{counts?.fresh ?? "-"}</CardTitle>
            </CardHeader>
          </Card>
          <Card className={cn((counts?.slaOverdue ?? 0) > 0 && "border-destructive/50")}>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <BellRing className="size-3.5 text-destructive" />
                Waiting over 2h
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">{counts?.slaOverdue ?? "-"}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>High intent, uncontacted (80+)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{counts?.highIntent ?? "-"}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1.5">
                <Trophy className="size-3.5" />
                Win rate · closed revenue
              </CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {counts ? `${counts.winRatePct}%` : "-"}
                <span className="ml-2 text-sm font-normal text-muted-foreground">
                  PKR {(counts?.revenuePkr ?? 0).toLocaleString()}
                </span>
              </CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Quick views */}
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lead views">
          {VIEWS.map((v) => {
            const n =
              v.id === "followups"
                ? counts?.followUpsDue
                : v.id === "all"
                  ? counts?.all
                  : counts?.[v.id];
            const active = view === v.id;
            return (
              <Button
                key={v.id}
                role="tab"
                aria-selected={active}
                size="sm"
                title={v.hint}
                variant={active ? "default" : "outline"}
                onClick={() => {
                  setView(v.id);
                  setStatusFilter("all");
                }}
                className="gap-2"
              >
                {v.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[11px] tabular-nums",
                    active ? "bg-primary-foreground/20" : "bg-muted"
                  )}
                >
                  {n ?? "-"}
                </span>
              </Button>
            );
          })}
        </div>

        {/* Filter Bar */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              Filters & Date Range
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={resetAllFilters}
              className="h-7 gap-1.5 text-xs"
            >
              <RotateCcw className="size-3" />
              Reset Filters
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-3">
              <div className="relative md:col-span-2">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search leads by product, city, or keyword..."
                  className="pl-9"
                />
              </div>
              <Select
                items={SORT_ITEMS}
                value={sortBy}
                onValueChange={(v) => setSortBy(v ?? "hot")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hot">Sort: Hottest (score x freshness)</SelectItem>
                  <SelectItem value="score_desc">Sort: Highest Intent Score</SelectItem>
                  <SelectItem value="newest">Sort: Newest First</SelectItem>
                  <SelectItem value="budget_desc">Sort: Highest Budget (PKR)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label>
                  Stage{view !== "all" && " (set by view)"}
                </Label>
                <Select
                  items={STAGE_ITEMS}
                  disabled={view !== "all"}
                  value={statusFilter}
                  onValueChange={(v) => setStatusFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All stages" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All stages</SelectItem>
                    {STAGES.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>City</Label>
                <Select
                  items={CITY_ITEMS}
                  value={cityFilter}
                  onValueChange={(v) => setCityFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All cities" />
                  </SelectTrigger>
                  <SelectContent>
                    {CITIES.map((city) => (
                      <SelectItem key={city} value={city}>
                        {city === "all" ? "All cities" : city}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Source</Label>
                <Select
                  items={SOURCE_ITEMS}
                  value={sourceFilter}
                  onValueChange={(v) => setSourceFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All sources" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All sources</SelectItem>
                    {SOURCE_OPTIONS.map((o) => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Watchlist</Label>
                <Select
                  items={{
                    all: "All watchlists",
                    ...Object.fromEntries(
                      watchlists.map((w) => [String(w.id), w.name])
                    ),
                  }}
                  value={watchlistFilter}
                  onValueChange={(v) => setWatchlistFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All watchlists" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All watchlists</SelectItem>
                    {watchlists.map((wl) => (
                      <SelectItem key={wl.id} value={String(wl.id)}>
                        {wl.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Assignee</Label>
                <Select
                  items={ASSIGNEE_ITEMS}
                  value={assigneeFilter}
                  onValueChange={(v) => setAssigneeFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All operators" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All operators</SelectItem>
                    <SelectItem value="Ali">Ali</SelectItem>
                    <SelectItem value="Sara">Sara</SelectItem>
                    <SelectItem value="Usman">Usman</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <Label>Min Score</Label>
                  <span className="font-mono text-xs text-muted-foreground">
                    {minScore}
                  </span>
                </div>
                <Slider
                  value={[minScore]}
                  min={0}
                  max={100}
                  step={5}
                  onValueChange={(val) => {
                    const next = Array.isArray(val) ? val[0] : val;
                    if (typeof next === "number") setMinScore(next);
                  }}
                />
              </div>
            </div>

            {/* Date Range & Budget Filters */}
            <div className="grid gap-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-6">
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1">
                  <Calendar className="size-3.5 text-muted-foreground" />
                  Date Range
                </Label>
                <Select
                  items={DATE_ITEMS}
                  value={datePreset}
                  onValueChange={(v) => applyDatePreset(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All time</SelectItem>
                    <SelectItem value="today">Today</SelectItem>
                    <SelectItem value="7d">Last 7 days</SelectItem>
                    <SelectItem value="30d">Last 30 days</SelectItem>
                    <SelectItem value="custom">Custom range</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="date-from">From Date</Label>
                <Input
                  id="date-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setDateFrom(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="date-to">To Date</Label>
                <Input
                  id="date-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => {
                    setDatePreset("custom");
                    setDateTo(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="min-budget">Min Budget (PKR)</Label>
                <Input
                  id="min-budget"
                  type="number"
                  placeholder="e.g. 5000"
                  value={minBudget}
                  onChange={(e) => setMinBudget(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="max-budget">Max Budget (PKR)</Label>
                <Input
                  id="max-budget"
                  type="number"
                  placeholder="e.g. 100000"
                  value={maxBudget}
                  onChange={(e) => setMaxBudget(e.target.value)}
                />
              </div>

              <div className="flex items-end pb-2">
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="has-budget"
                    checked={hasBudgetOnly}
                    onCheckedChange={(c) => setHasBudgetOnly(Boolean(c))}
                  />
                  <Label
                    htmlFor="has-budget"
                    className="cursor-pointer text-xs font-normal"
                  >
                    Has PKR budget
                  </Label>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Views: Kanban, Table, and Detailed Feed */}
        {loading ? (
          <div className="grid gap-4" aria-busy="true" aria-label="Loading leads">
            {[0, 1, 2].map((i) => (
              <Card key={i}>
                <CardContent className="space-y-3 pt-6">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-16 w-full" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : filteredLeads.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                {view === "hot"
                  ? "No hot leads right now"
                  : view === "followups"
                    ? "No follow-ups are due"
                    : "No matching leads"}
              </CardTitle>
              <CardDescription>
                {view === "hot" || view === "followups"
                  ? "Nothing needs action. Check All new or Everything, or run a watchlist to scan for fresh buyers."
                  : "Create a watchlist and click Run Now to scan Reddit, OLX, Facebook, Telegram and more, or load sample Pakistani buyer leads."}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button render={<Link href="/watchlists" />}>
                Create First Watchlist
              </Button>
              <Button
                variant="outline"
                onClick={handleSeedDemo}
                disabled={seeding}
              >
                <Sparkles className="mr-1.5 size-3.5" />
                {seeding ? "Loading..." : "Load Demo Data"}
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Tabs defaultValue="feed" className="space-y-4">
            <TabsList>
              <TabsTrigger value="kanban" className="gap-1.5">
                <Kanban className="size-3.5" />
                Kanban Stages
              </TabsTrigger>
              <TabsTrigger value="table" className="gap-1.5">
                <TableIcon className="size-3.5" />
                Table View
              </TabsTrigger>
              <TabsTrigger value="feed" className="gap-1.5">
                <LayoutList className="size-3.5" />
                Detailed Feed
              </TabsTrigger>
            </TabsList>

            {/* Kanban View by Stage */}
            <TabsContent value="kanban">
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                {STAGES.map((stage) => {
                  const stageLeads = filteredLeads.filter(
                    (l) => l.status === stage.id
                  );
                  return (
                    <div
                      key={stage.id}
                      className="flex flex-col gap-3 rounded-lg border bg-muted/30 p-3"
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="text-sm font-medium">
                          {stage.label}
                        </span>
                        <Badge variant="secondary" className="tabular-nums">
                          {stageLeads.length}
                        </Badge>
                      </div>

                      <div className="flex flex-col gap-3">
                        {stageLeads.length === 0 ? (
                          <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                            No leads in {stage.label}
                          </div>
                        ) : (
                          stageLeads.map((lead) => (
                            <Card key={lead.id} className="gap-2">
                              <CardHeader className="space-y-2 p-3 pb-1">
                                <div className="flex items-center justify-between gap-1">
                                  <ScoreMeter score={lead.intentScore} />
                                  <FreshnessChip
                                    minutes={lead.ageMinutes}
                                    tier={lead.freshness}
                                  />
                                </div>
                                <CardTitle className="line-clamp-2 text-sm leading-snug">
                                  {lead.title ||
                                    lead.extractedProduct ||
                                    "Buyer Lead"}
                                </CardTitle>
                              </CardHeader>

                              <CardContent className="space-y-2.5 p-3 pt-1">
                                <div className="flex flex-wrap gap-1">
                                  <Badge variant="outline" className="text-[11px]">
                                    {sourceLabel(lead.source)}
                                  </Badge>
                                  {lead.extractedCity && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[11px]"
                                    >
                                      {lead.extractedCity}
                                    </Badge>
                                  )}
                                  {lead.budgetPkr && (
                                    <Badge
                                      variant="secondary"
                                      className="text-[11px] tabular-nums"
                                    >
                                      PKR {lead.budgetPkr.toLocaleString()}
                                    </Badge>
                                  )}
                                </div>

                                <div className="space-y-1.5">
                                  <Select
                                    value={lead.status}
                                    onValueChange={(next) => {
                                      if (next)
                                        handleStatusChange(lead.id, next);
                                    }}
                                  >
                                    <SelectTrigger
                                      size="sm"
                                      className="w-full text-xs"
                                    >
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {STAGES.map((s) => (
                                        <SelectItem key={s.id} value={s.id}>
                                          Stage: {s.label}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>

                                  <div className="flex items-center justify-between gap-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2 text-xs"
                                      onClick={() => handleCopyReply(lead)}
                                    >
                                      <Copy className="mr-1 size-3" />
                                      {copiedId === lead.id
                                        ? "Copied"
                                        : "Copy Reply"}
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-7 px-2 text-xs"
                                      render={
                                        <a
                                          href={lead.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                        />
                                      }
                                    >
                                      <ExternalLink className="size-3" />
                                    </Button>
                                  </div>
                                </div>
                              </CardContent>
                            </Card>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            {/* Table View */}
            <TabsContent value="table">
              <Card>
                <CardContent className="pt-6">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Score</TableHead>
                        <TableHead>Age</TableHead>
                        <TableHead>Lead / Post</TableHead>
                        <TableHead>Source</TableHead>
                        <TableHead>City</TableHead>
                        <TableHead>Budget</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredLeads.map((lead) => (
                        <TableRow key={lead.id}>
                          <TableCell>
                            <ScoreMeter score={lead.intentScore} />
                          </TableCell>
                          <TableCell>
                            <FreshnessChip
                              minutes={lead.ageMinutes}
                              tier={lead.freshness}
                            />
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <p className="truncate font-medium">
                              {lead.title || lead.extractedProduct || "Lead"}
                            </p>
                            <p className="truncate text-xs text-muted-foreground">
                              {lead.authorHandle}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
                          </TableCell>
                          <TableCell>{lead.extractedCity ?? "—"}</TableCell>
                          <TableCell className="tabular-nums">
                            {lead.budgetPkr
                              ? `PKR ${lead.budgetPkr.toLocaleString()}`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={lead.status}
                              onValueChange={(next) => {
                                if (next) handleStatusChange(lead.id, next);
                              }}
                            >
                              <SelectTrigger size="sm" className="w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {STAGES.map((s) => (
                                  <SelectItem key={s.id} value={s.id}>
                                    {s.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleCopyReply(lead)}
                              >
                                <Copy className="mr-1 size-3" />
                                {copiedId === lead.id ? "Copied" : "Reply"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                render={
                                  <a
                                    href={lead.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  />
                                }
                              >
                                <ExternalLink className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>

            {/* Detailed Feed View */}
            <TabsContent value="feed">
              <div className="grid gap-4">
                {filteredLeads.map((lead) => (
                  <LeadCard
                    key={lead.id}
                    lead={lead}
                    onStatusChange={handleStatusChange}
                    onNotesSave={handleNotesSave}
                    onFollowUpSchedule={handleFollowUpSchedule}
                    onHandoff={handleHandoff}
                    onAssign={handleAssign}
                    onClose={handleClose}
                    templates={templates}
                  />
                ))}
              </div>
            </TabsContent>
          </Tabs>
        )}
      </div>
    </Nav>
  );
}
