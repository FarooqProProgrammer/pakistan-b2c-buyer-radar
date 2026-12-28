"use client";

import { useState } from "react";
import Link from "next/link";
import { Copy, ExternalLink, GripVertical } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import { STAGES, type LeadItem } from "@/components/leads/types";
import { sourceLabel } from "@/lib/sources";

export function LeadBoard({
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
  const [draggedLeadId, setDraggedLeadId] = useState<number | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);

  return (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {STAGES.map((stage) => {
                  const stageLeads = leads.filter(
                    (l) => l.status === stage.id
                  );
                  const isDropTarget = dragOverStage === stage.id;
                  return (
                    <div
                      key={stage.id}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = "move";
                        if (dragOverStage !== stage.id) {
                          setDragOverStage(stage.id);
                        }
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null
                          )
                        ) {
                          setDragOverStage((prev) =>
                            prev === stage.id ? null : prev
                          );
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const rawId = e.dataTransfer.getData("text/plain");
                        const id =
                          draggedLeadId ?? (rawId ? Number(rawId) : null);
                        setDragOverStage(null);
                        setDraggedLeadId(null);
                        if (id != null && !Number.isNaN(id)) {
                          void onStatusChange(id, stage.id);
                        }
                      }}
                      className={`flex flex-col gap-3 rounded-lg border bg-muted/30 p-3 transition-colors ${
                        isDropTarget
                          ? "border-primary/50 bg-muted/60 ring-2 ring-primary/40"
                          : ""
                      }`}
                    >
                      <div className="flex items-center justify-between px-1">
                        <span className="text-sm font-medium">
                          {stage.label}
                        </span>
                        <Badge variant="secondary" className="tabular-nums">
                          {stageLeads.length}
                        </Badge>
                      </div>

                      {stageLeads.length === 0 ? (
                        <div className="rounded-md border border-dashed p-4 text-center text-xs text-muted-foreground">
                          No leads in {stage.label}
                        </div>
                      ) : (
                        <ScrollArea className="max-h-[820px] pr-2.5 [&>[data-slot=scroll-area-viewport]]:max-h-[820px]">
                          <div className="flex flex-col gap-3 p-0.5">
                            {stageLeads.map((lead) => (
                              <Card
                                key={lead.id}
                                draggable
                                onDragStart={(e) => {
                                  setDraggedLeadId(lead.id);
                                  e.dataTransfer.effectAllowed = "move";
                                  e.dataTransfer.setData(
                                    "text/plain",
                                    String(lead.id)
                                  );
                                }}
                                onDragEnd={() => {
                                  setDraggedLeadId(null);
                                  setDragOverStage(null);
                                }}
                                className={`cursor-grab gap-2 transition-opacity active:cursor-grabbing ${
                                  draggedLeadId === lead.id ? "opacity-50" : ""
                                }`}
                              >
                                <CardHeader className="space-y-2 p-3 pb-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <div className="flex items-center gap-1.5">
                                      <GripVertical className="size-3.5 shrink-0 text-muted-foreground/60" />
                                      <ScoreMeter score={lead.intentScore} />
                                    </div>
                                    <FreshnessChip
                                      minutes={lead.ageMinutes}
                                      tier={lead.freshness}
                                    />
                                  </div>
                                  <CardTitle className="line-clamp-2 text-sm leading-snug">
                                    <Link
                                      href={`/leads/${lead.id}`}
                                      className="hover:underline underline-offset-2"
                                    >
                                      {lead.title ||
                                        lead.extractedProduct ||
                                        "Buyer Lead"}
                                    </Link>
                                  </CardTitle>
                                </CardHeader>

                                <CardContent className="space-y-2.5 p-3 pt-1">
                                  <div className="flex flex-wrap gap-1">
                                    <Badge variant="outline" className="text-[11px]">
                                      {sourceLabel(lead.source)}
                                    </Badge>
                                    {lead.extractedCity && (
                                      <Badge
                                        variant="secondary"
                                        className="text-[11px]"
                                      >
                                        {lead.extractedCity}
                                      </Badge>
                                    )}
                                    {lead.budgetPkr && (
                                      <Badge
                                        variant="secondary"
                                        className="text-[11px] tabular-nums"
                                      >
                                        PKR {lead.budgetPkr.toLocaleString()}
                                      </Badge>
                                    )}
                                  </div>

                                  <div className="space-y-1.5">
                                    <Select
                                      value={lead.status}
                                      onValueChange={(next) => {
                                        if (next)
                                          onStatusChange(lead.id, next);
                                      }}
                                    >
                                      <SelectTrigger
                                        size="sm"
                                        className="w-full text-xs"
                                      >
                                        <SelectValue />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {STAGES.map((s) => (
                                          <SelectItem key={s.id} value={s.id}>
                                            Stage: {s.label}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>

                                    <div className="flex items-center justify-between gap-1">
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        className="h-7 px-2 text-xs"
                                        onClick={() => onCopy(lead)}
                                      >
                                        <Copy className="mr-1 size-3" />
                                        {copiedId === lead.id
                                          ? "Copied"
                                          : "Copy Reply"}
                                      </Button>
                                      <div className="flex items-center gap-0.5">
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="h-7 px-2 text-xs"
                                          render={<Link href={`/leads/${lead.id}`} />}
                                        >
                                          Details
                                        </Button>
                                        <Button
                                          size="sm"
                                          variant="ghost"
                                          className="h-7 px-2 text-xs"
                                          render={
                                            <a
                                              href={lead.url}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                            />
                                          }
                                        >
                                          <ExternalLink className="size-3" />
                                        </Button>
                                      </div>
                                    </div>
                                  </div>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </ScrollArea>
                      )}
                    </div>
                  );
                })}
              </div>
  );
}
