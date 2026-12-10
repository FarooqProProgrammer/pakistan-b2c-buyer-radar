"use client";

import { useCallback, useEffect, useState } from "react";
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
import { ScrollArea } from "@/components/ui/scroll-area";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface TikTokAccount {
  id: string;
  username: string;
  displayName?: string;
  profileUrl?: string;
  isActive: boolean;
}

interface ScraperStatus {
  configured: boolean;
  platforms: string;
  maxPosts: number;
  maxComments: number;
  accounts: TikTokAccount[];
  reason?: string;
}

interface ScrapedItem {
  externalId: string;
  url: string;
  title: string;
  authorHandle: string;
  body: string;
  publishedAt: string;
}

interface RecentLead {
  id: number;
  intentScore: number;
  product: string | null;
  city: string | null;
  status: string;
  createdAt: string;
  title: string;
  url: string;
  authorHandle: string;
  source: string;
  body?: string;
}

export default function TikTokScraperPage() {
  const [status, setStatus] = useState<ScraperStatus | null>(null);
  const [recentLeads, setRecentLeads] = useState<RecentLead[]>([]);
  const [items, setItems] = useState<ScrapedItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [running, setRunning] = useState(false);

  const [keywords, setKeywords] = useState(
    "laptop,phone,shopify,website,skincare"
  );
  const [cities, setCities] = useState("Karachi,Lahore,Islamabad");
  const [maxPosts, setMaxPosts] = useState("10");
  const [maxComments, setMaxComments] = useState("25");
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
        if (data.status?.maxPosts) setMaxPosts(String(data.status.maxPosts));
        if (data.status?.maxComments) {
          setMaxComments(String(data.status.maxComments));
        }
      }
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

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
          maxPosts: Math.max(1, Math.min(25, Number(maxPosts) || 10)),
          maxComments: Math.max(1, Math.min(50, Number(maxComments) || 25)),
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
        `Found ${data.items?.length ?? 0} comments · ${data.signalsCreated ?? 0} new signals · ${data.leadsCreated ?? 0} leads`
      );
      void loadStatus();
    } catch (err) {
      setErrors([err instanceof Error ? err.message : "Network error"]);
    } finally {
      setRunning(false);
    }
  }

  const primaryAccount = status?.accounts[0];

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
              Pull buyer comments from your Zernio-connected TikTok account
              {primaryAccount ? (
                <>
                  {" "}
                  (
                  <a
                    href={
                      primaryAccount.profileUrl ||
                      `https://www.tiktok.com/@${primaryAccount.username}`
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4 hover:text-foreground"
                  >
                    @{primaryAccount.username}
                  </a>
                  )
                </>
              ) : null}
              . Zernio only exposes comments on{" "}
              <span className="font-medium text-foreground/80">your</span>{" "}
              videos.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loadingStatus ? (
              <Badge variant="secondary">Checking status...</Badge>
            ) : (
              <>
                <Badge
                  variant={status?.configured ? "default" : "destructive"}
                >
                  {status?.configured ? (
                    <CheckCircle2 className="mr-1 size-3" />
                  ) : (
                    <AlertCircle className="mr-1 size-3" />
                  )}
                  {status?.configured ? "Zernio Ready" : "API Key Missing"}
                </Badge>
                <Badge
                  variant={
                    (status?.accounts.length ?? 0) > 0 ? "default" : "outline"
                  }
                >
                  {(status?.accounts.length ?? 0) > 0
                    ? `${status!.accounts.length} TikTok account`
                    : "No TikTok connected"}
                </Badge>
              </>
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

        {status?.reason && (
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-900 dark:text-amber-100">
            {status.reason}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run TikTok Scrape</CardTitle>
            <CardDescription>
              Uses <code className="text-xs">ZERNIO_API_KEY</code>. Lists videos
              on the connected TikTok account, then fetches comments. Set a
              webhook to{" "}
              <code className="text-xs">/api/webhooks/zernio</code> for realtime
              comments.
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
                    placeholder="laptop, shopify, skincare"
                  />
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
                  <Label htmlFor="tt-posts">Max Videos</Label>
                  <Input
                    id="tt-posts"
                    type="number"
                    min={1}
                    max={25}
                    value={maxPosts}
                    onChange={(e) => setMaxPosts(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tt-comments">Max Comments / Video</Label>
                  <Input
                    id="tt-comments"
                    type="number"
                    min={1}
                    max={50}
                    value={maxComments}
                    onChange={(e) => setMaxComments(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="tt-save"
                    checked={saveToLeads}
                    onCheckedChange={setSaveToLeads}
                  />
                  <Label htmlFor="tt-save" className="text-sm font-normal">
                    Score &amp; save results into Leads feed
                  </Label>
                </div>

                <Button
                  type="submit"
                  disabled={running || !status?.configured}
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
            <TabsTrigger value="accounts">
              Accounts ({status?.accounts.length ?? 0})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="results">
            {items.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Run a scrape above to inspect TikTok comments here.
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="max-h-[680px] pr-2.5 [&>[data-slot=scroll-area-viewport]]:max-h-[680px]">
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
              </ScrollArea>
            )}
          </TabsContent>

          <TabsContent value="saved">
            {recentLeads.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  No TikTok / Zernio leads saved yet.
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="max-h-[680px] pr-2.5 [&>[data-slot=scroll-area-viewport]]:max-h-[680px]">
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
                          {lead.title || lead.product || "TikTok Lead"}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {lead.authorHandle} · {lead.source}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="pt-0">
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
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </ScrollArea>
            )}
          </TabsContent>

          <TabsContent value="accounts">
            {(status?.accounts.length ?? 0) === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Connect TikTok in the{" "}
                  <a
                    href="https://zernio.com/dashboard"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-4"
                  >
                    Zernio dashboard
                  </a>
                  , then refresh.
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
                {status!.accounts.map((acc) => (
                  <Card key={acc.id}>
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-sm">
                          @{acc.username}
                        </CardTitle>
                        <Badge
                          variant={acc.isActive ? "default" : "outline"}
                        >
                          {acc.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>
                      {acc.displayName && (
                        <CardDescription>{acc.displayName}</CardDescription>
                      )}
                    </CardHeader>
                    <CardContent>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        render={
                          <a
                            href={
                              acc.profileUrl ||
                              `https://www.tiktok.com/@${acc.username}`
                            }
                            target="_blank"
                            rel="noopener noreferrer"
                          />
                        }
                      >
                        <ExternalLink className="mr-1 size-3" />
                        Open Profile
                      </Button>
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
