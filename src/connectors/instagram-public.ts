import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const instagramPublicConnector: SourceConnector = {
  name: "instagram_public",
  label: "Instagram Public Posts & Reels (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "instagram_public",
      siteClause: "site:instagram.com",
      defaultAuthor: "ig-public",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
