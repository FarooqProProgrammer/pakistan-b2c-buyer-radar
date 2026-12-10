import { parseBingWebHtml, parseDuckDuckGoHtml } from "./public-web";
import { expandSearchTerms } from "@/lib/query-expansion";
import { depthConfig, mapLimit, sleep } from "@/lib/scrape-depth";
import {
  configuredPaidProviders,
  paidSearchEnabledFor,
  runPaidSearch,
} from "./paid-search";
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

const DDG_UA =
  "Mozilla/5.0 (compatible; PakistanBuyerRadar/1.0; +https://github.com/open-source)";
const BING_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

export async function runFreeSiteSearch(params: {
  source: SourceName;
  /** e.g. "site:olx.com.pk". Empty searches the open web. */
  siteClause: string;
  defaultAuthor: string;
  keywords: string[];
  cities: string[];
  competitors?: string[];
  maxQueries?: number;
  /** How hard to scrape: standard, deep or max. */
  depth?: "standard" | "deep" | "max";
  /** Overrides the default buyer phrasing, e.g. "(hiring OR \"looking for\")". */
  intentClause?: string;
  /**
   * Overrides the location part of the query. Pass "" for no location filter
   * (e.g. Upwork clients are global). Default: cities, else "Pakistan".
   */
  locationClause?: string;
  /** Bing News RSS returns publisher links, not site results. Default true. */
  useNewsFallback?: boolean;
}): Promise<ConnectorFetchResult> {
  const {
    source,
    siteClause,
    defaultAuthor,
    keywords,
    cities,
    intentClause = "(looking OR need OR buy OR chahiye OR price)",
    locationClause,
    useNewsFallback = true,
  } = params;
  const competitors = params.competitors ?? [];
  const cfg = depthConfig(params.depth);
  const deeper = params.depth === "deep" || params.depth === "max";
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { status: "skipped", signals: [], reason: "No keywords provided" };
  }

  const wrap = (t: string) => (siteClause ? `(${siteClause}) ${t}` : t);
  const keywordClause = cleaned
    .slice(0, 3)
    .map((k) => `"${k}"`)
    .join(" OR ");
  const cityClause =
    locationClause !== undefined
      ? locationClause
        ? ` ${locationClause}`
        : ""
      : cities.length > 0
        ? ` ${cities.slice(0, cfg.cities).join(" OR ")}`
        : " Pakistan";

  const strictQuery = wrap(`(${keywordClause}) ${intentClause}${cityClause}`);
  const broadQuery = wrap(`(${keywordClause})${cityClause}`);

  // Default buyer phrasing: expand to many intent / city / budget / competitor
  // variants. Connectors with a custom intent or location (LinkedIn, Upwork)
  // keep their own phrasing.
  const customPhrasing =
    params.intentClause !== undefined || locationClause !== undefined;
  const queries: string[] = customPhrasing
    ? [strictQuery]
    : expandSearchTerms({
        keywords: cleaned,
        cities,
        competitors,
        maxQueries: params.maxQueries ?? cfg.queries,
        keywordLimit: cfg.keywords,
        cityLimit: cfg.cities,
      }).map(wrap);
  if (!queries.includes(strictQuery)) queries.unshift(strictQuery);
  queries.push(broadQuery);

  const allowedDomains = Array.from(
    new Set(
      [...siteClause.matchAll(/site:([^\s)]+)/gi)].map((m) =>
        m[1].toLowerCase()
      )
    )
  );
  const matchesSiteClause = (url: string): boolean => {
    if (allowedDomains.length === 0) return true;
    try {
      const host = new URL(url).hostname.toLowerCase();
      return allowedDomains.some((d) => host === d || host.endsWith(`.${d}`));
    } catch {
      return false;
    }
  };

  const collected = new Map<string, RawSignalInput>();
  let anySuccess = false;
  let lastError = "";
  let rateLimited = false;

  // 0. Free-tier search APIs (Serper, Brave, ...) when keys are set and this
  // source is allowed to use them. One query only, to protect the quota.
  if (paidSearchEnabledFor(source) && configuredPaidProviders().length > 0) {
    const paid = await runPaidSearch(strictQuery, allowedDomains);
    if (paid.provider) {
      anySuccess = true;
      for (const h of paid.hits) {
        if (!matchesSiteClause(h.url)) continue;
        collected.set(h.url, {
          source,
          externalId: h.url,
          url: h.url,
          authorHandle: defaultAuthor,
          title: h.title,
          body: h.snippet,
          publishedAt: h.publishedAt,
        });
      }
    } else if (paid.error) {
      lastError = paid.error;
    }
  }

  // 1. Free DuckDuckGo HTML search: (query, page) jobs with limited
  // parallelism. Skipped when paid search already gave enough results (unless
  // a deeper mode was asked for). Stops on HTTP 429/202 so a rate-limited
  // engine is not hammered.
  if (collected.size < 3 || deeper) {
    const jobs: Array<{ q: string; page: number }> = [];
    for (let page = 0; page < cfg.pages; page++) {
      for (const q of queries) jobs.push({ q, page });
    }
    await mapLimit(jobs, cfg.concurrency, async ({ q, page }) => {
      if (rateLimited) return;
      if (page > 0 || jobs.length > 2) {
        await sleep(100 + Math.floor(Math.random() * 250));
      }
      try {
        const offset = page * 30;
        const ddgUrl =
          `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}&kl=pk-en` +
          (offset ? `&s=${offset}&dc=${offset + 1}` : "");
        const res = await fetch(ddgUrl, { headers: { "User-Agent": DDG_UA } });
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
              collected.set(sig.url, {
                ...sig,
                source,
                authorHandle: defaultAuthor,
              });
            }
          }
        } else {
          lastError = `DuckDuckGo HTTP ${res.status}`;
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : "DuckDuckGo fetch failed";
      }
    });
  }

  // 2. Free Bing Web Search fallback/supplement if DDG was blocked or returned few results
  if (collected.size < 3 || deeper) {
    try {
      const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(
        strictQuery
      )}`;
      const res = await fetch(bingUrl, { headers: { "User-Agent": BING_UA } });
      if (res.ok) {
        anySuccess = true;
        const html = await res.text();
        for (const sig of parseBingWebHtml(html)) {
          if (matchesSiteClause(sig.url) && !collected.has(sig.url)) {
            collected.set(sig.url, {
              ...sig,
              source,
              authorHandle: defaultAuthor,
            });
          }
        }
      }
    } catch {
      // ignore fallback error if primary ran
    }
  }

  // 3. Free Bing News RSS fallback/supplement (deeper modes always add it)
  if (useNewsFallback && (collected.size < 3 || deeper)) {
    try {
      const rssUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(
        broadQuery
      )}&format=rss`;
      const res = await fetch(rssUrl, { headers: { "User-Agent": DDG_UA } });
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
