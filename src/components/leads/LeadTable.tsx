"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink } from "lucide-react";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import type { LeadItem } from "@/components/leads/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { STAGES } from "@/lib/inbox";
import { sourceLabel } from "@/lib/sources";

const STAGE_LABELS = Object.fromEntries(STAGES.map((s) => [s.id, s.label]));

export function LeadTable({
  leads,
  onStatusChange,
}: {
  leads: LeadItem[];
  onStatusChange: (id: number, status: string) => Promise<void>;
}) {
  const [copiedId, setCopiedId] = useState<number | null>(null);

  async function copyReply(lead: LeadItem) {
    if (!lead.suggestedReply) return;
    await navigator.clipboard.writeText(lead.suggestedReply);
    setCopiedId(lead.id);
    setTimeout(() => setCopiedId(null), 1500);
  }

  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Score</TableHead>
            <TableHead>Age</TableHead>
            <TableHead>Lead / Post</TableHead>
            <TableHead>Source</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>City</TableHead>
            <TableHead>Budget</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id}>
              <TableCell>
                <ScoreMeter score={lead.intentScore} />
              </TableCell>
              <TableCell>
                <FreshnessChip minutes={lead.ageMinutes} tier={lead.freshness} />
              </TableCell>
              <TableCell className="max-w-xs">
                <Link href={`/leads/${lead.id}`} className="block truncate font-medium hover:underline">
                  {lead.title || lead.extractedProduct || "Lead"}
                </Link>
                <p className="truncate text-xs text-muted-foreground">{lead.authorHandle}</p>
              </TableCell>
              <TableCell>
                <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
              </TableCell>
              <TableCell className="max-w-[12rem] text-xs">
                {lead.contactPhone && <p className="truncate font-medium">{lead.contactPhone}</p>}
                {lead.contactEmail && (
                  <p className="truncate text-muted-foreground">{lead.contactEmail}</p>
                )}
                {!lead.contactPhone && !lead.contactEmail && (
                  <p className="text-muted-foreground">—</p>
                )}
              </TableCell>
              <TableCell>{lead.extractedCity ?? "—"}</TableCell>
              <TableCell className="tabular-nums">
                {lead.budgetPkr ? `PKR ${lead.budgetPkr.toLocaleString()}` : "—"}
              </TableCell>
              <TableCell>
                <Select
                  items={STAGE_LABELS}
                  value={lead.status}
                  onValueChange={(next) => {
                    if (next) void onStatusChange(lead.id, next);
                  }}
                >
                  <SelectTrigger size="sm" className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAGES.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell className="text-right">
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="outline" render={<Link href={`/leads/${lead.id}`} />}>
                    Details
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => copyReply(lead)}>
                    <Copy className="size-3" />
                    {copiedId === lead.id ? "Copied" : "Reply"}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label="Open post"
                    render={<a href={lead.url} target="_blank" rel="noopener noreferrer" />}
                  >
                    <ExternalLink className="size-3.5" />
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
