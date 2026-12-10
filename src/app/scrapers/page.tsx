"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Globe,
  Linkedin,
  Music2,
  Play,
  RefreshCw,
  Settings2,
  Sparkles,
  XCircle,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ConnectorStatus {
  name: string;
  configured: boolean;
  label: string;
}

interface SourceStat {
  source: string;
  total: number;
  won: number;
}

interface OpenSourceScraperItem {
  id: string;
  name: string;
  repo: string;
  githubUrl: string;
  category: "web_ai" | "social";
  language: string;
  keyStrength: string;
  bestFor: string;
  installCmd: string;
  envVarHint?: string;
  defaultTargetHint: string;
  installed: boolean;
  statusLabel: string;
}

interface QuickScrapeResultItem {
  externalId: string;
  url: string;
  title: string;
  body: string;
}

interface ScraperModuleCard {
  id: string;
  title: string;
  description: string;
  href: string;
  vendor: string;
  ready: boolean | null;
  badgeText: string;
}

export default function ScrapersHubPage() {
  const [connectors, setConnectors] = useState<ConnectorStatus[]>([]);
  const [sourceStats, setSourceStats] = useState<Record<string, SourceStat>>({});
  const [openSourceScrapers, setOpenSourceScrapers] = useState<
    OpenSourceScraperItem[]
  >([]);
  const [tiktokReady, setTiktokReady] = useState<boolean | null>(null);
  const [linkedinReady, setLinkedinReady] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [hunting, setHunting] = useState(false);
  const [huntSummary, setHuntSummary] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [selectedScraperId, setSelectedScraperId] = useState("crawlee");
  const [targetInput, setTargetInput] = useState("https://www.daraz.pk/");
  const [runningQuick, setRunningQuick] = useState(false);
  const [quickResult, setQuickResult] = useState<{
    items: QuickScrapeResultItem[];
    errors: string[];
    summary: string;
  } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, ttRes, liRes, osRes] = await Promise.all([
        fetch("/api/settings"),
        fetch("/api/tiktok-scraper"),
        fetch("/api/linkedin-scraper"),
        fetch("/api/open-source-scrapers"),
      ]);

      if (settingsRes.ok) {
        const s = await settingsRes.json();
        setConnectors(s.connectors ?? []);
        const map: Record<string, SourceStat> = {};
        for (const row of s.leadStats?.bySource ?? []) {
          map[row.source] = row;
        }
        setSourceStats(map);
      }

      if (ttRes.ok) {
        const tt = await ttRes.json();
        setTiktokReady(Boolean(tt.status?.installed));
      }

      if (liRes.ok) {
        const li = await liRes.json();
        setLinkedinReady(Boolean(li.status?.installed));
      }

      if (osRes.ok) {
        const os = await osRes.json();
        setOpenSourceScrapers(os.scrapers ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleRunSocialHunt() {
    setHunting(true);
    setHuntSummary(null);
    try {
      const res = await fetch("/api/social-lead-finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setHuntSummary(data.error || "Multi-source scrape failed");
        return;
      }
      setHuntSummary(
        `Queued ${data.signalsQueued ?? 0} signals · Created ${data.leadsCreated ?? 0} leads across ${(data.sources ?? []).length} sources`
      );
      await loadAll();
    } catch (err) {
      setHuntSummary(err instanceof Error ? err.message : "Network error");
    } finally {
      setHunting(false);
    }
  }

  async function handleQuickScrape(e: React.FormEvent) {
    e.preventDefault();
    setRunningQuick(true);
    setQuickResult(null);
    try {
      const res = await fetch("/api/open-source-scrapers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scraperId: selectedScraperId,
          target: targetInput,
          saveToLeads: true,
        }),
      });
      const data = await res.json();
      setQuickResult({
        items: data.items ?? [],
        errors: data.errors ?? (data.error ? [data.error] : []),
        summary: `Captured ${data.items?.length ?? 0} page(s) · ${data.signalsCreated ?? 0} signals · ${data.leadsCreated ?? 0} leads`,
      });
    } finally {
      setRunningQuick(false);
    }
  }

  async function copyInstallCmd(id: string, cmd: string) {
    await navigator.clipboard.writeText(cmd);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  const modules: ScraperModuleCard[] = [
    {
      id: "tiktok",
      title: "TikTok Scraper",
      description:
        "Scrapes public TikTok videos & comments for Pakistan e-commerce and software buyer intent.",
      href: "/tiktok",
      vendor: "vendor/tokscrape",
      ready: tiktokReady,
      badgeText: tiktokReady ? "Vendor Ready" : "Check Setup",
    },
    {
      id: "linkedin",
      title: "LinkedIn Scraper",
      description:
        "Playwright scraper for LinkedIn job search, company posts, company profiles, and person profiles.",
      href: "/linkedin",
      vendor: "vendor/linkedin-scraper",
      ready: linkedinReady,
      badgeText: linkedinReady ? "Vendor Ready" : "Check Setup",
    },
    {
      id: "watchlists",
      title: "Watchlist & Niche Scanner",
      description:
        "Automated polling across Facebook Groups, YouTube comments, Daraz.pk, OLX, PakWheels, Reddit & Web.",
      href: "/watchlists",
      vendor: "src/connectors",
      ready: true,
      badgeText: "Active",
    },
  ];

  const webAiScrapers = openSourceScrapers.filter(
    (s) => s.category === "web_ai"
  );
  const socialScrapers = openSourceScrapers.filter(
    (s) => s.category === "social"
  );
  const selectedScraper = openSourceScrapers.find(
    (s) => s.id === selectedScraperId
  );

  const renderOpenSourceGrid = (list: OpenSourceScraperItem[]) => (
    <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
      {list.map((s) => (
        <Card key={s.id} className="flex flex-col justify-between gap-2">
          <CardHeader className="space-y-2 pb-2">
            <div className="flex items-center justify-between gap-2">
              <Badge variant="outline" className="text-[11px]">
                {s.language}
              </Badge>
              <Badge
                variant={s.installed ? "default" : "secondary"}
                className="text-[11px]"
              >
                {s.statusLabel}
              </Badge>
            </div>
            <CardTitle className="flex items-center justify-between gap-2 text-sm">
              <span>{s.name}</span>
              <a
                href={s.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground hover:text-foreground"
              >
                GitHub
                <ExternalLink className="size-3" />
              </a>
            </CardTitle>
            <CardDescription className="font-mono text-[11px]">
              {s.repo}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 pt-0 text-xs">
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Strength:</span>{" "}
              {s.keyStrength}
            </p>
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">Best for:</span>{" "}
              {s.bestFor}
            </p>
            {s.envVarHint && (
              <p className="text-[11px] text-muted-foreground">
                Env: <code>{s.envVarHint}</code>
              </p>
            )}
            <div className="flex items-center justify-between gap-2 rounded-md border bg-muted/40 px-2.5 py-1.5">
              <code className="truncate text-[11px]">{s.installCmd}</code>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 shrink-0 px-1.5"
                onClick={() => void copyInstallCmd(s.id, s.installCmd)}
              >
                {copiedId === s.id ? (
                  <Check className="size-3" />
                ) : (
                  <Copy className="size-3" />
                )}
              </Button>
            </div>
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-full text-xs"
              onClick={() => {
                setSelectedScraperId(s.id);
                setTargetInput(s.defaultTargetHint);
              }}
            >
              <Play className="mr-1 size-3" />
              Select in Quick Runner
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );

  return (
    <Nav>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Bot className="size-5 text-primary" />
              <h1 className="text-2xl font-semibold tracking-tight">
                All Scrapers
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Central hub for built-in scraper modules, open-source GitHub
              crawlers, and buyer-intent connectors.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadAll()}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => void handleRunSocialHunt()}
              disabled={hunting}
            >
              <Play className="mr-1.5 size-3.5" />
              {hunting ? "Running Multi-Source Scrape..." : "Run Social Hunt"}
            </Button>
          </div>
        </div>

        {huntSummary && (
          <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">
            {huntSummary}
          </div>
        )}

        <div className="grid gap-4 md:grid-cols-3">
          {modules.map((mod) => (
            <Card key={mod.id} className="flex flex-col justify-between">
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {mod.vendor}
                  </Badge>
                  <Badge variant={mod.ready ? "default" : "secondary"}>
                    {mod.ready === null ? "Checking..." : mod.badgeText}
                  </Badge>
                </div>
                <CardTitle className="flex items-center gap-2 text-base">
                  {mod.id === "tiktok" && (
                    <Music2 className="size-4 text-primary" />
                  )}
                  {mod.id === "linkedin" && (
                    <Linkedin className="size-4 text-primary" />
                  )}
                  {mod.id === "watchlists" && (
                    <Sparkles className="size-4 text-primary" />
                  )}
                  {mod.title}
                </CardTitle>
                <CardDescription className="text-xs leading-relaxed">
                  {mod.description}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0">
                <Button
                  size="sm"
                  className="w-full"
                  render={<Link href={mod.href} />}
                >
                  Open {mod.title}
                  <ArrowRight className="ml-1.5 size-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Globe className="size-4 text-primary" />
              Open-Source Scraper Quick Runner
            </CardTitle>
            <CardDescription className="text-xs">
              Pick any of the 10 integrated open-source scrapers below, enter a
              target URL, and score extracted content into your Leads feed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              onSubmit={handleQuickScrape}
              className="grid gap-3 md:grid-cols-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="os-scraper">Scraper Engine</Label>
                <Select
                  value={selectedScraperId}
                  onValueChange={(v) => {
                    if (!v) return;
                    setSelectedScraperId(v);
                    const found = openSourceScrapers.find((s) => s.id === v);
                    if (found) setTargetInput(found.defaultTargetHint);
                  }}
                >
                  <SelectTrigger id="os-scraper" className="w-full">
                    <SelectValue>
                      {selectedScraper?.name ?? selectedScraperId}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent className="min-w-64" alignItemWithTrigger={false}>
                    {openSourceScrapers.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="os-target">Target URL</Label>
                <Input
                  id="os-target"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="https://www.daraz.pk/..."
                />
              </div>
              <div className="flex items-end">
                <Button
                  type="submit"
                  className="w-full"
                  disabled={runningQuick}
                >
                  <Play className="mr-1.5 size-3.5" />
                  {runningQuick ? "Scraping..." : "Run Quick Scrape"}
                </Button>
              </div>
            </form>

            {quickResult && (
              <div className="space-y-2 rounded-md border bg-muted/30 p-3 text-sm">
                <p className="font-medium">{quickResult.summary}</p>
                {quickResult.errors.map((err, i) => (
                  <p key={i} className="text-xs text-destructive">
                    {err}
                  </p>
                ))}
                {quickResult.items.map((item) => (
                  <div
                    key={item.externalId}
                    className="rounded border bg-background p-2.5 text-xs"
                  >
                    <p className="font-medium">{item.title}</p>
                    <p className="mt-1 line-clamp-3 text-muted-foreground">
                      {item.body}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            1. Top General-Purpose &amp; AI Web Scrapers
          </h2>
          {renderOpenSourceGrid(webAiScrapers)}
        </div>

        <div className="space-y-3">
          <h2 className="text-lg font-semibold tracking-tight">
            2. Top Open-Source Social Media Scrapers
          </h2>
          {renderOpenSourceGrid(socialScrapers)}
        </div>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base">
                Built-in Source Connectors ({connectors.length})
              </CardTitle>
              <CardDescription className="text-xs">
                Live configuration status and captured lead counts per scraper
                source.
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="outline"
              render={<Link href="/settings" />}
            >
              <Settings2 className="mr-1.5 size-3.5" />
              Configure Sources
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Loading scrapers...
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {connectors.map((c) => {
                  const stat = sourceStats[c.name];
                  const dedicatedHref =
                    c.name === "tiktok_scrape"
                      ? "/tiktok"
                      : c.name === "linkedin_scrape" ||
                          c.name === "linkedin_public"
                        ? "/linkedin"
                        : "/watchlists";

                  return (
                    <div
                      key={c.name}
                      className="flex flex-col justify-between gap-3 rounded-lg border bg-card p-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant="outline"
                            className="font-mono text-[11px]"
                          >
                            {c.name}
                          </Badge>
                          <Badge
                            variant={c.configured ? "default" : "secondary"}
                            className="text-[11px]"
                          >
                            {c.configured ? (
                              <CheckCircle2 className="mr-1 size-3" />
                            ) : (
                              <XCircle className="mr-1 size-3" />
                            )}
                            {c.configured ? "Ready" : "Needs Config"}
                          </Badge>
                        </div>
                        <p className="text-sm font-medium leading-snug">
                          {c.label}
                        </p>
                      </div>

                      <div className="flex items-center justify-between border-t pt-2.5 text-xs text-muted-foreground">
                        <span className="tabular-nums">
                          {stat
                            ? `${stat.total} leads (${stat.won} won)`
                            : "0 leads"}
                        </span>
                        <Link
                          href={dedicatedHref}
                          className="font-medium text-primary hover:underline underline-offset-2"
                        >
                          Open →
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </Nav>
  );
}
