import { runFreeSiteSearch } from "./free-web-search";
import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

/**
 * LinkedIn forbids scraping and has no free search API, so this connector only
 * reads public posts that search engines have already indexed
 * (linkedin.com/posts/..., /feed/update/...). It never logs in or crawls
 * LinkedIn directly. /jobs/view is skipped on purpose: those are employee job
 * ads, not clients who want to outsource software work.
 */
export function mapLinkedInSignal(sig: RawSignalInput): RawSignalInput | null {
  let path: string;
  try {
    path = new URL(sig.url).pathname;
  } catch {
    return null;
  }
  if (!/^\/(?:posts|feed\/update|pulse)\//i.test(path)) return null;

  // linkedin.com/posts/<username>_<slug>-activity-<id>-xxxx
  const author = path.match(/^\/posts\/([^_/]+)_/i)?.[1];
  const title = sig.title.replace(/\s*\|\s*LinkedIn\s*$/i, "").trim();
  return {
    ...sig,
    source: "linkedin_public",
    authorHandle: author ? `linkedin:${author}` : "linkedin-public",
    title,
  };
}

export const linkedinPublicConnector: SourceConnector = {
  name: "linkedin_public",
  label: "LinkedIn Public Posts (Free, search-indexed)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities }): Promise<ConnectorFetchResult> {
    const res = await runFreeSiteSearch({
      source: "linkedin_public",
      siteClause: "site:linkedin.com",
      defaultAuthor: "linkedin-public",
      keywords,
      cities,
      intentClause:
        '(hiring OR "looking for" OR "need a" OR "need an" OR "can anyone recommend" OR "any recommendations")',
      useNewsFallback: false,
    });
    if (res.status !== "success") return res;

    const signals = res.signals
      .map(mapLinkedInSignal)
      .filter((s): s is RawSignalInput => s !== null);
    return { status: "success", signals };
  },
};
