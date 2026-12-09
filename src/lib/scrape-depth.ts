export type ScrapeDepth = "standard" | "deep" | "max";

export interface DepthConfig {
  /** Search queries per source (web connectors). */
  queries: number;
  /** Result pages fetched per query. */
  pages: number;
  /** Keywords used when expanding queries. */
  keywords: number;
  /** Cities used when expanding queries. */
  cities: number;
  /** Reddit pages (via the `after` cursor) per query and subreddit. */
  redditPages: number;
  /** Reddit queries per subreddit. */
  redditQueries: number;
  /** Also search all of Reddit for Pakistan terms, not just PK subreddits. */
  redditSitewide: boolean;
  /** Parallel requests; kept low so sources do not rate-limit us. */
  concurrency: number;
}

export const DEPTHS: Record<ScrapeDepth, DepthConfig> = {
  standard: {
    queries: 5, pages: 1, keywords: 3, cities: 2,
    redditPages: 1, redditQueries: 2, redditSitewide: false, concurrency: 2,
  },
  deep: {
    queries: 12, pages: 2, keywords: 6, cities: 3,
    redditPages: 2, redditQueries: 4, redditSitewide: true, concurrency: 3,
  },
  max: {
    queries: 30, pages: 3, keywords: 12, cities: 5,
    redditPages: 3, redditQueries: 8, redditSitewide: true, concurrency: 4,
  },
};

export function parseDepth(v: unknown): ScrapeDepth {
  return v === "deep" || v === "max" ? v : "standard";
}

export function depthConfig(v: unknown): DepthConfig {
  return DEPTHS[parseDepth(v)];
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Runs fn over items with at most `limit` in flight; preserves result order. */
export async function mapLimit<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker)
  );
  return out;
}
