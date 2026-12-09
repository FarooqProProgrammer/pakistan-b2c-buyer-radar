import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseDuckDuckGoHtml(html: string): RawSignalInput[] {
  const signals: RawSignalInput[] = [];
  const blockRegex =
    /<div[^>]*class="[^"]*\bresult\b[^"]*"[^>]*>([\s\S]*?)(?=<div[^>]*class="[^"]*\bresult\b[^"]*"|$)/gi;
  const linkRegex =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>|<a[^>]*href="([^"]+)"[^>]*class="[^"]*result__a[^"]*"[^>]*>([\s\S]*?)<\/a>/i;
  const snippetRegex =
    /<(?:a|div)[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/(?:a|div)>/i;

  let blockMatch: RegExpExecArray | null;
  while ((blockMatch = blockRegex.exec(html)) !== null) {
    const block = blockMatch[1];
    const linkMatch = linkRegex.exec(block);
    if (!linkMatch) continue;

    let rawUrl = decodeHtmlEntities(linkMatch[1] ?? linkMatch[3] ?? "");
    const title = decodeHtmlEntities(linkMatch[2] ?? linkMatch[4] ?? "");

    if (rawUrl.includes("uddg=")) {
      try {
        const parsed = new URL(
          rawUrl.startsWith("//") ? `https:${rawUrl}` : rawUrl
        );
        const uddg = parsed.searchParams.get("uddg");
        if (uddg) rawUrl = uddg;
      } catch {
        // keep rawUrl
      }
    }

    if (!rawUrl.startsWith("http")) continue;

    const snippetMatch = snippetRegex.exec(block);
    const body = snippetMatch ? decodeHtmlEntities(snippetMatch[1]) : "";

    signals.push({
      source: "public_web",
      externalId: rawUrl,
      url: rawUrl,
      authorHandle: "public-web",
      title,
      body,
      publishedAt: new Date().toISOString(),
    });
  }

  return signals;
}

export const publicWebConnector: SourceConnector = {
  name: "public_web",
  label: "Open-Source Web Scraper (DuckDuckGo PK)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities }): Promise<ConnectorFetchResult> {
    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const keywordClause = cleaned.slice(0, 3).map((k) => `"${k}"`).join(" OR ");
    const cityClause =
      cities.length > 0
        ? ` (${cities.slice(0, 2).map((c) => `"${c}"`).join(" OR ")})`
        : " Pakistan";
    const q = `(${keywordClause}) ("looking for" OR "need" OR "chahiye" OR "kahan se milega")${cityClause}`;

    try {
      const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(
        q
      )}&kl=pk-en`;

      const res = await fetch(url, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; PakistanBuyerRadar/1.0; +https://github.com/open-source)",
        },
      });

      if (!res.ok) {
        return {
          status: "error",
          signals: [],
          reason: `Public web scraper HTTP ${res.status}`,
        };
      }

      const html = await res.text();
      const signals = parseDuckDuckGoHtml(html);
      return { status: "success", signals };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason:
          err instanceof Error ? err.message : "Public web scraper failed",
      };
    }
  },
};
