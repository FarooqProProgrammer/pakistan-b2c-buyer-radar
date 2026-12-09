import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const olxPkConnector: SourceConnector = {
  name: "olx_pk",
  label: "OLX Pakistan Wanted Posts (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "olx_pk",
      siteClause: "site:olx.com.pk",
      defaultAuthor: "olx-pk",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
