import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { runPlatformAgent } from "@/ai/platform-agent";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const message = String(body?.message ?? "").trim();
    const model = body?.model ? String(body.model).trim() : undefined;
    const history = Array.isArray(body?.history) ? body.history : [];

    if (!message) {
      return NextResponse.json(
        { error: "message is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const result = await runPlatformAgent(db, { message, model, history });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Agent execution failed" },
      { status: 500 }
    );
  }
}
