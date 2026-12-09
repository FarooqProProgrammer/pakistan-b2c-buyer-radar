import type { SourceConnector, SourceName } from "./types";
import { redditConnector } from "./reddit";
import { serpapiConnector } from "./serpapi";
import { youtubeConnector } from "./youtube";
import { publicWebConnector } from "./public-web";

const CONNECTORS: Record<SourceName, SourceConnector> = {
  reddit: redditConnector,
  public_web: publicWebConnector,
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
