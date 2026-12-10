export type SourceName =
  | "reddit"
  | "public_web"
  | "pakwheels"
  | "facebook_public"
  | "instagram_public"
  | "x_public"
  | "olx_pk"
  | "daraz_pk"
  | "serpapi"
  | "youtube"
  | "zernio";

export interface RawSignalInput {
  source: SourceName;
  externalId: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
  publishedAt: string;
}

export interface ConnectorFetchResult {
  status: "success" | "skipped" | "error";
  signals: RawSignalInput[];
  reason?: string;
}

export interface SourceConnector {
  name: SourceName;
  label: string;
  isConfigured(): boolean;
  fetchSignals(params: {
    keywords: string[];
    cities: string[];
    since?: Date;
  }): Promise<ConnectorFetchResult>;
}
