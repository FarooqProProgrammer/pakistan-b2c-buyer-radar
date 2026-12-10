"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Clock, RefreshCw } from "lucide-react";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface TodayData {
  summarySentence: string;
  metrics: {
    prospectsFound: number;
    emailsSent: number;
    repliesReceived: number;
    interestedReplies: number;
    awaitingApproval: number;
  };
  setup: {
    aiProvider: string;
    mailMode: string;
    campaignsCount: number;
  };
  recentCampaigns: Array<{
    id: number;
    name: string;
    offerSummary: string;
    dailyLimit: number;
    status: string;
  }>;
}

export default function TodayPage() {
  const [data, setData] = useState<TodayData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadToday = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sellbird/today", { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadToday();
  }, [loadToday]);

  return (
    <Nav>
      <div className="space-y-6">
        <PageHeader
          title="Today"
          description="What Sellbird did, what waits for your approval, and your outbound readiness"
          actions={
            <>
              <Button
                size="sm"
                variant="outline"
                onClick={loadToday}
                disabled={loading}
              >
                <RefreshCw
                  className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
              <Button size="sm" render={<Link href="/outbound" />}>
                Review Outbound
                <ArrowRight className="ml-1.5 size-3.5" />
              </Button>
            </>
          }
        />

        {loading && !data ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl border border-border/80 bg-card" />
            <div className="h-20 animate-pulse rounded-xl border border-border/80 bg-card" />
          </div>
        ) : (
          <>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription className="font-mono text-[11px] uppercase tracking-wider">
                  Agent Summary
                </CardDescription>
                <CardTitle className="text-base font-medium leading-relaxed">
                  {data?.summarySentence}
                </CardTitle>
              </CardHeader>
            </Card>

            <div className="grid grid-cols-2 divide-y divide-border/80 overflow-hidden rounded-xl border border-border/80 bg-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="px-5 py-4">
                <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
                  People Found
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                  {data?.metrics.prospectsFound ?? 0}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
                  Waiting for OK
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-primary">
                  {data?.metrics.awaitingApproval ?? 0}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
                  Approved / Sent
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                  {data?.metrics.emailsSent ?? 0}
                </p>
              </div>
              <div className="px-5 py-4">
                <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
                  Replies (Interested)
                </p>
                <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums">
                  {data?.metrics.repliesReceived ?? 0}{" "}
                  <span className="text-sm text-muted-foreground">
                    ({data?.metrics.interestedReplies ?? 0})
                  </span>
                </p>
              </div>
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Setup Readiness</CardTitle>
                  <CardDescription>
                    Subscription CLI or API key + email verification &amp; mailer
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between border-b pb-2.5">
                    <span>AI Personalization Engine</span>
                    <Badge variant="outline" className="font-mono text-xs">
                      {data?.setup.aiProvider ?? "heuristic"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between border-b pb-2.5">
                    <span>Outbound Mail Transport</span>
                    <Badge
                      variant={
                        data?.setup.mailMode === "resend"
                          ? "default"
                          : "secondary"
                      }
                      className="font-mono text-xs"
                    >
                      {data?.setup.mailMode === "resend"
                        ? "Resend Live"
                        : "Safe Dry-Run"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Active Campaigns</span>
                    <span className="flex items-center gap-1.5 font-mono text-xs">
                      {(data?.setup.campaignsCount ?? 0) > 0 ? (
                        <CheckCircle2 className="size-3.5 text-primary" />
                      ) : (
                        <Clock className="size-3.5 text-muted-foreground" />
                      )}
                      {data?.setup.campaignsCount ?? 0}
                    </span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Recent Campaigns</CardTitle>
                  <CardDescription>
                    Manage offers and add target websites in Outbound
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {(data?.recentCampaigns ?? []).length === 0 ? (
                    <div className="space-y-2 py-2">
                      <p className="text-sm text-muted-foreground">
                        No campaigns created yet.
                      </p>
                      <Button size="sm" render={<Link href="/outbound" />}>
                        Create First Campaign
                      </Button>
                    </div>
                  ) : (
                    data?.recentCampaigns.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between border-b pb-2.5 last:border-0 last:pb-0"
                      >
                        <div className="min-w-0 pr-3">
                          <p className="truncate text-sm font-medium">
                            {c.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {c.offerSummary}
                          </p>
                        </div>
                        <Badge variant="secondary" className="font-mono text-xs">
                          {c.dailyLimit}/day
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </Nav>
  );
}
