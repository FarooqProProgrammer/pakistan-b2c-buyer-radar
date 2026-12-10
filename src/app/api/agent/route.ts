import { NextResponse } from "next/server";
import { createModel } from "@/ai/model";
import { runAgent } from "@/ai/runner";
import { createChat, getChat } from "@/ai/store";
import { getDb } from "@/db";

const READ_ONLY = new Set([
  "get_platform_summary",
  "list_top_leads",
  "browse_webpage",
  "browser_search",
  "deep_research",
  "remember_fact",
]);

/**
 * Starts a run, or carries one on when `message` is left out after approvals.
 * Streams one event per step, then whether the run changed any data.
 */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const message = String(body?.message ?? "").trim();
  const requested = Number(body?.chatId) || null;
  if (!message && !requested) {
    return NextResponse.json({ error: "message is required" }, { status: 400 });
  }

  const db = getDb();
  const existing = requested ? getChat(db, requested) : null;
  if (requested && !existing && !message) {
    return NextResponse.json({ error: "Chat not found" }, { status: 404 });
  }
  const chatId = existing?.id ?? createChat(db, "New chat", Number(body?.leadId) || undefined).id;

  const stop = new AbortController();
  req.signal.addEventListener("abort", () => stop.abort());
  const encoder = new TextEncoder();

  const readable = new ReadableStream({
    async start(controller) {
      const send = (payload: object) => {
        // The browser may already be gone; the run still saves what it did.
        if (!stop.signal.aborted) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        }
      };
      let mutated = false;
      let cleanup = async () => {};

      send({ type: "chat", chatId });
      try {
        const created = await createModel(db, String(body?.model ?? ""));
        if (created) cleanup = created.cleanup;
        await runAgent(
          db,
          { chatId, message: message || undefined, model: created?.model ?? null, signal: stop.signal },
          (event) => {
            if (event.type === "step" && event.action.status === "done") {
              mutated ||= !READ_ONLY.has(event.action.tool);
            }
            if (event.type !== "done") send(event);
          }
        );
        send({ type: "result", chatId, mutated });
      } catch (err) {
        send({ type: "error", error: err instanceof Error ? err.message : "Agent execution failed" });
      } finally {
        await cleanup();
        if (!stop.signal.aborted) controller.close();
      }
    },
    cancel() {
      stop.abort();
    },
  });

  return new Response(readable, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
