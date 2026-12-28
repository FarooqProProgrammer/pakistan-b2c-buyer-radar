"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Check, Copy, ExternalLink, Mail, MessageCircle, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import { IntentText } from "@/components/leads/IntentText";
import type { LeadItem, LeadOutcome, TemplateOption } from "@/components/leads/types";
import { sourceLabel } from "@/lib/sources";

const LOST_REASONS = [
  "Bought elsewhere",
  "Price too high",
  "No reply from buyer",
  "Out of stock",
  "Not a real buyer",
  "Delivery not possible",
];
const TEAM = ["Ali", "Sara", "Usman"];

export interface LeadPanelActions {
  onDraftChange: (value: string) => void;
  onTemplate: (templateId: number) => void;
  onWhatsApp: () => void;
  onCopy: () => void;
  onNotBuyer: () => void;
  onStatusChange: (status: string) => void;
  onNotesSave: (notes: string) => Promise<void>;
  onFollowUp: () => void;
  onAssign: (assignedTo: string | null) => void;
  onClose: (outcome: LeadOutcome) => Promise<void>;
}

export function LeadPanel({
  lead,
  draft,
  copied,
  templates,
  onDismissPanel,
  ...actions
}: {
  lead: LeadItem | null;
  draft: string;
  copied: boolean;
  templates: TemplateOption[];
  onDismissPanel: () => void;
} & LeadPanelActions) {
  return (
    <Sheet open={lead !== null} onOpenChange={(open) => !open && onDismissPanel()}>
      <SheetContent className="gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-xl">
        {lead && (
          <PanelBody key={lead.id} lead={lead} draft={draft} copied={copied} templates={templates} {...actions} />
        )}
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({
  lead,
  draft,
  copied,
  templates,
  onDraftChange,
  onTemplate,
  onWhatsApp,
  onCopy,
  onNotBuyer,
  onStatusChange,
  onNotesSave,
  onFollowUp,
  onAssign,
  onClose,
}: {
  lead: LeadItem;
  draft: string;
  copied: boolean;
  templates: TemplateOption[];
} & LeadPanelActions) {
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [noteSaved, setNoteSaved] = useState(false);
  const [closing, setClosing] = useState<"won" | "lost" | null>(null);
  const [dealValue, setDealValue] = useState(
    String(lead.match?.sellPricePkr ?? lead.budgetPkr ?? "")
  );
  const [lostReason, setLostReason] = useState(LOST_REASONS[0]);

  async function saveOutcome() {
    if (!closing) return;
    await onClose(
      closing === "won"
        ? { status: "won", dealValuePkr: dealValue ? Number(dealValue) : null }
        : { status: "lost", lostReason }
    );
    setClosing(null);
  }

  return (
    <>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <header className="space-y-2 pr-8">
          <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <ScoreMeter score={lead.intentScore} />
            <FreshnessChip minutes={lead.ageMinutes} tier={lead.freshness} />
            <span>{sourceLabel(lead.source)}</span>
            {lead.extractedCity && <span>{lead.extractedCity}</span>}
            {lead.budgetPkr ? <span>Budget PKR {lead.budgetPkr.toLocaleString()}</span> : null}
          </div>
          <SheetTitle className="font-display text-xl leading-snug break-words">
            <IntentText text={lead.title || lead.extractedProduct || "Buyer post"} />
          </SheetTitle>
          <SheetDescription>
            {lead.authorHandle} in {lead.watchlistName}, {new Date(lead.createdAt).toLocaleString()}
          </SheetDescription>
        </header>

        {lead.body && (
          <p className="text-sm leading-relaxed break-words whitespace-pre-line">
            <IntentText text={lead.body} />
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <a
            href={lead.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-medium text-primary underline-offset-4 hover:underline"
          >
            <ExternalLink className="size-3.5" />
            Open the post
          </a>
          <Link href={`/leads/${lead.id}`} className="text-muted-foreground underline-offset-4 hover:underline">
            Full details
          </Link>
        </div>
        {lead.intentReason && <p className="text-sm text-muted-foreground">{lead.intentReason}</p>}

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-medium">Your reply</h3>
            <div className="flex items-center gap-2">
              {templates.length > 0 && (
                <Select
                  items={Object.fromEntries(templates.map((t) => [String(t.id), t.name]))}
                  value=""
                  onValueChange={(v) => v && onTemplate(Number(v))}
                >
                  <SelectTrigger size="sm" className="w-40 text-xs">
                    <SelectValue placeholder="Use a template" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={String(t.id)}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <Button size="sm" variant="outline" onClick={onCopy} disabled={!draft}>
                {copied ? <Check className="mr-1.5 size-3.5" /> : <Copy className="mr-1.5 size-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            {lead.match ? (
              <>
                Priced from {lead.match.name}, PKR {lead.match.sellPricePkr.toLocaleString()}
                {lead.match.inStock ? "" : ", out of stock"}
                {lead.match.withinBudget === false ? ", above their budget" : ""}.
              </>
            ) : lead.extractedCategory !== "software_services" ? (
              <>
                No product matched.{" "}
                <Link href="/products" className="text-primary underline underline-offset-2">
                  Add your products
                </Link>{" "}
                to quote a price.
              </>
            ) : null}
          </p>
          <Textarea
            aria-label="Reply draft"
            value={draft}
            onChange={(e) => onDraftChange(e.target.value)}
            rows={5}
            className="text-sm leading-relaxed"
          />
        </section>

        {(lead.contactPhone || lead.contactEmail) && (
          <section className="flex flex-wrap gap-4 text-sm">
            {lead.contactPhone && (
              <a href={`tel:${lead.contactPhone}`} className="inline-flex items-center gap-1.5">
                <Phone className="size-3.5 text-primary" />
                {lead.contactPhone}
              </a>
            )}
            {lead.contactEmail && (
              <a href={`mailto:${lead.contactEmail}`} className="inline-flex items-center gap-1.5 break-all">
                <Mail className="size-3.5 text-primary" />
                {lead.contactEmail}
              </a>
            )}
          </section>
        )}

        <section className="space-y-3">
          <div className="flex gap-2">
            <Input
              aria-label="Private note"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value);
                setNoteSaved(false);
              }}
              placeholder="Private note"
            />
            <Button
              variant="outline"
              onClick={async () => {
                await onNotesSave(notes);
                setNoteSaved(true);
              }}
            >
              {noteSaved ? "Saved" : "Save note"}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              items={Object.fromEntries([["none", "Unassigned"], ...TEAM.map((t) => [t, t])])}
              value={lead.assignedTo ?? "none"}
              onValueChange={(v) => onAssign(!v || v === "none" ? null : v)}
            >
              <SelectTrigger size="sm" className="w-36" aria-label="Assigned to">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unassigned</SelectItem>
                {TEAM.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {lead.status === "contacted" && (
              <Button size="sm" variant="outline" onClick={onFollowUp}>
                {lead.followUpAt ? "Move follow-up 24h" : "Follow up in 24h"}
              </Button>
            )}
            {lead.followUpAt && (
              <span className="text-xs text-muted-foreground">
                Follow-up {new Date(lead.followUpAt).toLocaleString()}
              </span>
            )}
          </div>
        </section>
      </div>

      <footer className="space-y-3 border-t border-border bg-popover p-4">
        {closing && (
          <div className="flex flex-wrap items-center gap-2">
            {closing === "won" ? (
              <Input
                type="number"
                aria-label="Deal value in PKR"
                placeholder="Deal value (PKR)"
                value={dealValue}
                onChange={(e) => setDealValue(e.target.value)}
                className="w-44"
                autoFocus
              />
            ) : (
              <Select value={lostReason} onValueChange={(v) => v && setLostReason(v)}>
                <SelectTrigger className="w-52" aria-label="Why was it lost?">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LOST_REASONS.map((r) => (
                    <SelectItem key={r} value={r}>
                      {r}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button size="sm" onClick={saveOutcome}>
              Save outcome
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setClosing(null)}>
              Cancel
            </Button>
          </div>
        )}
        <Button className="w-full" onClick={onWhatsApp}>
          <MessageCircle className="mr-1.5 size-4" />
          Send on WhatsApp
          {(lead.handoffCount ?? 0) > 0 && ` (sent ${lead.handoffCount}x)`}
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => onStatusChange("contacted")}>
            Contacted
          </Button>
          <Button size="sm" variant="outline" onClick={() => setClosing("won")}>
            Won
          </Button>
          <Button size="sm" variant="outline" onClick={() => setClosing("lost")}>
            Lost
          </Button>
          <Button size="sm" variant="ghost" className="ml-auto" onClick={() => onStatusChange("dismissed")}>
            Dismiss
          </Button>
          <Button size="sm" variant="ghost" onClick={onNotBuyer}>
            <Ban className="mr-1.5 size-3.5" />
            Not a buyer
          </Button>
        </div>
      </footer>
    </>
  );
}
