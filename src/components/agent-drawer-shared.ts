export interface ToolItem {
  id: string;
  label: string;
  meta?: string;
  href?: string;
}

export interface ToolTrace {
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  href?: string;
  items?: ToolItem[];
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  toolCalls?: ToolTrace[];
  provider?: string;
  streaming?: boolean;
}

export const JOB_CARDS = [
  {
    title: "Today's priorities",
    prompt: "What needs me today?",
    description: "Leads, drafts, and scans that need action",
    icon: "sparkles" as const,
  },
  {
    title: "Scan watchlists",
    prompt: "Scan all active watchlists",
    description: "Pull fresh buyer signals now",
    icon: "radio" as const,
  },
  {
    title: "Top buyer leads",
    prompt: "Show top 5 buyer leads",
    description: "Highest intent buyers to contact",
    icon: "inbox" as const,
  },
] as const;

export const QUICK_PROMPTS = [
  "What needs me today?",
  "Scan all active watchlists",
  "Show top 5 buyer leads",
  "Draft Sellbird outreach for PakCraft Studio",
] as const;

export function toolFallbackHref(tool: string): string | undefined {
  switch (tool) {
    case "list_top_leads":
    case "update_lead_status":
      return "/";
    case "scan_watchlists":
    case "create_watchlist":
      return "/watchlists";
    case "draft_sellbird_outreach":
    case "approve_outbox_draft":
      return "/outbound";
    case "get_platform_summary":
      return "/today";
    default:
      return undefined;
  }
}

export async function revealText(
  full: string,
  onUpdate: (partial: string) => void,
  signal: AbortSignal
) {
  const words = full.split(/(\s+)/);
  let out = "";
  for (const word of words) {
    if (signal.aborted) return;
    out += word;
    onUpdate(out);
    await new Promise((r) => setTimeout(r, word.trim() ? 12 : 0));
  }
  onUpdate(full);
}
