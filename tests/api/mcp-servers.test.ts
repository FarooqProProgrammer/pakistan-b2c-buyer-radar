import { describe, it, expect, beforeEach } from "vitest";
import { createDb, resetDbForTests } from "@/db";
import { GET, POST } from "@/app/api/mcp-servers/route";
import { PATCH, DELETE } from "@/app/api/mcp-servers/[id]/route";

describe("MCP servers API routes", () => {
  beforeEach(() => {
    const { db } = createDb(":memory:");
    resetDbForTests(db);
  });

  it("creates, lists, toggles, and deletes an HTTP MCP server", async () => {
    const createReq = new Request("http://localhost/api/mcp-servers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "context7",
        transport: "http",
        url: "https://mcp.context7.com/mcp",
        headers: { Authorization: "Bearer test-token" },
      }),
    });

    const createRes = await POST(createReq);
    expect(createRes.status).toBe(201);
    const createdJson = await createRes.json();
    expect(createdJson.mcpServer.name).toBe("context7");
    expect(createdJson.mcpServer.transport).toBe("http");
    expect(createdJson.mcpServer.isEnabled).toBe(true);

    const listRes = await GET();
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.mcpServers).toHaveLength(1);

    const id = createdJson.mcpServer.id;
    const patchRes = await PATCH(
      new Request(`http://localhost/api/mcp-servers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isEnabled: false }),
      }),
      { params: Promise.resolve({ id: String(id) }) }
    );
    expect(patchRes.status).toBe(200);
    const patchJson = await patchRes.json();
    expect(patchJson.mcpServer.isEnabled).toBe(false);

    const delRes = await DELETE(
      new Request(`http://localhost/api/mcp-servers/${id}`, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: String(id) }) }
    );
    expect(delRes.status).toBe(200);

    const afterList = await (await GET()).json();
    expect(afterList.mcpServers).toHaveLength(0);
  });

  it("validates stdio and http inputs", async () => {
    const badHttp = await POST(
      new Request("http://localhost/api/mcp-servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "bad-http",
          transport: "http",
          url: "not-a-url",
        }),
      })
    );
    expect(badHttp.status).toBe(400);

    const badStdio = await POST(
      new Request("http://localhost/api/mcp-servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "bad-stdio",
          transport: "stdio",
          command: "",
        }),
      })
    );
    expect(badStdio.status).toBe(400);

    const goodStdio = await POST(
      new Request("http://localhost/api/mcp-servers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "memory",
          transport: "stdio",
          command: "npx",
          args: "-y @modelcontextprotocol/server-memory",
        }),
      })
    );
    expect(goodStdio.status).toBe(201);
    const stdioJson = await goodStdio.json();
    expect(JSON.parse(stdioJson.mcpServer.argsJson)).toEqual([
      "-y",
      "@modelcontextprotocol/server-memory",
    ]);
  });
});
