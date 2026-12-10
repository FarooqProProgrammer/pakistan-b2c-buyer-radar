import type { FreshnessTier } from "@/lib/freshness";

export interface TemplateOption {
  id: number;
  name: string;
  language: string;
  body: string;
}

export interface LeadOutcome {
  status: "won" | "lost";
  dealValuePkr?: number | null;
  lostReason?: string | null;
}

export interface LeadItem {
  id: number;
  watchlistId: number;
  watchlistName: string;
  intentScore: number;
  extractedProduct: string | null;
  extractedCategory?: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
  notes?: string;
  followUpAt?: string | null;
  duplicateCount?: number;
  handoffCount?: number;
  assignedTo?: string | null;
  contactPhone?: string | null;
  dealValuePkr?: number | null;
  lostReason?: string | null;
  ageMinutes?: number | null;
  freshness?: FreshnessTier;
  hotScore?: number;
  contactEmail?: string | null;
  contactHandle?: string | null;
  status: string;
  createdAt: string;
  source: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
}
