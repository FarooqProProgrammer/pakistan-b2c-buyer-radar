import { parseDuckDuckGoHtml } from "./public-web";
import { expandSearchTerms } from "@/lib/query-expansion";
import { depthConfig, mapLimit, sleep } from "@/lib/scrape-depth";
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

const UA =
  "Mozilla/5.0 (compatible; PakistanBuyerRadar/1.0; +https://github.com/open-source)";

export async function runFreeSiteSearch(params: {
  source: SourceName;
  /** e.g. "site:olx.com.pk". Empty searches the open web. */
  siteClause: string;
  defaultAuthor: string;
  keywords: string[];
  cities: string[];
  competitors?: string[];
  maxQueries?: number;
  depth?: "standard" | "deep" | "max";
}): Promise<ConnectorFetchResult> {
  const { source, siteClause, defaultAuthor, keywords, cities } = params;
  const competitors = params.competitors ?? [];
  const cfg = depthConfig(params.depth);
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { status: "skipped", signals: [], reason: "No keywords provided" };
  }

  const wrap = (t: string) => (siteClause ? `(${siteClause}) ${t}` : t);
  const cityClause =
    cities.length > 0
      ? ` ${cities.slice(0, cfg.cities).join(" OR ")}`
      : " Pakistan";

  const expanded = expandSearchTerms({
    keywords: cleaned,
    cities,
    competitors,
    maxQueries: params.maxQueries ?? cfg.queries,
    keywordLimit: cfg.keywords,
    cityLimit: cfg.cities,
  });
  const queries = expanded.map(wrap);
  const keywordClause = cleaned
    .slice(0, 3)
    .map((k) => `"${k}"`)
    .join(" OR ");
  const broadQuery = wrap(`(${keywordClause})${cityClause}`);
  queries.push(broadQuery);

  const collected = new Map<string, RawSignalInput>();
  let anySuccess = false;
  let lastError = "";
  let rateLimited = false;

  // (query, page) jobs, fetched with limited parallelism. Stop on HTTP 429/202
  // so a rate-limited engine is not hammered.
  const jobs: Array<{ q: string; page: number }> = [];
  for (let page = 0; page < cfg.pages; page++) {
    for (const q of queries) jobs.push({ q, page });
  }

  await mapLimit(jobs, cfg.concurrency, async ({ q, page }) => {
    if (rateLimited) return;
    // small jitter to look less like a burst
    await sleep(100 + Math.floor(Math.random() * 250));
    try {
      const offset = page * 30;
      const ddgUrl =
        `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=pk-en` +
        (offset ? `&s=${offset}&dc=${offset + 1}` : "");
      const res = await fetch(ddgUrl, { headers: { "User-Agent": UA } });
      if (res.status === 429 || res.status === 202) {
        rateLimited = true;
        lastError = `DuckDuckGo rate limit (HTTP ${res.status})`;
        return;
      }
      if (res.ok) {
        anySuccess = true;
        const html = await res.text();
        for (const sig of parseDuckDuckGoHtml(html)) {
          if (!collected.has(sig.url)) {
            collected.set(sig.url, { ...sig, source, authorHandle: defaultAuthor });
          }
        }
      } else {
        lastError = `DuckDuckGo HTTP ${res.status}`;
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : "DuckDuckGo fetch failed";
    }
  });

  // Bing News RSS supplements thin results (deeper modes always add it).
  if (collected.size < 3 || params.depth === "deep" || params.depth === "max") {
    try {
      const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
        broadQuery
      )}&format=rss`;
      const res = await fetch(rssUrl, { headers: { "User-Agent": UA } });
      if (res.ok) {
        anySuccess = true;
        const xml = await res.text();
        for (const sig of parseRssItems(xml, source, defaultAuthor)) {
          if (!collected.has(sig.url)) collected.set(sig.url, sig);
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

  return { status: "success", signals: Array.from(collected.values()) };
}
