import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

import { depthConfig, mapLimit, sleep } from "@/lib/scrape-depth";

export const PAKISTAN_SUBREDDITS = [
  "pakistan",
  "PakistaniTech",
  "PakGamers",
  "Lahore",
  "Karachi",
  "islamabad",
  "PakistaniSkincare",
] as const;

/** Extra subreddits scanned in deep / max mode. Missing ones just 404 harmlessly. */
export const EXTRA_SUBREDDITS = [
  "PakistanFashion",
  "PakistaniFood",
  "pakistanicars",
  "PakistaniMakeup",
  "Faisalabad",
  "Peshawar",
  "rawalpindi",
  "Multan",
  "PakLounge",
  "AskPakistan",
] as const;

const BUYER_INTENT_MODIFIERS = [
  "looking for",
  "need",
  "recommend",
  "where to buy",
  "anyone selling",
  "kahan se",
  "chahiye",
];

export function buildRedditSearchQueries(keywords: string[]): string[] {
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  if (cleaned.length === 0) return [];

  const keywordClause = cleaned.map((k) => `"${k}"`).join(" OR ");
  const intentClause = BUYER_INTENT_MODIFIERS.map((m) => `"${m}"`).join(" OR ");

  const queries = [`(${keywordClause}) (${intentClause})`, `(${keywordClause})`];
  // Per-modifier queries catch posts the combined query ranks poorly.
  for (const m of BUYER_INTENT_MODIFIERS) {
    queries.push(`(${keywordClause}) "${m}"`);
  }
  for (const k of cleaned) {
    queries.push(`"${k}" (price OR suggest OR review OR "worth it")`);
  }
  return queries;
}

interface RedditChildData {
  id?: string;
  name?: string;
  permalink?: string;
  author?: string;
  title?: string;
  selftext?: string;
  created_utc?: number;
}

interface RedditListingResponse {
  data?: {
    children?: Array<{
      data?: RedditChildData;
    }>;
  };
}

export function parseRedditListing(json: unknown): RawSignalInput[] {
  const listing = json as RedditListingResponse | null | undefined;
  const children = listing?.data?.children;
  if (!Array.isArray(children)) return [];

  const signals: RawSignalInput[] = [];
  for (const child of children) {
    const post = child?.data;
    if (!post?.id || !post?.permalink) continue;

    const externalId = post.name || `t3_${post.id}`;
    const url = post.permalink.startsWith("http")
      ? post.permalink
      : `https://www.reddit.com${post.permalink}`;
    const publishedAt =
      typeof post.created_utc === "number"
        ? new Date(post.created_utc * 1000).toISOString()
        : new Date().toISOString();

    signals.push({
      source: "reddit",
      externalId,
      url,
      authorHandle: post.author ? `u/${post.author}` : "u/unknown",
      title: post.title ?? "",
      body: post.selftext ?? "",
      publishedAt,
    });
  }

  return signals;
}

async function getRedditOAuthToken(): Promise<string | null> {
  const clientId = process.env.REDDIT_CLIENT_ID?.trim();
  const clientSecret = process.env.REDDIT_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const res = await fetch("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basic}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "User-Agent": "PakistanBuyerRadar/1.0 (OAuth2 intent monitor)",
      },
      body: "grant_type=client_credentials",
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { access_token?: string };
    return data.access_token ?? null;
  } catch {
    return null;
  }
}

export const redditConnector: SourceConnector = {
  name: "reddit",
  label: "Reddit (Pakistan Subreddits)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, depth }) {
    const cfg = depthConfig(depth);
    const queries = buildRedditSearchQueries(keywords).slice(0, cfg.redditQueries);
    if (queries.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const oauthToken = await getRedditOAuthToken();
    const baseHost = oauthToken
      ? "https://oauth.reddit.com"
      : "https://www.reddit.com";
    const headers: Record<string, string> = {
      "User-Agent": "PakistanBuyerRadar/1.0 (B2C intent monitor)",
    };
    if (oauthToken) {
      headers.Authorization = `Bearer ${oauthToken}`;
    }

    const seen = new Set<string>();
    const allSignals: RawSignalInput[] = [];
    let requests = 0;
    let errors = 0;
    let rateLimited = false;

    const fetchListing = async (path: string, query: string) => {
      let after: string | null = null;
      for (let page = 0; page < cfg.redditPages; page++) {
        if (rateLimited) return;
        const url: string =
          `${baseHost}${path}?q=${encodeURIComponent(query)}` +
          `&sort=new&limit=100${path.startsWith("/r/") ? "&restrict_sr=1" : ""}` +
          (after ? `&after=${after}` : "");
        requests++;
        try {
          await sleep(80 + Math.floor(Math.random() * 200));
          const res: Response = await fetch(url, { headers });
          if (res.status === 429) {
            rateLimited = true;
            errors++;
            return;
          }
          if (!res.ok) {
            errors++;
            return;
          }
          const json: unknown = await res.json();
          for (const sig of parseRedditListing(json)) {
            if (!seen.has(sig.externalId)) {
              seen.add(sig.externalId);
              allSignals.push(sig);
            }
          }
          const next: string | null | undefined = (json as { data?: { after?: string | null } })?.data?.after;
          if (!next) return;
          after = next;
        } catch {
          errors++;
          return;
        }
      }
    };

    const subs: string[] = [
      ...PAKISTAN_SUBREDDITS,
      ...(depth === "deep" || depth === "max" ? EXTRA_SUBREDDITS : []),
    ];

    const jobs: Array<{ path: string; query: string }> = [];
    for (const query of queries) {
      for (const sub of subs) jobs.push({ path: `/r/${sub}/search.json`, query });
    }
    // Pakistani buyers also post in general subreddits; search all of Reddit
    // with Pakistan / city context.
    if (cfg.redditSitewide) {
      const geo = ["Pakistan", ...cities.slice(0, cfg.cities)]
        .map((g) => `"${g}"`)
        .join(" OR ");
      for (const query of queries) {
        jobs.push({ path: "/search.json", query: `(${query}) (${geo})` });
      }
    }

    await mapLimit(jobs, cfg.concurrency, (j) => fetchListing(j.path, j.query));

    if (allSignals.length === 0 && requests > 0 && errors >= requests) {
      return {
        status: "error",
        signals: [],
        reason: rateLimited
          ? "Reddit rate limit (HTTP 429)"
          : "All Reddit requests failed",
      } satisfies ConnectorFetchResult;
    }

    return { status: "success", signals: allSignals };
  },
};
