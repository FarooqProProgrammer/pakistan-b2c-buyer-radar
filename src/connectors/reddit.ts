import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

export const PAKISTAN_SUBREDDITS = [
  "pakistan",
  "PakistaniTech",
  "PakGamers",
  "Lahore",
  "Karachi",
  "islamabad",
  "PakistaniSkincare",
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

  return [`(${keywordClause}) (${intentClause})`, `(${keywordClause})`];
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
  async fetchSignals({ keywords }) {
    const queries = buildRedditSearchQueries(keywords);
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
    let errors = 0;

    // Try intent-scoped query first, then broader keyword query if < 5 signals found
    const queriesToRun = queries.slice(0, 2);
    for (let qi = 0; qi < queriesToRun.length; qi++) {
      if (qi > 0 && allSignals.length >= 5) break;
      const query = queriesToRun[qi];

      for (const sub of PAKISTAN_SUBREDDITS) {
        try {
          const url = `${baseHost}/r/${sub}/search.json?q=${encodeURIComponent(
            query
          )}&restrict_sr=1&sort=new&limit=25`;

          const res = await fetch(url, { headers });

          if (!res.ok) {
            errors++;
            continue;
          }

          const json = await res.json();
          const parsed = parseRedditListing(json);
          for (const sig of parsed) {
            if (!seen.has(sig.externalId)) {
              seen.add(sig.externalId);
              allSignals.push(sig);
            }
          }
        } catch {
          errors++;
        }
      }
    }

    if (allSignals.length === 0 && errors === PAKISTAN_SUBREDDITS.length) {
      return {
        status: "error",
        signals: [],
        reason: "All Reddit subreddit requests failed",
      } satisfies ConnectorFetchResult;
    }

    return { status: "success", signals: allSignals };
  },
};
