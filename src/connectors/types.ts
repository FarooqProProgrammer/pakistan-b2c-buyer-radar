export type SourceName =
  | "reddit"
  | "public_web"
  | "pakwheels"
  | "facebook_public"
  | "facebook_groups"
  | "instagram_public"
  | "x_public"
  | "olx_pk"
  | "zameen_pk"
  | "telegram_public"
  | "forums_pk"
  | "daraz_pk"
  | "linkedin_public"
  | "linkedin_scrape"
  | "upwork_public"
  | "serpapi"
  | "youtube"
  | "youtube_scrape"
  | "tiktok_scrape"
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
    /** Competitor names; used to build "alternative to X" / complaint queries. */
    competitors?: string[];
    /** How hard to scrape: standard, deep or max. */
    depth?: "standard" | "deep" | "max";
    since?: Date;
  }): Promise<ConnectorFetchResult>;
}
