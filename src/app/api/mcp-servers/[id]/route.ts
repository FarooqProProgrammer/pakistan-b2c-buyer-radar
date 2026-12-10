import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpServers } from "@/db/schema";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const serverId = Number(id);
  if (!Number.isInteger(serverId) || serverId <= 0) {
    return NextResponse.json({ error: "Invalid server id" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const db = getDb();
    const existing = db
      .select()
      .from(mcpServers)
      .where(eq(mcpServers.id, serverId))
      .get();

    if (!existing) {
      return NextResponse.json({ error: "MCP server not found" }, { status: 404 });
    }

    const updates: Partial<typeof mcpServers.$inferInsert> = {};
    if (typeof body?.isEnabled === "boolean") {
      updates.isEnabled = body.isEnabled;
    }
    if (typeof body?.name === "string" && body.name.trim()) {
      updates.name = body.name.trim();
    }
    if (typeof body?.url === "string") {
      updates.url = body.url.trim();
    }
    if (typeof body?.command === "string") {
      updates.command = body.command.trim();
    }

    const updated = db
      .update(mcpServers)
      .set(updates)
      .where(eq(mcpServers.id, serverId))
      .returning()
      .get();

    return NextResponse.json({ mcpServer: updated });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const serverId = Number(id);
  if (!Number.isInteger(serverId) || serverId <= 0) {
    return NextResponse.json({ error: "Invalid server id" }, { status: 400 });
  }

  const db = getDb();
  const deleted = db
    .delete(mcpServers)
    .where(eq(mcpServers.id, serverId))
    .returning()
    .get();

  if (!deleted) {
    return NextResponse.json({ error: "MCP server not found" }, { status: 404 });
  }

  return NextResponse.json({ deletedId: deleted.id });
}
