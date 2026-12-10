import type { SourceName } from "@/connectors/types";

export const SOURCE_OPTIONS: ReadonlyArray<{
  id: SourceName;
  label: string;
  shortLabel: string;
}> = [
  {
    id: "tiktok_scrape",
    label: "TikTok Comments (tokscrape · public search)",
    shortLabel: "TikTok Scrape",
  },
  { id: "zernio", label: "Zernio Social Inbox (TikTok / IG / FB / X)", shortLabel: "Zernio Inbox" },
  { id: "daraz_pk", label: "Daraz.pk Buyer Intent (Free)", shortLabel: "Daraz.pk" },
  { id: "facebook_public", label: "Facebook Public Posts & Groups (Free)", shortLabel: "Facebook Public" },
  { id: "facebook_groups", label: "Facebook Public Groups (Ridy Playwright)", shortLabel: "FB Groups Scraper" },
  { id: "instagram_public", label: "Instagram Public Posts & Reels (Free)", shortLabel: "Instagram Public" },
  { id: "linkedin_public", label: "LinkedIn Public Posts (Free, software clients)", shortLabel: "LinkedIn" },
  { id: "linkedin_scrape", label: "LinkedIn Scraper (joeyism/linkedin_scraper)", shortLabel: "LinkedIn Scrape" },
  { id: "upwork_public", label: "Upwork Public Job Posts (Free, software clients)", shortLabel: "Upwork" },
  { id: "olx_pk", label: "OLX Pakistan Wanted Posts (Free)", shortLabel: "OLX Pakistan" },
  { id: "zameen_pk", label: "Zameen.com Wanted / Forum Posts (Free)", shortLabel: "Zameen.com" },
  { id: "telegram_public", label: "Telegram Public Channels (Free)", shortLabel: "Telegram Public" },
  { id: "forums_pk", label: "Quora & Urdu Forums (Free)", shortLabel: "Quora & Forums" },
  { id: "x_public", label: "X / Twitter Public PK Posts (Free)", shortLabel: "X / Twitter Public" },
  { id: "reddit", label: "Reddit (Pakistan Subreddits)", shortLabel: "Reddit PK" },
  { id: "public_web", label: "Open-Source Web Scraper (Bing / DDG PK)", shortLabel: "Open Web Scraper" },
  { id: "pakwheels", label: "PakWheels Forums (Open-Source)", shortLabel: "PakWheels Forums" },
  { id: "serpapi", label: "SerpAPI (Google Indexed Posts)", shortLabel: "SerpAPI" },
  { id: "youtube", label: "YouTube PK Comments (API key)", shortLabel: "YouTube API" },
  {
    id: "youtube_scrape",
    label: "YouTube Comments (ytscrape · software + ecommerce)",
    shortLabel: "YouTube Scrape",
  },
];

export const SOURCE_LABELS: Record<string, string> = Object.fromEntries(
  SOURCE_OPTIONS.map((s) => [s.id, s.shortLabel])
);

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source] ?? source;
}
