import type { SourceName } from "@/connectors/types";

export const SOCIAL_FINDER_WATCHLIST_NAME = "Social Lead Finder (YT + FB + TikTok)";

export const DEFAULT_SOCIAL_SOURCES: SourceName[] = [
  "youtube_scrape",
  "facebook_public",
  "facebook_groups",
  "tiktok_scrape",
  "zernio",
];

export const DEFAULT_KEYWORDS = [
  "laptop",
  "phone",
  "shopify",
  "website",
  "skincare",
  "kurta",
  "developer",
  "freelancer",
];

export const DEFAULT_CITIES = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
];

export interface SocialLeadFinderOptions {
  keywords: string[];
  cities: string[];
  sources: SourceName[];
  minIntentScore: number;
  watchlistName: string;
  watchlistId?: number;
  loop: boolean;
  intervalMinutes: number;
  once: boolean;
}

function splitList(raw: string | undefined, fallback: string[]): string[] {
  if (!raw?.trim()) return [...fallback];
  return raw
    .split(/[,\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function resolveSocialLeadFinderOptions(
  overrides: Partial<SocialLeadFinderOptions> = {}
): SocialLeadFinderOptions {
  const sources = (
    overrides.sources ??
    splitList(
      process.env.SOCIAL_FINDER_SOURCES,
      DEFAULT_SOCIAL_SOURCES
    )
  ).filter(Boolean) as SourceName[];

  const minFromEnv = Number(process.env.SOCIAL_FINDER_MIN_SCORE);
  const intervalFromEnv = Number(process.env.SOCIAL_FINDER_INTERVAL_MINUTES);

  return {
    keywords:
      overrides.keywords ??
      splitList(process.env.SOCIAL_FINDER_KEYWORDS, DEFAULT_KEYWORDS),
    cities:
      overrides.cities ??
      splitList(process.env.SOCIAL_FINDER_CITIES, DEFAULT_CITIES),
    sources: sources.length > 0 ? sources : [...DEFAULT_SOCIAL_SOURCES],
    minIntentScore:
      overrides.minIntentScore ??
      (Number.isFinite(minFromEnv) && minFromEnv > 0 ? minFromEnv : 60),
    watchlistName:
      overrides.watchlistName ??
      process.env.SOCIAL_FINDER_WATCHLIST_NAME?.trim() ??
      SOCIAL_FINDER_WATCHLIST_NAME,
    watchlistId: overrides.watchlistId,
    loop: overrides.loop ?? process.env.SOCIAL_FINDER_LOOP === "1",
    intervalMinutes:
      overrides.intervalMinutes ??
      (Number.isFinite(intervalFromEnv) && intervalFromEnv > 0
        ? intervalFromEnv
        : 30),
    once: overrides.once ?? true,
  };
}
