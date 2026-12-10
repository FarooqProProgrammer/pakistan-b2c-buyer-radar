import type { SourceConnector, SourceName } from "./types";
import { redditConnector } from "./reddit";
import { serpapiConnector } from "./serpapi";
import { youtubeConnector } from "./youtube";
import { zernioConnector } from "./zernio";
import { publicWebConnector } from "./public-web";
import { pakwheelsConnector } from "./pakwheels";
import { facebookPublicConnector } from "./facebook-public";
import { instagramPublicConnector } from "./instagram-public";
import { xPublicConnector } from "./x-public";
import { olxPkConnector } from "./olx-pk";
import { darazPkConnector } from "./daraz-pk";

const CONNECTORS: Record<SourceName, SourceConnector> = {
  reddit: redditConnector,
  public_web: publicWebConnector,
  pakwheels: pakwheelsConnector,
  facebook_public: facebookPublicConnector,
  instagram_public: instagramPublicConnector,
  x_public: xPublicConnector,
  olx_pk: olxPkConnector,
  daraz_pk: darazPkConnector,
  serpapi: serpapiConnector,
  youtube: youtubeConnector,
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
