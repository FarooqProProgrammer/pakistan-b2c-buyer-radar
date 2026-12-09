"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, Search } from "lucide-react";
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
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface SignalRow {
  id: number;
  source: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
  fetchedAt: string;
  leadId: number | null;
  intentScore: number | null;
  leadStatus: string | null;
}

export default function SignalsPage() {
  const [signals, setSignals] = useState<SignalRow[]>([]);
  const [sourceFilter, setSourceFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadSignals = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (sourceFilter !== "all") params.set("source", sourceFilter);
      const res = await fetch(`/api/signals?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSignals(data.signals ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [sourceFilter]);

  useEffect(() => {
    loadSignals();
  }, [loadSignals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return signals;
    return signals.filter((s) =>
      `${s.title} ${s.body} ${s.authorHandle}`.toLowerCase().includes(q)
    );
  }, [signals, search]);

  return (
    <Nav>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">
              Signals Explorer
            </h1>
            <p className="text-sm text-muted-foreground">
              Inspect every raw post scraped across Pakistan sources before and
              after AI intent filtering
            </p>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={loadSignals}
            disabled={loading}
          >
            <RefreshCw className="mr-1.5 size-3.5" />
            Refresh
          </Button>
        </div>

        <Card>
          <CardContent className="flex flex-wrap items-center gap-3 pt-6">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search raw posts..."
                className="pl-9"
              />
            </div>
            <Select
              value={sourceFilter}
              onValueChange={(v) => setSourceFilter(v ?? "all")}
            >
              <SelectTrigger className="w-48">
                <SelectValue placeholder="All sources" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All sources</SelectItem>
                <SelectItem value="reddit">Reddit PK</SelectItem>
                <SelectItem value="public_web">Open Web Scraper</SelectItem>
                <SelectItem value="pakwheels">PakWheels Forums</SelectItem>
                <SelectItem value="facebook_public">Facebook Public</SelectItem>
                <SelectItem value="instagram_public">Instagram Public</SelectItem>
                <SelectItem value="x_public">X / Twitter Public</SelectItem>
                <SelectItem value="olx_pk">OLX Pakistan</SelectItem>
                <SelectItem value="serpapi">SerpAPI</SelectItem>
                <SelectItem value="youtube">YouTube PK</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">
              Scraped Signals ({filtered.length})
            </CardTitle>
            <CardDescription>
              Posts promoted to qualified leads show their intent score and stage
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead>Post</TableHead>
                  <TableHead>Author</TableHead>
                  <TableHead>Qualification</TableHead>
                  <TableHead className="text-right">Link</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-center text-muted-foreground"
                    >
                      {loading
                        ? "Loading scraped signals..."
                        : "No raw signals found yet."}
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((sig) => (
                    <TableRow key={sig.id}>
                      <TableCell>
                        <Badge variant="outline">{sig.source}</Badge>
                      </TableCell>
                      <TableCell className="max-w-md">
                        <p className="truncate font-medium">
                          {sig.title || "Untitled post"}
                        </p>
                        {sig.body && (
                          <p className="truncate text-xs text-muted-foreground">
                            {sig.body}
                          </p>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {sig.authorHandle}
                      </TableCell>
                      <TableCell>
                        {sig.leadId ? (
                          <Badge variant="default" className="tabular-nums">
                            Lead • {sig.intentScore} ({sig.leadStatus})
                          </Badge>
                        ) : (
                          <Badge variant="secondary">Filtered / Unscored</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          render={
                            <a
                              href={sig.url}
                              target="_blank"
                              rel="noopener noreferrer"
                            />
                          }
                        >
                          <ExternalLink className="size-3.5" />
                        </Button>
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
