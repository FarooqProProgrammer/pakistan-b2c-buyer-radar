export type LinkedInScrapeMode = "jobs" | "company_posts" | "company" | "person";

export interface LinkedInScrapeItem {
  kind: "job" | "post" | "company" | "person";
  externalId: string;
  url: string;
  title: string;
  author: string;
  location: string | null;
  body: string;
  publishedAt: string | null;
  meta?: Record<string, unknown>;
}

export interface LinkedInScrapeOptions {
  mode: LinkedInScrapeMode;
  keywords?: string;
  location?: string;
  targetUrl?: string;
  limit?: number;
  headless?: boolean;
  saveToLeads?: boolean;
  timeoutMs?: number;
}

export interface LinkedInScrapeResult {
  ok: boolean;
  mode: LinkedInScrapeMode;
  items: LinkedInScrapeItem[];
  errors: string[];
  watchlistId?: number;
  signalsCreated: number;
  leadsCreated: number;
  startedAt: string;
  finishedAt: string;
}

export interface LinkedInScraperStatus {
  installed: boolean;
  hasSession: boolean;
  sessionSource: "file" | "cookie" | "none";
  vendorRepo: string;
  bridgePath: string;
}
