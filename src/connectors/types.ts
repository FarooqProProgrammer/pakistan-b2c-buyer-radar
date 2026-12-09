export type SourceName = "reddit" | "serpapi" | "youtube" | "public_web";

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
