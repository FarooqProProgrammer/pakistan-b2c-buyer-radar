"use client";

import Link from "next/link";
import { Copy, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import { STAGES, type LeadItem } from "@/components/leads/types";
import { sourceLabel } from "@/lib/sources";

export function LeadTable({
  leads,
  copiedId,
  onStatusChange,
  onCopy,
}: {
  leads: LeadItem[];
  copiedId: number | null;
  onStatusChange: (id: number, status: string) => unknown;
  onCopy: (lead: LeadItem) => void;
}) {
  return (
              <Card>
                <CardContent className="pt-6">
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
                            <FreshnessChip
                              minutes={lead.ageMinutes}
                              tier={lead.freshness}
                            />
                          </TableCell>
                          <TableCell className="max-w-xs">
                            <Link
                              href={`/leads/${lead.id}`}
                              className="block truncate font-medium hover:underline underline-offset-2"
                            >
                              {lead.title || lead.extractedProduct || "Lead"}
                            </Link>
                            <p className="truncate text-xs text-muted-foreground">
                              {lead.authorHandle}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
                          </TableCell>
                          <TableCell className="max-w-[12rem] text-xs">
                            <div className="space-y-0.5">
                              {lead.contactPhone ? (
                                <p className="truncate font-medium">
                                  {lead.contactPhone}
                                </p>
                              ) : null}
                              {lead.contactEmail ? (
                                <p className="truncate text-muted-foreground">
                                  {lead.contactEmail}
                                </p>
                              ) : null}
                              {!lead.contactPhone && !lead.contactEmail ? (
                                <p className="text-muted-foreground">—</p>
                              ) : null}
                            </div>
                          </TableCell>
                          <TableCell>{lead.extractedCity ?? "—"}</TableCell>
                          <TableCell className="tabular-nums">
                            {lead.budgetPkr
                              ? `PKR ${lead.budgetPkr.toLocaleString()}`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={lead.status}
                              onValueChange={(next) => {
                                if (next) onStatusChange(lead.id, next);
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
                              <Button
                                size="sm"
                                variant="outline"
                                render={<Link href={`/leads/${lead.id}`} />}
                              >
                                Details
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => onCopy(lead)}
                              >
                                <Copy className="mr-1 size-3" />
                                {copiedId === lead.id ? "Copied" : "Reply"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                render={
                                  <a
                                    href={lead.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  />
                                }
                              >
                                <ExternalLink className="size-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
  );
}
