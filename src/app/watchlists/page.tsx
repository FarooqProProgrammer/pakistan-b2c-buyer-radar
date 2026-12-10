"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Plus, RefreshCw, Rocket, Trash2 } from "lucide-react";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";

interface WatchlistRow {
  id: number;
  name: string;
  keywordsJson: string;
  citiesJson: string;
  sourcesJson: string;
  minIntentScore: number;
  scrapeDepth?: string;
  isActive: boolean;
  createdAt: string;
  leadCount?: number;
  lastRun?: {
    status: string;
    signalsFound: number;
    finishedAt: string;
  } | null;
}

const DEPTH_ITEMS: Record<string, string> = {
  standard: "Standard (fast, ~10-30 posts per source)",
  deep: "Deep (more queries, 2 pages, extra subreddits)",
  max: "Max (everything: 3 pages, 30 queries, sitewide Reddit)",
};

const DEPTH_SHORT: Record<string, string> = {
  standard: "Depth: Standard",
  deep: "Depth: Deep",
  max: "Depth: Max",
};

const SOURCE_OPTIONS = [
  { id: "reddit", label: "Reddit (Pakistan Subreddits)" },
  { id: "public_web", label: "Open-Source Web Scraper (DuckDuckGo PK)" },
  { id: "pakwheels", label: "PakWheels Forums (Open-Source)" },
  { id: "facebook_public", label: "Facebook Public Posts & Groups (Free)" },
  { id: "facebook_groups", label: "Facebook Public Groups (Ridy Playwright)" },
  { id: "instagram_public", label: "Instagram Public Posts & Reels (Free)" },
  { id: "x_public", label: "X / Twitter Public PK Posts (Free)" },
  { id: "linkedin_public", label: "LinkedIn Public Posts (Free, software clients)" },
  { id: "upwork_public", label: "Upwork Public Job Posts (Free, software clients)" },
  { id: "olx_pk", label: "OLX Pakistan Wanted Posts (Free)" },
  { id: "zameen_pk", label: "Zameen.com Wanted / Forum Posts (Free)" },
    { id: "telegram_public", label: "Telegram Public Channels (Free)" },
  { id: "forums_pk", label: "Quora & Urdu Forums (Free)" },
  { id: "daraz_pk", label: "Daraz.pk Q&A & Reviews (Free)" },
  { id: "serpapi", label: "SerpAPI (Google Indexed Posts)" },
  { id: "youtube", label: "YouTube PK Comments (API key)" },
  {
    id: "youtube_scrape",
    label: "YouTube Comments (ytscrape · software + ecommerce)",
  },
] as const;

function parseList(raw: string): string[] {
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch {
    return [];
  }
}

export default function WatchlistsPage() {
  const [watchlists, setWatchlists] = useState<WatchlistRow[]>([]);
  const [inngestMode, setInngestMode] = useState<string>("inline_fallback");
  const [syncing, setSyncing] = useState(false);

  const [name, setName] = useState("");
  const [keywordsText, setKeywordsText] = useState("");
  const [citiesText, setCitiesText] = useState("Lahore, Karachi, Islamabad");
  const [selectedSources, setSelectedSources] = useState<string[]>([
    "reddit",
    "public_web",
    "pakwheels",
  ]);
  const [minIntentScore, setMinIntentScore] = useState(65);
  const [scrapeDepth, setScrapeDepth] = useState("deep");
  const [sweeping, setSweeping] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pollingId, setPollingId] = useState<number | null>(null);
  const [pollMessage, setPollMessage] = useState<string | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const loadWatchlists = useCallback(async () => {
    setSyncing(true);
    try {
      const res = await fetch("/api/watchlists", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWatchlists(data.watchlists ?? []);
        if (data.inngestMode) setInngestMode(data.inngestMode);
      }
    } finally {
      setSyncing(false);
    }
  }, []);

  useEffect(() => {
    loadWatchlists();
    return () => {
      if (syncTimerRef.current) clearInterval(syncTimerRef.current);
    };
  }, [loadWatchlists]);

  function toggleSource(sourceId: string, checked: boolean) {
    setSelectedSources((prev) =>
      checked ? [...new Set([...prev, sourceId])] : prev.filter((s) => s !== sourceId)
    );
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const keywords = keywordsText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const cities = citiesText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    if (!name.trim() || keywords.length === 0 || selectedSources.length === 0) {
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/watchlists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          keywords,
          cities,
          sources: selectedSources,
          minIntentScore,
          scrapeDepth,
        }),
      });
      if (res.ok) {
        setName("");
        setKeywordsText("");
        await loadWatchlists();
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSweep(depth?: "max") {
    setSweeping(true);
    setPollMessage(
      depth === "max"
        ? "Max sweep running across all active watchlists. This can take a few minutes..."
        : "Scraping all active watchlists..."
    );
    try {
      const res = await fetch("/api/watchlists/poll-all", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(depth ? { depth } : {}),
      });
      if (res.ok) {
        const d = await res.json();
        setPollMessage(
          `Sweep done: ${d.watchlists} watchlists, ${d.signalsEvaluated} new posts checked, ${d.leadsCreated} new leads.`
        );
        await loadWatchlists();
      } else {
        setPollMessage("Sweep failed. Check Sources & Alerts for source errors.");
      }
    } finally {
      setSweeping(false);
    }
  }

  async function handleDepthChange(id: number, depth: string) {
    const res = await fetch(`/api/watchlists/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scrapeDepth: depth }),
    });
    if (res.ok) {
      setWatchlists((prev) =>
        prev.map((w) => (w.id === id ? { ...w, scrapeDepth: depth } : w))
      );
    }
  }

  async function handleToggleActive(id: number, isActive: boolean) {
    const res = await fetch(`/api/watchlists/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive }),
    });
    if (res.ok) {
      setWatchlists((prev) =>
        prev.map((w) => (w.id === id ? { ...w, isActive } : w))
      );
    }
  }

  async function handleDelete(id: number) {
    const res = await fetch(`/api/watchlists/${id}`, { method: "DELETE" });
    if (res.ok) {
      setWatchlists((prev) => prev.filter((w) => w.id !== id));
    }
  }

  async function handleRunNow(id: number) {
    setPollingId(id);
    setPollMessage(null);
    if (syncTimerRef.current) {
      clearInterval(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    try {
      const res = await fetch(`/api/watchlists/${id}/poll`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (data.mode === "inline") {
          setPollMessage(
            `Poll complete: ${data.signalsEvaluated} signals checked, ${data.leadsCreated} new leads created.`
          );
          await loadWatchlists();
        } else {
          setPollMessage(
            "Background Inngest poll running — syncing status automatically..."
          );
          let ticks = 0;
          syncTimerRef.current = setInterval(async () => {
            ticks++;
            await loadWatchlists();
            if (ticks >= 6 && syncTimerRef.current) {
              clearInterval(syncTimerRef.current);
              syncTimerRef.current = null;
              setPollMessage("Background poll synced.");
            }
          }, 2500);
        }
      }
    } finally {
      setPollingId(null);
    }
  }

  return (
    <Nav>
      <div className="space-y-6">
        <PageHeader
          title="Watchlists"
          description="Define product keywords, Pakistani cities, and open-source or API sources to monitor"
          actions={
            <>
              <Badge
                variant={inngestMode === "inngest" ? "default" : "secondary"}
                className="font-mono text-[11px]"
              >
                {inngestMode === "inngest"
                  ? "Inngest Worker Live"
                  : "Inline Mode"}
              </Badge>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleSweep()}
                disabled={sweeping}
                className="active:scale-[0.98]"
              >
                <Play className="mr-1.5 size-3.5" />
                Scrape all now
              </Button>
              <Button
                size="sm"
                onClick={() => handleSweep("max")}
                disabled={sweeping}
                className="active:scale-[0.98]"
              >
                <Rocket className="mr-1.5 size-3.5" />
                Max sweep
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={loadWatchlists}
                disabled={syncing}
                className="active:scale-[0.98]"
              >
                <RefreshCw className="mr-1.5 size-3.5" />
                {syncing ? "Syncing..." : "Sync Status"}
              </Button>
            </>
          }
        />

        {pollMessage && (
          <Card>
            <CardContent className="py-3 text-sm font-medium">
              {pollMessage}
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          {/* Create Watchlist Form */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Create Watchlist</CardTitle>
              <CardDescription>
                Track English and Roman Urdu buying intent for your products.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="wl-name">Watchlist Name</Label>
                  <Input
                    id="wl-name"
                    placeholder="e.g. Mechanical Keyboards PK"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wl-keywords">
                    Keywords (comma-separated)
                  </Label>
                  <Input
                    id="wl-keywords"
                    placeholder="mechanical keyboard, keychron, gaming keyboard"
                    value={keywordsText}
                    onChange={(e) => setKeywordsText(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="wl-cities">
                    Target Cities (comma-separated, optional)
                  </Label>
                  <Input
                    id="wl-cities"
                    placeholder="Lahore, Karachi, Islamabad"
                    value={citiesText}
                    onChange={(e) => setCitiesText(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <Label>Sources</Label>
                  <div className="space-y-2 rounded-md border p-3">
                    {SOURCE_OPTIONS.map((src) => (
                      <div key={src.id} className="flex items-center gap-2">
                        <Checkbox
                          id={`src-${src.id}`}
                          checked={selectedSources.includes(src.id)}
                          onCheckedChange={(checked) =>
                            toggleSource(src.id, Boolean(checked))
                          }
                        />
                        <Label
                          htmlFor={`src-${src.id}`}
                          className="cursor-pointer text-sm font-normal"
                        >
                          {src.label}
                        </Label>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Min Intent Score</Label>
                    <span className="font-mono text-xs text-muted-foreground tabular-nums">
                      {minIntentScore}
                    </span>
                  </div>
                  <Slider
                    value={[minIntentScore]}
                    min={0}
                    max={100}
                    step={5}
                    onValueChange={(val) => {
                      const next = Array.isArray(val) ? val[0] : val;
                      if (typeof next === "number") setMinIntentScore(next);
                    }}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Scrape depth</Label>
                  <Select
                    items={DEPTH_ITEMS}
                    value={scrapeDepth}
                    onValueChange={(v) => setScrapeDepth(v ?? "standard")}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(DEPTH_ITEMS).map(([id, label]) => (
                        <SelectItem key={id} value={id}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Deeper runs find more buyers but are slower and may hit
                    search-engine rate limits.
                  </p>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  <Plus className="mr-1.5 size-4" />
                  {submitting ? "Creating..." : "Create Watchlist"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Existing Watchlists */}
          <div className="space-y-4 lg:col-span-3">
            {watchlists.length === 0 ? (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  No watchlists created yet. Add one on the left to start
                  finding Pakistani B2C buyers.
                </CardContent>
              </Card>
            ) : (
              watchlists.map((wl) => {
                const keywords = parseList(wl.keywordsJson);
                const cities = parseList(wl.citiesJson);
                const sources = parseList(wl.sourcesJson);

                return (
                  <Card key={wl.id}>
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="text-base">
                              {wl.name}
                            </CardTitle>
                            <Badge variant="secondary" className="tabular-nums">
                              {wl.leadCount ?? 0} leads
                            </Badge>
                            {wl.isActive && (
                              <Badge variant="outline">
                                {inngestMode === "inngest"
                                  ? "Auto-polling (30m)"
                                  : "Active"}
                              </Badge>
                            )}
                          </div>
                          <CardDescription className="text-xs">
                            Min score: {wl.minIntentScore} •{" "}
                            {sources.join(", ")}
                          </CardDescription>
                          <div className="pt-1.5">
                            <Select
                              items={DEPTH_SHORT}
                              value={wl.scrapeDepth ?? "standard"}
                              onValueChange={(v) => v && handleDepthChange(wl.id, v)}
                            >
                              <SelectTrigger size="sm" className="h-7 w-40 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(DEPTH_SHORT).map(([id, label]) => (
                                  <SelectItem key={id} value={id}>
                                    {label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={wl.isActive}
                            onCheckedChange={(checked) =>
                              handleToggleActive(wl.id, Boolean(checked))
                            }
                          />
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {keywords.map((kw) => (
                          <Badge key={kw} variant="secondary">
                            {kw}
                          </Badge>
                        ))}
                        {cities.map((city) => (
                          <Badge key={city} variant="outline">
                            {city}
                          </Badge>
                        ))}
                      </div>

                      {wl.lastRun && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                          <span>
                            Last run:{" "}
                            <strong className="font-medium text-foreground">
                              {wl.lastRun.status}
                            </strong>{" "}
                            • {wl.lastRun.signalsFound} signals
                          </span>
                          <span className="tabular-nums">
                            {new Date(wl.lastRun.finishedAt).toLocaleTimeString()}
                          </span>
                        </div>
                      )}

                      <Separator />

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant={wl.lastRun ? "outline" : "default"}
                            onClick={() => handleRunNow(wl.id)}
                            disabled={pollingId === wl.id}
                          >
                            <Play className="mr-1.5 size-3.5" />
                            {pollingId === wl.id
                              ? "Polling..."
                              : wl.lastRun
                                ? "Poll Again"
                                : "Run Now"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            render={<Link href="/" />}
                          >
                            View Leads
                          </Button>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => handleDelete(wl.id)}
                        >
                          <Trash2 className="mr-1.5 size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Nav>
  );
}
