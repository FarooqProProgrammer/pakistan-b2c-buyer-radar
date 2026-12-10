"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Copy,
  Download,
  ExternalLink,
  Kanban,
  LayoutList,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table as TableIcon,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { LeadCard, type LeadItem } from "@/components/LeadCard";
import { SOURCE_OPTIONS } from "@/lib/sources";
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
  { id: "dismissed", label: "Dismissed" },
] as const;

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
  const [sortBy, setSortBy] = useState("score_desc");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [scanningAll, setScanningAll] = useState(false);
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
    setSortBy("score_desc");
    setSearchQuery("");
  }

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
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

      const [leadsRes, wlRes] = await Promise.all([
        fetch(`/api/leads?${params.toString()}`),
        fetch("/api/watchlists"),
      ]);

      if (leadsRes.ok) {
        const data = await leadsRes.json();
        setLeads(data.leads ?? []);
      }
      if (wlRes.ok) {
        const wlData = await wlRes.json();
        setWatchlists(wlData.watchlists ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [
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

  async function handleHandoff(id: number) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ recordHandoff: true }),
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
              Real-time Pakistani B2C buyer-intent posts scored for outreach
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
              onClick={loadData}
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

        {/* 3-Step Daily Workflow */}
        <div className="grid divide-y divide-border/70 overflow-hidden rounded-xl border border-border/80 bg-card md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-wider uppercase text-primary">
                Step 1 · Scan
              </p>
              <p className="text-xs font-medium text-foreground">
                Fetch fresh buyer posts
              </p>
            </div>
            <Button
              size="sm"
              onClick={handleScanAll}
              disabled={scanningAll || watchlists.length === 0}
              className="h-7 px-2.5 text-xs active:scale-[0.98]"
            >
              <RefreshCw
                className={`mr-1.5 size-3 ${scanningAll ? "animate-spin" : ""}`}
              />
              {scanningAll ? "Scanning..." : "Scan All"}
            </Button>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                Step 2 · Outreach
              </p>
              <p className="text-xs font-medium text-foreground">
                Copy draft reply or WhatsApp buyer
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="font-mono text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                Step 3 · Close
              </p>
              <p className="text-xs font-medium text-foreground">
                Move lead to Contacted → Won
              </p>
            </div>
          </div>
        </div>

        {/* Editorial Metric Strip */}
        <div className="grid grid-cols-2 divide-y divide-border/80 overflow-hidden rounded-xl border border-border/80 bg-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Matching Leads
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.total}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              High Intent (80+)
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-primary">
              {stats.highIntent}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              New / Uncontacted
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.fresh}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Contacted / Won
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {stats.contactedOrWon}
            </p>
          </div>
        </div>

        {/* Filter Bar */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              Filters & Date Range
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowAdvancedFilters((v) => !v)}
                className="h-7 gap-1.5 text-xs"
              >
                <SlidersHorizontal className="size-3" />
                {showAdvancedFilters ? "Hide Filters" : "More Filters"}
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
                value={sortBy}
                onValueChange={(v) => setSortBy(v ?? "score_desc")}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="score_desc">Sort: Highest Intent Score</SelectItem>
                  <SelectItem value="newest">Sort: Newest First</SelectItem>
                  <SelectItem value="budget_desc">Sort: Highest Budget (PKR)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {showAdvancedFilters && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1.5">
                <Label>Stage</Label>
                <Select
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
                <Label>Source</Label>
                <Select
                  value={sourceFilter}
                  onValueChange={(v) => setSourceFilter(v ?? "all")}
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
              </>
            )}

            <div className="flex flex-wrap items-center gap-1.5 border-t pt-3">
              <span className="mr-1 text-xs font-medium text-muted-foreground">
                Quick source:
              </span>
              <Button
                size="sm"
                variant={sourceFilter === "all" ? "default" : "outline"}
                onClick={() => setSourceFilter("all")}
                className="h-7 px-2.5 text-xs"
              >
                All
              </Button>
              {SOURCE_OPTIONS.map((s) => (
                <Button
                  key={s.id}
                  size="sm"
                  variant={sourceFilter === s.id ? "default" : "outline"}
                  onClick={() => setSourceFilter(s.id)}
                  className="h-7 px-2.5 text-xs"
                >
                  {s.shortLabel}
                </Button>
              ))}
            </div>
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
                Create a watchlist and click &ldquo;Run Now&rdquo; to scan
                Reddit Pakistan, PakWheels, and the open-source web scraper, or
                load sample Pakistani buyer leads.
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
                                  <Badge
                                    variant={
                                      lead.intentScore >= 80
                                        ? "default"
                                        : "secondary"
                                    }
                                    className="font-mono text-[11px] tabular-nums"
                                  >
                                    {lead.intentScore}
                                  </Badge>
                                  <Badge
                                    variant="outline"
                                    className="text-[11px]"
                                  >
                                    {lead.source}
                                  </Badge>
                                </div>
                                <CardTitle className="line-clamp-2 text-sm leading-snug">
                                  {lead.title ||
                                    lead.extractedProduct ||
                                    "Buyer Lead"}
                                </CardTitle>
                              </CardHeader>

                              <CardContent className="space-y-2.5 p-3 pt-1">
                                <div className="flex flex-wrap gap-1">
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
                            <Badge
                              variant={
                                lead.intentScore >= 80 ? "default" : "secondary"
                              }
                              className="font-mono tabular-nums"
                            >
                              {lead.intentScore}
                            </Badge>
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
                            <Badge variant="outline">{lead.source}</Badge>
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
