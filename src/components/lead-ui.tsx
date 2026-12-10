"use client";

import { AlertTriangle, Clock, Flame, HeartPulse } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatAge, type FreshnessTier } from "@/lib/freshness";

const TIER_STYLES: Record<FreshnessTier, string> = {
  hot: "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  warm: "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  cool: "border-border bg-muted text-muted-foreground",
  cold: "border-border bg-transparent text-muted-foreground/70",
};

const TIER_HINT: Record<FreshnessTier, string> = {
  hot: "Posted within the last hour. Reply now.",
  warm: "Posted within 6 hours. Still likely to convert.",
  cool: "Posted within 2 days. Intent is fading.",
  cold: "Older than 2 days. Low reply odds.",
};

export function FreshnessChip({
  minutes,
  tier,
  className,
}: {
  minutes: number | null | undefined;
  tier?: FreshnessTier;
  className?: string;
}) {
  if (minutes === null || minutes === undefined) return null;
  const t: FreshnessTier =
    tier ??
    (minutes <= 60 ? "hot" : minutes <= 360 ? "warm" : minutes <= 2880 ? "cool" : "cold");
  return (
    <span
      title={TIER_HINT[t]}
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap tabular-nums",
        TIER_STYLES[t],
        className
      )}
    >
      {t === "hot" ? <Flame className="size-3" /> : <Clock className="size-3" />}
      {formatAge(minutes)}
    </span>
  );
}

/** Score as a number plus a small bar, so strength reads at a glance. */
export function ScoreMeter({
  score,
  className,
}: {
  score: number;
  className?: string;
}) {
  const tone =
    score >= 80 ? "bg-emerald-500" : score >= 65 ? "bg-amber-500" : "bg-muted-foreground/50";
  return (
    <div
      className={cn("flex items-center gap-2", className)}
      title={`Intent score ${score}/100`}
    >
      <span className="w-7 text-right font-mono text-sm font-semibold tabular-nums">
        {score}
      </span>
      <span className="h-1.5 w-14 overflow-hidden rounded-full bg-muted">
        <span
          className={cn("block h-full rounded-full", tone)}
          style={{ width: `${Math.min(100, Math.max(4, score))}%` }}
        />
      </span>
    </div>
  );
}

export interface SourceHealthItem {
  source: string;
  label: string;
  status: "healthy" | "degraded" | "down" | "idle";
  lastError: string | null;
  consecutiveEmpty: number;
}

/** Shown on the feed only when a source is broken, so silence never hides a dead scraper. */
export function SourceHealthBanner({ problems }: { problems: SourceHealthItem[] }) {
  if (problems.length === 0) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
      <div className="space-y-1">
        <p className="font-medium">
          {problems.length} source{problems.length > 1 ? "s" : ""} may be missing leads
        </p>
        <ul className="space-y-0.5 text-xs text-muted-foreground">
          {problems.map((p) => (
            <li key={p.source}>
              <span className="font-medium text-foreground">{p.label}</span>
              {p.status === "down"
                ? ` failed on its last run${p.lastError ? `: ${p.lastError}` : ""}.`
                : ` returned nothing for ${p.consecutiveEmpty} runs in a row. The scraper may be broken.`}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function HealthDot({ status }: { status: SourceHealthItem["status"] }) {
  const map = {
    healthy: "text-emerald-600 dark:text-emerald-400",
    degraded: "text-amber-600 dark:text-amber-400",
    down: "text-destructive",
    idle: "text-muted-foreground",
  } as const;
  return (
    <Badge variant="outline" className={cn("gap-1 capitalize", map[status])}>
      <HeartPulse className="size-3" />
      {status}
    </Badge>
  );
}
