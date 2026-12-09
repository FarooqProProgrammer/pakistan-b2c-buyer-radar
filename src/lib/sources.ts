export const SOURCE_LABELS: Record<string, string> = {
  reddit: "Reddit PK",
  public_web: "Open Web Scraper",
  pakwheels: "PakWheels Forums",
  facebook_public: "Facebook Public",
  instagram_public: "Instagram Public",
  x_public: "X / Twitter Public",
  olx_pk: "OLX Pakistan",
  zameen_pk: "Zameen.com",
  daraz_pk: "Daraz Q&A / Reviews",
  telegram_public: "Telegram Public Channels",
  forums_pk: "Quora & Urdu Forums",
  serpapi: "SerpAPI",
  youtube: "YouTube PK",
};

export const SOURCE_OPTIONS = Object.entries(SOURCE_LABELS).map(
  ([id, label]) => ({ id, label })
);

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
