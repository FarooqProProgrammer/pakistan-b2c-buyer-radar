"use client";

import { Loader2, Pause, Play, Radio, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export function LeadHunterBar({
  continuous,
  hunting,
  lastHuntAt,
  lastSummary,
  onToggleContinuous,
  onHuntOnce,
  onRefresh,
}: {
  continuous: boolean;
  hunting: boolean;
  lastHuntAt: string | null;
  lastSummary: string | null;
  onToggleContinuous: () => void;
  onHuntOnce: () => void;
  onRefresh: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Radio
            className={`size-4 ${continuous ? "text-primary animate-pulse" : "text-muted-foreground"}`}
          />
          <p className="text-sm font-medium">YT + Facebook Lead Hunter</p>
          <Badge
            variant={continuous ? "default" : "secondary"}
            className="font-mono text-[10px]"
          >
            {continuous ? "LIVE" : "IDLE"}
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          {hunting
            ? "Fetching fresh YouTube & Facebook buyer signals…"
            : lastSummary
              ? lastSummary
              : "Runs independently, scores intent, and stores leads in your feed."}
          {lastHuntAt ? ` · Last run ${new Date(lastHuntAt).toLocaleTimeString()}` : ""}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={onRefresh}
          className="h-8 gap-1.5 text-xs"
        >
          <RefreshCw className="size-3.5" />
          Refresh feed
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onHuntOnce}
          disabled={hunting}
          className="h-8 gap-1.5 text-xs"
        >
          {hunting ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <Play className="size-3.5" />
          )}
          Hunt once
        </Button>
        <Button
          size="sm"
          variant={continuous ? "secondary" : "default"}
          onClick={onToggleContinuous}
          className="h-8 gap-1.5 text-xs"
        >
          {continuous ? (
            <>
              <Pause className="size-3.5" />
              Stop continuous
            </>
          ) : (
            <>
              <Radio className="size-3.5" />
              Start continuous
            </>
          )}
        </Button>
      </div>
    </div>
  );
}
