import { NextResponse } from "next/server";
import { forget, listMemories } from "@/ai/store";
import { getDb } from "@/db";

export async function GET() {
  return NextResponse.json({ memories: listMemories(getDb()) });
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });
  forget(getDb(), id);
  return NextResponse.json({ ok: true });
}
