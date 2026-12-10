/**
 * Search-API providers that have a free tier. Used by runFreeSiteSearch to get
 * reliable Google-quality results for site: queries (LinkedIn, Upwork, ...)
 * where scraping DuckDuckGo/Bing is flaky.
 *
 * Providers are tried in order until one answers. Each has an in-memory daily
 * call cap so a polling loop cannot burn a free tier (or run up a bill).
 *
 * Env:
 *   SERPER_API_KEY            serper.dev        (free: 2,500 queries)
 *   BRAVE_SEARCH_API_KEY      Brave Search API  (free plan)
 *   TAVILY_API_KEY            tavily.com        (free: 1,000 credits/month)
 *   GOOGLE_CSE_API_KEY + GOOGLE_CSE_ID  Google Programmable Search (free: 100/day)
 *   SERPAPI_API_KEY           serpapi.com       (free: 100/month)
 *   PAID_SEARCH_PROVIDERS     order, default "serper,brave,tavily,google_cse,serpapi"
 *   PAID_SEARCH_SOURCES       sources allowed to use paid search, comma list,
 *                             "*" for all, "" for none. Default
 *                             "linkedin_public,upwork_public"
 *   PAID_SEARCH_DAILY_LIMIT   max calls per provider per UTC day, default 50
 */

export type PaidProviderName =
  | "serper"
  | "brave"
  | "tavily"
  | "google_cse"
  | "serpapi";

export interface PaidSearchHit {
  title: string;
  url: string;
  snippet: string;
  publishedAt: string;
}

interface PaidProvider {
  name: PaidProviderName;
  isConfigured(): boolean;
  search(query: string, domains: string[]): Promise<PaidSearchHit[]>;
}

const TIMEOUT_MS = 12_000;

function env(name: string): string {
  return process.env[name]?.trim() ?? "";
}

function toIso(raw: unknown): string {
  if (typeof raw === "string" && raw) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString(); // relative dates ("2 days ago") fall back to now
}

function hit(
  title: unknown,
  url: unknown,
  snippet: unknown,
  date: unknown
): PaidSearchHit | null {
  if (typeof url !== "string" || !url.startsWith("http")) return null;
  return {
    title: typeof title === "string" ? title : "",
    url,
    snippet: typeof snippet === "string" ? snippet : "",
    publishedAt: toIso(date),
  };
}

function compact(items: Array<PaidSearchHit | null>): PaidSearchHit[] {
  return items.filter((h): h is PaidSearchHit => h !== null);
}

async function getJson(url: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

const PROVIDERS: Record<PaidProviderName, PaidProvider> = {
  serper: {
    name: "serper",
    isConfigured: () => Boolean(env("SERPER_API_KEY")),
    async search(query) {
      const data = (await getJson("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "X-API-KEY": env("SERPER_API_KEY"),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ q: query, gl: "pk", num: 20 }),
      })) as {
        organic?: Array<{
          title?: string;
          link?: string;
          snippet?: string;
          date?: string;
        }>;
      };
      return compact(
        (data.organic ?? []).map((r) => hit(r.title, r.link, r.snippet, r.date))
      );
    },
  },

  brave: {
    name: "brave",
    isConfigured: () => Boolean(env("BRAVE_SEARCH_API_KEY")),
    async search(query) {
      const data = (await getJson(
        `https://api.search.brave.com/res/v1/web/search?q=${encodeURIComponent(
          query
        )}&count=20&country=pk`,
        {
          headers: {
            Accept: "application/json",
            "X-Subscription-Token": env("BRAVE_SEARCH_API_KEY"),
          },
        }
      )) as {
        web?: {
          results?: Array<{
            title?: string;
            url?: string;
            description?: string;
            page_age?: string;
          }>;
        };
      };
      return compact(
        (data.web?.results ?? []).map((r) =>
          hit(r.title, r.url, r.description, r.page_age)
        )
      );
    },
  },

  tavily: {
    name: "tavily",
    isConfigured: () => Boolean(env("TAVILY_API_KEY")),
    async search(query, domains) {
      // Tavily filters by domain via include_domains, not site: operators.
      const plain = query
        .replace(/\(?\s*site:[^\s)]+(?:\s+OR\s+site:[^\s)]+)*\s*\)?/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      const data = (await getJson("https://api.tavily.com/search", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env("TAVILY_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          query: plain,
          max_results: 20,
          search_depth: "basic",
          ...(domains.length > 0 ? { include_domains: domains } : {}),
        }),
      })) as {
        results?: Array<{
          title?: string;
          url?: string;
          content?: string;
          published_date?: string;
        }>;
      };
      return compact(
        (data.results ?? []).map((r) =>
          hit(r.title, r.url, r.content, r.published_date)
        )
      );
    },
  },

  google_cse: {
    name: "google_cse",
    isConfigured: () =>
      Boolean(env("GOOGLE_CSE_API_KEY") && env("GOOGLE_CSE_ID")),
    async search(query) {
      const data = (await getJson(
        `https://www.googleapis.com/customsearch/v1?key=${encodeURIComponent(
          env("GOOGLE_CSE_API_KEY")
        )}&cx=${encodeURIComponent(env("GOOGLE_CSE_ID"))}&q=${encodeURIComponent(
          query
        )}&gl=pk&num=10`
      )) as {
        items?: Array<{ title?: string; link?: string; snippet?: string }>;
      };
      return compact(
        (data.items ?? []).map((r) => hit(r.title, r.link, r.snippet, null))
      );
    },
  },

  serpapi: {
    name: "serpapi",
    isConfigured: () => Boolean(env("SERPAPI_API_KEY")),
    async search(query) {
      const data = (await getJson(
        `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(
          query
        )}&gl=pk&hl=en&num=20&api_key=${encodeURIComponent(
          env("SERPAPI_API_KEY")
        )}`
      )) as {
        organic_results?: Array<{
          title?: string;
          link?: string;
          snippet?: string;
          date?: string;
        }>;
      };
      return compact(
        (data.organic_results ?? []).map((r) =>
          hit(r.title, r.link, r.snippet, r.date)
        )
      );
    },
  },
};

const DEFAULT_ORDER: PaidProviderName[] = [
  "serper",
  "brave",
  "tavily",
  "google_cse",
  "serpapi",
];

function providerOrder(): PaidProvider[] {
  const raw = env("PAID_SEARCH_PROVIDERS");
  const names = raw
    ? raw
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s): s is PaidProviderName => s in PROVIDERS)
    : DEFAULT_ORDER;
  return names.map((n) => PROVIDERS[n]).filter((p) => p.isConfigured());
}

export function configuredPaidProviders(): PaidProviderName[] {
  return providerOrder().map((p) => p.name);
}

export function paidSearchEnabledFor(source: string): boolean {
  const raw = process.env.PAID_SEARCH_SOURCES;
  const list = (raw === undefined ? "linkedin_public,upwork_public" : raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return list.includes("*") || list.includes(source);
}

// --- daily cap (in-memory; resets on restart, so it is a safety net, not a ledger) ---
interface UsageEntry {
  day: string;
  count: number;
  lastUsedAt: string | null;
  lastError: string | null;
}

// Kept on globalThis so every Next.js route bundle in the process shares one
// counter (the polling route and the Settings route are compiled separately).
const globalState = globalThis as typeof globalThis & {
  __paidSearchUsage?: Map<PaidProviderName, UsageEntry>;
};
const usage = (globalState.__paidSearchUsage ??= new Map());

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function dailyLimit(): number {
  const n = Number(env("PAID_SEARCH_DAILY_LIMIT"));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 50;
}

function entryFor(name: PaidProviderName): UsageEntry {
  const cur = usage.get(name);
  if (cur && cur.day === today()) return cur;
  const fresh: UsageEntry = {
    day: today(),
    count: 0,
    lastUsedAt: cur?.lastUsedAt ?? null,
    lastError: cur?.lastError ?? null,
  };
  usage.set(name, fresh);
  return fresh;
}

function takeQuota(name: PaidProviderName): boolean {
  const entry = entryFor(name);
  if (entry.count >= dailyLimit()) return false;
  entry.count++;
  return true;
}

export function resetPaidSearchUsage(): void {
  usage.clear();
}

const PROVIDER_LABELS: Record<PaidProviderName, string> = {
  serper: "Serper.dev",
  brave: "Brave Search",
  tavily: "Tavily",
  google_cse: "Google Programmable Search",
  serpapi: "SerpAPI",
};

export interface PaidProviderStatus {
  name: PaidProviderName;
  label: string;
  configured: boolean;
  /** 1-based position in the active fallback order, or null if not used. */
  order: number | null;
  usedToday: number;
  dailyLimit: number;
  lastUsedAt: string | null;
  lastError: string | null;
}

export interface PaidSearchStatus {
  providers: PaidProviderStatus[];
  /** Source names allowed to use paid search, or ["*"] for all. */
  enabledSources: string[];
  dailyLimit: number;
}

/** Safe to expose to the UI: never includes key values. */
export function getPaidSearchStatus(): PaidSearchStatus {
  const active = configuredPaidProviders();
  const sourcesRaw = process.env.PAID_SEARCH_SOURCES;
  return {
    providers: (Object.keys(PROVIDERS) as PaidProviderName[]).map((name) => {
      const e = usage.get(name);
      const idx = active.indexOf(name);
      return {
        name,
        label: PROVIDER_LABELS[name],
        configured: PROVIDERS[name].isConfigured(),
        order: idx >= 0 ? idx + 1 : null,
        usedToday: e && e.day === today() ? e.count : 0,
        dailyLimit: dailyLimit(),
        lastUsedAt: e?.lastUsedAt ?? null,
        lastError: e?.lastError ?? null,
      };
    }),
    enabledSources: (sourcesRaw === undefined
      ? "linkedin_public,upwork_public"
      : sourcesRaw
    )
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    dailyLimit: dailyLimit(),
  };
}

export interface PaidSearchResult {
  hits: PaidSearchHit[];
  provider: PaidProviderName | null;
  error?: string;
}

/** Tries each configured provider in order; first one that answers wins. */
export async function runPaidSearch(
  query: string,
  domains: string[] = []
): Promise<PaidSearchResult> {
  const providers = providerOrder();
  if (providers.length === 0) {
    return { hits: [], provider: null, error: "No paid search provider configured" };
  }

  let lastError = "";
  for (const p of providers) {
    if (!takeQuota(p.name)) {
      lastError = `${p.name} daily limit (${dailyLimit()}) reached`;
      continue;
    }
    try {
      const hits = await p.search(query, domains);
      const e = entryFor(p.name);
      e.lastUsedAt = new Date().toISOString();
      e.lastError = null;
      return { hits, provider: p.name };
    } catch (err) {
      const msg = err instanceof Error ? err.message : "failed";
      entryFor(p.name).lastError = msg;
      lastError = `${p.name}: ${msg}`;
    }
  }
  return { hits: [], provider: null, error: lastError };
}
