"use client";

import { useEffect, useState } from "react";

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Crawl state lives with the page, so closing the panel does not lose it. */
export function useSiteCrawl(onCrawled: () => void) {
  // null while the status is still loading
  const [ready, setReady] = useState<boolean | null>(null);
  const [url, setUrl] = useState("");
  const [crawling, setCrawling] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/open-source-scrapers")
      .then((res) => res.json())
      .then((data: { scrapers?: Array<{ id: string; installed: boolean }> }) =>
        setReady(
          Boolean(data.scrapers?.find((s) => s.id === "firecrawl")?.installed)
        )
      )
      .catch(() => setReady(false));
  }, []);

  async function crawl() {
    setCrawling(true);
    setSummary(null);
    try {
      const res = await fetch("/api/open-source-scrapers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scraperId: "firecrawl", target: url.trim() }),
      });
      const data = await res.json();
      const errors: string[] = data.errors ?? (data.error ? [data.error] : []);
      const captured = `${count(data.items?.length ?? 0, "page")} · ${count(data.leadsCreated ?? 0, "lead")}`;
      setSummary([captured, ...errors].join(" · "));
      if (data.items?.length) onCrawled();
    } catch (err) {
      setSummary(err instanceof Error ? err.message : "Crawl failed");
    } finally {
      setCrawling(false);
    }
  }

  return { ready, url, setUrl, crawling, summary, crawl };
}
