import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface SerpOrganicResult {
  position?: number;
  title?: string;
  link?: string;
  snippet?: string;
  date?: string;
}

interface SerpApiResponse {
  organic_results?: SerpOrganicResult[];
}

export const serpapiConnector: SourceConnector = {
  name: "serpapi",
  label: "SerpAPI (Google Indexed PK Posts)",
  isConfigured() {
    return Boolean(process.env.SERPAPI_API_KEY?.trim());
  },
  async fetchSignals({ keywords, cities }): Promise<ConnectorFetchResult> {
    const apiKey = process.env.SERPAPI_API_KEY?.trim();
    if (!apiKey) {
      return {
        status: "skipped",
        signals: [],
        reason: "SERPAPI_API_KEY is not configured",
      };
    }

    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const keywordClause = cleaned.map((k) => `"${k}"`).join(" OR ");
    const cityClause =
      cities.length > 0
        ? ` (${cities.map((c) => `"${c}"`).join(" OR ")})`
        : " Pakistan";

    const q = `(site:facebook.com/groups OR site:x.com) (${keywordClause}) ("looking for" OR "anyone selling" OR "chahiye" OR "kahan se milega")${cityClause}`;

    try {
      const url = `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(
        q
      )}&gl=pk&hl=en&num=20&api_key=${encodeURIComponent(apiKey)}`;

      const res = await fetch(url);
      if (!res.ok) {
        return {
          status: "error",
          signals: [],
          reason: `SerpAPI HTTP ${res.status}`,
        };
      }

      const data = (await res.json()) as SerpApiResponse;
      const results = data.organic_results ?? [];
      const signals: RawSignalInput[] = [];

      for (const item of results) {
        if (!item.link || !item.link.startsWith("http")) continue;
        const parsedDate = item.date ? new Date(item.date) : null;
        const publishedAt =
          parsedDate && !Number.isNaN(parsedDate.getTime())
            ? parsedDate.toISOString()
            : new Date().toISOString();
        signals.push({
          source: "serpapi",
          externalId: item.link,
          url: item.link,
          authorHandle: item.link.includes("x.com") ? "x-post" : "fb-group-post",
          title: item.title ?? "",
          body: item.snippet ?? "",
          publishedAt,
        });
      }

      return { status: "success", signals };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "SerpAPI fetch failed",
      };
    }
  },
};
