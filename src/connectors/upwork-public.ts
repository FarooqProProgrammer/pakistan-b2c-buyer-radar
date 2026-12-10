import { runFreeSiteSearch } from "./free-web-search";
import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

/**
 * Upwork has no free public jobs API (the official one needs approval) and its
 * ToS forbids scraping, so this connector only reads job-post pages that
 * public search engines have already indexed (upwork.com/jobs/~...).
 * Each job post is a client who wants to hire, so it is tagged "Hiring:".
 * Clients are global, so no location filter is applied.
 */
export function mapUpworkSignal(sig: RawSignalInput): RawSignalInput | null {
  let path: string;
  try {
    path = new URL(sig.url).pathname;
  } catch {
    return null;
  }
  // Keep individual job posts only; skip /freelance-jobs/ category pages,
  // freelancer profiles (/freelancers/, /o/) and agency pages.
  if (!/^\/(?:jobs|nx\/jobs)\//i.test(path)) return null;

  const title = sig.title
    .replace(/\s*[-|–]\s*Upwork\s*$/i, "")
    .trim();
  return {
    ...sig,
    source: "upwork_public",
    authorHandle: "upwork-client",
    title: `Hiring: ${title}`.slice(0, 160),
    body: sig.body ? `Hiring: ${sig.body}` : `Hiring: ${title}`,
  };
}

export const upworkPublicConnector: SourceConnector = {
  name: "upwork_public",
  label: "Upwork Public Job Posts (Free, search-indexed)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities }): Promise<ConnectorFetchResult> {
    const res = await runFreeSiteSearch({
      source: "upwork_public",
      siteClause: "site:upwork.com",
      defaultAuthor: "upwork-client",
      keywords,
      cities,
      intentClause: '(hiring OR "looking for" OR needed OR "need a" OR "need an")',
      locationClause: "",
      useNewsFallback: false,
    });
    if (res.status !== "success") return res;

    const signals = res.signals
      .map(mapUpworkSignal)
      .filter((s): s is RawSignalInput => s !== null);
    return { status: "success", signals };
  },
};
