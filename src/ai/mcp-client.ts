import { eq } from "drizzle-orm";
import { DynamicStructuredTool } from "@langchain/core/tools";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { AppDatabase } from "@/db";
import { mcpServers, type McpServer } from "@/db/schema";
import type { AgentToolTrace } from "./platform-agent";

const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;

export interface DiscoveredMcpTool {
  name: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

export interface McpTestResult {
  ok: boolean;
  tools: DiscoveredMcpTool[];
  error?: string;
}

export interface LoadedMcpTools {
  tools: DynamicStructuredTool[];
  connectedServers: string[];
  cleanup: () => Promise<void>;
}

export function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map((v) => String(v)) : [];
  } catch {
    return [];
  }
}

export function parseJsonStringRecord(raw: string): Record<string, string> {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v !== undefined && v !== null) {
        out[k] = String(v);
      }
    }
    return out;
  } catch {
    return {};
  }
}

function sanitizeSegment(value: string, fallback: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || fallback;
}

export function buildMcpToolName(serverName: string, toolName: string): string {
  const raw = `mcp__${sanitizeSegment(serverName, "server")}__${sanitizeSegment(toolName, "tool")}`;
  return raw.slice(0, 64);
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function buildTransport(server: McpServer): Transport {
  if (server.transport === "stdio") {
    const command = server.command.trim();
    if (!command) {
      throw new Error("Stdio MCP server requires a command");
    }
    const args = parseJsonStringArray(server.argsJson);
    const customEnv = parseJsonStringRecord(server.envJson);
    const mergedEnv: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (typeof v === "string") mergedEnv[k] = v;
    }
    Object.assign(mergedEnv, customEnv);

    return new StdioClientTransport({
      command,
      args,
      env: mergedEnv,
      stderr: "pipe",
    });
  }

  const urlStr = server.url.trim();
  if (!urlStr) {
    throw new Error(`MCP server (${server.transport}) requires a URL`);
  }
  const url = new URL(urlStr);
  const headers = parseJsonStringRecord(server.headersJson);
  const requestInit =
    Object.keys(headers).length > 0 ? { headers } : undefined;

  if (server.transport === "sse") {
    return new SSEClientTransport(url, { requestInit });
  }

  return new StreamableHTTPClientTransport(url, { requestInit });
}

export async function connectToMcpServer(
  server: McpServer,
  timeoutMs = DEFAULT_CONNECT_TIMEOUT_MS
): Promise<Client> {
  const client = new Client(
    { name: "pakistan-b2c-buyer-radar", version: "0.1.0" },
    { capabilities: {} }
  );
  const transport = buildTransport(server);
  await withTimeout(
    client.connect(transport),
    timeoutMs,
    `Connect to MCP server "${server.name}"`
  );
  return client;
}

export async function testMcpServerConnection(
  server: McpServer,
  timeoutMs = DEFAULT_CONNECT_TIMEOUT_MS
): Promise<McpTestResult> {
  let client: Client | null = null;
  try {
    client = await connectToMcpServer(server, timeoutMs);
    const res = await withTimeout(
      client.listTools(),
      timeoutMs,
      `List tools on "${server.name}"`
    );
    const tools: DiscoveredMcpTool[] = (res.tools ?? []).map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema as Record<string, unknown> | undefined,
    }));
    return { ok: true, tools };
  } catch (err) {
    return {
      ok: false,
      tools: [],
      error: err instanceof Error ? err.message : "Failed to connect to MCP server",
    };
  } finally {
    if (client) {
      await client.close().catch(() => {});
    }
  }
}

function formatMcpCallResult(result: Awaited<ReturnType<Client["callTool"]>>): string {
  const content = Array.isArray(result.content) ? result.content : [];
  const textParts = content
    .map((item) => {
      if (item && typeof item === "object" && "text" in item && typeof item.text === "string") {
        return item.text;
      }
      return JSON.stringify(item);
    })
    .filter(Boolean);

  if (textParts.length > 0) {
    return textParts.join("\n");
  }
  return JSON.stringify(result);
}

export function createLangChainToolFromMcp(
  client: Client,
  serverName: string,
  mcpTool: DiscoveredMcpTool,
  traces: AgentToolTrace[]
): DynamicStructuredTool {
  const toolName = buildMcpToolName(serverName, mcpTool.name);
  const rawSchema =
    mcpTool.inputSchema && typeof mcpTool.inputSchema === "object"
      ? mcpTool.inputSchema
      : {};
  const schema = {
    type: "object",
    properties: {},
    ...rawSchema,
  };

  return new DynamicStructuredTool({
    name: toolName,
    description: `[MCP: ${serverName}] ${mcpTool.description || mcpTool.name}`,
    schema: schema as never,
    func: async (input: Record<string, unknown>) => {
      const res = await client.callTool({
        name: mcpTool.name,
        arguments: input ?? {},
      });
      const text = formatMcpCallResult(res);
      const isError = Boolean((res as { isError?: boolean }).isError);
      traces.push({
        tool: `${serverName}:${mcpTool.name}`,
        args: input ?? {},
        summary: isError
          ? `MCP error: ${text.slice(0, 120)}`
          : text.slice(0, 140) || "Executed MCP tool",
      });
      return text;
    },
  });
}

export async function loadEnabledMcpTools(
  db: AppDatabase,
  traces: AgentToolTrace[],
  timeoutMs = DEFAULT_CONNECT_TIMEOUT_MS
): Promise<LoadedMcpTools> {
  const enabledServers = db
    .select()
    .from(mcpServers)
    .where(eq(mcpServers.isEnabled, true))
    .all();

  if (enabledServers.length === 0) {
    return {
      tools: [],
      connectedServers: [],
      cleanup: async () => {},
    };
  }

  const activeClients: Client[] = [];
  const tools: DynamicStructuredTool[] = [];
  const connectedServers: string[] = [];

  await Promise.allSettled(
    enabledServers.map(async (server) => {
      let client: Client | null = null;
      try {
        client = await connectToMcpServer(server, timeoutMs);
        const listed = await withTimeout(
          client.listTools(),
          timeoutMs,
          `List tools on "${server.name}"`
        );
        activeClients.push(client);
        connectedServers.push(server.name);
        for (const t of listed.tools ?? []) {
          tools.push(
            createLangChainToolFromMcp(
              client,
              server.name,
              {
                name: t.name,
                description: t.description,
                inputSchema: t.inputSchema as Record<string, unknown> | undefined,
              },
              traces
            )
          );
        }
      } catch {
        if (client) {
          await client.close().catch(() => {});
        }
      }
    })
  );

  return {
    tools,
    connectedServers,
    cleanup: async () => {
      await Promise.allSettled(activeClients.map((c) => c.close()));
    },
  };
}
