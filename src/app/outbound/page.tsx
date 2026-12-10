"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  Globe,
  MailCheck,
  Plus,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Nav } from "@/components/Nav";
import { PageHeader } from "@/components/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { Textarea } from "@/components/ui/textarea";

interface CampaignRow {
  id: number;
  name: string;
  offerSummary: string;
  dailyLimit: number;
}

interface OutboxRow {
  id: number;
  campaignId: number;
  campaignName: string;
  prospectId: number;
  companyName: string;
  websiteUrl: string;
  decisionMakerName: string;
  decisionMakerRole: string;
  email: string;
  emailStatus: string;
  pickedReason: string;
  subject: string;
  body: string;
  status: string;
  sentAt: string | null;
}

export default function OutboundPage() {
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([]);
  const [items, setItems] = useState<OutboxRow[]>([]);
  const [loading, setLoading] = useState(true);

  // New campaign state
  const [campName, setCampName] = useState("");
  const [offerSummary, setOfferSummary] = useState("");
  const [creatingCamp, setCreatingCamp] = useState(false);

  // Add prospect state
  const [selectedCampaignId, setSelectedCampaignId] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [decisionMakerName, setDecisionMakerName] = useState("");
  const [email, setEmail] = useState("");
  const [addingProspect, setAddingProspect] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Inline edits
  const [draftEdits, setDraftEdits] = useState<
    Record<number, { subject: string; body: string }>
  >({});

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, oRes] = await Promise.all([
        fetch("/api/sellbird/campaigns", { cache: "no-store" }),
        fetch("/api/sellbird/outbound", { cache: "no-store" }),
      ]);
      if (cRes.ok) {
        const cJson = await cRes.json();
        const list = cJson.campaigns ?? [];
        setCampaigns(list);
        if (list.length > 0 && !selectedCampaignId) {
          setSelectedCampaignId(String(list[0].id));
        }
      }
      if (oRes.ok) {
        const oJson = await oRes.json();
        setItems(oJson.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCampaignId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateCampaign(e: React.FormEvent) {
    e.preventDefault();
    setCreatingCamp(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/sellbird/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: campName, offerSummary }),
      });
      if (res.ok) {
        const data = await res.json();
        setCampName("");
        setOfferSummary("");
        setSelectedCampaignId(String(data.campaign.id));
        setStatusMessage(`Campaign "${data.campaign.name}" created.`);
        await loadAll();
      }
    } finally {
      setCreatingCamp(false);
    }
  }

  async function handleAddProspect(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCampaignId) return;
    setAddingProspect(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/sellbird/campaigns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "add_prospect",
          campaignId: Number(selectedCampaignId),
          companyName,
          websiteUrl,
          decisionMakerName,
          email,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setCompanyName("");
        setWebsiteUrl("");
        setDecisionMakerName("");
        setEmail("");
        setStatusMessage(
          `Read ${data.pagesRead} pages, verified email (${data.prospect.emailStatus}), and drafted via ${data.aiProvider}.`
        );
        await loadAll();
      }
    } finally {
      setAddingProspect(false);
    }
  }

  async function handleOutboxAction(
    id: number,
    action: "approve" | "skip",
    item: OutboxRow
  ) {
    const edited = draftEdits[id] ?? { subject: item.subject, body: item.body };
    const res = await fetch("/api/sellbird/outbound", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        action,
        subject: edited.subject,
        body: edited.body,
      }),
    });
    if (res.ok) {
      await loadAll();
    }
  }

  return (
    <Nav>
      <div className="space-y-6">
        <PageHeader
          title="Outbound Approval Queue"
          description="Read target websites, verify emails via DNS MX, and approve AI-written personal drafts before sending"
        />

        {statusMessage && (
          <Card>
            <CardContent className="py-3 text-sm font-medium text-primary">
              {statusMessage}
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-6 lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">1. New Campaign</CardTitle>
                <CardDescription>
                  Define what you are offering so Sellbird personalizes each draft
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateCampaign} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="camp-name">Campaign Name</Label>
                    <Input
                      id="camp-name"
                      placeholder="e.g. Next.js E-commerce Builds PK"
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="camp-offer">Your Offer</Label>
                    <Textarea
                      id="camp-offer"
                      rows={2}
                      placeholder="e.g. Custom fast Next.js storefronts with COD & WhatsApp checkout"
                      value={offerSummary}
                      onChange={(e) => setOfferSummary(e.target.value)}
                      required
                    />
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={creatingCamp}
                  >
                    <Plus className="mr-1.5 size-3.5" />
                    {creatingCamp ? "Creating..." : "Create Campaign"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  2. Prospect &amp; Draft
                </CardTitle>
                <CardDescription>
                  Reads up to 3 pages ($0), verifies email MX, and writes a personal draft
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddProspect} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label>Campaign</Label>
                    <Select
                      value={selectedCampaignId}
                      onValueChange={(v) => setSelectedCampaignId(v ?? "")}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select campaign" />
                      </SelectTrigger>
                      <SelectContent>
                        {campaigns.map((c) => (
                          <SelectItem key={c.id} value={String(c.id)}>
                            {c.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-company">Company / Store Name</Label>
                    <Input
                      id="p-company"
                      placeholder="e.g. Khaadi / Local Brand"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="p-url">Website URL (optional)</Label>
                    <Input
                      id="p-url"
                      placeholder="https://example.pk"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="p-person">Decision Maker</Label>
                      <Input
                        id="p-person"
                        placeholder="Name"
                        value={decisionMakerName}
                        onChange={(e) => setDecisionMakerName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="p-email">Email (optional)</Label>
                      <Input
                        id="p-email"
                        type="email"
                        placeholder="founder@..."
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="w-full"
                    disabled={addingProspect || !selectedCampaignId}
                  >
                    <Sparkles className="mr-1.5 size-3.5" />
                    {addingProspect
                      ? "Reading site & drafting..."
                      : "Enrich & Generate Draft"}
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-4 lg:col-span-3">
            {loading ? (
              <div className="h-48 animate-pulse rounded-xl border border-border/80 bg-card" />
            ) : items.length === 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Outbox is empty</CardTitle>
                  <CardDescription>
                    Create a campaign and add a prospect on the left to generate your first approval-gated draft.
                  </CardDescription>
                </CardHeader>
              </Card>
            ) : (
              items.map((item) => {
                const edit = draftEdits[item.id] ?? {
                  subject: item.subject,
                  body: item.body,
                };
                return (
                  <Card key={item.id}>
                    <CardHeader className="gap-2 pb-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="outline">{item.campaignName}</Badge>
                          <Badge
                            variant={
                              item.emailStatus === "valid"
                                ? "default"
                                : "secondary"
                            }
                            className="gap-1 font-mono text-[11px]"
                          >
                            <MailCheck className="size-3" />
                            {item.email || "no email"} ({item.emailStatus})
                          </Badge>
                        </div>
                        <Badge
                          variant={
                            item.status === "sent" || item.status === "approved"
                              ? "default"
                              : item.status === "skipped"
                                ? "destructive"
                                : "secondary"
                          }
                          className="capitalize"
                        >
                          {item.status.replace("_", " ")}
                        </Badge>
                      </div>
                      <CardTitle className="text-base">
                        {item.companyName}
                        {item.decisionMakerName
                          ? ` — ${item.decisionMakerName}`
                          : ""}
                      </CardTitle>
                      {item.websiteUrl && (
                        <a
                          href={item.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <Globe className="size-3" />
                          {item.websiteUrl}
                        </a>
                      )}
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {item.pickedReason && (
                        <div className="rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
                          <span className="font-medium text-foreground">
                            Why picked:{" "}
                          </span>
                          {item.pickedReason}
                        </div>
                      )}
                      <div className="space-y-1.5">
                        <Label className="text-xs">Subject</Label>
                        <Input
                          value={edit.subject}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, subject: e.target.value },
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Email Body</Label>
                        <Textarea
                          rows={4}
                          value={edit.body}
                          onChange={(e) =>
                            setDraftEdits((prev) => ({
                              ...prev,
                              [item.id]: { ...edit, body: e.target.value },
                            }))
                          }
                        />
                      </div>
                    </CardContent>
                    {item.status === "pending_approval" && (
                      <CardFooter className="justify-end gap-2 border-t pt-3">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() =>
                            handleOutboxAction(item.id, "skip", item)
                          }
                        >
                          <X className="mr-1 size-3.5" />
                          Skip
                        </Button>
                        <Button
                          size="sm"
                          onClick={() =>
                            handleOutboxAction(item.id, "approve", item)
                          }
                        >
                          {item.email ? (
                            <Send className="mr-1.5 size-3.5" />
                          ) : (
                            <Check className="mr-1.5 size-3.5" />
                          )}
                          Approve &amp; Send
                        </Button>
                      </CardFooter>
                    )}
                  </Card>
                );
              })
            )}
          </div>
        </div>
      </div>
    </Nav>
  );
}
