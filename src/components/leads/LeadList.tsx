"use client";

import { Badge } from "@/components/ui/badge";
import type { LeadItem } from "@/components/leads/types";
import { formatAge } from "@/lib/freshness";
import { leadFlags } from "@/lib/inbox";
import { sourceLabel } from "@/lib/sources";
import { cn } from "@/lib/utils";

export function LeadList({
  leads,
  selectedId,
  onSelect,
}: {
  leads: LeadItem[];
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  return (
    <ul className="divide-y">
      {leads.map((lead) => {
        const { waiting, followUpDue } = leadFlags(lead);
        const selected = lead.id === selectedId;
        return (
          <li key={lead.id}>
            <button
              type="button"
              onClick={() => onSelect(lead.id)}
              aria-current={selected ? "true" : undefined}
              className={cn(
                "flex w-full gap-3 px-3 py-2.5 text-left outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                selected && "bg-primary/[0.07] hover:bg-primary/[0.07]"
              )}
            >
              <span
                title={`Intent score ${lead.intentScore}/100`}
                className={cn(
                  "w-7 shrink-0 pt-0.5 text-right font-mono text-sm font-semibold tabular-nums",
                  lead.intentScore >= 80
                    ? "text-emerald-600"
                    : lead.intentScore >= 65
                      ? "text-amber-600"
                      : "text-muted-foreground"
                )}
              >
                {lead.intentScore}
              </span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block truncate text-sm font-medium">
                  {lead.title || lead.extractedProduct || "Buyer Intent Post"}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {[
                    lead.extractedCity,
                    lead.ageMinutes != null ? formatAge(lead.ageMinutes) : null,
                    sourceLabel(lead.source),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {(waiting || followUpDue) && (
                  <Badge variant="destructive" className="text-[10px]">
                    {followUpDue ? "Follow-up due" : "Waiting over 2h"}
                  </Badge>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
