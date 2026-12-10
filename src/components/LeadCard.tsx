"use client";

import { useState } from "react";
import Link from "next/link";
import { SOURCE_LABELS } from "@/lib/sources";
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Sparkles,
  UserCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FreshnessChip, ScoreMeter } from "@/components/lead-ui";
import { sourceLabel } from "@/lib/sources";
import { whatsappLink } from "@/lib/lead-quality";
import type { FreshnessTier } from "@/lib/freshness";
import { cn } from "@/lib/utils";

export interface TemplateOption {
  id: number;
  name: string;
  language: string;
  body: string;
}

export interface LeadOutcome {
  status: "won" | "lost";
  dealValuePkr?: number | null;
  lostReason?: string | null;
}

const LOST_REASONS = [
  "Bought elsewhere",
  "Price too high",
  "No reply from buyer",
  "Out of stock",
  "Not a real buyer",
  "Delivery not possible",
];

const ACCENT: Record<FreshnessTier, string> = {
  hot: "border-l-emerald-500",
  warm: "border-l-amber-500",
  cool: "border-l-border",
  cold: "border-l-transparent",
};

export interface LeadItem {
  id: number;
  watchlistId: number;
  watchlistName: string;
  intentScore: number;
  extractedProduct: string | null;
  extractedCategory?: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
  notes?: string;
  followUpAt?: string | null;
  duplicateCount?: number;
  handoffCount?: number;
  assignedTo?: string | null;
  contactPhone?: string | null;
  dealValuePkr?: number | null;
  lostReason?: string | null;
  ageMinutes?: number | null;
  freshness?: FreshnessTier;
  hotScore?: number;
  contactEmail?: string | null;
  contactHandle?: string | null;
  status: string;
  createdAt: string;
  source: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
}

export function LeadCard({
  lead,
  onStatusChange,
  onNotesSave,
  onFollowUpSchedule,
  onHandoff,
  onAssign,
  onClose,
  templates,
}: {
  lead: LeadItem;
  onStatusChange: (id: number, status: string) => Promise<void>;
  onNotesSave?: (id: number, notes: string) => Promise<void>;
  onFollowUpSchedule?: (id: number) => Promise<void>;
  onHandoff?: (id: number, templateId?: number) => Promise<void>;
  onAssign?: (id: number, assignedTo: string | null) => Promise<void>;
  onClose?: (id: number, outcome: LeadOutcome) => Promise<void>;
  templates?: TemplateOption[];
}) {
  const [copied, setCopied] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [draftReply, setDraftReply] = useState(lead.suggestedReply);
  const [notes, setNotes] = useState(lead.notes ?? "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [closing, setClosing] = useState<"won" | "lost" | null>(null);
  const [dealValue, setDealValue] = useState(
    lead.budgetPkr ? String(lead.budgetPkr) : ""
  );
  const [lostReason, setLostReason] = useState(LOST_REASONS[0]);

  const isSlaDue =
    lead.status === "new" &&
    Date.now() - new Date(lead.createdAt).getTime() > 2 * 60 * 60 * 1000;

  const isFollowUpDue =
    lead.status === "contacted" &&
    !!lead.followUpAt &&
    new Date(lead.followUpAt).getTime() <= Date.now();

  function applyTemplate(id: number) {
    const tpl = templates?.find((t) => t.id === id);
    if (!tpl) return;
    setTemplateId(id);
    setDraftReply(
      tpl.body
        .replace(/\{\{\s*product\s*\}\}/gi, lead.extractedProduct ?? "this item")
        .replace(/\{\{\s*city\s*\}\}/gi, lead.extractedCity ?? "your city")
    );
  }

  async function handleWhatsAppHandoff() {
    window.open(
      whatsappLink(lead.contactPhone ?? null, draftReply || lead.title),
      "_blank",
      "noopener,noreferrer"
    );
    if (onHandoff) {
      await onHandoff(lead.id, templateId ?? undefined);
    }
  }

  async function confirmClose() {
    if (!closing || !onClose) return;
    setUpdating(true);
    try {
      await onClose(
        lead.id,
        closing === "won"
          ? { status: "won", dealValuePkr: dealValue ? Number(dealValue) : null }
          : { status: "lost", lostReason }
      );
      setClosing(null);
    } finally {
      setUpdating(false);
    }
  }

  async function copyText(value: string) {
    if (!value) return;
    await navigator.clipboard.writeText(value);
  }

  async function handleCopy() {
    if (!draftReply.trim()) return;
    await navigator.clipboard.writeText(draftReply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function handleSaveNotes() {
    if (!onNotesSave) return;
    setSavingNotes(true);
    try {
      await onNotesSave(lead.id, notes);
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 1800);
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleStatus(nextStatus: string) {
    setUpdating(true);
    try {
      await onStatusChange(lead.id, nextStatus);
    } finally {
      setUpdating(false);
    }
  }

  return (
    <Card
      className={cn(
        "rounded-xl border-l-4 border-border/80 transition-all duration-200 hover:border-primary/35 hover:shadow-[0_14px_32px_-16px_rgba(15,23,42,0.1)]",
        ACCENT[lead.freshness ?? "cool"]
      )}
    >
      <CardHeader className="gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <ScoreMeter score={lead.intentScore} />
            <FreshnessChip minutes={lead.ageMinutes} tier={lead.freshness} />
            <Badge variant="outline">{sourceLabel(lead.source)}</Badge>
            {lead.extractedCity && (
              <Badge variant="secondary" className="gap-1">
                <MapPin className="size-3" />
                {lead.extractedCity}
              </Badge>
            )}
            {lead.budgetPkr && (
              <Badge variant="secondary" className="gap-1 tabular-nums">
                <Wallet className="size-3" strokeWidth={1.5} />
                PKR {lead.budgetPkr.toLocaleString()}
              </Badge>
            )}
            {lead.contactPhone && (
              <Badge
                variant="secondary"
                className="gap-1 tabular-nums"
                render={<a href={`tel:${lead.contactPhone}`} />}
              >
                <Phone className="size-3" />
                {lead.contactPhone}
              </Badge>
            )}
            {(lead.duplicateCount ?? 1) > 1 && (
              <Badge
                variant="outline"
                className="tabular-nums"
                title="The same buyer or request was seen in several places"
              >
                Seen {lead.duplicateCount}x
              </Badge>
            )}
            {isSlaDue && <Badge variant="destructive">Waiting over 2h</Badge>}
            {isFollowUpDue && (
              <Badge variant="destructive" className="gap-1">
                <BellRing className="size-3" />
                Follow-up due
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {lead.followUpAt && !isFollowUpDue && (
              <Badge variant="secondary" className="text-[11px] tabular-nums">
                Follow-up {new Date(lead.followUpAt).toLocaleDateString()}
              </Badge>
            )}
            <Badge
              variant={
                lead.status === "won"
                  ? "default"
                  : lead.status === "dismissed" || lead.status === "lost"
                    ? "destructive"
                    : "outline"
              }
              className="capitalize"
            >
              {lead.status}
              {lead.status === "won" && lead.dealValuePkr
                ? ` · PKR ${lead.dealValuePkr.toLocaleString()}`
                : ""}
            </Badge>
          </div>
        </div>

        <CardTitle className="text-base leading-snug">
          {lead.title || lead.extractedProduct || "Buyer Intent Post"}
        </CardTitle>
        <CardDescription className="text-xs">
          {lead.authorHandle} · {lead.watchlistName} ·{" "}
          {new Date(lead.createdAt).toLocaleString()}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {lead.body && (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            {lead.body}
          </p>
        )}

        <div className="space-y-2 rounded-md border bg-muted/30 p-2.5">
          <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
            Saved contact &amp; source
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <a
              href={lead.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex max-w-full items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium hover:bg-muted"
              title={lead.url}
            >
              <ExternalLink className="size-3 shrink-0 text-primary" />
              <span className="truncate">{lead.url}</span>
            </a>
            <Button
              size="xs"
              variant="outline"
              className="h-7 text-[10px]"
              onClick={() => copyText(lead.url)}
            >
              <Copy className="size-3" />
              Copy link
            </Button>
            {lead.contactPhone ? (
              <>
                <a
                  href={`tel:${lead.contactPhone}`}
                  className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium hover:bg-muted"
                >
                  <Phone className="size-3 text-emerald-600" />
                  {lead.contactPhone}
                </a>
                <Button
                  size="xs"
                  variant="outline"
                  className="h-7 text-[10px]"
                  onClick={() => copyText(lead.contactPhone || "")}
                >
                  Copy phone
                </Button>
              </>
            ) : (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                No phone found
              </Badge>
            )}
            {lead.contactEmail ? (
              <>
                <a
                  href={`mailto:${lead.contactEmail}`}
                  className="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 font-medium hover:bg-muted"
                >
                  <Mail className="size-3 text-blue-600" />
                  {lead.contactEmail}
                </a>
                <Button
                  size="xs"
                  variant="outline"
                  className="h-7 text-[10px]"
                  onClick={() => copyText(lead.contactEmail || "")}
                >
                  Copy email
                </Button>
              </>
            ) : (
              <Badge variant="outline" className="text-[10px] text-muted-foreground">
                No email found
              </Badge>
            )}
            {lead.contactHandle ? (
              <Badge variant="secondary" className="text-[11px]">
                {lead.contactHandle}
              </Badge>
            ) : null}
          </div>
        </div>

        {lead.intentReason && (
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>{lead.intentReason}</span>
          </div>
        )}

        {lead.status === "lost" && lead.lostReason && (
          <p className="text-xs text-muted-foreground">
            Lost reason: {lead.lostReason}
          </p>
        )}

        {lead.suggestedReply && (
          <div className="space-y-2 rounded-md border bg-card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">
                Draft reply · you review and send it yourself
              </span>
              <div className="flex items-center gap-2">
                {templates && templates.length > 0 && (
                  <Select
                    items={Object.fromEntries(
                      templates.map((t) => [String(t.id), t.name])
                    )}
                    value={templateId ? String(templateId) : ""}
                    onValueChange={(v) => v && applyTemplate(Number(v))}
                  >
                    <SelectTrigger size="sm" className="h-7 w-44 text-xs">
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
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleCopy}
                  className="h-7 gap-1.5 text-xs"
                >
                  {copied ? (
                    <>
                      <Check className="size-3" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="size-3" />
                      Copy
                    </>
                  )}
                </Button>
              </div>
            </div>
            <Textarea
              value={draftReply}
              onChange={(e) => setDraftReply(e.target.value)}
              rows={3}
              className="resize-none text-sm leading-relaxed"
            />
          </div>
        )}

        {onNotesSave && (
          <div className="flex items-center gap-2">
            <Input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Private note (e.g. Sent WhatsApp quote PKR 14,500)"
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              disabled={savingNotes}
              onClick={handleSaveNotes}
            >
              {notesSaved ? "Saved" : savingNotes ? "Saving..." : "Save Note"}
            </Button>
          </div>
        )}

        {closing && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-dashed bg-muted/30 p-3">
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
                <Select
                  value={lostReason}
                  onValueChange={(v) => v && setLostReason(v)}
                >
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
            <Button size="sm" disabled={updating} onClick={confirmClose}>
              Save outcome
            </Button>
            <Button
              size="sm"
              variant="ghost"
              aria-label="Cancel"
              onClick={() => setClosing(null)}
            >
              <X className="size-3.5" />
            </Button>
          </div>
        )}
      </CardContent>

      <Separator />

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={handleWhatsAppHandoff}>
            <MessageCircle className="mr-1.5 size-3.5" />
            {lead.contactPhone ? "WhatsApp buyer" : "WhatsApp"}
            {(lead.handoffCount ?? 0) > 0 && ` (${lead.handoffCount})`}
          </Button>
          <Button
            size="sm"
            variant="outline"
            render={
              <a href={lead.url} target="_blank" rel="noopener noreferrer" />
            }
          >
            <ExternalLink className="mr-1.5 size-3.5" />
            Open Post
          </Button>
          {onAssign && (
            <Select
              items={{ unassigned: "Unassigned", Ali: "Ali", Sara: "Sara", Usman: "Usman" }}
              value={lead.assignedTo ?? "unassigned"}
              onValueChange={(v) =>
                onAssign(lead.id, !v || v === "unassigned" ? null : v)
              }
            >
              <SelectTrigger size="sm" className="w-36 text-xs">
                <UserCheck className="mr-1 size-3 text-muted-foreground" />
                <SelectValue placeholder="Assign" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unassigned">Unassigned</SelectItem>
                <SelectItem value="Ali">Ali</SelectItem>
                <SelectItem value="Sara">Sara</SelectItem>
                <SelectItem value="Usman">Usman</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={lead.status === "contacted" ? "default" : "secondary"}
            disabled={updating}
            onClick={() => handleStatus("contacted")}
          >
            Contacted
          </Button>
          {onFollowUpSchedule && lead.status === "contacted" && (
            <Button
              size="sm"
              variant="outline"
              disabled={updating}
              onClick={() => onFollowUpSchedule(lead.id)}
            >
              {lead.followUpAt ? "Reschedule 24h" : "Follow-up 24h"}
            </Button>
          )}
          <Button
            size="sm"
            variant={lead.status === "won" ? "default" : "outline"}
            disabled={updating}
            onClick={() => (onClose ? setClosing("won") : handleStatus("won"))}
          >
            Won
          </Button>
          <Button
            size="sm"
            variant={lead.status === "lost" ? "destructive" : "outline"}
            disabled={updating}
            onClick={() => (onClose ? setClosing("lost") : handleStatus("lost"))}
          >
            Lost
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={updating}
            onClick={() => handleStatus("dismissed")}
          >
            Dismiss
          </Button>
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/leads/${lead.id}`} />}
          >
            Lead Details
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
