"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CloudUpload,
  Download,
  MoreHorizontal,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { SourceHealthBanner, type SourceHealthItem } from "@/components/lead-ui";
import { FiltersSheet } from "@/components/leads/FiltersSheet";
import { FindLeadsSheet } from "@/components/leads/FindLeadsSheet";
import { LeadBoard } from "@/components/leads/LeadBoard";
import { type Draft, LeadDetail } from "@/components/leads/LeadDetail";
import { LeadList } from "@/components/leads/LeadList";
import { LeadTable } from "@/components/leads/LeadTable";
import type {
  LeadItem,
  LeadOutcome,
  TemplateOption,
} from "@/components/leads/types";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSaveToDrive } from "@/hooks/use-save-to-drive";
import { useSiteCrawl } from "@/hooks/use-site-crawl";
import {
  applyClientFilters,
  buildLeadQuery,
  DEFAULT_FILTERS,
  type LeadFilters,
  type LoadReason,
  resolveSelection,
  summaryLine,
  type ViewId,
  VIEWS,
} from "@/lib/inbox";
import { cn } from "@/lib/utils";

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

const SORTS = {
  hot: "Hottest",
  score_desc: "Highest score",
  newest: "Newest",
  budget_desc: "Highest budget",
};

const LAYOUTS = [
  ["inbox", "Inbox"],
  ["board", "Board"],
  ["table", "Table"],
] as const;

export default function LeadFeedPage() {
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [watchlists, setWatchlists] = useState<Array<{ id: number; name: string }>>([]);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState<ViewId>("hot");
  const [filters, setFilters] = useState<LeadFilters>(DEFAULT_FILTERS);
  const [sortBy, setSortBy] = useState("hot");
  const [search, setSearch] = useState("");
  const [layout, setLayout] = useState<"inbox" | "board" | "table">("inbox");
  const [counts, setCounts] = useState<Counts | null>(null);
  const [healthProblems, setHealthProblems] = useState<SourceHealthItem[]>([]);
  const [templates, setTemplates] = useState<TemplateOption[]>([]);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [kept, setKept] = useState<LeadItem | null>(null);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [detailOpen, setDetailOpen] = useState(false);
  const [scanningAll, setScanningAll] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [continuousHunt, setContinuousHunt] = useState(false);
  const [hunting, setHunting] = useState(false);
  const [lastHuntAt, setLastHuntAt] = useState<string | null>(null);
  const [lastHuntSummary, setLastHuntSummary] = useState<string | null>(null);

  const requestRef = useRef(0);
  const reasonRef = useRef<LoadReason>("load");
  const prevIdsRef = useRef<number[]>([]);
  const detailRef = useRef<HTMLDivElement>(null);

  const loadData = useCallback(
    async (reason: LoadReason = "refresh") => {
      const request = ++requestRef.current;
      try {
        const query = buildLeadQuery(view, filters, sortBy);
        const [leadsRes, wlRes, countsRes, healthRes, tplRes] = await Promise.all([
          fetch(`/api/leads?${query.toString()}`),
          fetch("/api/watchlists"),
          fetch("/api/leads/counts"),
          fetch("/api/health"),
          fetch("/api/templates"),
        ]);
        const data = leadsRes.ok ? await leadsRes.json() : null;
        const wl = wlRes.ok ? await wlRes.json() : null;
        const nextCounts = countsRes.ok ? await countsRes.json() : null;
        const health = healthRes.ok ? await healthRes.json() : null;
        const tpl = tplRes.ok ? await tplRes.json() : null;
        // A newer request has started; this answer belongs to an older view.
        if (request !== requestRef.current) return;

        if (data) {
          reasonRef.current = reason;
          setLeads(data.leads ?? []);
        }
        if (wl) setWatchlists(wl.watchlists ?? []);
        if (nextCounts) setCounts(nextCounts);
        if (health) setHealthProblems(health.problems ?? []);
        if (tpl) setTemplates(tpl.templates ?? []);
        setUpdatedAt(new Date());
      } finally {
        if (request === requestRef.current) setLoaded(true);
      }
    },
    [view, filters, sortBy]
  );

  // Callbacks that finish later (hunts, crawls, timers) must load the current view.
  const loadRef = useRef(loadData);
  const firstLoad = useRef(true);

  useEffect(() => {
    loadRef.current = loadData;
    void loadData(firstLoad.current ? "load" : "filter");
    firstLoad.current = false;
  }, [loadData]);

  // Intent decays fast, so keep the queue fresh without a manual refresh.
  useEffect(() => {
    const t = setInterval(() => void loadRef.current("refresh"), 60_000);
    return () => clearInterval(t);
  }, []);

  const filteredLeads = useMemo(
    () => applyClientFilters(leads, filters, search),
    [leads, filters, search]
  );

  useEffect(() => {
    if (!loaded) return;
    const nextIds = filteredLeads.map((l) => l.id);
    const next = resolveSelection({
      prevIds: prevIdsRef.current,
      nextIds,
      selectedId,
      reason: reasonRef.current,
    });
    prevIdsRef.current = nextIds;
    reasonRef.current = "refresh";
    setSelectedId(next);
    if (next === null) setDetailOpen(false);
    // Only a changed list moves the selection; clicking a lead sets it directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filteredLeads, loaded]);

  const listed = leads.find((l) => l.id === selectedId);
  useEffect(() => {
    if (listed) setKept(listed);
  }, [listed]);
  // A refresh may drop the open lead from the list; keep showing it.
  const selected = listed ?? (kept && kept.id === selectedId ? kept : null);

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
        const enrichRes = await fetch("/api/leads/enrich-contacts", { method: "POST" });
        const enrich = enrichRes.ok ? await enrichRes.json().catch(() => ({})) : {};
        setLastHuntSummary(
          `+${data.leadsCreated ?? 0} leads · ${data.signalsQueued ?? 0} signals · contacts filled ${enrich.updated ?? 0}`
        );
        await loadRef.current("refresh");
      } else {
        setLastHuntSummary(data.error || "Hunt failed");
      }
    } finally {
      setHunting(false);
    }
  }, []);

  useEffect(() => {
    if (!continuousHunt) return;
    void runSocialHunt();
    const huntId = setInterval(() => void runSocialHunt(), 15 * 60 * 1000);
    const refreshId = setInterval(() => void loadRef.current("refresh"), 30_000);
    return () => {
      clearInterval(huntId);
      clearInterval(refreshId);
    };
  }, [continuousHunt, runSocialHunt]);

  const crawl = useSiteCrawl(() => void loadRef.current("refresh"));
  const drive = useSaveToDrive();

  async function handleScanAll() {
    if (watchlists.length === 0) return;
    setScanningAll(true);
    try {
      await Promise.all(
        watchlists.map((wl) => fetch(`/api/watchlists/${wl.id}/poll`, { method: "POST" }))
      );
      setTimeout(() => void loadRef.current("refresh"), 3000);
    } finally {
      setScanningAll(false);
    }
  }

  function patchLead(id: number, patch: Partial<LeadItem>) {
    setLeads((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    setKept((prev) => (prev?.id === id ? { ...prev, ...patch } : prev));
  }

  function saveLead(id: number, body: object) {
    return fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  }

  async function handleStatusChange(id: number, status: string) {
    const current = leads.find((l) => l.id === id) ?? (kept?.id === id ? kept : null);
    if (!current || current.status === status) return;
    patchLead(id, { status });
    const res = await saveLead(id, { status });
    if (!res.ok) patchLead(id, { status: current.status });
    else await loadRef.current("action");
  }

  async function handleNotesSave(id: number, notes: string) {
    const res = await saveLead(id, { notes });
    if (res.ok) patchLead(id, { notes });
  }

  async function handleFollowUpSchedule(id: number) {
    const followUpAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const res = await saveLead(id, { followUpAt });
    if (res.ok) {
      patchLead(id, { followUpAt });
      await loadRef.current("action");
    }
  }

  async function handleClose(id: number, outcome: LeadOutcome) {
    const res = await saveLead(id, outcome);
    if (res.ok) {
      patchLead(id, outcome);
      await loadRef.current("action");
    }
  }

  async function handleHandoff(id: number, templateId?: number) {
    const res = await saveLead(id, { recordHandoff: true, replyTemplateId: templateId });
    if (res.ok) {
      const data = await res.json();
      const previous = (leads.find((l) => l.id === id) ?? kept)?.handoffCount ?? 0;
      patchLead(id, { handoffCount: data.lead?.handoffCount ?? previous + 1 });
    }
  }

  async function handleAssign(id: number, assignedTo: string | null) {
    const res = await saveLead(id, { assignedTo });
    if (res.ok) patchLead(id, { assignedTo });
  }

  async function handleSeedDemo() {
    setSeeding(true);
    try {
      const res = await fetch("/api/seed", { method: "POST" });
      if (res.ok) await loadRef.current("load");
    } finally {
      setSeeding(false);
    }
  }

  function handleExportCsv() {
    const headers = ["ID", "Score", "Status", "Source", "City", "BudgetPKR", "Product", "Title", "URL"];
    const escapeCell = (val: string | number | null | undefined) =>
      `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = filteredLeads.map((l) =>
      [l.id, l.intentScore, l.status, l.source, l.extractedCity, l.budgetPkr, l.extractedProduct, l.title, l.url]
        .map(escapeCell)
        .join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8;" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "pakistan-buyer-leads.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  function changeFilters(patch: Partial<LeadFilters>) {
    reasonRef.current = "filter";
    setFilters((prev) => ({ ...prev, ...patch }));
  }

  function changeView(next: ViewId) {
    reasonRef.current = "filter";
    setView(next);
    if (filters.status !== "all") changeFilters({ status: "all" });
  }

  function resetAllFilters() {
    reasonRef.current = "filter";
    setFilters(DEFAULT_FILTERS);
    setSearch("");
    setSortBy("hot");
    setView("hot");
  }

  function selectLead(id: number) {
    setSelectedId(id);
    setDetailOpen(true);
    // On narrow screens the detail replaces the list, below the toolbar.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ block: "start" }));
    }
  }

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const l of leads) {
      if (l.extractedCategory?.trim()) set.add(l.extractedCategory.trim());
    }
    return ["all", ...Array.from(set).sort()];
  }, [leads]);

  const draft: Draft | null = selected
    ? (drafts[selected.id] ?? {
        reply: selected.suggestedReply,
        notes: selected.notes ?? "",
        templateId: null,
      })
    : null;

  const empty = filteredLeads.length === 0 && !(layout === "inbox" && selected);

  return (
    <Nav>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-xl font-semibold tracking-tight">Leads</h1>
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Lead views">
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
                  variant={active ? "secondary" : "ghost"}
                  onClick={() => changeView(v.id)}
                >
                  {v.label}
                  <span className="text-[11px] tabular-nums text-muted-foreground">{n ?? "-"}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-2 left-2.5 size-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                reasonRef.current = "filter";
                setSearch(e.target.value);
              }}
              placeholder="Search product, city, author, source…"
              aria-label="Search leads"
              className="h-8 pl-8"
            />
          </div>
          <FiltersSheet
            view={view}
            filters={filters}
            onChange={changeFilters}
            onReset={resetAllFilters}
            watchlists={watchlists}
            categories={categories}
          />
          <Select
            items={SORTS}
            value={sortBy}
            onValueChange={(v) => {
              reasonRef.current = "filter";
              setSortBy(v ?? "hot");
            }}
          >
            <SelectTrigger size="sm" className="w-36" aria-label="Sort by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(SORTS).map(([id, label]) => (
                <SelectItem key={id} value={id}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <div className="flex rounded-lg border p-0.5" role="group" aria-label="Layout">
            {LAYOUTS.map(([id, label]) => (
              <Button
                key={id}
                size="xs"
                aria-pressed={layout === id}
                variant={layout === id ? "secondary" : "ghost"}
                onClick={() => setLayout(id)}
              >
                {label}
              </Button>
            ))}
          </div>
          <FindLeadsSheet
            hunter={{
              continuous: continuousHunt,
              hunting,
              lastHuntAt,
              lastSummary: lastHuntSummary,
              onToggleContinuous: () => setContinuousHunt((v) => !v),
              onHuntOnce: () => void runSocialHunt(),
              onRefresh: () => void loadData(),
            }}
            crawl={crawl}
            watchlistCount={watchlists.length}
            scanning={scanningAll}
            onScanAll={handleScanAll}
          />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button variant="outline" size="icon-sm" aria-label="More actions" />}
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              <DropdownMenuItem onClick={() => void loadData()}>
                <RefreshCw className="size-3.5" />
                Refresh
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleExportCsv} disabled={filteredLeads.length === 0}>
                <Download className="size-3.5" />
                Export CSV
              </DropdownMenuItem>
              {drive.enabled && (
                <DropdownMenuItem onClick={() => void drive.save()} disabled={drive.busy}>
                  <CloudUpload className="size-3.5" />
                  Save to Drive
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <p className="text-xs text-muted-foreground">
          {counts && summaryLine(counts)}
          {updatedAt && ` · updated ${updatedAt.toLocaleTimeString()}`}
          {drive.state !== "idle" && (
            <span className="ml-2 font-medium text-foreground" title={drive.title}>
              {drive.label}
            </span>
          )}
        </p>

        <SourceHealthBanner problems={healthProblems} />

        {!loaded ? (
          <div className="space-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-16 animate-pulse rounded-lg border bg-card" />
            ))}
          </div>
        ) : empty ? (
          <div className="space-y-3 rounded-lg border bg-card p-6">
            <div>
              <p className="font-medium">No matching leads</p>
              <p className="text-sm text-muted-foreground">
                Use Find leads, loosen the filters or scan your watchlists. You can also load
                sample leads to preview the pipeline.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button render={<Link href="/watchlists" />}>Create watchlist</Button>
              <Button variant="outline" onClick={handleSeedDemo} disabled={seeding}>
                <Sparkles className="size-3.5" />
                {seeding ? "Loading..." : "Load demo data"}
              </Button>
            </div>
          </div>
        ) : layout === "board" ? (
          <LeadBoard leads={filteredLeads} onStatusChange={handleStatusChange} />
        ) : layout === "table" ? (
          <LeadTable leads={filteredLeads} onStatusChange={handleStatusChange} />
        ) : (
          <div className="grid overflow-hidden rounded-lg border bg-card lg:h-[calc(100dvh-15.5rem)] lg:min-h-[28rem] lg:grid-cols-[360px_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
            <div className={cn("min-w-0 lg:overflow-y-auto lg:border-r", detailOpen && "hidden lg:block")}>
              <p className="border-b px-3 py-1.5 text-[11px] text-muted-foreground">
                {filteredLeads.length} lead{filteredLeads.length === 1 ? "" : "s"}
              </p>
              <LeadList leads={filteredLeads} selectedId={selectedId} onSelect={selectLead} />
            </div>
            <div
              ref={detailRef}
              className={cn("min-h-0 min-w-0 scroll-mt-16", !detailOpen && "hidden lg:block")}
            >
              {selected && draft && (
                <LeadDetail
                  key={selected.id}
                  lead={selected}
                  draft={draft}
                  onDraftChange={(next) => setDrafts((prev) => ({ ...prev, [selected.id]: next }))}
                  templates={templates}
                  onBack={() => setDetailOpen(false)}
                  onStatusChange={handleStatusChange}
                  onNotesSave={handleNotesSave}
                  onFollowUpSchedule={handleFollowUpSchedule}
                  onHandoff={handleHandoff}
                  onAssign={handleAssign}
                  onClose={handleClose}
                />
              )}
            </div>
          </div>
        )}
      </div>
    </Nav>
  );
}
