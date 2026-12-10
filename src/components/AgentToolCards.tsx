"use client";

import Link from "next/link";
import { ArrowUpRight, Wrench } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  toolFallbackHref,
  type ToolTrace,
} from "@/components/agent-drawer-shared";

export function AgentToolCards({
  toolCalls,
  onNavigate,
}: {
  toolCalls: ToolTrace[];
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-2 border-t border-border/60 pt-2">
      {toolCalls.map((tc, tIdx) => {
        const href = tc.href || toolFallbackHref(tc.tool);
        return (
          <div
            key={`${tc.tool}-${tIdx}`}
            className="rounded-xl border border-border/70 bg-background/80 p-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Wrench className="size-3 shrink-0 text-muted-foreground" />
                  <span className="truncate font-mono text-[11px] font-medium">
                    {tc.tool}
                  </span>
                  <Badge variant="secondary" className="font-mono text-[9px]">
                    done
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{tc.summary}</p>
              </div>
              {href ? (
                <Button
                  size="xs"
                  variant="outline"
                  className="shrink-0 gap-1 text-[10px]"
                  render={<Link href={href} />}
                  onClick={onNavigate}
                >
                  Open
                  <ArrowUpRight className="size-3" />
                </Button>
              ) : null}
            </div>
            {tc.items && tc.items.length > 0 ? (
              <ul className="mt-2 space-y-1.5">
                {tc.items.map((item) => (
                  <li key={item.id}>
                    {item.href ? (
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        className="block rounded-lg px-2 py-1.5 transition-colors hover:bg-muted"
                      >
                        <span className="block text-xs font-medium">
                          {item.label}
                        </span>
                        {item.meta ? (
                          <span className="block text-[11px] text-muted-foreground">
                            {item.meta}
                          </span>
                        ) : null}
                      </Link>
                    ) : (
                      <div className="rounded-lg px-2 py-1.5">
                        <span className="block text-xs font-medium">
                          {item.label}
                        </span>
                        {item.meta ? (
                          <span className="block text-[11px] text-muted-foreground">
                            {item.meta}
                          </span>
                        ) : null}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
