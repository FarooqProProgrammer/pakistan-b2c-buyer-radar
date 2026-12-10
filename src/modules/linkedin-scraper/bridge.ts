import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  LinkedInScrapeItem,
  LinkedInScrapeMode,
  LinkedInScraperStatus,
} from "./types";

export function getLinkedInScraperRoot(): string {
  return path.join(process.cwd(), "vendor", "linkedin-scraper");
}

export function getLinkedInScraperBridgePath(): string {
  return path.join(getLinkedInScraperRoot(), "radar_bridge.py");
}

function resolvePythonBin(): string {
  return (
    process.env.LINKEDIN_SCRAPE_PYTHON?.trim() ||
    process.env.PYTHON?.trim() ||
    (process.platform === "win32" ? "py" : "python3")
  );
}

export async function isLinkedInScraperInstalled(): Promise<boolean> {
  try {
    await fs.access(getLinkedInScraperBridgePath());
    await fs.access(
      path.join(getLinkedInScraperRoot(), "linkedin_scraper", "__init__.py")
    );
    return true;
  } catch {
    return false;
  }
}

export async function getLinkedInScraperStatus(): Promise<LinkedInScraperStatus> {
  const installed = await isLinkedInScraperInstalled();
  const sessionFile = process.env.LINKEDIN_SESSION_FILE?.trim();
  const liAt = process.env.LINKEDIN_LI_AT?.trim();

  let hasSessionFile = false;
  if (sessionFile) {
    try {
      await fs.access(path.resolve(process.cwd(), sessionFile));
      hasSessionFile = true;
    } catch {
      hasSessionFile = false;
    }
  }

  const sessionSource = hasSessionFile ? "file" : liAt ? "cookie" : "none";
  return {
    installed,
    hasSession: sessionSource !== "none",
    sessionSource,
    vendorRepo: "https://github.com/joeyism/linkedin_scraper",
    bridgePath: getLinkedInScraperBridgePath(),
  };
}

export interface LinkedInBridgeRawOutput {
  ok: boolean;
  mode: LinkedInScrapeMode;
  items: LinkedInScrapeItem[];
  errors: string[];
}

export async function runLinkedInScraperBridge(options: {
  mode: LinkedInScrapeMode;
  keywords?: string;
  location?: string;
  targetUrl?: string;
  limit?: number;
  headless?: boolean;
  timeoutMs?: number;
}): Promise<LinkedInBridgeRawOutput> {
  const bridge = getLinkedInScraperBridgePath();
  const python = resolvePythonBin();
  const timeoutMs =
    options.timeoutMs ??
    (Number(process.env.LINKEDIN_SCRAPE_TIMEOUT_MS ?? 120_000) || 120_000);

  const args: string[] = [];
  if (python === "py" || python.endsWith("\\py.exe") || python.endsWith("/py")) {
    args.push("-3");
  }

  args.push(
    bridge,
    "--mode",
    options.mode,
    "--limit",
    String(Math.max(1, Math.min(25, options.limit ?? 10)))
  );

  if (options.keywords?.trim()) {
    args.push("--keywords", options.keywords.trim());
  }
  if (options.location?.trim()) {
    args.push("--location", options.location.trim());
  }
  if (options.targetUrl?.trim()) {
    args.push("--url", options.targetUrl.trim());
  }
  if (options.headless === false) {
    args.push("--no-headless");
  }

  return new Promise<LinkedInBridgeRawOutput>((resolve) => {
    const child = spawn(python, args, {
      cwd: process.cwd(),
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      resolve({
        ok: false,
        mode: options.mode,
        items: [],
        errors: [`LinkedIn scraper timed out after ${timeoutMs}ms`],
      });
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        ok: false,
        mode: options.mode,
        items: [],
        errors: [err.message],
      });
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      const trimmed = stdout.trim();
      const lastLine = trimmed.split(/\r?\n/).pop() || "";
      try {
        const parsed = JSON.parse(lastLine) as LinkedInBridgeRawOutput;
        resolve({
          ok: Boolean(parsed.ok),
          mode: parsed.mode ?? options.mode,
          items: Array.isArray(parsed.items) ? parsed.items : [],
          errors: Array.isArray(parsed.errors) ? parsed.errors : [],
        });
      } catch {
        resolve({
          ok: false,
          mode: options.mode,
          items: [],
          errors: [
            stderr.trim() ||
              `Bridge exited with code ${code ?? "unknown"} and non-JSON output`,
          ],
        });
      }
    });
  });
}
