"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Music2,
  Play,
  RefreshCw,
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ScraperStatus {
  installed: boolean;
  vendorRepo: string;
  maxVideos: number;
  maxComments: number;
  maxQueries: number;
  reason?: string;
}

interface ScrapedItem {
  externalId: string;
  url: string;
  title: string;
  authorHandle: string;
  body: string;
  publishedAt: string;
  videoTitle?: string | null;
}

interface RecentLead {
  id: number;
  intentScore: number;
  product: string | null;
  category?: string | null;
  city: string | null;
  budgetPkr?: number | null;
  intentReason?: string;
  suggestedReply?: string;
  contactPhone?: string | null;
  contactEmail?: string | null;
  contactHandle?: string | null;
  status: string;
  createdAt: string;
  title: string;
  url: string;
  authorHandle: string;
  source: string;
  body?: string;
  publishedAt?: string;
}

const ECOMMERCE_KEYWORD_PRESETS: ReadonlyArray<{
  label: string;
  keywords: string[];
}> = [
  {
    label: "Skincare & Beauty",
    keywords: ["skincare", "serum", "sunscreen", "makeup", "perfume"],
  },
  {
    label: "Fashion & Apparel",
    keywords: ["lawn suit", "abaya", "kurti", "sneakers", "handbag", "watch"],
  },
  {
    label: "Electronics & Gadgets",
    keywords: ["earbuds", "smartwatch", "iphone", "laptop", "power bank"],
  },
  {
    label: "Home & Kitchen",
    keywords: ["air fryer", "coffee maker", "bedsheet", "home decor"],
  },
  {
    label: "COD & Daraz Buyers",
    keywords: ["cash on delivery", "daraz", "price", "order", "original"],
  },
  {
    label: "Ecommerce Sellers",
    keywords: ["shopify", "dropshipping", "ecommerce", "daraz seller"],
  },
];

export default function TikTokScraperPage() {
  const [status, setStatus] = useState<ScraperStatus | null>(null);
  const [recentLeads, setRecentLeads] = useState<RecentLead[]>([]);
  const [items, setItems] = useState<ScrapedItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [running, setRunning] = useState(false);

  const [keywords, setKeywords] = useState(
    "skincare,abaya,earbuds,air fryer,daraz,price"
  );
  const [cities, setCities] = useState("Karachi,Lahore,Islamabad");
  const [maxVideos, setMaxVideos] = useState("5");
  const [maxComments, setMaxComments] = useState("20");
  const [maxQueries, setMaxQueries] = useState("3");
  const [headed, setHeaded] = useState(false);
  const [saveToLeads, setSaveToLeads] = useState(true);
  const [runSummary, setRunSummary] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/tiktok-scraper");
      if (res.ok) {
        const data = await res.json();
        setStatus(data.status ?? null);
        setRecentLeads(data.recentLeads ?? []);
        if (data.status?.maxVideos) setMaxVideos(String(data.status.maxVideos));
        if (data.status?.maxComments) {
          setMaxComments(String(data.status.maxComments));
        }
        if (data.status?.maxQueries) {
          setMaxQueries(String(data.status.maxQueries));
        }
      }
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  function addKeywordPreset(presetKeywords: string[]) {
    const existing = keywords
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const seen = new Set(existing.map((s) => s.toLowerCase()));
    const merged = [...existing];
    for (const kw of presetKeywords) {
      if (!seen.has(kw.toLowerCase())) {
        seen.add(kw.toLowerCase());
        merged.push(kw);
      }
    }
    setKeywords(merged.join(","));
  }

  async function handleRun(e: React.FormEvent) {
    e.preventDefault();
    setRunning(true);
    setErrors([]);
    setRunSummary(null);
    try {
      const res = await fetch("/api/tiktok-scraper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          keywords,
          cities,
          maxVideos: Math.max(1, Math.min(12, Number(maxVideos) || 5)),
          maxComments: Math.max(5, Math.min(50, Number(maxComments) || 20)),
          maxQueries: Math.max(1, Math.min(6, Number(maxQueries) || 3)),
          headed,
          saveToLeads,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrors([data.error || "Scrape failed"]);
        return;
      }
      setItems(data.items ?? []);
      setErrors(data.errors ?? []);
      if (Array.isArray(data.recentLeads)) {
        setRecentLeads(data.recentLeads);
      }
      setRunSummary(
        `Videos ${data.videosTouched ?? 0} · comments ${data.items?.length ?? 0} · signals ${data.signalsCreated ?? 0} · leads ${data.leadsCreated ?? 0}`
      );
      void loadStatus();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Network error"]);
    } finally {
      setRunning(false);
    }
  }

  return (
    <Nav>
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Music2 className="size-5 text-primary" />
              <h1 className="text-2xl font-semibold tracking-tight">
                TikTok Scraper
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Public keyword search + comment scrape via{" "}
              <a
                href={
                  status?.vendorRepo ||
                  "https://github.com/AntoinePaix/tokscrape"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-foreground"
              >
                AntoinePaix/tokscrape
              </a>
              . Install with{" "}
              <code className="text-xs">pnpm run tt-scraper:install</code>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loadingStatus ? (
              <Badge variant="secondary">Checking status...</Badge>
            ) : (
              <Badge variant={status?.installed ? "default" : "destructive"}>
                {status?.installed ? (
                  <CheckCircle2 className="mr-1 size-3" />
                ) : (
                  <AlertCircle className="mr-1 size-3" />
                )}
                {status?.installed ? "Vendor Ready" : "Not Installed"}
              </Badge>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => void loadStatus()}
              disabled={loadingStatus}
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${loadingStatus ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          </div>
        </div>

        {status?.reason && !status.installed && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm">
            {status.reason}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run TikTok Scrape</CardTitle>
            <CardDescription>
              Searches public TikTok for Pakistan / ecommerce / software
              queries, then pulls comments and keeps buyer-intent matches.
              Headed mode helps if TikTok blocks headless Chromium.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="tt-keywords">Intent Keywords</Label>
                  <Input
                    id="tt-keywords"
                    value={keywords}
                    onChange={(e) => setKeywords(e.target.value)}
                    placeholder="skincare, abaya, earbuds, air fryer, daraz, price"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {ECOMMERCE_KEYWORD_PRESETS.map((preset) => (
                      <Button
                        key={preset.label}
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-6 px-2 text-[11px]"
                        onClick={() => addKeywordPreset(preset.keywords)}
                      >
                        + {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="tt-cities">Cities</Label>
                  <Input
                    id="tt-cities"
                    value={cities}
                    onChange={(e) => setCities(e.target.value)}
                    placeholder="Karachi, Lahore, Islamabad"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tt-videos">Max Videos / Query</Label>
                  <Input
                    id="tt-videos"
                    type="number"
                    min={1}
                    max={12}
                    value={maxVideos}
                    onChange={(e) => setMaxVideos(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tt-comments">Max Comments / Video</Label>
                  <Input
                    id="tt-comments"
                    type="number"
                    min={5}
                    max={50}
                    value={maxComments}
                    onChange={(e) => setMaxComments(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tt-queries">Max Queries</Label>
                  <Input
                    id="tt-queries"
                    type="number"
                    min={1}
                    max={6}
                    value={maxQueries}
                    onChange={(e) => setMaxQueries(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="tt-save"
                      checked={saveToLeads}
                      onCheckedChange={setSaveToLeads}
                    />
                    <Label htmlFor="tt-save" className="text-sm font-normal">
                      Score &amp; save into Leads
                    </Label>
                  </div>
                  <div className="flex items-center gap-2">
                    <Switch
                      id="tt-headed"
                      checked={headed}
                      onCheckedChange={setHeaded}
                    />
                    <Label htmlFor="tt-headed" className="text-sm font-normal">
                      Headed browser
                    </Label>
                  </div>
                </div>

                <Button
                  type="submit"
                  disabled={running || status?.installed === false}
                >
                  <Play className="mr-1.5 size-3.5" />
                  {running ? "Scraping TikTok..." : "Start Scrape"}
                </Button>
              </div>
            </form>

            {runSummary && (
              <div className="mt-4 rounded-md border bg-muted/40 px-3 py-2 text-sm">
                {runSummary}
              </div>
            )}

            {errors.length > 0 && (
              <div className="mt-4 space-y-1 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {errors.map((err, i) => (
                  <p key={i}>{err}</p>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Tabs defaultValue="results" className="space-y-4">
          <TabsList>
            <TabsTrigger value="results">
              Latest Scrape ({items.length})
            </TabsTrigger>
            <TabsTrigger value="saved">
              Saved TikTok Leads ({recentLeads.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="results">
            {items.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Run a scrape above to inspect public TikTok comments here.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {items.map((item) => (
                  <Card key={item.externalId} className="gap-2">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm leading-snug">
                        {item.title}
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {item.authorHandle}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      {item.body && (
                        <p className="line-clamp-4 text-xs text-muted-foreground">
                          {item.body}
                        </p>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        render={
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          />
                        }
                      >
                        <ExternalLink className="mr-1 size-3" />
                        Open on TikTok
                      </Button>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="saved">
            {recentLeads.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No TikTok leads saved yet.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {recentLeads.map((lead) => (
                  <Card key={lead.id} className="gap-2">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant={
                              lead.intentScore >= 80 ? "default" : "secondary"
                            }
                            className="font-mono tabular-nums"
                          >
                            {lead.intentScore}
                          </Badge>
                          <Badge variant="outline">{lead.status}</Badge>
                        </div>
                        {lead.city && (
                          <Badge variant="secondary">{lead.city}</Badge>
                        )}
                      </div>
                      <CardTitle className="line-clamp-2 text-sm leading-snug">
                        <Link
                          href={`/leads/${lead.id}`}
                          className="hover:underline underline-offset-2"
                        >
                          {lead.title || lead.product || "TikTok Lead"}
                        </Link>
                      </CardTitle>
                      <CardDescription className="text-xs">
                        {lead.authorHandle} · {lead.source}
                        {lead.budgetPkr ? ` · PKR ${lead.budgetPkr.toLocaleString()}` : ""}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3 pt-0">
                      {lead.body && (
                        <p className="line-clamp-3 text-xs text-muted-foreground">
                          {lead.body}
                        </p>
                      )}
                      {lead.intentReason && (
                        <p className="text-xs text-foreground/80">
                          <span className="font-medium">Intent:</span> {lead.intentReason}
                        </p>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="default"
                          className="h-7 text-xs"
                          render={<Link href={`/leads/${lead.id}`} />}
                        >
                          Lead Details
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          render={
                            <a
                              href={lead.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          }
                        >
                          <ExternalLink className="mr-1 size-3" />
                          View Source
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Nav>
  );
}
