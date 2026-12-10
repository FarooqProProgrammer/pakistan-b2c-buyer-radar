import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { getDb } from "@/db";
import { mcpServers } from "@/db/schema";

const ALLOWED_TRANSPORTS = new Set(["http", "sse", "stdio"]);

function normalizeStringArray(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((v) => String(v).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.map((v) => String(v).trim()).filter(Boolean);
      }
    }
    return trimmed.split(/\s+/).filter(Boolean);
  }
  return [];
}

function normalizeStringRecord(value: unknown): Record<string, string> {
  if (!value) return {};
  let obj: unknown = value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return {};
    obj = JSON.parse(trimmed);
  }
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    throw new Error("Expected a JSON object");
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined && v !== null) {
      out[k] = String(v);
    }
  }
  return out;
}

export async function GET() {
  const db = getDb();
  const rows = db
    .select()
    .from(mcpServers)
    .orderBy(desc(mcpServers.createdAt))
    .all();

  return NextResponse.json({ mcpServers: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const transport =
      typeof body?.transport === "string" ? body.transport.trim() : "http";
    const url = typeof body?.url === "string" ? body.url.trim() : "";
    const command = typeof body?.command === "string" ? body.command.trim() : "";
    const isEnabled = body?.isEnabled !== false;

    if (!name) {
      return NextResponse.json(
        { error: "name is required" },
        { status: 400 }
      );
    }

    if (!ALLOWED_TRANSPORTS.has(transport)) {
      return NextResponse.json(
        { error: "transport must be http, sse, or stdio" },
        { status: 400 }
      );
    }

    if (transport === "stdio") {
      if (!command) {
        return NextResponse.json(
          { error: "command is required for stdio transport" },
          { status: 400 }
        );
      }
    } else {
      if (!url) {
        return NextResponse.json(
          { error: "url is required for http/sse transport" },
          { status: 400 }
        );
      }
      try {
        const parsed = new URL(url);
        if (!["http:", "https:"].includes(parsed.protocol)) {
          throw new Error("Invalid protocol");
        }
      } catch {
        return NextResponse.json(
          { error: "url must be a valid http:// or https:// URL" },
          { status: 400 }
        );
      }
    }

    let args: string[] = [];
    let headers: Record<string, string> = {};
    let env: Record<string, string> = {};
    try {
      args = normalizeStringArray(body?.args ?? body?.argsJson);
      headers = normalizeStringRecord(body?.headers ?? body?.headersJson);
      env = normalizeStringRecord(body?.env ?? body?.envJson);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON in args, headers, or env" },
        { status: 400 }
      );
    }

    const db = getDb();
    const created = db
      .insert(mcpServers)
      .values({
        name,
        transport,
        url: transport === "stdio" ? "" : url,
        command: transport === "stdio" ? command : "",
        argsJson: JSON.stringify(args),
        headersJson: JSON.stringify(headers),
        envJson: JSON.stringify(env),
        isEnabled,
      })
      .returning()
      .get();

    return NextResponse.json({ mcpServer: created }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Invalid request body" },
      { status: 400 }
    );
  }
}
