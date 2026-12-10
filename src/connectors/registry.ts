import type { SourceConnector, SourceName } from "./types";
import { redditConnector } from "./reddit";
import { serpapiConnector } from "./serpapi";
import { youtubeConnector } from "./youtube";
import { youtubeScrapeConnector } from "./youtube-scrape";
import { tiktokScrapeConnector } from "./tiktok-scrape";
import { zernioConnector } from "./zernio";
import { publicWebConnector } from "./public-web";
import { pakwheelsConnector } from "./pakwheels";
import { facebookPublicConnector } from "./facebook-public";
import { facebookGroupsConnector } from "./facebook-groups";
import { instagramPublicConnector } from "./instagram-public";
import { xPublicConnector } from "./x-public";
import { olxPkConnector } from "./olx-pk";
import { zameenPkConnector } from "./zameen-pk";
import { telegramPublicConnector } from "./telegram-public";
import { forumsPkConnector } from "./forums-pk";
import { darazPkConnector } from "./daraz-pk";
import { linkedinPublicConnector } from "./linkedin-public";
import { linkedinScrapeConnector } from "./linkedin-scrape";
import { upworkPublicConnector } from "./upwork-public";

const CONNECTORS: Record<SourceName, SourceConnector> = {
  reddit: redditConnector,
  public_web: publicWebConnector,
  pakwheels: pakwheelsConnector,
  facebook_public: facebookPublicConnector,
  facebook_groups: facebookGroupsConnector,
  instagram_public: instagramPublicConnector,
  x_public: xPublicConnector,
  olx_pk: olxPkConnector,
  zameen_pk: zameenPkConnector,
  telegram_public: telegramPublicConnector,
  forums_pk: forumsPkConnector,
  daraz_pk: darazPkConnector,
  linkedin_public: linkedinPublicConnector,
  linkedin_scrape: linkedinScrapeConnector,
  upwork_public: upworkPublicConnector,
  serpapi: serpapiConnector,
  youtube: youtubeConnector,
  youtube_scrape: youtubeScrapeConnector,
  tiktok_scrape: tiktokScrapeConnector,
  zernio: zernioConnector,
};

export function getConnector(name: SourceName): SourceConnector {
  return CONNECTORS[name];
}

export function listConnectorStatuses(): Array<{
  name: SourceName;
  configured: boolean;
  label: string;
}> {
  return Object.values(CONNECTORS).map((c) => ({
    name: c.name,
    configured: c.isConfigured(),
    label: c.label,
  }));
}
