import type { SourceConnector, SourceName } from "./types";
import { redditConnector } from "./reddit";
import { serpapiConnector } from "./serpapi";
import { youtubeConnector } from "./youtube";
import { publicWebConnector } from "./public-web";
import { pakwheelsConnector } from "./pakwheels";
import { facebookPublicConnector } from "./facebook-public";
import { instagramPublicConnector } from "./instagram-public";
import { xPublicConnector } from "./x-public";
import { olxPkConnector } from "./olx-pk";
import { zameenPkConnector } from "./zameen-pk";
import { darazPkConnector } from "./daraz-pk";
import { telegramPublicConnector } from "./telegram-public";
import { forumsPkConnector } from "./forums-pk";

const CONNECTORS: Record<SourceName, SourceConnector> = {
  reddit: redditConnector,
  public_web: publicWebConnector,
  pakwheels: pakwheelsConnector,
  facebook_public: facebookPublicConnector,
  instagram_public: instagramPublicConnector,
  x_public: xPublicConnector,
  olx_pk: olxPkConnector,
  zameen_pk: zameenPkConnector,
  daraz_pk: darazPkConnector,
  telegram_public: telegramPublicConnector,
  forums_pk: forumsPkConnector,
  serpapi: serpapiConnector,
  youtube: youtubeConnector,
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
