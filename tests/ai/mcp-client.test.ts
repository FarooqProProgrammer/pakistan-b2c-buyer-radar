import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { McpServer as SdkMcpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import {
  buildMcpToolName,
  createLangChainToolFromMcp,
  parseJsonStringArray,
  parseJsonStringRecord,
} from "@/ai/mcp-client";
import type { AgentToolTrace } from "@/ai/platform-agent";

describe("MCP client helpers and LangChain tool adapter", () => {
  it("sanitizes MCP tool names and parses JSON fields safely", () => {
    expect(buildMcpToolName("My CRM Server!", "search.leads")).toBe(
      "mcp__my_crm_server__search_leads"
    );
    expect(parseJsonStringArray('["-y","@scope/pkg"]')).toEqual([
      "-y",
      "@scope/pkg",
    ]);
    expect(parseJsonStringArray("invalid")).toEqual([]);
    expect(parseJsonStringRecord('{"Authorization":"Bearer 123"}')).toEqual({
      Authorization: "Bearer 123",
    });
    expect(parseJsonStringRecord("[]")).toEqual({});
  });

  it("wraps an MCP server tool as a LangChain DynamicStructuredTool and records traces", async () => {
    const server = new SdkMcpServer({
      name: "test-mcp",
      version: "1.0.0",
    });
    server.tool(
      "echo_buyer",
      "Echoes a buyer query",
      { query: z.string() },
      async ({ query }) => ({
        content: [{ type: "text", text: `Buyer query: ${query}` }],
      })
    );

    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client(
      { name: "test-client", version: "1.0.0" },
      { capabilities: {} }
    );

    await server.connect(serverTransport);
    await client.connect(clientTransport);

    try {
      const listed = await client.listTools();
      expect(listed.tools).toHaveLength(1);

      const traces: AgentToolTrace[] = [];
      const lcTool = createLangChainToolFromMcp(
        client,
        "test-mcp",
        {
          name: listed.tools[0].name,
          description: listed.tools[0].description,
          inputSchema: listed.tools[0].inputSchema as Record<string, unknown>,
        },
        traces
      );

      expect(lcTool.name).toBe("mcp__test-mcp__echo_buyer");
      const output = await lcTool.invoke({ query: "gaming laptop Lahore" });
      expect(output).toBe("Buyer query: gaming laptop Lahore");
      expect(traces).toHaveLength(1);
      expect(traces[0]).toMatchObject({
        tool: "test-mcp:echo_buyer",
        args: { query: "gaming laptop Lahore" },
        summary: "Buyer query: gaming laptop Lahore",
      });
    } finally {
      await client.close();
      await server.close();
    }
  });
});
