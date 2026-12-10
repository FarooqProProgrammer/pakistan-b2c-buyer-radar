"use client";

import Link from "next/link";
import { Check, Clock, Loader2, ShieldAlert, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type ChatAction, stepLinks } from "@/lib/agent-chat";

const LINKS_SHOWN = 5;

/** A finished, failed or rejected step; a pending one is an approval card. */
export function StepRow({
  action,
  deciding,
  onDecide,
  onNavigate,
}: {
  action: ChatAction;
  deciding: boolean;
  onDecide: (id: number, decision: "approve" | "reject") => void;
  onNavigate?: () => void;
}) {
  if (action.status === "pending") {
    return (
      <div className="space-y-2 rounded-lg border border-amber-500/50 bg-amber-500/5 p-3">
        <p className="flex items-start gap-2 text-sm font-medium break-words">
          <ShieldAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
          {action.preview?.title ?? "Preparing the approval…"}
        </p>
        <dl className="space-y-1.5 text-xs">
          {action.preview?.details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="max-h-48 overflow-y-auto break-all whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="flex gap-2">
          <Button size="sm" disabled={!action.preview || deciding} onClick={() => onDecide(action.id, "approve")}>
            {deciding && <Loader2 className="size-3.5 animate-spin" />}
            Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!action.preview || deciding}
            onClick={() => onDecide(action.id, "reject")}
          >
            Reject
          </Button>
        </div>
      </div>
    );
  }

  const Icon = action.status === "done" ? Check : action.status === "approved" ? Clock : X;
  const links = stepLinks(action);
  return (
    <div className="space-y-1 text-xs">
      <p className="flex items-start gap-2 text-muted-foreground">
        <Icon
          className={`mt-0.5 size-3.5 shrink-0 ${
            action.status === "done" ? "text-emerald-600" : action.status === "failed" ? "text-destructive" : ""
          }`}
        />
        <span className="min-w-0 break-words">
          <span className="font-mono text-foreground">{action.tool}</span>{" "}
          {action.status === "rejected" ? "rejected" : action.status === "approved" ? "running…" : action.summary}
        </span>
      </p>
      {links.length > 0 && (
        <ul className="flex flex-wrap gap-1.5 pl-5.5">
          {links.slice(0, LINKS_SHOWN).map((link) => (
            <li key={link.href} className="max-w-full">
              {link.href.startsWith("/") ? (
                <Link href={link.href} onClick={onNavigate} className="block truncate rounded-md border px-2 py-0.5 hover:bg-muted">
                  {link.label}
                </Link>
              ) : (
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block max-w-64 truncate rounded-md border px-2 py-0.5 hover:bg-muted"
                >
                  {link.label}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
