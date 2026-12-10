/** The real model behind a run, from the OpenAI-compatible settings in .env. */
import { tool } from "@langchain/core/tools";
import { ChatOpenAI } from "@langchain/openai";
import type { AppDatabase } from "@/db";
import { loadEnabledMcpTools } from "./mcp-client";
import { TOOL_DEFS } from "./platform-agent";
import type { AgentModel } from "./runner";

/** Null when no key is set, which means Basic mode. */
export async function createModel(
  db: AppDatabase,
  modelName?: string
): Promise<{ model: AgentModel; cleanup: () => Promise<void> } | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  // Only the definitions are used here; every call is executed by the gate.
  const mcp = await loadEnabledMcpTools(db, []);
  const tools = [
    ...TOOL_DEFS.map((d) =>
      tool(async () => "", { name: d.name, description: d.description, schema: d.schema })
    ),
    ...mcp.tools,
  ];
  const model = new ChatOpenAI({
    apiKey,
    model: modelName?.trim() || process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
    temperature: 0.2,
    timeout: 60_000,
    maxRetries: 0,
    configuration: { baseURL: process.env.OPENAI_BASE_URL?.trim() || "http://127.0.0.1:3425/v1" },
  }).bindTools(tools);

  return { model: model as unknown as AgentModel, cleanup: mcp.cleanup };
}
