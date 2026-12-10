/** Keyword commands, used only when no AI model is configured. */
import type { Action } from "./store";

type Call = (tool: string, args: Record<string, unknown>) => Promise<Action | null>;

export async function runBasic(message: string, call: Call): Promise<string> {
  const lower = message.toLowerCase();
  const done = (action: Action, reply: () => string) =>
    action.status === "pending"
      ? `Waiting for your approval before I run ${action.tool}.`
      : action.status === "failed"
        ? action.summary
        : reply();
  const run = async (tool: string, args: Record<string, unknown>, reply: (a: Action) => string) => {
    const action = await call(tool, args);
    return action ? done(action, () => reply(action)) : "";
  };

  if (/\b(research|browse|search web|deep research)\b/.test(lower)) {
    const topic =
      message.replace(/\b(deep\s+research|research|browse|search\s+web)\b/gi, "").trim() ||
      "Pakistan ecommerce buyer intent";
    return run("deep_research", { topic, maxPages: 2 }, (a) => {
      const report = a.result as { pagesVisited: Array<{ url: string; title: string }> };
      const pages = report.pagesVisited.map((p) => `• ${p.title || p.url} (${p.url})`).join("\n");
      return `Deep research complete for "${topic}" (${a.summary}):\n${pages || "No pages reachable."}`;
    });
  }

  if (/\b(scan|poll|fetch|scrape)\b/.test(lower)) {
    return run("scan_watchlists", {}, (a) => `Done — ${a.summary}.`);
  }

  if (/\b(lead|leads|client|clients|top|best)\b/.test(lower)) {
    return run("list_top_leads", { limit: 5 }, (a) => {
      const rows = a.result as Array<{
        id: number;
        intentScore: number;
        product: string | null;
        title: string;
        source: string;
      }>;
      if (rows.length === 0) return "No qualified leads yet. Ask me to 'scan watchlists'.";
      const lines = rows.map(
        (r) => `• #${r.id} [${r.intentScore}] ${r.product || r.title.slice(0, 60)} (${r.source})`
      );
      return `Here are your top ${rows.length} leads:\n${lines.join("\n")}`;
    });
  }

  const draft = message.match(
    /(?:draft|outreach)\s+(?:sellbird\s+)?(?:outreach\s+)?(?:for\s+)?([A-Za-z0-9 ._-]{2,40})/i
  );
  if (draft) {
    return run(
      "draft_sellbird_outreach",
      { companyName: draft[1].trim() },
      (a) => `Queued Sellbird draft: ${a.summary}. Review it on /outbound.`
    );
  }

  const send = lower.match(/\bapprove\s+#?(\d+)\b/);
  if (send) {
    return run("approve_outbox_draft", { outboxId: Number(send[1]) }, (a) => a.summary);
  }

  return run("get_platform_summary", {}, (a) => {
    const d = a.result as Record<string, number>;
    return `Platform status: ${d.activeWatchlists} active watchlists, ${d.qualifiedLeads} buyer leads, ${d.sellbirdProspects} Sellbird prospects, and ${d.pendingOutboxApprovals} drafts waiting for your approval. Ask me to "scan watchlists", "show top leads", or "approve #1".`;
  });
}
