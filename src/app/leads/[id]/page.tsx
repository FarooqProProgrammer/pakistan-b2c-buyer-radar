"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Save,
  Sparkles,
  UserCheck,
  Wallet,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { SOURCE_LABELS } from "@/lib/sources";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";

interface LeadDetail {
  id: number;
  watchlistId: number;
  watchlistName: string;
  rawSignalId: number;
  intentScore: number;
  extractedProduct: string | null;
  extractedCategory: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
  notes: string;
  followUpAt: string | null;
  duplicateCount: number;
  handoffCount: number;
  lastHandoffAt: string | null;
  assignedTo: string | null;
  assignedAt: string | null;
  contactPhone: string | null;
  contactEmail: string | null;
  contactHandle: string | null;
  status: string;
  createdAt: string;
  source: string;
  externalId: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
  publishedAt: string;
  fetchedAt: string;
}

const STAGE_LABELS: Record<string, string> = {
  new: "New",
  contacted: "Contacted",
  won: "Won",
  dismissed: "Dismissed",
};

export default function LeadDetailPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id;

  const [lead, setLead] = useState<LeadDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [status, setStatus] = useState("new");
  const [draftReply, setDraftReply] = useState("");
  const [copiedReply, setCopiedReply] = useState(false);

  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactHandle, setContactHandle] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [notes, setNotes] = useState("");

  const [savingContact, setSavingContact] = useState(false);
  const [savingNotes, setSavingNotes] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const loadLead = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/leads/${id}`);
      const data = await res.json();
      if (!res.ok || !data.lead) {
        setError(data.error || "Lead not found");
        setLead(null);
        return;
      }
      const item = data.lead as LeadDetail;
      setLead(item);
      setStatus(item.status);
      setDraftReply(item.suggestedReply || "");
      setContactPhone(item.contactPhone || "");
      setContactEmail(item.contactEmail || "");
      setContactHandle(item.contactHandle || "");
      setAssignedTo(item.assignedTo || "");
      setNotes(item.notes || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lead");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadLead();
  }, [loadLead]);

  async function patchLead(payload: Record<string, unknown>, message: string) {
    if (!lead) return;
    setSaveMessage(null);
    const res = await fetch(`/api/leads/${lead.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.lead) {
        setLead((prev) => (prev ? { ...prev, ...data.lead } : prev));
      }
      setSaveMessage(message);
    }
  }

  async function handleStatusChange(next: string) {
    setStatus(next);
    await patchLead({ status: next }, `Stage updated to ${STAGE_LABELS[next] ?? next}`);
  }

  async function handleSaveContact(e: React.FormEvent) {
    e.preventDefault();
    setSavingContact(true);
    try {
      await patchLead(
        {
          contactPhone: contactPhone.trim() || null,
          contactEmail: contactEmail.trim() || null,
          contactHandle: contactHandle.trim() || null,
          assignedTo: assignedTo.trim() || null,
        },
        "Contact & assignment saved"
      );
    } finally {
      setSavingContact(false);
    }
  }

  async function handleSaveNotes() {
    setSavingNotes(true);
    try {
      await patchLead({ notes }, "Notes saved");
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleScheduleFollowUp() {
    const followUpAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    await patchLead({ followUpAt }, "Follow-up scheduled for +24h");
  }

  async function handleCopyReply() {
    if (!draftReply) return;
    await navigator.clipboard.writeText(draftReply);
    setCopiedReply(true);
    setTimeout(() => setCopiedReply(false), 1800);
  }

  return (
    <Nav>
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button variant="outline" size="sm" render={<Link href="/" />}>
            <ArrowLeft className="mr-1.5 size-3.5" />
            Back to Clients
          </Button>

          {lead && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleScheduleFollowUp()}
              >
                <Calendar className="mr-1.5 size-3.5" />
                Follow-up +24h
              </Button>
              <Button
                size="sm"
                render={
                  <a
                    href={lead.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  />
                }
              >
                <ExternalLink className="mr-1.5 size-3.5" />
                Open Original Post
              </Button>
            </div>
          )}
        </div>

        {loading ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Loading lead details...
            </CardContent>
          </Card>
        ) : error || !lead ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-destructive">
              {error ?? "Lead not found."}
            </CardContent>
          </Card>
        ) : (
          <>
            <Card>
              <CardHeader className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={lead.intentScore >= 80 ? "default" : "secondary"}
                      className="font-mono text-xs tabular-nums"
                    >
                      Intent {lead.intentScore}/100
                    </Badge>
                    <Badge variant="outline">
                      {SOURCE_LABELS[lead.source] ?? lead.source}
                    </Badge>
                    <Badge variant="secondary">{lead.watchlistName}</Badge>
                    {lead.extractedCity && (
                      <Badge variant="secondary" className="gap-1">
                        <MapPin className="size-3" />
                        {lead.extractedCity}
                      </Badge>
                    )}
                    {lead.budgetPkr && (
                      <Badge variant="secondary" className="gap-1 tabular-nums">
                        <Wallet className="size-3" />
                        PKR {lead.budgetPkr.toLocaleString()}
                      </Badge>
                    )}
                  </div>

                  <div className="w-44">
                    <Select
                      value={status}
                      onValueChange={(next) => {
                        if (next) void handleStatusChange(next);
                      }}
                    >
                      <SelectTrigger size="sm" className="w-full">
                        <SelectValue>
                          Stage: {STAGE_LABELS[status] ?? status}
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(STAGE_LABELS).map(([k, label]) => (
                          <SelectItem key={k} value={k}>
                            Stage: {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="space-y-1">
                  <CardTitle className="text-xl leading-snug">
                    {lead.title || lead.extractedProduct || "Buyer Lead"}
                  </CardTitle>
                  <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span>Author: {lead.authorHandle}</span>
                    {lead.extractedProduct && (
                      <span>Product/Need: {lead.extractedProduct}</span>
                    )}
                    {lead.extractedCategory && (
                      <span>Category: {lead.extractedCategory}</span>
                    )}
                    <span>
                      Published:{" "}
                      {new Date(lead.publishedAt).toLocaleString()}
                    </span>
                    <span>
                      Captured: {new Date(lead.createdAt).toLocaleString()}
                    </span>
                  </CardDescription>
                </div>

                {saveMessage && (
                  <div className="rounded-md border bg-muted/40 px-3 py-1.5 text-xs text-foreground">
                    {saveMessage}
                  </div>
                )}
              </CardHeader>
            </Card>

            <div className="grid gap-6 lg:grid-cols-3">
              <div className="space-y-6 lg:col-span-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Full Scraped Post / Details
                    </CardTitle>
                    <CardDescription className="text-xs">
                      External ID: {lead.externalId} · Signal #{lead.rawSignalId}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="rounded-lg border bg-muted/20 p-4 text-sm leading-relaxed whitespace-pre-wrap">
                      {lead.body || lead.title || "No body text captured."}
                    </div>

                    {lead.intentReason && (
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                          <Sparkles className="size-3.5 text-primary" />
                          AI Intent Analysis
                        </div>
                        <p className="rounded-md border bg-background p-3 text-sm">
                          {lead.intentReason}
                        </p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Suggested Reply</CardTitle>
                    <CardDescription className="text-xs">
                      Edit and copy your outreach message.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Textarea
                      rows={4}
                      value={draftReply}
                      onChange={(e) => setDraftReply(e.target.value)}
                      placeholder="No suggested reply generated yet..."
                    />
                    <div className="flex justify-end">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleCopyReply()}
                        disabled={!draftReply}
                      >
                        {copiedReply ? (
                          <Check className="mr-1.5 size-3.5" />
                        ) : (
                          <Copy className="mr-1.5 size-3.5" />
                        )}
                        {copiedReply ? "Copied Reply" : "Copy Reply"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Contact &amp; Ownership
                    </CardTitle>
                    <CardDescription className="text-xs">
                      Direct contact details and lead owner.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleSaveContact} className="space-y-3">
                      <div className="space-y-1">
                        <Label htmlFor="contact-phone" className="text-xs">
                          <Phone className="mr-1 inline size-3" />
                          Phone / WhatsApp
                        </Label>
                        <Input
                          id="contact-phone"
                          value={contactPhone}
                          onChange={(e) => setContactPhone(e.target.value)}
                          placeholder="+92 300 0000000"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="contact-email" className="text-xs">
                          <Mail className="mr-1 inline size-3" />
                          Email
                        </Label>
                        <Input
                          id="contact-email"
                          value={contactEmail}
                          onChange={(e) => setContactEmail(e.target.value)}
                          placeholder="buyer@example.com"
                        />
                      </div>

                      <div className="space-y-1">
                        <Label htmlFor="contact-handle" className="text-xs">
                          <MessageCircle className="mr-1 inline size-3" />
                          Social Handle
                        </Label>
                        <Input
                          id="contact-handle"
                          value={contactHandle}
                          onChange={(e) => setContactHandle(e.target.value)}
                          placeholder="@handle"
                        />
                      </div>

                      <Separator />

                      <div className="space-y-1">
                        <Label htmlFor="assigned-to" className="text-xs">
                          <UserCheck className="mr-1 inline size-3" />
                          Assigned To
                        </Label>
                        <Input
                          id="assigned-to"
                          value={assignedTo}
                          onChange={(e) => setAssignedTo(e.target.value)}
                          placeholder="Team member name"
                        />
                      </div>

                      {lead.followUpAt && (
                        <p className="text-xs text-muted-foreground">
                          Follow-up:{" "}
                          {new Date(lead.followUpAt).toLocaleString()}
                        </p>
                      )}

                      <Button
                        type="submit"
                        size="sm"
                        className="w-full"
                        disabled={savingContact}
                      >
                        <Save className="mr-1.5 size-3.5" />
                        {savingContact ? "Saving..." : "Save Contact Info"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Internal Notes</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <Textarea
                      rows={4}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Add outreach notes, call summary, pricing..."
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => void handleSaveNotes()}
                      disabled={savingNotes}
                    >
                      <Save className="mr-1.5 size-3.5" />
                      {savingNotes ? "Saving..." : "Save Notes"}
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
    </Nav>
  );
}
