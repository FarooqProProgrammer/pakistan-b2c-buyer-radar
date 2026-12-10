import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { runPlatformAgent } from "@/ai/platform-agent";

type HistoryItem = { role: "user" | "assistant"; content: string };

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = String(body?.message ?? "").trim();
    const model = body?.model ? String(body.model).trim() : undefined;
    const history = (Array.isArray(body?.history) ? body.history : []) as HistoryItem[];
    const stream = Boolean(body?.stream);

    if (!message) {
      return NextResponse.json(
        { error: "message is required" },
        { status: 400 }
      );
    }

    const db = getDb();

    if (!stream) {
      const result = await runPlatformAgent(db, { message, model, history });
      return NextResponse.json(result);
    }

    const encoder = new TextEncoder();
    const readable = new ReadableStream({
      async start(controller) {
        const send = (payload: Record<string, unknown>) => {
          controller.enqueue(
            encoder.encode(`data: ${JSON.stringify(payload)}\n\n`)
          );
        };

        try {
          if (req.signal.aborted) {
            send({ type: "error", error: "Aborted" });
            return;
          }

          send({ type: "status", phase: "thinking", label: "Thinking…" });
          send({
            type: "status",
            phase: "tools",
            label: "Running platform tools…",
          });

          const result = await runPlatformAgent(db, {
            message,
            model,
            history,
          });

          if (req.signal.aborted) {
            send({ type: "error", error: "Aborted" });
            return;
          }

          send({ type: "result", ...result });
        } catch (err) {
          send({
            type: "error",
            error:
              err instanceof Error ? err.message : "Agent execution failed",
          });
        } finally {
          controller.close();
        }
      },
    });

    return new Response(readable, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Agent execution failed" },
      { status: 500 }
    );
  }
}
