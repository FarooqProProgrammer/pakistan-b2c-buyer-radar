import type { FreshnessTier } from "@/lib/freshness";
import type { ProductQuote } from "@/lib/product-quote";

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

export interface LeadItem extends Partial<ProductQuote> {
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
  contactEmail?: string | null;
  contactHandle?: string | null;
  dealValuePkr?: number | null;
  lostReason?: string | null;
  ageMinutes?: number | null;
  freshness?: FreshnessTier;
  status: string;
  createdAt: string;
  source: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
}

export const STAGES = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
  { id: "dismissed", label: "Dismissed" },
] as const;

/** The reply to start from: priced from your products when one matches. */
export const draftFor = (lead: LeadItem) => lead.productReply || lead.suggestedReply;
