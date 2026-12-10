/**
 * Every tool call passes here. Risky ones are stored as pending and run only
 * when the operator approves, whatever the model or a web page says.
 */
import type { AppDatabase } from "@/db";
import { loadEnabledMcpTools } from "./mcp-client";
import { executeAgentTool, TOOL_DEFS, type AgentToolTrace } from "./platform-agent";
import {
  type Action,
  addAction,
  claimAction,
  finishAction,
  listActions,
  listMessages,
  rejectAction,
} from "./store";

const ALWAYS_ASK = new Set(["approve_outbox_draft", "remember_fact"]);
const CLOSING = new Set(["won", "lost", "dismissed"]);

export function normalizeUrl(value: unknown): string | null {
  const raw = String(value ?? "").trim().replace(/[.,;:!?)\]]+$/, "");
  if (!raw) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`).href;
  } catch {
    return null;
  }
}

const URL_IN_TEXT = /https?:\/\/[^\s"'<>]+|\b(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s"'<>]*)?/gi;

/** Addresses the operator typed or a web search returned. Page links do not count. */
export function seenUrls(db: AppDatabase, chatId: number): Set<string> {
  const found: unknown[] = [];
  for (const m of listMessages(db, chatId)) {
    if (m.role === "user") found.push(...(m.content.match(URL_IN_TEXT) ?? []));
  }
  for (const action of listActions(db, chatId)) {
    if (action.status !== "done") continue;
    const result = action.result as
      | Array<{ url?: string }>
      | { searchResults?: Array<{ url?: string }> }
      | null;
    if (action.tool === "browser_search" && Array.isArray(result)) {
      found.push(...result.map((r) => r.url));
    }
    if (action.tool === "deep_research" && result && !Array.isArray(result)) {
      found.push(...(result.searchResults ?? []).map((r) => r.url));
    }
  }
  return new Set(found.map(normalizeUrl).filter((u): u is string => u !== null));
}

export function needsApproval(
  tool: string,
  args: Record<string, unknown>,
  ctx: { seenUrls: Set<string> }
): boolean {
  // External MCP tools and anything unrecognised are never trusted.
  if (!TOOL_DEFS.some((d) => d.name === tool)) return true;
  if (ALWAYS_ASK.has(tool)) return true;
  if (tool === "update_lead_status") return CLOSING.has(String(args.status));

  const address =
    tool === "browse_webpage" ? args.url : tool === "draft_sellbird_outreach" ? args.websiteUrl : "";
  if (!address) return false;
  const url = normalizeUrl(address);
  return !url || !ctx.seenUrls.has(url);
}

const message = (err: unknown) => (err instanceof Error ? err.message : "Tool failed");

async function execute(db: AppDatabase, action: Action): Promise<Action | null> {
  try {
    if (!action.tool.startsWith("mcp__")) {
      const res = await executeAgentTool(db, action.tool, action.args);
      const failed = Boolean((res.data as { error?: unknown } | null)?.error);
      return finishAction(db, action.id, failed ? "failed" : "done", res);
    }

    const traces: AgentToolTrace[] = [];
    const mcp = await loadEnabledMcpTools(db, traces);
    try {
      const tool = mcp.tools.find((t) => t.name === action.tool);
      if (!tool) throw new Error(`${action.tool} is not available`);
      const data = await tool.invoke(action.args);
      const summary = traces.at(-1)?.summary ?? "Executed MCP tool";
      const status = summary.startsWith("MCP error") ? "failed" : "done";
      return finishAction(db, action.id, status, { summary, data });
    } finally {
      await mcp.cleanup();
    }
  } catch (err) {
    return finishAction(db, action.id, "failed", {
      summary: message(err),
      data: { error: message(err) },
    });
  }
}

/** Runs the tool, or stores it as pending. Null when the chat no longer exists. */
export async function runTool(
  db: AppDatabase,
  chatId: number,
  messageId: number | null,
  tool: string,
  args: Record<string, unknown>
): Promise<Action | null> {
  const fail = (reason: string) => {
    const action = addAction(db, chatId, messageId, tool, args, "approved");
    return action && finishAction(db, action.id, "failed", { summary: reason, data: { error: reason } });
  };

  let input = args;
  if (!tool.startsWith("mcp__")) {
    const def = TOOL_DEFS.find((d) => d.name === tool);
    if (!def) return fail(`There is no tool called ${tool}`);
    const parsed = def.schema.safeParse(args);
    if (!parsed.success) return fail(`Invalid arguments for ${tool}: ${parsed.error.issues[0]?.message}`);
    input = parsed.data as Record<string, unknown>;
  }

  const ask = needsApproval(tool, input, { seenUrls: seenUrls(db, chatId) });
  if (ask && messageId !== null) {
    // The operator already answered this exact request; never put it to them twice.
    const decided = listActions(db, chatId).find(
      (a) =>
        a.messageId === messageId &&
        a.tool === tool &&
        (a.status === "done" || a.status === "rejected") &&
        JSON.stringify(a.args) === JSON.stringify(input)
    );
    if (decided) return decided;
  }
  const action = addAction(db, chatId, messageId, tool, input, ask ? "pending" : "approved");
  if (!action || ask) return action;
  return execute(db, action);
}

/** Runs a pending action once. Null if it was already decided. */
export async function approve(db: AppDatabase, actionId: number): Promise<Action | null> {
  const action = claimAction(db, actionId);
  return action ? execute(db, action) : null;
}

export function reject(db: AppDatabase, actionId: number): boolean {
  return rejectAction(db, actionId);
}
