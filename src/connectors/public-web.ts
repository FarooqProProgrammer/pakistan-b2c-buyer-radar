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
  const linkRegex =
    /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const snippetRegex =
    /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;

  const links: Array<{ url: string; title: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(html)) !== null) {
    let rawUrl = decodeHtmlEntities(match[1]);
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
    links.push({
      url: rawUrl,
      title: decodeHtmlEntities(match[2]),
    });
  }

  const snippets: string[] = [];
  while ((match = snippetRegex.exec(html)) !== null) {
    snippets.push(decodeHtmlEntities(match[1] ?? match[2] ?? ""));
  }

  for (let i = 0; i < links.length; i++) {
    const item = links[i];
    if (!item.url.startsWith("http")) continue;
    signals.push({
      source: "public_web",
      externalId: item.url,
      url: item.url,
      authorHandle: "public-web",
      title: item.title,
      body: snippets[i] ?? item.title,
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
