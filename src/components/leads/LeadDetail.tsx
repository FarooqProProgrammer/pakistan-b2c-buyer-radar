"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  UserCheck,
  X,
} from "lucide-react";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import type {
  LeadItem,
  LeadOutcome,
  TemplateOption,
} from "@/components/leads/types";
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
import { Textarea } from "@/components/ui/textarea";
import { leadFlags } from "@/lib/inbox";
import { whatsappLink } from "@/lib/lead-quality";
import { sourceLabel } from "@/lib/sources";

const LOST_REASONS = [
  "Bought elsewhere",
  "Price too high",
  "No reply from buyer",
  "Out of stock",
  "Not a real buyer",
  "Delivery not possible",
];

const OPERATORS = ["Ali", "Sara", "Usman"];

/** Unsaved text, held by the page so that switching or reloading keeps it. */
export interface Draft {
  reply: string;
  notes: string;
  templateId: number | null;
}

export function LeadDetail({
  lead,
  draft,
  onDraftChange,
  templates,
  onBack,
  onStatusChange,
  onNotesSave,
  onFollowUpSchedule,
  onHandoff,
  onAssign,
  onClose,
}: {
  lead: LeadItem;
  draft: Draft;
  onDraftChange: (draft: Draft) => void;
  templates: TemplateOption[];
  onBack: () => void;
  onStatusChange: (id: number, status: string) => Promise<void>;
  onNotesSave: (id: number, notes: string) => Promise<void>;
  onFollowUpSchedule: (id: number) => Promise<void>;
  onHandoff: (id: number, templateId?: number) => Promise<void>;
  onAssign: (id: number, assignedTo: string | null) => Promise<void>;
  onClose: (id: number, outcome: LeadOutcome) => Promise<void>;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const [updating, setUpdating] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [closing, setClosing] = useState<"won" | "lost" | null>(null);
  const [dealValue, setDealValue] = useState(
    lead.budgetPkr ? String(lead.budgetPkr) : ""
  );
  const [lostReason, setLostReason] = useState(LOST_REASONS[0]);
  const { waiting, followUpDue } = leadFlags(lead);

  async function copy(key: string, value: string) {
    if (!value.trim()) return;
    await navigator.clipboard.writeText(value);
    setCopied(key);
    setTimeout(() => setCopied(null), 1800);
  }

  const copyButton = (key: string, value: string, label: string) => (
    <Button size="xs" variant="ghost" onClick={() => copy(key, value)}>
      {copied === key ? <Check className="size-3" /> : <Copy className="size-3" />}
      {copied === key ? "Copied" : label}
    </Button>
  );

  function applyTemplate(id: number) {
    const tpl = templates.find((t) => t.id === id);
    if (!tpl) return;
    onDraftChange({
      ...draft,
      templateId: id,
      reply: tpl.body
        .replace(/\{\{\s*product\s*\}\}/gi, lead.extractedProduct ?? "this item")
        .replace(/\{\{\s*city\s*\}\}/gi, lead.extractedCity ?? "your city"),
    });
  }

  async function handleWhatsApp() {
    window.open(
      whatsappLink(lead.contactPhone ?? null, draft.reply || lead.title),
      "_blank",
      "noopener,noreferrer"
    );
    await onHandoff(lead.id, draft.templateId ?? undefined);
  }

  async function run(action: () => Promise<void>) {
    setUpdating(true);
    try {
      await action();
    } finally {
      setUpdating(false);
    }
  }

  async function saveNotes() {
    setSavingNotes(true);
    try {
      await onNotesSave(lead.id, draft.notes);
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 1800);
    } finally {
      setSavingNotes(false);
    }
  }

  return (
    <article className="flex min-h-0 flex-col lg:h-full">
      <div className="min-w-0 space-y-4 p-4 lg:flex-1 lg:overflow-y-auto">
        <Button size="sm" variant="ghost" onClick={onBack} className="-ml-2 lg:hidden">
          <ArrowLeft className="size-4" />
          Back to leads
        </Button>

        <header className="space-y-2">
          <h2 className="text-lg font-semibold leading-snug break-words">
            {lead.title || lead.extractedProduct || "Buyer Intent Post"}
          </h2>
          <div className="flex flex-wrap items-center gap-2">
            <ScoreMeter score={lead.intentScore} />
            <FreshnessChip minutes={lead.ageMinutes} tier={lead.freshness} />
            <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
            {lead.extractedCity && <Badge variant="secondary">{lead.extractedCity}</Badge>}
            {lead.budgetPkr && (
              <Badge variant="secondary" className="tabular-nums">
                PKR {lead.budgetPkr.toLocaleString()}
              </Badge>
            )}
            <Badge variant="outline" className="capitalize">
              {lead.status}
              {lead.status === "won" && lead.dealValuePkr
                ? ` · PKR ${lead.dealValuePkr.toLocaleString()}`
                : ""}
            </Badge>
            {(lead.duplicateCount ?? 1) > 1 && (
              <Badge variant="outline" title="The same buyer or request was seen in several places">
                Seen {lead.duplicateCount}x
              </Badge>
            )}
            {waiting && <Badge variant="destructive">Waiting over 2h</Badge>}
            {followUpDue && <Badge variant="destructive">Follow-up due</Badge>}
            {lead.followUpAt && !followUpDue && (
              <Badge variant="secondary">
                Follow-up {new Date(lead.followUpAt).toLocaleDateString()}
              </Badge>
            )}
          </div>
          <p className="text-xs break-words text-muted-foreground">
            {lead.authorHandle} · {lead.watchlistName} ·{" "}
            {new Date(lead.createdAt).toLocaleString()}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              render={<a href={lead.url} target="_blank" rel="noopener noreferrer" />}
            >
              <ExternalLink className="size-3.5" />
              Open post
            </Button>
            <Select
              items={{
                unassigned: "Unassigned",
                ...Object.fromEntries(OPERATORS.map((o) => [o, o])),
              }}
              value={lead.assignedTo ?? "unassigned"}
              onValueChange={(v) =>
                onAssign(lead.id, !v || v === "unassigned" ? null : v)
              }
            >
              <SelectTrigger size="sm" className="w-36 text-xs">
                <UserCheck className="size-3 text-muted-foreground" />
                <SelectValue placeholder="Assign" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                {OPERATORS.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="ghost" render={<Link href={`/agent?lead=${lead.id}`} />}>
              Ask agent
            </Button>
            <Button size="sm" variant="ghost" render={<Link href={`/leads/${lead.id}`} />}>
              Details
            </Button>
          </div>
        </header>

        {lead.body && (
          <p className="text-sm leading-relaxed break-words whitespace-pre-line">
            {lead.body}
          </p>
        )}

        {lead.intentReason && (
          <p className="border-l-2 border-primary/40 pl-3 text-xs text-muted-foreground">
            {lead.intentReason}
          </p>
        )}

        {lead.status === "lost" && lead.lostReason && (
          <p className="text-xs text-muted-foreground">Lost reason: {lead.lostReason}</p>
        )}

        <section className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-medium text-muted-foreground">
              Reply · you review and send it yourself
            </h3>
            {templates.length > 0 && (
              <Select
                items={Object.fromEntries(templates.map((t) => [String(t.id), t.name]))}
                value={draft.templateId ? String(draft.templateId) : ""}
                onValueChange={(v) => v && applyTemplate(Number(v))}
              >
                <SelectTrigger size="sm" className="w-44 text-xs">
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
          </div>
          <Textarea
            value={draft.reply}
            onChange={(e) => onDraftChange({ ...draft, reply: e.target.value })}
            rows={4}
            aria-label="Reply"
            className="text-sm leading-relaxed"
          />
        </section>

        <section className="space-y-1.5 text-xs">
          <h3 className="font-medium text-muted-foreground">Contact and source</h3>
          <div className="flex min-w-0 items-center gap-1">
            <ExternalLink className="size-3 shrink-0 text-muted-foreground" />
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate hover:underline"
              title={lead.url}
            >
              {lead.url}
            </a>
            {copyButton("url", lead.url, "Copy link")}
          </div>
          {lead.contactPhone ? (
            <div className="flex items-center gap-1">
              <Phone className="size-3 text-muted-foreground" />
              <a href={`tel:${lead.contactPhone}`} className="hover:underline">
                {lead.contactPhone}
              </a>
              {copyButton("phone", lead.contactPhone, "Copy phone")}
            </div>
          ) : (
            <p className="text-muted-foreground">No phone found</p>
          )}
          {lead.contactEmail ? (
            <div className="flex min-w-0 items-center gap-1">
              <Mail className="size-3 shrink-0 text-muted-foreground" />
              <a href={`mailto:${lead.contactEmail}`} className="truncate hover:underline">
                {lead.contactEmail}
              </a>
              {copyButton("email", lead.contactEmail, "Copy email")}
            </div>
          ) : (
            <p className="text-muted-foreground">No email found</p>
          )}
          {lead.contactHandle && <p>{lead.contactHandle}</p>}
        </section>

        <div className="flex items-center gap-2">
          <Input
            value={draft.notes}
            onChange={(e) => onDraftChange({ ...draft, notes: e.target.value })}
            placeholder="Private note (e.g. Sent WhatsApp quote PKR 14,500)"
            aria-label="Private note"
            className="h-8 text-xs"
          />
          <Button size="sm" variant="outline" disabled={savingNotes} onClick={saveNotes}>
            {notesSaved ? "Saved" : savingNotes ? "Saving..." : "Save note"}
          </Button>
        </div>
      </div>

      <footer className="sticky bottom-0 space-y-2 border-t bg-card p-3 lg:static">
        {closing && (
          <div className="flex flex-wrap items-center gap-2">
            {closing === "won" ? (
              <>
                <span className="text-xs font-medium">Deal value (PKR)</span>
                <Input
                  type="number"
                  value={dealValue}
                  onChange={(e) => setDealValue(e.target.value)}
                  placeholder="e.g. 14500"
                  className="h-8 w-36 text-xs"
                  autoFocus
                />
              </>
            ) : (
              <>
                <span className="text-xs font-medium">Why was it lost?</span>
                <Select value={lostReason} onValueChange={(v) => v && setLostReason(v)}>
                  <SelectTrigger size="sm" className="w-48 text-xs">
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
              </>
            )}
            <Button
              size="sm"
              disabled={updating}
              onClick={() =>
                run(async () => {
                  await onClose(
                    lead.id,
                    closing === "won"
                      ? { status: "won", dealValuePkr: dealValue ? Number(dealValue) : null }
                      : { status: "lost", lostReason }
                  );
                  setClosing(null);
                })
              }
            >
              Save outcome
            </Button>
            <Button size="sm" variant="ghost" aria-label="Cancel" onClick={() => setClosing(null)}>
              <X className="size-3.5" />
            </Button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleWhatsApp}>
              <MessageCircle className="size-3.5" />
              {lead.contactPhone ? "WhatsApp buyer" : "WhatsApp"}
              {(lead.handoffCount ?? 0) > 0 && ` (${lead.handoffCount})`}
            </Button>
            <Button size="sm" variant="outline" onClick={() => copy("reply", draft.reply)}>
              {copied === "reply" ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied === "reply" ? "Copied" : "Copy reply"}
            </Button>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button
              size="sm"
              variant={lead.status === "contacted" ? "default" : "secondary"}
              disabled={updating}
              onClick={() => run(() => onStatusChange(lead.id, "contacted"))}
            >
              Contacted
            </Button>
            {lead.status === "contacted" && (
              <Button
                size="sm"
                variant="outline"
                disabled={updating}
                onClick={() => run(() => onFollowUpSchedule(lead.id))}
              >
                {lead.followUpAt ? "Reschedule 24h" : "Follow-up 24h"}
              </Button>
            )}
            <Button size="sm" variant="outline" disabled={updating} onClick={() => setClosing("won")}>
              Won
            </Button>
            <Button size="sm" variant="outline" disabled={updating} onClick={() => setClosing("lost")}>
              Lost
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={updating}
              onClick={() => run(() => onStatusChange(lead.id, "dismissed"))}
            >
              Dismiss
            </Button>
          </div>
        </div>
      </footer>
    </article>
  );
}
