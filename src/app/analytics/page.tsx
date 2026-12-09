"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Nav } from "@/components/Nav";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { sourceLabel } from "@/lib/sources";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface AnalyticsData {
  summary: {
    totalSignals: number;
    totalLeads: number;
    wonLeads: number;
    contactedLeads: number;
    avgScore: number;
    totalBudgetPkr: number;
    lostLeads: number;
    winRatePct: number;
    revenuePkr: number;
    avgResponseMinutes: number | null;
  };
  funnel: { found: number; contacted: number; won: number; lost: number };
  byTemplate: Array<{
    templateId: number;
    name: string;
    language: string;
    sent: number;
    contacted: number;
    won: number;
    winRatePct: number;
    revenuePkr: number;
  }>;
  lostReasons: Array<{ reason: string; count: number }>;
  byCity: Array<{
    city: string;
    total: number;
    won: number;
    budgetPkr: number;
  }>;
  bySource: Array<{
    source: string;
    total: number;
    won: number;
    lost: number;
    winRatePct: number;
    revenuePkr: number;
    avgScore: number;
  }>;
  topProducts: Array<{
    product: string;
    count: number;
    avgScore: number;
  }>;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/analytics");
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const summary = data?.summary ?? {
    totalSignals: 0,
    totalLeads: 0,
    wonLeads: 0,
    contactedLeads: 0,
    avgScore: 0,
    totalBudgetPkr: 0,
    lostLeads: 0,
    winRatePct: 0,
    revenuePkr: 0,
    avgResponseMinutes: null as number | null,
  };
  const funnel = data?.funnel ?? { found: 0, contacted: 0, won: 0, lost: 0 };
  const funnelMax = Math.max(1, funnel.found);
  const responseLabel =
    summary.avgResponseMinutes === null
      ? "-"
      : summary.avgResponseMinutes < 60
        ? `${summary.avgResponseMinutes}m`
        : `${(summary.avgResponseMinutes / 60).toFixed(1)}h`;

  return (
    <Nav>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Analytics</h1>
            <p className="text-sm text-muted-foreground">
              Market demand, city distribution, and source performance across
              Pakistan
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={loadAnalytics}
            disabled={loading}
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Refresh
          </Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Raw Signals Scraped</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {summary.totalSignals}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Qualified Leads</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {summary.totalLeads}
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Win rate (won / closed)</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {summary.winRatePct}%
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Closed revenue</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                PKR {summary.revenuePkr.toLocaleString()}
              </CardTitle>
              <p className="text-xs text-muted-foreground tabular-nums">
                {summary.totalBudgetPkr.toLocaleString()} detected buyer budget ·
                avg first reply {responseLabel}
              </p>
            </CardHeader>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Pipeline funnel</CardTitle>
              <CardDescription>
                Where leads drop off between found, contacted and closed
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(
                [
                  ["Found", funnel.found, "bg-primary"],
                  ["Contacted", funnel.contacted, "bg-primary/80"],
                  ["Won", funnel.won, "bg-emerald-500"],
                  ["Lost", funnel.lost, "bg-destructive/70"],
                ] as const
              ).map(([label, n, color]) => (
                <div key={label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium">{label}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {n}
                      {label !== "Found" && funnel.found > 0
                        ? ` (${Math.round((n / funnel.found) * 100)}%)`
                        : ""}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${color}`}
                      style={{ width: `${Math.max(2, (n / funnelMax) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Why deals are lost</CardTitle>
              <CardDescription>
                Reasons recorded when a lead is marked Lost
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(data?.lostReasons ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No lost deals yet. Mark a lead Lost on the Lead Feed to start
                  tracking reasons.
                </p>
              ) : (
                data?.lostReasons.map((r) => (
                  <div
                    key={r.reason}
                    className="flex items-center justify-between text-sm"
                  >
                    <span>{r.reason}</span>
                    <Badge variant="secondary" className="tabular-nums">
                      {r.count}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Demand by City</CardTitle>
              <CardDescription>
                Pakistani cities generating the most buyer requests
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(data?.byCity ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">No city data yet.</p>
              ) : (
                data?.byCity.map((row) => (
                  <div
                    key={row.city}
                    className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0 text-sm"
                  >
                    <div>
                      <p className="font-medium">{row.city}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        PKR {row.budgetPkr.toLocaleString()} total budget
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="tabular-nums">
                        {row.total} leads
                      </Badge>
                      <Badge variant="outline" className="tabular-nums">
                        {row.won} won
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Source Performance</CardTitle>
              <CardDescription>
                Lead volume and average intent score per scraper
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(data?.bySource ?? []).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No source data yet.
                </p>
              ) : (
                data?.bySource.map((row) => (
                  <div
                    key={row.source}
                    className="flex items-center justify-between border-b pb-2 last:border-0 last:pb-0 text-sm"
                  >
                    <div>
                      <p className="text-sm font-medium">
                        {sourceLabel(row.source)}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Avg score {row.avgScore} · win rate {row.winRatePct}% ·
                        PKR {row.revenuePkr.toLocaleString()} won
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" className="tabular-nums">
                        {row.total} leads
                      </Badge>
                      <Badge variant="outline" className="tabular-nums">
                        {row.won} won / {row.lost} lost
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Reply template performance</CardTitle>
            <CardDescription>
              Templates are tracked when you pick one on a lead and hand off to
              WhatsApp. Double down on the ones that win.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Template</TableHead>
                  <TableHead>Used</TableHead>
                  <TableHead>Won</TableHead>
                  <TableHead>Win rate</TableHead>
                  <TableHead>Revenue</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.byTemplate ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground">
                      No templates yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.byTemplate.map((t) => (
                    <TableRow key={t.templateId}>
                      <TableCell className="font-medium">
                        {t.name}
                        <span className="ml-2 text-xs text-muted-foreground">
                          {t.language}
                        </span>
                      </TableCell>
                      <TableCell className="tabular-nums">{t.sent}</TableCell>
                      <TableCell className="tabular-nums">{t.won}</TableCell>
                      <TableCell className="tabular-nums">{t.winRatePct}%</TableCell>
                      <TableCell className="tabular-nums">
                        PKR {t.revenuePkr.toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Demanded Products</CardTitle>
            <CardDescription>
              Most frequently requested products extracted from buyer posts
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Mentions</TableHead>
                  <TableHead>Avg Intent Score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.topProducts ?? []).length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={3}
                      className="text-center text-muted-foreground"
                    >
                      No extracted products yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  data?.topProducts.map((p) => (
                    <TableRow key={p.product}>
                      <TableCell className="font-medium capitalize">
                        {p.product}
                      </TableCell>
                      <TableCell className="tabular-nums">{p.count}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="tabular-nums">
                          {p.avgScore}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </Nav>
  );
}
