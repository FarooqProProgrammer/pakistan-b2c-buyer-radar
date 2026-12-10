/** Client for the self-hosted Firecrawl in vendor/firecrawl (v2 crawl API). */

const POLL_MS = 2_000;

export interface FirecrawlPage {
  url: string;
  title: string;
  body: string;
}

interface CrawlResponse {
  success?: boolean;
  id?: string;
  status?: "scraping" | "completed" | "failed" | "cancelled";
  data?: Array<{
    markdown?: string;
    metadata?: { title?: string; sourceURL?: string; url?: string };
  }>;
  next?: string;
  error?: string;
}

async function request(url: string, init: RequestInit): Promise<CrawlResponse> {
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(30_000),
  });
  const json = (await res.json()) as CrawlResponse;
  if (!res.ok || !json.success) {
    throw new Error(json.error || `Firecrawl HTTP ${res.status}`);
  }
  return json;
}

export async function crawlWithFirecrawl(
  apiUrl: string,
  target: string
): Promise<{ pages: FirecrawlPage[]; error?: string }> {
  const base = apiUrl.trim().replace(/\/+$/, "");
  const limit = Number(process.env.FIRECRAWL_CRAWL_LIMIT) || 10;
  const timeoutMs = Number(process.env.FIRECRAWL_TIMEOUT_MS) || 120_000;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  const apiKey = process.env.FIRECRAWL_API_KEY?.trim();
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const { id } = await request(`${base}/v2/crawl`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      url: target,
      limit,
      scrapeOptions: { formats: ["markdown"] },
    }),
  });
  const jobUrl = `${base}/v2/crawl/${id}`;

  const deadline = Date.now() + timeoutMs;
  let result = await request(jobUrl, { headers });
  while (result.status === "scraping" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    result = await request(jobUrl, { headers });
  }

  let error: string | undefined;
  if (result.status === "scraping") {
    error = `Firecrawl crawl timed out after ${timeoutMs}ms`;
    await fetch(jobUrl, { method: "DELETE", headers }).catch(() => {});
  } else if (result.status !== "completed") {
    error = `Firecrawl crawl ${result.status}`;
  }

  const documents = [...(result.data ?? [])];
  let next = result.status === "completed" ? result.next : undefined;
  while (next && documents.length < limit) {
    // `next` carries the host Firecrawl sees itself as; keep the configured one.
    const { search } = new URL(next);
    const more = await request(`${jobUrl}${search}`, { headers });
    documents.push(...(more.data ?? []));
    next = more.next;
  }

  const pages = documents.map((doc) => {
    const url = doc.metadata?.sourceURL || doc.metadata?.url || target;
    return {
      url,
      title: doc.metadata?.title || url,
      body: (doc.markdown || "").slice(0, 2500),
    };
  });

  return { pages, error };
}
