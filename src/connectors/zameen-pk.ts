import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const zameenPkConnector: SourceConnector = {
  name: "zameen_pk",
  label: "Zameen.com Wanted / Forum Posts (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "zameen_pk",
      siteClause: "site:zameen.com",
      defaultAuthor: "zameen-pk",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
