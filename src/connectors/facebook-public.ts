import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const facebookPublicConnector: SourceConnector = {
  name: "facebook_public",
  label: "Facebook Public Posts & Groups (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "facebook_public",
      siteClause: "site:facebook.com/groups OR site:facebook.com",
      defaultAuthor: "fb-public",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
