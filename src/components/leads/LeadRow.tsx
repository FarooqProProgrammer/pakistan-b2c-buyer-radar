"use client";

import { Ban, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import { IntentText } from "@/components/leads/IntentText";
import type { LeadItem } from "@/components/leads/types";
import { sourceLabel } from "@/lib/sources";
import { cn } from "@/lib/utils";

export function LeadRow({
  lead,
  active,
  onOpen,
  onWhatsApp,
  onNotBuyer,
}: {
  lead: LeadItem;
  active: boolean;
  onOpen: () => void;
  onWhatsApp: () => void;
  onNotBuyer: () => void;
}) {
  const heading = lead.title || lead.extractedProduct || "Buyer post";
  return (
    <li
      id={`lead-${lead.id}`}
      aria-current={active ? "true" : undefined}
      className={cn(
        "relative scroll-mt-32 p-4 hover:bg-accent/50 sm:flex sm:items-start sm:gap-4",
        active && "bg-accent/70 ring-2 ring-ring ring-inset"
      )}
    >
      <ScoreMeter score={lead.intentScore} className="mb-2 shrink-0 sm:mt-0.5 sm:mb-0" />
      <div className="min-w-0 flex-1 space-y-1.5">
        <h2 className="font-sans text-[15px] leading-snug font-medium break-words">
          {/* The stretched pseudo-element makes the whole row clickable. */}
          <button
            type="button"
            onClick={onOpen}
            className="text-left after:absolute after:inset-0 focus-visible:outline-2 focus-visible:outline-ring"
          >
            <IntentText text={heading} />
          </button>
        </h2>
        {lead.body && lead.body !== lead.title && (
          <p className="line-clamp-2 text-sm text-muted-foreground">{lead.body}</p>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <FreshnessChip minutes={lead.ageMinutes} tier={lead.freshness} />
          <span>{sourceLabel(lead.source)}</span>
          {lead.extractedCity && <span>{lead.extractedCity}</span>}
          {lead.budgetPkr ? (
            <span className="tabular-nums">Budget PKR {lead.budgetPkr.toLocaleString()}</span>
          ) : null}
          {lead.match && (
            <span className="font-medium text-primary tabular-nums">
              Your price PKR {lead.match.sellPricePkr.toLocaleString()}
              {lead.match.inStock ? "" : " (out of stock)"}
            </span>
          )}
          {lead.status !== "new" && <span className="capitalize">{lead.status}</span>}
        </div>
      </div>
      <div className="relative z-10 mt-3 flex shrink-0 gap-2 sm:mt-0">
        <Button size="sm" onClick={onWhatsApp}>
          <MessageCircle className="mr-1.5 size-3.5" />
          WhatsApp
        </Button>
        {lead.status !== "dismissed" && (
          <Button size="sm" variant="ghost" onClick={onNotBuyer}>
            <Ban className="mr-1.5 size-3.5" />
            Not a buyer
          </Button>
        )}
      </div>
    </li>
  );
}
