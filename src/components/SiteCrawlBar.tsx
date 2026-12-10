"use client";

import { Globe, Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { useSiteCrawl } from "@/hooks/use-site-crawl";

export function SiteCrawlBar({
  crawl: { ready, url, setUrl, crawling, summary, crawl },
}: {
  crawl: ReturnType<typeof useSiteCrawl>;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-border/80 bg-card px-4 py-3">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <Globe className="size-4 text-muted-foreground" />
          <p className="text-sm font-medium">Crawl a website</p>
          {ready !== null && (
            <Badge
              variant={ready ? "default" : "secondary"}
              className="font-mono text-[10px]"
            >
              {ready ? "FIRECRAWL" : "NOT SET UP"}
            </Badge>
          )}
        </div>
        <p className="text-xs break-words text-muted-foreground" aria-live="polite">
          {ready === false ? (
            <>
              Run <code>pnpm run firecrawl:up</code>, set{" "}
              <code>FIRECRAWL_API_URL</code> in <code>.env</code> and restart the
              app.
            </>
          ) : crawling ? (
            "Crawling the site. This can take a couple of minutes…"
          ) : (
            (summary ??
            "Reads a site's pages, scores buyer intent and adds leads to your feed.")
          )}
        </p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void crawl();
        }}
        className="flex items-center gap-2"
      >
        <Input
          type="url"
          required
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.pk/"
          aria-label="Website to crawl"
          className="h-8 min-w-0 flex-1 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          disabled={!ready || crawling}
          className="h-8 shrink-0 gap-1.5 text-xs"
        >
          {crawling && <Loader2 className="size-3.5 animate-spin" />}
          Crawl site
        </Button>
      </form>
    </div>
  );
}
