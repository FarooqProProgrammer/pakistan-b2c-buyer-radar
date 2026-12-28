"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Download,
  MoreHorizontal,
  Radio,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { LeadHunterBar } from "@/components/LeadHunterBar";
import { SaveToDriveButton } from "@/components/SaveToDriveButton";
import { SourceHealthBanner, type SourceHealthItem } from "@/components/lead-ui";
import { FilterSelect, FilterSheet } from "@/components/leads/FilterSheet";
import { LeadBoard } from "@/components/leads/LeadBoard";
import { LeadPanel } from "@/components/leads/LeadPanel";
import { LeadRow } from "@/components/leads/LeadRow";
import { LeadTable } from "@/components/leads/LeadTable";
import {
  STAGES,
  draftFor,
  type LeadItem,
  type LeadOutcome,
  type TemplateOption,
} from "@/components/leads/types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { whatsappLink } from "@/lib/lead-quality";
import { SHORTCUTS, shortcutFor } from "@/lib/shortcuts";
import { SOURCE_OPTIONS, sourceLabel } from "@/lib/sources";
import { cn } from "@/lib/utils";

interface WatchlistOption {
  id: number;
  name: string;
}

interface Notice {
  text: string;
  undo?: () => Promise<void>;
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

type ViewId = "hot" | "new" | "followups" | "won" | "lost" | "all";

const VIEWS: Array<{ id: ViewId; label: string; hint: string }> = [
  { id: "hot", label: "Hot now", hint: "Uncontacted, posted in the last 24h, freshest first" },
  { id: "new", label: "All new", hint: "Every uncontacted lead" },
  { id: "followups", label: "Follow-ups due", hint: "Contacted leads whose follow-up time has passed" },
  { id: "won", label: "Won", hint: "Closed deals" },
  { id: "lost", label: "Lost", hint: "Closed without a sale" },
  { id: "all", label: "Everything", hint: "No view restriction" },
];

const SORTS = [
  { value: "hot", label: "Hottest first" },
  { value: "score_desc", label: "Highest score" },
  { value: "newest", label: "Newest first" },
  { value: "budget_desc", label: "Biggest budget" },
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
  const [scanningAll, setScanningAll] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [continuousHunt, setContinuousHunt] = useState(false);
  const [hunting, setHunting] = useState(false);
  const [lastHuntAt, setLastHuntAt] = useState<string | null>(null);
  const [lastHuntSummary, setLastHuntSummary] = useState<string | null>(null);
  const [layout, setLayout] = useState<"list" | "board" | "table">("list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [hunterOpen, setHunterOpen] = useState(false);
  const [cursorId, setCursorId] = useState<number | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [templateIds, setTemplateIds] = useState<Record<number, number>>({});
  const [notice, setNotice] = useState<Notice | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
    const text = draftOf(lead);
    if (!text) return;
    await navigator.clipboard.writeText(text);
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


  const draftOf = (lead: LeadItem) => drafts[lead.id] ?? draftFor(lead);
  const openLead = filteredLeads.find((l) => l.id === openId) ?? null;

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  function openPanel(id: number) {
    setCursorId(id);
    setOpenId(id);
  }

  /** After a lead leaves the list, keep the cursor (and panel) on its neighbour. */
  function moveOff(id: number) {
    const i = filteredLeads.findIndex((l) => l.id === id);
    const next = filteredLeads[i + 1] ?? filteredLeads[i - 1];
    setCursorId(next?.id ?? null);
    setOpenId((open) => (open === id ? (next?.id ?? null) : open));
  }

  function whatsApp(lead: LeadItem) {
    window.open(
      whatsappLink(lead.contactPhone ?? null, draftOf(lead) || lead.title),
      "_blank",
      "noopener,noreferrer"
    );
    void handleHandoff(lead.id, templateIds[lead.id]);
  }

  function applyTemplate(lead: LeadItem, templateId: number) {
    const tpl = templates.find((t) => t.id === templateId);
    if (!tpl) return;
    setTemplateIds((prev) => ({ ...prev, [lead.id]: templateId }));
    setDrafts((prev) => ({
      ...prev,
      [lead.id]: tpl.body
        .replace(/\{\{\s*product\s*\}\}/gi, lead.match?.name ?? lead.extractedProduct ?? "this item")
        .replace(/\{\{\s*city\s*\}\}/gi, lead.extractedCity ?? "your city"),
    }));
  }

  async function patchStatus(id: number, status: string) {
    const res = await fetch(`/api/leads/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    return res.ok;
  }

  async function dismiss(lead: LeadItem) {
    if (lead.status === "dismissed") return;
    moveOff(lead.id);
    const ok = await patchStatus(lead.id, "dismissed");
    setNotice(
      ok
        ? {
            text: "Lead dismissed.",
            undo: async () => {
              await patchStatus(lead.id, lead.status);
              await loadData(true);
            },
          }
        : { text: "Couldn't dismiss the lead. Try again." }
    );
    await loadData(true);
  }

  async function notBuyer(lead: LeadItem) {
    moveOff(lead.id);
    const res = await fetch(`/api/leads/${lead.id}/block`, { method: "POST" });
    if (!res.ok) {
      setNotice({ text: "Couldn't block this author. Try again." });
      return;
    }
    const data: {
      blocked: boolean;
      author: string;
      ruleId: number | null;
      dismissed: Array<{ id: number; status: string }>;
    } = await res.json();
    setNotice({
      text: data.blocked
        ? `Blocked ${data.author}. Their posts will stop showing up.`
        : "Lead dismissed. This post has no known author to block.",
      undo: async () => {
        if (data.ruleId) await fetch(`/api/suppressions?id=${data.ruleId}`, { method: "DELETE" });
        await Promise.all(data.dismissed.map((d) => patchStatus(d.id, d.status)));
        await loadData(true);
      },
    });
    await loadData(true);
  }

  // Re-bound on every render so the handler always sees the current list.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const action = shortcutFor(e);
      if (!action || e.defaultPrevented || filtersOpen || helpOpen) return;
      if (document.querySelector('[role="listbox"], [role="menu"]')) return;
      const list = filteredLeads;
      const index = list.findIndex((l) => l.id === (openId ?? cursorId));
      const current = list[index];
      if (action === "help") setHelpOpen(true);
      else if (action === "search") {
        if (openId !== null) return;
        searchRef.current?.focus();
      } else if (action === "next" || action === "prev") {
        const step = action === "next" ? 1 : -1;
        const target = list[index < 0 ? 0 : Math.min(list.length - 1, Math.max(0, index + step))];
        if (!target) return;
        setCursorId(target.id);
        if (openId !== null) setOpenId(target.id);
        document.getElementById(`lead-${target.id}`)?.scrollIntoView({ block: "nearest" });
      } else if (!current) return;
      else if (action === "open") openPanel(current.id);
      else if (action === "whatsapp") whatsApp(current);
      else if (action === "copy") void handleCopyReply(current);
      else if (action === "dismiss") void dismiss(current);
      else if (action === "notBuyer") void notBuyer(current);
      e.preventDefault();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const activeFilters = [
    sourceGroup !== "all",
    sourceFilter !== "all",
    view === "all" && statusFilter !== "all",
    cityFilter !== "all",
    categoryFilter !== "all",
    watchlistFilter !== "all",
    assigneeFilter !== "all",
    minScore !== 50,
    datePreset !== "all" || Boolean(dateFrom || dateTo),
    Boolean(minBudget || maxBudget || hasBudgetOnly),
  ].filter(Boolean).length;

  const choices = (values: string[], all: string) =>
    values.map((v) => ({ value: v, label: v === "all" ? all : v }));
  const selects = [
    {
      label: "Source group",
      value: sourceGroup,
      choices: [
        { value: "all", label: "All sources" },
        { value: "youtube", label: "YouTube" },
        { value: "facebook", label: "Facebook" },
        { value: "social", label: "Social Finder" },
      ],
      onChange: (v: string) => {
        setSourceGroup(v as typeof sourceGroup);
        setSourceFilter("all");
      },
    },
    {
      label: "Exact source",
      value: sourceFilter,
      choices: [
        { value: "all", label: "All sources" },
        ...SOURCE_OPTIONS.map((s) => ({ value: s.id, label: sourceLabel(s.id) })),
      ],
      onChange: (v: string) => {
        setSourceFilter(v);
        setSourceGroup("all");
      },
    },
    {
      label: view === "all" ? "Stage" : "Stage (choose Everything to change)",
      value: statusFilter,
      disabled: view !== "all",
      choices: [
        { value: "all", label: "All stages" },
        ...STAGES.map((s) => ({ value: s.id as string, label: s.label as string })),
      ],
      onChange: setStatusFilter,
    },
    { label: "City", value: cityFilter, choices: choices(CITIES, "All cities"), onChange: setCityFilter },
    {
      label: "Category",
      value: categoryFilter,
      choices: choices(categoryOptions, "All categories"),
      onChange: setCategoryFilter,
    },
    {
      label: "Watchlist",
      value: watchlistFilter,
      choices: [
        { value: "all", label: "All watchlists" },
        ...watchlists.map((w) => ({ value: String(w.id), label: w.name })),
      ],
      onChange: setWatchlistFilter,
    },
    {
      label: "Assignee",
      value: assigneeFilter,
      choices: choices(["all", "Ali", "Sara", "Usman"], "Anyone"),
      onChange: setAssigneeFilter,
    },
  ];

  return (
    <Nav>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-3xl font-semibold tracking-tight">Leads</h1>
            <p className="flex flex-wrap gap-x-4 text-sm text-muted-foreground">
              <span>{counts?.fresh ?? 0} posted in the last hour</span>
              <span className={cn((counts?.slaOverdue ?? 0) > 0 && "font-medium text-destructive")}>
                {counts?.slaOverdue ?? 0} waiting over 2h
              </span>
              <span>PKR {(counts?.revenuePkr ?? 0).toLocaleString()} won</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleScanAll} disabled={scanningAll || watchlists.length === 0}>
              <RefreshCw className={cn("mr-1.5 size-3.5", scanningAll && "animate-spin")} />
              {scanningAll ? "Scanning..." : "Scan now"}
            </Button>
            <SaveToDriveButton />
            <DropdownMenu>
              <DropdownMenuTrigger
                render={<Button size="icon-sm" variant="outline" aria-label="More actions" />}
              >
                <MoreHorizontal className="size-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => void loadData()}>
                  <RefreshCw className="size-3.5" />
                  Refresh
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportCsv} disabled={filteredLeads.length === 0}>
                  <Download className="size-3.5" />
                  Export CSV
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setHunterOpen((v) => !v)}>
                  <Radio className="size-3.5" />
                  YouTube and Facebook hunter
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setHelpOpen(true)}>
                  Keyboard shortcuts
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {(hunterOpen || continuousHunt || hunting) && (
          <LeadHunterBar
            continuous={continuousHunt}
            hunting={hunting}
            lastHuntAt={lastHuntAt}
            lastSummary={lastHuntSummary}
            onToggleContinuous={() => setContinuousHunt((v) => !v)}
            onHuntOnce={() => void runSocialHunt()}
            onRefresh={() => void loadData()}
          />
        )}

        <SourceHealthBanner problems={healthProblems} />

        <div className="flex gap-1 overflow-x-auto" role="group" aria-label="Lead views">
          {VIEWS.map((v) => {
            const n = v.id === "followups" ? counts?.followUpsDue : counts?.[v.id];
            const active = view === v.id;
            return (
              <Button
                key={v.id}
                aria-pressed={active}
                size="sm"
                title={v.hint}
                variant={active ? "default" : "ghost"}
                onClick={() => {
                  setView(v.id);
                  setStatusFilter("all");
                }}
                className="shrink-0 gap-2 rounded-full"
              >
                {v.label}
                <span className="text-xs tabular-nums opacity-75">{n ?? ""}</span>
              </Button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-48 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              aria-label="Search leads"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search product, city, author"
              className="bg-card pl-9"
            />
          </div>
          <div className="w-40 [&_label]:sr-only">
            <FilterSelect label="Sort" value={sortBy} choices={SORTS} onChange={setSortBy} />
          </div>
          <Button variant="outline" onClick={() => setFiltersOpen(true)}>
            <SlidersHorizontal className="mr-1.5 size-3.5" />
            Filters{activeFilters > 0 ? ` (${activeFilters})` : ""}
          </Button>
          <div className="flex gap-1" role="group" aria-label="Layout">
            {(["list", "board", "table"] as const).map((l) => (
              <Button
                key={l}
                size="sm"
                variant={layout === l ? "secondary" : "ghost"}
                aria-pressed={layout === l}
                className="capitalize"
                onClick={() => {
                  setLayout(l);
                  // A board only makes sense with every stage in it.
                  if (l === "board") setView("all");
                }}
              >
                {l}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="space-y-2" aria-busy="true" aria-label="Loading leads">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
            ))}
          </div>
        ) : filteredLeads.length === 0 ? (
          <div className="space-y-3 rounded-xl border border-dashed border-border bg-card p-8 text-center">
            <p className="font-display text-lg font-semibold">No leads here</p>
            <p className="text-sm text-muted-foreground">
              {(counts?.all ?? 0) > 0
                ? "Nothing matches this view and these filters."
                : "Add a watchlist and scan it, or load sample leads to look around."}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {(counts?.all ?? 0) > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    resetAllFilters();
                    setView("all");
                  }}
                >
                  Show everything
                </Button>
              ) : (
                <>
                  <Button render={<Link href="/watchlists" />}>Create a watchlist</Button>
                  <Button variant="outline" onClick={handleSeedDemo} disabled={seeding}>
                    <Sparkles className="mr-1.5 size-3.5" />
                    {seeding ? "Loading..." : "Load sample leads"}
                  </Button>
                </>
              )}
            </div>
          </div>
        ) : layout === "board" ? (
          <LeadBoard
            leads={filteredLeads}
            copiedId={copiedId}
            onStatusChange={handleStatusChange}
            onCopy={handleCopyReply}
          />
        ) : layout === "table" ? (
          <LeadTable
            leads={filteredLeads}
            copiedId={copiedId}
            onStatusChange={handleStatusChange}
            onCopy={handleCopyReply}
          />
        ) : (
          <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
            {filteredLeads.map((lead) => (
              <LeadRow
                key={lead.id}
                lead={lead}
                active={cursorId === lead.id}
                onOpen={() => openPanel(lead.id)}
                onWhatsApp={() => whatsApp(lead)}
                onNotBuyer={() => void notBuyer(lead)}
              />
            ))}
          </ul>
        )}

        {!loading && filteredLeads.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {filteredLeads.length} lead{filteredLeads.length === 1 ? "" : "s"}
            {updatedAt && `, updated ${updatedAt.toLocaleTimeString()}`}
          </p>
        )}
      </div>

      <LeadPanel
        lead={openLead}
        draft={openLead ? draftOf(openLead) : ""}
        copied={copiedId === openLead?.id}
        templates={templates}
        onDismissPanel={() => setOpenId(null)}
        onDraftChange={(value) => openLead && setDrafts((prev) => ({ ...prev, [openLead.id]: value }))}
        onTemplate={(id) => openLead && applyTemplate(openLead, id)}
        onWhatsApp={() => openLead && whatsApp(openLead)}
        onCopy={() => openLead && void handleCopyReply(openLead)}
        onNotBuyer={() => openLead && void notBuyer(openLead)}
        onStatusChange={(status) => {
          if (!openLead) return;
          if (status === "dismissed") void dismiss(openLead);
          else void handleStatusChange(openLead.id, status);
        }}
        onNotesSave={async (notes) => {
          if (openLead) await handleNotesSave(openLead.id, notes);
        }}
        onFollowUp={() => openLead && void handleFollowUpSchedule(openLead.id)}
        onAssign={(who) => openLead && void handleAssign(openLead.id, who)}
        onClose={async (outcome) => {
          if (openLead) await handleClose(openLead.id, outcome);
        }}
      />

      <FilterSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        selects={selects}
        minScore={minScore}
        onMinScore={setMinScore}
        dateFrom={dateFrom}
        dateTo={dateTo}
        onDate={(from, to) => {
          setDatePreset("all");
          setDateFrom(from);
          setDateTo(to);
        }}
        minBudget={minBudget}
        maxBudget={maxBudget}
        onBudget={(min, max) => {
          setMinBudget(min);
          setMaxBudget(max);
        }}
        hasBudgetOnly={hasBudgetOnly}
        onHasBudgetOnly={setHasBudgetOnly}
        onReset={resetAllFilters}
      />

      <Dialog open={helpOpen} onOpenChange={setHelpOpen}>
        <DialogContent>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>Work on the highlighted or open lead.</DialogDescription>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {SHORTCUTS.map((s) => (
              <div key={s.key} className="contents">
                <dt>
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
                    {s.key}
                  </kbd>
                </dt>
                <dd>{s.label}</dd>
              </div>
            ))}
          </dl>
        </DialogContent>
      </Dialog>

      {notice && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-20 z-[60] flex items-center justify-between gap-3 rounded-lg bg-foreground px-4 py-3 text-sm text-background shadow-lg md:right-6 md:bottom-6 md:left-auto md:max-w-md"
        >
          <span>{notice.text}</span>
          {notice.undo && (
            <button
              type="button"
              className="font-semibold underline underline-offset-4"
              onClick={() => {
                const undo = notice.undo;
                setNotice(null);
                void undo?.();
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </Nav>
  );
}
