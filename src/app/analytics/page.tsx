"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
  };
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
  };

  const winRate =
    summary.totalLeads > 0
      ? Math.round((summary.wonLeads / summary.totalLeads) * 100)
      : 0;

  return (
    <Nav>
      <div className="space-y-6">
        <PageHeader
          title="Analytics"
          description="Market demand, city distribution, and source performance across Pakistan"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={loadAnalytics}
              disabled={loading}
              className="active:scale-[0.98]"
            >
              <RefreshCw className="mr-1.5 size-3.5" />
              Refresh
            </Button>
          }
        />

        <div className="grid grid-cols-2 divide-y divide-border/80 overflow-hidden rounded-xl border border-border/80 bg-card lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Raw Signals Scraped
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {summary.totalSignals}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Qualified Leads
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-primary">
              {summary.totalLeads}
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Win Rate
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              {winRate}%
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium tracking-wider uppercase text-muted-foreground">
              Detected Buyer Budget
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight tabular-nums text-foreground">
              PKR {summary.totalBudgetPkr.toLocaleString()}
            </p>
          </div>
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
                      <p className="font-mono text-xs font-medium">
                        {row.source}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Avg score: {row.avgScore}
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
        </div>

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
