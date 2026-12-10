"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  ExternalLink,
  Linkedin,
  Play,
  RefreshCw,
  User,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type ScrapeMode = "jobs" | "company_posts" | "company" | "person";

interface ScraperStatus {
  installed: boolean;
  hasSession: boolean;
  sessionSource: "file" | "cookie" | "none";
  vendorRepo: string;
}

interface ScrapedItem {
  kind: "job" | "post" | "company" | "person";
  externalId: string;
  url: string;
  title: string;
  author: string;
  location: string | null;
  body: string;
  publishedAt: string | null;
}

interface RecentLinkedInLead {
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
  body?: string;
  url: string;
  authorHandle: string;
  source: string;
  publishedAt?: string;
}

const MODE_LABELS: Record<ScrapeMode, string> = {
  jobs: "Jobs Search (Public)",
  company_posts: "Company Posts (Session)",
  company: "Company Profile (Session)",
  person: "Person Profile (Session)",
};

export default function LinkedInScraperPage() {
  const [status, setStatus] = useState<ScraperStatus | null>(null);
  const [recentLeads, setRecentLeads] = useState<RecentLinkedInLead[]>([]);
  const [items, setItems] = useState<ScrapedItem[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [running, setRunning] = useState(false);

  const [mode, setMode] = useState<ScrapeMode>("jobs");
  const [keywords, setKeywords] = useState("software developer");
  const [location, setLocation] = useState("Pakistan");
  const [targetUrl, setTargetUrl] = useState("");
  const [limit, setLimit] = useState("10");
  const [saveToLeads, setSaveToLeads] = useState(true);
  const [runSummary, setRunSummary] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await fetch("/api/linkedin-scraper");
      if (res.ok) {
        const data = await res.json();
        setStatus(data.status ?? null);
        setRecentLeads(data.recentLeads ?? []);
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
      const res = await fetch("/api/linkedin-scraper", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          keywords,
          location,
          targetUrl,
          limit: Math.max(1, Math.min(25, Number(limit) || 10)),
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
        `Scraped ${data.items?.length ?? 0} items · ${data.signalsCreated ?? 0} new signals · ${data.leadsCreated ?? 0} leads created`
      );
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
              <Linkedin className="size-5 text-primary" />
              <h1 className="text-2xl font-semibold tracking-tight">
                LinkedIn Scraper
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Standalone Playwright scraper module powered by vendored{" "}
              <a
                href={
                  status?.vendorRepo ||
                  "https://github.com/joeyism/linkedin_scraper"
                }
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 hover:text-foreground"
              >
                joeyism/linkedin_scraper
              </a>
              .
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loadingStatus ? (
              <Badge variant="secondary">Checking status...</Badge>
            ) : (
              <>
                <Badge variant={status?.installed ? "default" : "destructive"}>
                  {status?.installed ? (
                    <CheckCircle2 className="mr-1 size-3" />
                  ) : (
                    <AlertCircle className="mr-1 size-3" />
                  )}
                  {status?.installed ? "Vendor Ready" : "Not Installed"}
                </Badge>
                <Badge variant={status?.hasSession ? "default" : "outline"}>
                  {status?.hasSession
                    ? `Session: ${status.sessionSource}`
                    : "Public Jobs Mode (No Session)"}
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

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Run LinkedIn Scrape</CardTitle>
            <CardDescription>
              Public job search works without login. Company posts, company
              profiles, and person profiles require{" "}
              <code className="text-xs">LINKEDIN_SESSION_FILE</code> or{" "}
              <code className="text-xs">LINKEDIN_LI_AT</code> in{" "}
              <code className="text-xs">.env.local</code>. Install Python deps
              with <code className="text-xs">pnpm run li-scraper:install</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRun} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="li-mode">Scrape Mode</Label>
                  <Select
                    value={mode}
                    onValueChange={(v) => {
                      if (v) setMode(v as ScrapeMode);
                    }}
                  >
                    <SelectTrigger id="li-mode" className="w-full">
                      <SelectValue>{MODE_LABELS[mode]}</SelectValue>
                    </SelectTrigger>
                    <SelectContent className="min-w-60" alignItemWithTrigger={false}>
                      {(Object.keys(MODE_LABELS) as ScrapeMode[]).map((m) => (
                        <SelectItem key={m} value={m}>
                          {MODE_LABELS[m]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {mode === "jobs" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="li-keywords">Keywords</Label>
                      <Input
                        id="li-keywords"
                        value={keywords}
                        onChange={(e) => setKeywords(e.target.value)}
                        placeholder="e.g. Next.js, Shopify, React"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="li-location">Location</Label>
                      <Input
                        id="li-location"
                        value={location}
                        onChange={(e) => setLocation(e.target.value)}
                        placeholder="e.g. Pakistan, Lahore, Remote"
                      />
                    </div>
                  </>
                ) : (
                  <div className="space-y-1.5 md:col-span-2">
                    <Label htmlFor="li-url">LinkedIn Target URL</Label>
                    <Input
                      id="li-url"
                      value={targetUrl}
                      onChange={(e) => setTargetUrl(e.target.value)}
                      placeholder={
                        mode === "person"
                          ? "https://www.linkedin.com/in/username/"
                          : "https://www.linkedin.com/company/company-name/"
                      }
                    />
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="li-limit">Max Results</Label>
                  <Input
                    id="li-limit"
                    type="number"
                    min={1}
                    max={25}
                    value={limit}
                    onChange={(e) => setLimit(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <div className="flex items-center gap-2">
                  <Switch
                    id="li-save"
                    checked={saveToLeads}
                    onCheckedChange={setSaveToLeads}
                  />
                  <Label htmlFor="li-save" className="text-sm font-normal">
                    Score &amp; save results into Leads feed
                  </Label>
                </div>

                <Button type="submit" disabled={running}>
                  <Play className="mr-1.5 size-3.5" />
                  {running ? "Scraping LinkedIn..." : "Start Scrape"}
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
              Saved LinkedIn Leads ({recentLeads.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="results">
            {items.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-sm text-muted-foreground">
                  Run a scrape above to inspect LinkedIn jobs, company posts,
                  companies, or profiles here.
                </CardContent>
              </Card>
            ) : (
              <ScrollArea className="max-h-[680px] pr-2.5 [&>[data-slot=scroll-area-viewport]]:max-h-[680px]">
                <div className="grid gap-3 md:grid-cols-2">
                  {items.map((item) => (
                    <Card key={item.externalId} className="gap-2">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="outline" className="capitalize">
                            {item.kind === "job" && (
                              <Briefcase className="mr-1 size-3" />
                            )}
                            {(item.kind === "company" ||
                              item.kind === "post") && (
                              <Building2 className="mr-1 size-3" />
                            )}
                            {item.kind === "person" && (
                              <User className="mr-1 size-3" />
                            )}
                            {item.kind}
                          </Badge>
                          {item.location && (
                            <Badge variant="secondary">{item.location}</Badge>
                          )}
                        </div>
                        <CardTitle className="text-sm leading-snug">
                          {item.title}
                        </CardTitle>
                        <CardDescription className="text-xs">
                          {item.author}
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
                          Open on LinkedIn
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
                  No LinkedIn leads saved yet.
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
                          <Link
                            href={`/leads/${lead.id}`}
                            className="hover:underline underline-offset-2"
                          >
                            {lead.title || lead.product || "LinkedIn Lead"}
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
              </ScrollArea>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </Nav>
  );
}
