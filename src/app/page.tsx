"use client";

import { SaveToDriveButton } from "@/components/SaveToDriveButton";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  BellRing,
  Calendar,
  Copy,
  Download,
  ExternalLink,
  Flame,
  GripVertical,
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
import { cn } from "@/lib/utils";
import { LeadHunterBar } from "@/components/LeadHunterBar";
import { SOURCE_OPTIONS, sourceLabel } from "@/lib/sources";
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
import { ScrollArea } from "@/components/ui/scroll-area";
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
  const [view, setView] = useState<ViewId>("hot");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [healthProblems, setHealthProblems] = useState<SourceHealthItem[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sourceGroup, setSourceGroup] = useState<
    "all" | "youtube" | "facebook" | "social"
  >("all");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(true);
  const [scanningAll, setScanningAll] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [draggedLeadId, setDraggedLeadId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [continuousHunt, setContinuousHunt] = useState(false);
  const [hunting, setHunting] = useState(false);
  const [lastHuntAt, setLastHuntAt] = useState<string | null>(null);
  const [lastHuntSummary, setLastHuntSummary] = useState<string | null>(null);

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

  async function handleScanAll() {
    if (watchlists.length === 0) return;
    setScanningAll(true);
    try {
      await Promise.all(
        watchlists.map((wl) =>
          fetch(`/api/watchlists/${wl.id}/poll`, { method: "POST" })
        )
      );
      setTimeout(() => {
        loadData();
      }, 3000);
    } finally {
      setScanningAll(false);
    }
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
    setView("hot");
    setSearchQuery("");
    setCategoryFilter("all");
    setSourceGroup("all");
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

  const runSocialHunt = useCallback(async () => {
    setHunting(true);
    try {
      const res = await fetch("/api/social-lead-finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setLastHuntAt(new Date().toISOString());
        const enrichRes = await fetch("/api/leads/enrich-contacts", {
          method: "POST",
        });
        const enrich = enrichRes.ok
          ? await enrichRes.json().catch(() => ({}))
          : {};
        setLastHuntSummary(
          `+${data.leadsCreated ?? 0} leads · ${data.signalsQueued ?? 0} signals · contacts filled ${enrich.updated ?? 0}`
        );
        await loadData();
      } else {
        setLastHuntSummary(data.error || "Hunt failed");
      }
    } finally {
      setHunting(false);
    }
  }, [loadData]);

  useEffect(() => {
    if (!continuousHunt) return;
    let cancelled = false;
    const tick = async () => {
      if (cancelled) return;
      await runSocialHunt();
    };
    void tick();
    const huntId = setInterval(() => {
      void tick();
    }, 15 * 60 * 1000);
    const refreshId = setInterval(() => {
      if (!cancelled) void loadData();
    }, 30_000);
    return () => {
      cancelled = true;
      clearInterval(huntId);
      clearInterval(refreshId);
    };
    // Intentionally only rebinds when continuous mode toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [continuousHunt]);

  async function handleStatusChange(id: number, status: string) {
    const previousStatus = leads.find((l) => l.id === id)?.status;
    if (!previousStatus || previousStatus === status) return;

    setLeads((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status } : l))
    );

    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      setLeads((prev) =>
        prev.map((l) => (l.id === id ? { ...l, status: previousStatus } : l))
      );
    } else {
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

  const categoryOptions = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.extractedCategory?.trim()) set.add(l.extractedCategory.trim());
    }
    return ["all", ...Array.from(set).sort()];
  }, [leads]);

  const filteredLeads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return leads.filter((l) => {
      if (categoryFilter !== "all" && l.extractedCategory !== categoryFilter) {
        return false;
      }
      if (sourceGroup === "youtube" && !l.source.startsWith("youtube")) {
        return false;
      }
      if (sourceGroup === "facebook" && !l.source.startsWith("facebook")) {
        return false;
      }
      if (
        sourceGroup === "social" &&
        !/social lead finder/i.test(l.watchlistName ?? "")
      ) {
        return false;
      }
      if (!q) return true;
      return `${l.title} ${l.body} ${l.extractedProduct ?? ""} ${l.extractedCategory ?? ""} ${l.extractedCity ?? ""} ${l.source} ${l.authorHandle}`
        .toLowerCase()
        .includes(q);
    });
  }, [leads, searchQuery, categoryFilter, sourceGroup]);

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
    const youtube = filteredLeads.filter((l) =>
      l.source.startsWith("youtube")
    ).length;
    const facebook = filteredLeads.filter((l) =>
      l.source.startsWith("facebook")
    ).length;
    return { total, highIntent, fresh, contactedOrWon, youtube, facebook };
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
            <SaveToDriveButton />
            <Button
              variant="outline"
              size="sm"
              onClick={() => loadData()}
              disabled={loading}
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={handleScanAll}
              disabled={scanningAll || watchlists.length === 0}
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${scanningAll ? "animate-spin" : ""}`}
              />
              {scanningAll ? "Scanning..." : "Scan watchlists"}
            </Button>
            <Button size="sm" variant="secondary" render={<Link href="/watchlists" />}>
              Watchlists
            </Button>
          </div>
        </div>

        <LeadHunterBar
          continuous={continuousHunt}
          hunting={hunting}
          lastHuntAt={lastHuntAt}
          lastSummary={lastHuntSummary}
          onToggleContinuous={() => setContinuousHunt((v) => !v)}
          onHuntOnce={() => void runSocialHunt()}
          onRefresh={() => void loadData()}
        />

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

        {/* Source split for the current result set */}
        <div className="grid grid-cols-2 divide-y divide-border/80 overflow-hidden rounded-xl border border-border/80 bg-card lg:grid-cols-6 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Matching
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {stats.total}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              High Intent
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums text-primary">
              {stats.highIntent}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              New
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {stats.fresh}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Pipeline
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {stats.contactedOrWon}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              YouTube
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {stats.youtube}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Facebook
            </p>
            <p className="mt-1 font-mono text-xl font-semibold tabular-nums">
              {stats.facebook}
            </p>
          </div>
        </div>

        {/* Filter Bar — primary filters always visible */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              Filters · broader lead view
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className="h-7 gap-1.5 text-xs"
              >
                {showAdvancedFilters ? "Hide extras" : "Date & budget"}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={resetAllFilters}
                className="h-7 gap-1.5 text-xs"
              >
                <RotateCcw className="size-3" />
                Reset
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", "All sources"],
                  ["youtube", "YouTube"],
                  ["facebook", "Facebook"],
                  ["social", "Social Finder"],
                ] as const
              ).map(([id, label]) => (
                <Button
                  key={id}
                  size="sm"
                  variant={sourceGroup === id ? "default" : "outline"}
                  onClick={() => {
                    setSourceGroup(id);
                    setSourceFilter("all");
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div className="relative md:col-span-2">
                <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search product, category, city, author, source…"
                  className="pl-9"
                />
              </div>
              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v ?? "hot")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hot">Hottest (score x freshness)</SelectItem>
                  <SelectItem value="score_desc">Highest intent score</SelectItem>
                  <SelectItem value="newest">Newest first</SelectItem>
                  <SelectItem value="budget_desc">Highest budget (PKR)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <div className="space-y-1.5">
                <Label>
                  Stage{view !== "all" && " (set by view)"}
                </Label>
                <Select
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
                <Label>Category</Label>
                <Select
                  value={categoryFilter}
                  onValueChange={(v) => setCategoryFilter(v ?? "all")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All categories" />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryOptions.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat === "all" ? "All categories" : cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Exact source</Label>
                <Select
                  value={sourceFilter}
                  onValueChange={(v) => {
                    setSourceFilter(v ?? "all");
                    setSourceGroup("all");
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="All sources" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All sources</SelectItem>
                    {SOURCE_OPTIONS.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.shortLabel}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Watchlist</Label>
                <Select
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

            {showAdvancedFilters && (
              <div className="grid gap-4 border-t pt-4 sm:grid-cols-2 lg:grid-cols-6">
                <div className="space-y-1.5">
                  <Label>Assignee</Label>
                  <Select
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

                <div className="space-y-1.5">
                  <Label className="flex items-center gap-1">
                    <Calendar className="size-3.5 text-muted-foreground" />
                    Date Range
                  </Label>
                  <Select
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

                <div className="flex items-end pb-2 lg:col-span-6">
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
                      Has PKR budget only
                    </Label>
                  </div>
                </div>
              </div>
            )}

            <p className="text-xs text-muted-foreground">
              Showing {filteredLeads.length} lead
              {filteredLeads.length === 1 ? "" : "s"}
              {sourceGroup !== "all" ? ` · ${sourceGroup}` : ""}
              {categoryFilter !== "all" ? ` · ${categoryFilter}` : ""}
            </p>
          </CardContent>
        </Card>

        {/* Views: Kanban, Table, and Detailed Feed */}
        {loading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="animate-pulse space-y-3 rounded-xl border border-border/80 bg-card p-6"
              >
                <div className="flex items-center gap-2">
                  <div className="h-5 w-20 rounded-md bg-muted" />
                  <div className="h-5 w-24 rounded-md bg-muted" />
                  <div className="h-5 w-32 rounded-md bg-muted" />
                </div>
                <div className="h-5 w-2/3 rounded-md bg-muted" />
                <div className="h-4 w-full rounded-md bg-muted/70" />
                <div className="h-4 w-4/5 rounded-md bg-muted/70" />
              </div>
            ))}
          </div>
        ) : filteredLeads.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">No matching leads</CardTitle>
              <CardDescription>
                Start continuous YT + Facebook hunting above, loosen filters, or
                scan watchlists. You can also load sample leads to preview the
                pipeline.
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
          <Tabs defaultValue="kanban" className="space-y-4">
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
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {STAGES.map((stage) => {
                  const stageLeads = filteredLeads.filter(
                    (l) => l.status === stage.id
                  );
                  const isDropTarget = dragOverStage === stage.id;
                  return (
                    <div
                      key={stage.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverStage !== stage.id) {
                          setDragOverStage(stage.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null
                          )
                        ) {
                          setDragOverStage((prev) =>
                            prev === stage.id ? null : prev
                          );
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const rawId = e.dataTransfer.getData("text/plain");
                        const id =
                          draggedLeadId ?? (rawId ? Number(rawId) : null);
                        setDragOverStage(null);
                        setDraggedLeadId(null);
                        if (id != null && !Number.isNaN(id)) {
                          void handleStatusChange(id, stage.id);
                        }
                      }}
                      className={`flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 transition-colors ${
                        isDropTarget
                          ? "border-primary/50 bg-muted/60 ring-2 ring-primary/40"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="text-sm font-medium">
                          {stage.label}
                        </span>
                        <Badge variant="secondary" className="tabular-nums">
                          {stageLeads.length}
                        </Badge>
                      </div>

                      {stageLeads.length === 0 ? (
                        <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                          No leads in {stage.label}
                        </div>
                      ) : (
                        <ScrollArea className="max-h-[820px] pr-2.5 [&>[data-slot=scroll-area-viewport]]:max-h-[820px]">
                          <div className="flex flex-col gap-3 p-0.5">
                            {stageLeads.map((lead) => (
                              <Card
                                key={lead.id}
                                draggable
                                onDragStart={(e) => {
                                  setDraggedLeadId(lead.id);
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData(
                                    "text/plain",
                                    String(lead.id)
                                  );
                                }}
                                onDragEnd={() => {
                                  setDraggedLeadId(null);
                                  setDragOverStage(null);
                                }}
                                className={`cursor-grab gap-2 transition-opacity active:cursor-grabbing ${
                                  draggedLeadId === lead.id ? "opacity-50" : ""
                                }`}
                              >
                                <CardHeader className="space-y-2 p-3 pb-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <GripVertical className="size-3.5 shrink-0 text-muted-foreground/60" />
                                      <ScoreMeter score={lead.intentScore} />
                                    </div>
                                    <FreshnessChip
                                      minutes={lead.ageMinutes}
                                      tier={lead.freshness}
                                    />
                                  </div>
                                  <CardTitle className="line-clamp-2 text-sm leading-snug">
                                    <Link
                                      href={`/leads/${lead.id}`}
                                      className="hover:underline underline-offset-2"
                                    >
                                      {lead.title ||
                                        lead.extractedProduct ||
                                        "Buyer Lead"}
                                    </Link>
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
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="h-7 px-2 text-xs"
                                          render={<Link href={`/leads/${lead.id}`} />}
                                        >
                                          Details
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
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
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
                        <TableHead>Contact</TableHead>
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
                            <Link
                              href={`/leads/${lead.id}`}
                              className="block truncate font-medium hover:underline underline-offset-2"
                            >
                              {lead.title || lead.extractedProduct || "Lead"}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {lead.authorHandle}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
                          </TableCell>
                          <TableCell className="max-w-[12rem] text-xs">
                            <div className="space-y-0.5">
                              {lead.contactPhone ? (
                                <p className="truncate font-medium">
                                  {lead.contactPhone}
                                </p>
                              ) : null}
                              {lead.contactEmail ? (
                                <p className="truncate text-muted-foreground">
                                  {lead.contactEmail}
                                </p>
                              ) : null}
                              {!lead.contactPhone && !lead.contactEmail ? (
                                <p className="text-muted-foreground">—</p>
                              ) : null}
                            </div>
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
                                render={<Link href={`/leads/${lead.id}`} />}
                              >
                                Details
                              </Button>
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
