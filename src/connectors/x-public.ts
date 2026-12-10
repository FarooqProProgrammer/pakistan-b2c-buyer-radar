import { runFreeSiteSearch } from "./free-web-search";
import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface XTweet {
  id?: string;
  text?: string;
  author_id?: string;
  created_at?: string;
}

interface XUser {
  id?: string;
  username?: string;
}

interface XRecentSearchResponse {
  data?: XTweet[];
  includes?: {
    users?: XUser[];
  };
}

export function parseXApiSearch(json: unknown): RawSignalInput[] {
  const payload = json as XRecentSearchResponse | null | undefined;
  const users = new Map<string, string>();
  for (const u of payload?.includes?.users ?? []) {
    if (u.id && u.username) {
      users.set(u.id, u.username);
    }
  }

  const signals: RawSignalInput[] = [];
  for (const t of payload?.data ?? []) {
    if (!t.id || !t.text) continue;
    const username = t.author_id ? users.get(t.author_id) : undefined;
    const authorHandle = username ? `@${username}` : "x-user";
    const url = username
      ? `https://x.com/${username}/status/${t.id}`
      : `https://x.com/i/web/status/${t.id}`;

    signals.push({
      source: "x_public",
      externalId: `x_${t.id}`,
      url,
      authorHandle,
      title: t.text.split("\n")[0].slice(0, 120),
      body: t.text,
      publishedAt: t.created_at ?? new Date().toISOString(),
    });
  }

  return signals;
}

export const xPublicConnector: SourceConnector = {
  name: "x_public",
  label: "X / Twitter Public PK Posts (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({
    keywords,
    cities,
    competitors,
    depth,
  }): Promise<ConnectorFetchResult> {
    const bearer = process.env.X_BEARER_TOKEN?.trim();
    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);

    if (bearer && cleaned.length > 0) {
      const kwClause = cleaned
        .slice(0, 3)
        .map((k) => `"${k}"`)
        .join(" OR ");
      const cityClause =
        cities.length > 0
          ? ` (${cities.slice(0, 3).join(" OR ")})`
          : " (Pakistan OR Lahore OR Karachi OR Islamabad)";
      const query = `(${kwClause})${cityClause} -is:retweet`;

      try {
        const url = `https://api.x.com/2/tweets/search/recent?query=${encodeURIComponent(
          query
        )}&max_results=20&tweet.fields=created_at,author_id&expansions=author_id&user.fields=username`;
        const res = await fetch(url, {
          headers: {
            Authorization: `Bearer ${bearer}`,
          },
        });
        if (!res.ok) {
          return {
            status: "error",
            signals: [],
            reason: `X API HTTP ${res.status}`,
          };
        }
        const json = await res.json();
        return { status: "success", signals: parseXApiSearch(json) };
      } catch (err) {
        return {
          status: "error",
          signals: [],
          reason: err instanceof Error ? err.message : "X API fetch failed",
        };
      }
    }

    return runFreeSiteSearch({
      source: "x_public",
      siteClause: "site:x.com OR site:twitter.com",
      defaultAuthor: "x-public",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
