import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const darazPkConnector: SourceConnector = {
  name: "daraz_pk",
  label: "Daraz Q&A and Reviews (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "daraz_pk",
      siteClause: "site:daraz.pk",
      defaultAuthor: "daraz-pk",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
