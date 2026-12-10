import { parseBingWebHtml, parseDuckDuckGoHtml } from "./public-web";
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

export async function runFreeSiteSearch(params: {
  source: SourceName;
  siteClause: string;
  defaultAuthor: string;
  keywords: string[];
  cities: string[];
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
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) {
    return { status: "skipped", signals: [], reason: "No keywords provided" };
  }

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
        ? ` ${cities.slice(0, 2).join(" OR ")}`
        : " Pakistan";

  const strictQuery = `(${siteClause}) (${keywordClause}) ${intentClause}${cityClause}`;
  const broadQuery = `(${siteClause}) (${keywordClause})${cityClause}`;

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

  // Free scraping only when paid search did not already give enough results.
  for (const q of collected.size >= 3 ? [] : [strictQuery, broadQuery]) {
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

  // 2. Free Bing Web Search fallback/supplement if DDG was blocked or returned few results
  if (collected.size < 3) {
    try {
      const bingUrl = `https://www.bing.com/search?q=${encodeURIComponent(
        strictQuery
      )}`;
      const res = await fetch(bingUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        },
      });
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

  // 3. Free Bing News RSS fallback/supplement if still few results
  if (useNewsFallback && collected.size < 3) {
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
