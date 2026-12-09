"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { RefreshCw, SlidersHorizontal } from "lucide-react";
import { Nav } from "@/components/Nav";
import { LeadCard, type LeadItem } from "@/components/LeadCard";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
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

export default function LeadFeedPage() {
  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [watchlists, setWatchlists] = useState<WatchlistOption[]>([]);
  const [loading, setLoading] = useState(true);

  const [statusFilter, setStatusFilter] = useState("all");
  const [cityFilter, setCityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [watchlistFilter, setWatchlistFilter] = useState("all");
  const [minScore, setMinScore] = useState(50);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.set("status", statusFilter);
      if (cityFilter !== "all") params.set("city", cityFilter);
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      if (watchlistFilter !== "all") params.set("watchlistId", watchlistFilter);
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
  }, [statusFilter, cityFilter, sourceFilter, watchlistFilter, minScore]);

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

  const stats = useMemo(() => {
    const total = leads.length;
    const highIntent = leads.filter((l) => l.intentScore >= 80).length;
    const fresh = leads.filter((l) => l.status === "new").length;
    const contactedOrWon = leads.filter(
      (l) => l.status === "contacted" || l.status === "won"
    ).length;
    return { total, highIntent, fresh, contactedOrWon };
  }, [leads]);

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
          <div className="flex items-center gap-2">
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

        {/* KPI Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Matching Leads</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stats.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>High Intent (80+)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stats.highIntent}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>New / Uncontacted</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stats.fresh}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Contacted / Won</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{stats.contactedOrWon}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Filter Bar */}
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2 text-sm font-medium">
              <SlidersHorizontal className="size-4 text-muted-foreground" />
              Filters
            </div>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v ?? "all")}
                items={{
                  all: "All statuses",
                  new: "New",
                  contacted: "Contacted",
                  won: "Won",
                  dismissed: "Dismissed",
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All statuses" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="new">New</SelectItem>
                  <SelectItem value="contacted">Contacted</SelectItem>
                  <SelectItem value="won">Won</SelectItem>
                  <SelectItem value="dismissed">Dismissed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>City</Label>
              <Select
                value={cityFilter}
                onValueChange={(v) => setCityFilter(v ?? "all")}
                items={Object.fromEntries(
                  CITIES.map((city) => [city, city === "all" ? "All cities" : city])
                )}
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
                items={{
                  all: "All sources",
                  reddit: "Reddit PK",
                  public_web: "Open Web Scraper",
                  serpapi: "SerpAPI",
                  youtube: "YouTube PK",
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="All sources" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All sources</SelectItem>
                  <SelectItem value="reddit">Reddit PK</SelectItem>
                  <SelectItem value="public_web">Open Web Scraper</SelectItem>
                  <SelectItem value="serpapi">SerpAPI</SelectItem>
                  <SelectItem value="youtube">YouTube PK</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Watchlist</Label>
              <Select
                value={watchlistFilter}
                onValueChange={(v) => setWatchlistFilter(v ?? "all")}
                items={{
                  all: "All watchlists",
                  ...Object.fromEntries(watchlists.map((wl) => [String(wl.id), wl.name])),
                }}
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
          </CardContent>
        </Card>

        {/* Leads List */}
        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Loading buyer-intent leads...
            </CardContent>
          </Card>
        ) : leads.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">No leads yet</CardTitle>
              <CardDescription>
                Create a watchlist and click &ldquo;Run Now&rdquo; to scan
                Reddit Pakistan and the open-source web scraper for buyer posts.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button render={<Link href="/watchlists" />}>
                Create First Watchlist
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4">
            {leads.map((lead) => (
              <LeadCard
                key={lead.id}
                lead={lead}
                onStatusChange={handleStatusChange}
              />
            ))}
          </div>
        )}
      </div>
    </Nav>
  );
}
