"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface OutboxItem {
  id: number;
  campaignId: number;
  campaignName: string;
  status: string;
}

interface ReplyItem {
  id: number;
  companyName: string;
  fromEmail: string;
  body: string;
  classification: string;
  suggestedFollowup: string;
  receivedAt: string;
}

export default function NumbersPage() {
  const [items, setItems] = useState<OutboxItem[]>([]);
  const [replies, setReplies] = useState<ReplyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadNumbers = useCallback(async () => {
    setLoading(true);
    try {
      const [oRes, rRes] = await Promise.all([
        fetch("/api/sellbird/outbound", { cache: "no-store" }),
        fetch("/api/sellbird/replies", { cache: "no-store" }),
      ]);
      if (oRes.ok) {
        const oJson = await oRes.json();
        setItems(oJson.items ?? []);
      }
      if (rRes.ok) {
        const rJson = await rRes.json();
        setReplies(rJson.replies ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadNumbers();
  }, [loadNumbers]);

  const byCampaign = new Map<
    string,
    { total: number; sent: number; pending: number; skipped: number }
  >();
  for (const item of items) {
    const curr = byCampaign.get(item.campaignName) ?? {
      total: 0,
      sent: 0,
      pending: 0,
      skipped: 0,
    };
    curr.total++;
    if (item.status === "sent" || item.status === "approved") curr.sent++;
    if (item.status === "pending_approval") curr.pending++;
    if (item.status === "skipped") curr.skipped++;
    byCampaign.set(item.campaignName, curr);
  }

  return (
    <Nav>
      <div className="space-y-6">
        <PageHeader
          title="Numbers"
          description="Outbound campaign performance, approval throughput, and AI-classified replies"
          actions={
            <Button
              size="sm"
              variant="outline"
              onClick={loadNumbers}
              disabled={loading}
            >
              <RefreshCw
                className={`mr-1.5 size-3.5 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
          }
        />

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Campaign Breakdown</CardTitle>
            <CardDescription>
              Drafts queued, approved/sent, and skipped per campaign
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Campaign</TableHead>
                  <TableHead className="text-right">Total Drafts</TableHead>
                  <TableHead className="text-right">Pending OK</TableHead>
                  <TableHead className="text-right">Approved / Sent</TableHead>
                  <TableHead className="text-right">Skipped</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {byCampaign.size === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No campaign metrics yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  Array.from(byCampaign.entries()).map(([name, m]) => (
                    <TableRow key={name}>
                      <TableCell className="font-medium">{name}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {m.total}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {m.pending}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums text-primary">
                        {m.sent}
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {m.skipped}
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
            <CardTitle className="text-base">Classified Replies</CardTitle>
            <CardDescription>
              Incoming replies categorized by Sellbird AI with suggested follow-ups
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {replies.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No replies logged yet.
              </p>
            ) : (
              replies.map((r) => (
                <div
                  key={r.id}
                  className="space-y-1.5 rounded-lg border border-border/80 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {r.companyName} ({r.fromEmail})
                    </span>
                    <Badge variant="outline" className="capitalize">
                      {r.classification.replace("_", " ")}
                    </Badge>
                  </div>
                  <p className="text-sm text-muted-foreground">{r.body}</p>
                  {r.suggestedFollowup && (
                    <p className="rounded bg-muted/50 px-2.5 py-1.5 text-xs">
                      <span className="font-medium">Suggested reply: </span>
                      {r.suggestedFollowup}
                    </p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </Nav>
  );
}
