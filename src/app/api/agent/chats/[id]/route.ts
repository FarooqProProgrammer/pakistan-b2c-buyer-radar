import { NextResponse } from "next/server";
import { previewAction } from "@/ai/preview";
import { deleteChat, getChat, listActions, listMessages, renameChat } from "@/ai/store";
import { getDb } from "@/db";

type Context = { params: Promise<{ id: string }> };

const notFound = () => NextResponse.json({ error: "Chat not found" }, { status: 404 });

export async function GET(_req: Request, context: Context) {
  const db = getDb();
  const chat = getChat(db, Number((await context.params).id));
  if (!chat) return notFound();
  return NextResponse.json({
    chat,
    messages: listMessages(db, chat.id),
    // A card is only approvable once it shows what will happen.
    actions: listActions(db, chat.id).map((a) =>
      a.status === "pending" ? { ...a, preview: previewAction(db, a.tool, a.args) } : a
    ),
  });
}

export async function PATCH(req: Request, context: Context) {
  const db = getDb();
  const chat = getChat(db, Number((await context.params).id));
  if (!chat) return notFound();
  const body = await req.json().catch(() => ({}));
  const title = String(body?.title ?? "").trim().slice(0, 80);
  if (!title) return NextResponse.json({ error: "title is required" }, { status: 400 });
  renameChat(db, chat.id, title);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_req: Request, context: Context) {
  deleteChat(getDb(), Number((await context.params).id));
  return NextResponse.json({ ok: true });
}
