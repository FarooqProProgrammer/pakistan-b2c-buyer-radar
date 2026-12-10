import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpServers } from "@/db/schema";
import { testMcpServerConnection } from "@/ai/mcp-client";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const serverId = Number(id);
  if (!Number.isInteger(serverId) || serverId <= 0) {
    return NextResponse.json({ error: "Invalid server id" }, { status: 400 });
  }

  const db = getDb();
  const server = db
    .select()
    .from(mcpServers)
    .where(eq(mcpServers.id, serverId))
    .get();

  if (!server) {
    return NextResponse.json({ error: "MCP server not found" }, { status: 404 });
  }

  const result = await testMcpServerConnection(server);
  const now = new Date().toISOString();

  const updated = db
    .update(mcpServers)
    .set({
      lastStatus: result.ok ? "connected" : "error",
      lastError: result.ok ? null : (result.error ?? "Connection failed"),
      toolsCount: result.ok ? result.tools.length : 0,
      lastCheckedAt: now,
    })
    .where(eq(mcpServers.id, serverId))
    .returning()
    .get();

  return NextResponse.json({
    ok: result.ok,
    tools: result.tools.map((t) => ({
      name: t.name,
      description: t.description ?? "",
    })),
    error: result.error,
    mcpServer: updated,
  });
}
