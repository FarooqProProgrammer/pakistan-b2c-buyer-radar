import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const xPublicConnector: SourceConnector = {
  name: "x_public",
  label: "X / Twitter Public PK Posts (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "x_public",
      siteClause: "site:x.com OR site:twitter.com",
      defaultAuthor: "x-public",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
