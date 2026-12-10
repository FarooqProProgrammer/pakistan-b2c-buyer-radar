import { execFile } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type SellbirdProvider = "claude" | "codex" | "openai" | "heuristic";

export function detectSellbirdProvider(): SellbirdProvider {
  const configured = process.env.SELLBIRD_AI_PROVIDER?.trim().toLowerCase();
  if (configured === "claude" || configured === "codex" || configured === "openai") {
    return configured;
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return "openai";
  }
  return "heuristic";
}

async function runCliInIsolatedDir(
  bin: string,
  args: string[]
): Promise<string | null> {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sellbird-ai-"));
  try {
    const { stdout } = await execFileAsync(bin, args, {
      cwd: tmpDir,
      timeout: 30_000,
      maxBuffer: 1024 * 1024,
    });
    return stdout?.trim() || null;
  } catch {
    return null;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function runSellbirdPrompt(prompt: string): Promise<{
  text: string | null;
  provider: SellbirdProvider;
}> {
  const provider = detectSellbirdProvider();

  if (provider === "claude") {
    const out = await runCliInIsolatedDir("claude", [
      "-p",
      prompt,
      "--output-format",
      "text",
    ]);
    if (out) return { text: out, provider: "claude" };
  }

  if (provider === "codex") {
    const out = await runCliInIsolatedDir("codex", ["exec", prompt]);
    if (out) return { text: out, provider: "codex" };
  }

  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (apiKey) {
    const baseUrl =
      process.env.OPENAI_BASE_URL?.trim() || "http://127.0.0.1:3425/v1";
    const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.3,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = data.choices?.[0]?.message?.content?.trim();
        if (content) return { text: content, provider: "openai" };
      }
    } catch {
      // Fall through to heuristic
    }
  }

  return { text: null, provider: "heuristic" };
}
