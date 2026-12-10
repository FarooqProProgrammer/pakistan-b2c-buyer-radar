/** Pure helpers for the agent chat UI. */

export interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
  isError: boolean;
}

export interface ActionPreview {
  title: string;
  details: Array<[string, string]>;
}

export interface ChatAction {
  id: number;
  messageId: number | null;
  tool: string;
  args: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "done" | "failed";
  summary: string;
  result: unknown;
  preview?: ActionPreview;
}

export type StreamEvent =
  | { type: "chat"; chatId: number }
  | { type: "step"; action: ChatAction }
  | { type: "text"; content: string }
  | { type: "error"; error: string }
  | { type: "result"; mutated: boolean };

/** Splits a server-sent event buffer into whole events and the unfinished tail. */
export function parseEvents(buffer: string): { events: StreamEvent[]; rest: string } {
  const chunks = buffer.split("\n\n");
  const rest = chunks.pop() ?? "";
  const events: StreamEvent[] = [];
  for (const chunk of chunks) {
    const line = chunk.split("\n").find((l) => l.startsWith("data: "));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(6)) as StreamEvent);
    } catch {
      // A broken event is skipped; the chat is reloaded when the run ends.
    }
  }
  return { events, rest };
}

export type TimelineItem =
  | { key: string; type: "message"; message: ChatMessage }
  | { key: string; type: "step"; action: ChatAction };

/** Messages in order, each followed by the steps it started. */
export function timeline(messages: ChatMessage[], actions: ChatAction[]): TimelineItem[] {
  const sorted = [...actions].sort((a, b) => a.id - b.id);
  const placed = new Set<number>();
  const step = (action: ChatAction): TimelineItem => {
    placed.add(action.id);
    return { key: `a${action.id}`, type: "step", action };
  };
  const items: TimelineItem[] = [];
  for (const message of messages) {
    items.push({ key: `m${message.id}`, type: "message", message });
    items.push(...sorted.filter((a) => a.messageId === message.id).map(step));
  }
  return [...items, ...sorted.filter((a) => !placed.has(a.id)).map(step)];
}

/** After a decision: continue only the latest request, once it has no cards left. */
export function shouldResume(
  messages: ChatMessage[],
  actions: ChatAction[],
  decidedId: number
): boolean {
  const decided = actions.find((a) => a.id === decidedId);
  const latest = messages.filter((m) => m.role === "user").at(-1);
  if (!decided || !latest || decided.messageId !== latest.id) return false;
  return !actions.some((a) => a.messageId === latest.id && a.status === "pending");
}

const PAGES: Record<string, { href: string; label: string }> = {
  get_platform_summary: { href: "/today", label: "Today" },
  scan_watchlists: { href: "/", label: "Leads" },
  create_watchlist: { href: "/watchlists", label: "Watchlists" },
  draft_sellbird_outreach: { href: "/outbound", label: "Outbound" },
  approve_outbox_draft: { href: "/outbound", label: "Outbound" },
};

/** Where a finished step's records can be opened. */
export function stepLinks(action: ChatAction): Array<{ href: string; label: string }> {
  if (action.status !== "done") return [];

  if (action.tool === "list_top_leads" && Array.isArray(action.result)) {
    return (action.result as Array<{ id: number; product: string | null; intentScore: number }>).map(
      (l) => ({ href: `/leads/${l.id}`, label: `#${l.id} ${l.product ?? "Lead"} (${l.intentScore})` })
    );
  }

  const leadId = Number(action.args.leadId);
  if (leadId) return [{ href: `/leads/${leadId}`, label: `Lead #${leadId}` }];

  const pages =
    action.tool === "browser_search"
      ? action.result
      : action.tool === "deep_research"
        ? (action.result as { searchResults?: unknown } | null)?.searchResults
        : null;
  if (Array.isArray(pages)) {
    // Results come from the web: only ordinary web addresses become links.
    return (pages as Array<{ url?: string; title?: string }>)
      .filter((p) => /^https?:\/\//i.test(p.url ?? ""))
      .map((p) => ({ href: p.url!, label: p.title || p.url! }));
  }

  return PAGES[action.tool] ? [PAGES[action.tool]] : [];
}
