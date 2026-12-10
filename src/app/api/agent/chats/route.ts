import { NextResponse } from "next/server";
import { createChat, listChats } from "@/ai/store";
import { getDb } from "@/db";

export async function GET() {
  return NextResponse.json({ chats: listChats(getDb()) });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const chat = createChat(getDb(), "New chat", Number(body?.leadId) || undefined);
  return NextResponse.json({ chat });
}
