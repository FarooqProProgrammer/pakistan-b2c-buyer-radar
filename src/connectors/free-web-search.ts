import { parseDuckDuckGoHtml } from "./public-web";
import { expandSearchTerms } from "@/lib/query-expansion";
import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceName,
} from "./types";

export function parseRssItems(
  xml: string,
  source: SourceName,
  defaultAuthor: string
): RawSignalInput[] {
  const signals: RawSignalInput[] = [];
  const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  const extractTag = (block: string, tag: string): string => {
    const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
    return (m?.[1] ?? "")
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  };

  while ((match = itemRegex.exec(xml)) !== null) {
    const block = match[1];
    const title = extractTag(block, "title");
    const link = extractTag(block, "link");
    const description = extractTag(block, "description");
    const pubDate = extractTag(block, "pubDate");

    if (!link.startsWith("http")) continue;

    signals.push({
      source,
      externalId: link,
      url: link,
      authorHandle: defaultAuthor,
      title,
      body: description || title,
      publishedAt: pubDate ? new Date(pubDate).toISOString() : new Date().toISOString(),
    });
  }

  return signals;
}

export async function runFreeSiteSearch(params: {
  source: SourceName;
  siteClause: string;
  defaultAuthor: string;
  keywords: string[];
  cities: string[];
  competitors?: string[];
  maxQueries?: number;
}): Promise<ConnectorFetchResult> {
  const { source, siteClause, defaultAuthor, keywords, cities } = params;
  const competitors = params.competitors ?? [];
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { status: "skipped", signals: [], reason: "No keywords provided" };
  }

  const cityClause =
    cities.length > 0
      ? ` ${cities.slice(0, 2).join(" OR ")}`
      : " Pakistan";

  // Intent / city / budget / competitor variants, in priority order.
  const expanded = expandSearchTerms({
    keywords: cleaned,
    cities,
    competitors,
    maxQueries: params.maxQueries ?? 5,
  });
  const queries = expanded.map((t) => `(${siteClause}) ${t}`);
  const keywordClause = cleaned
    .slice(0, 3)
    .map((k) => `"${k}"`)
    .join(" OR ");
  const broadQuery = `(${siteClause}) (${keywordClause})${cityClause}`;
  queries.push(broadQuery);

  const collected = new Map<string, RawSignalInput>();
  let anySuccess = false;
  let lastError = "";

  for (const q of queries) {
    if (q === broadQuery && collected.size >= 3) break;

    // 1. Free DuckDuckGo HTML search
    try {
      const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(
        q
      )}&kl=pk-en`;
      const res = await fetch(ddgUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; PakistanBuyerRadar/1.0; +https://github.com/open-source)",
        },
      });
      if (res.ok) {
        anySuccess = true;
        const html = await res.text();
        for (const sig of parseDuckDuckGoHtml(html)) {
          collected.set(sig.url, {
            ...sig,
            source,
            authorHandle: defaultAuthor,
          });
        }
      } else {
        lastError = `DuckDuckGo HTTP ${res.status}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "DuckDuckGo fetch failed";
    }
  }

  // 2. Free Bing News RSS fallback/supplement if DDG returned few results
  if (collected.size < 3) {
    try {
      const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
        broadQuery
      )}&format=rss`;
      const res = await fetch(rssUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; PakistanBuyerRadar/1.0; +https://github.com/open-source)",
        },
      });
      if (res.ok) {
        anySuccess = true;
        const xml = await res.text();
        for (const sig of parseRssItems(xml, source, defaultAuthor)) {
          if (!collected.has(sig.url)) {
            collected.set(sig.url, sig);
          }
        }
      }
    } catch {
      // ignore fallback error if primary ran
    }
  }

  if (!anySuccess && collected.size === 0) {
    return {
      status: "error",
      signals: [],
      reason: lastError || "Free web search failed",
    };
  }

  return {
    status: "success",
    signals: Array.from(collected.values()),
  };
}
