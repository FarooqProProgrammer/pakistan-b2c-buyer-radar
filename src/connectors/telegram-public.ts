import { runFreeSiteSearch } from "./free-web-search";
import type { SourceConnector } from "./types";

export const telegramPublicConnector: SourceConnector = {
  name: "telegram_public",
  label: "Telegram Public Channels (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords, cities, competitors, depth }) {
    return runFreeSiteSearch({
      source: "telegram_public",
      siteClause: "site:t.me/s",
      defaultAuthor: "telegram-public",
      keywords,
      cities,
      competitors,
      depth,
    });
  },
};
