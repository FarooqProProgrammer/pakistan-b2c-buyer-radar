"use client";

import { useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  MapPin,
  Sparkles,
  Wallet,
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

export interface LeadItem {
  id: number;
  watchlistId: number;
  watchlistName: string;
  intentScore: number;
  extractedProduct: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
  status: string;
  createdAt: string;
  source: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
}

const SOURCE_LABELS: Record<string, string> = {
  reddit: "Reddit PK",
  public_web: "Open Web Scraper",
  serpapi: "SerpAPI",
  youtube: "YouTube PK",
};

export function LeadCard({
  lead,
  onStatusChange,
}: {
  lead: LeadItem;
  onStatusChange: (id: number, status: string) => Promise<void>;
}) {
  const [copied, setCopied] = useState(false);
  const [updating, setUpdating] = useState(false);

  async function handleCopy() {
    if (!lead.suggestedReply) return;
    await navigator.clipboard.writeText(lead.suggestedReply);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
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
    <Card>
      <CardHeader className="gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant={lead.intentScore >= 80 ? "default" : "secondary"}
              className="font-mono tabular-nums"
            >
              Score {lead.intentScore}
            </Badge>
            <Badge variant="outline">
              {SOURCE_LABELS[lead.source] ?? lead.source}
            </Badge>
            <Badge variant="outline">{lead.watchlistName}</Badge>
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
          </div>
          <Badge
            variant={
              lead.status === "won"
                ? "default"
                : lead.status === "dismissed"
                  ? "destructive"
                  : "outline"
            }
            className="capitalize"
          >
            {lead.status}
          </Badge>
        </div>

        <CardTitle className="text-base leading-snug">
          {lead.title || lead.extractedProduct || "Buyer Intent Post"}
        </CardTitle>
        <CardDescription className="text-xs">
          {lead.authorHandle} • {new Date(lead.createdAt).toLocaleString()}
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {lead.body && (
          <p className="line-clamp-3 text-sm text-muted-foreground">
            {lead.body}
          </p>
        )}

        {lead.intentReason && (
          <div className="flex items-start gap-2 rounded-md border bg-muted/40 p-2.5 text-xs text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span>{lead.intentReason}</span>
          </div>
        )}

        {lead.suggestedReply && (
          <div className="space-y-2 rounded-md border bg-card p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-muted-foreground">
                Draft Reply (Human-in-the-loop)
              </span>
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
                    Copy Draft Reply
                  </>
                )}
              </Button>
            </div>
            <p className="text-sm leading-relaxed">{lead.suggestedReply}</p>
          </div>
        )}
      </CardContent>

      <Separator />

      <CardFooter className="flex flex-wrap items-center justify-between gap-2 pt-4">
        <Button
          size="sm"
          variant="outline"
          render={
            <a href={lead.url} target="_blank" rel="noopener noreferrer" />
          }
        >
          <ExternalLink className="mr-1.5 size-3.5" />
          Open Original Post
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant={lead.status === "contacted" ? "default" : "secondary"}
            disabled={updating}
            onClick={() => handleStatus("contacted")}
          >
            Contacted
          </Button>
          <Button
            size="sm"
            variant={lead.status === "won" ? "default" : "outline"}
            disabled={updating}
            onClick={() => handleStatus("won")}
          >
            Won
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={updating}
            onClick={() => handleStatus("dismissed")}
          >
            Dismiss
          </Button>
        </div>
      </CardFooter>
    </Card>
  );
}
