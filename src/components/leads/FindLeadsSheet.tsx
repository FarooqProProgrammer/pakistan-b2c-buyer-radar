"use client";

import type { ComponentProps } from "react";
import { RefreshCw, Search } from "lucide-react";
import { LeadHunterBar } from "@/components/LeadHunterBar";
import { SiteCrawlBar } from "@/components/SiteCrawlBar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function FindLeadsSheet({
  hunter,
  crawl,
  watchlistCount,
  scanning,
  onScanAll,
}: {
  hunter: ComponentProps<typeof LeadHunterBar>;
  crawl: ComponentProps<typeof SiteCrawlBar>["crawl"];
  watchlistCount: number;
  scanning: boolean;
  onScanAll: () => void;
}) {
  return (
    <Sheet>
      <SheetTrigger render={<Button size="sm" />}>
        <Search className="size-3.5" />
        Find leads
        {hunter.continuous && (
          <span className="size-2 rounded-full bg-emerald-300" title="Continuous hunting is on" />
        )}
      </SheetTrigger>
      <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-full data-[side=right]:sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Find leads</SheetTitle>
          <SheetDescription>
            Searches keep running if you close this panel.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-3 px-4 pb-6">
          <LeadHunterBar {...hunter} />
          <div className="flex items-center justify-between gap-3 rounded-xl border bg-card px-4 py-3">
            <p className="text-sm font-medium">Watchlists ({watchlistCount})</p>
            <Button
              size="sm"
              variant="outline"
              onClick={onScanAll}
              disabled={scanning || watchlistCount === 0}
            >
              <RefreshCw className={`size-3.5 ${scanning ? "animate-spin" : ""}`} />
              {scanning ? "Scanning..." : "Scan watchlists"}
            </Button>
          </div>
          <SiteCrawlBar crawl={crawl} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
