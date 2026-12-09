import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const forumsPkConnector: SourceConnector = {
  name: "forums_pk",
  label: "Quora & Urdu Forums (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "forums_pk",
      siteClause: "site:quora.com OR site:urduweb.org OR site:pakgamers.com OR site:propakistani.pk",
      defaultAuthor: "forums-pk",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
