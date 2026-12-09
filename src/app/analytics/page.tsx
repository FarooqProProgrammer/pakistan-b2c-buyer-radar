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
              <CardDescription>Win Rate</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                {winRate}%
              </CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Detected Buyer Budget</CardDescription>
              <CardTitle className="text-2xl tabular-nums">
                PKR {summary.totalBudgetPkr.toLocaleString()}
              </CardTitle>
            </CardHeader>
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
