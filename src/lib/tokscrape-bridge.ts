import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export interface TtScrapeCommentSignal {
  externalId: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
  publishedAt: string | null;
  videoId?: string;
  videoTitle?: string | null;
  isReply?: boolean;
}

export interface TtScrapeBridgeResult {
  ok: boolean;
  queries?: string[];
  videosTouched?: number;
  signals: TtScrapeCommentSignal[];
  errors?: string[];
  error?: string;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function getTtScrapeRoot(): string {
  return path.join(process.cwd(), "vendor", "tokscrape");
}

export function getTtScrapeBridgePath(): string {
  return path.join(getTtScrapeRoot(), "radar_bridge.py");
}

export async function isTtScrapeInstalled(): Promise<boolean> {
  try {
    await fs.access(getTtScrapeBridgePath());
    await fs.access(
      path.join(getTtScrapeRoot(), "src", "tokscrape", "__init__.py")
    );
    return true;
  } catch {
    return false;
  }
}

function resolvePythonBin(): string {
  return (
    process.env.TT_SCRAPE_PYTHON?.trim() ||
    process.env.YT_SCRAPE_PYTHON?.trim() ||
    process.env.PYTHON?.trim() ||
    (process.platform === "win32" ? "py" : "python3")
  );
}

export async function runTtScrapeBridge(options: {
  keywords: string[];
  cities: string[];
  niches?: string[];
  maxVideos?: number;
  maxComments?: number;
  maxQueries?: number;
  timeoutMs?: number;
  headed?: boolean;
  proxy?: string;
}): Promise<TtScrapeBridgeResult> {
  const bridge = getTtScrapeBridgePath();
  const python = resolvePythonBin();
  const niches =
    options.niches && options.niches.length > 0
      ? options.niches
      : (process.env.TT_SCRAPE_NICHES || "ecommerce,software")
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);

  const args: string[] = [];
  if (python === "py" || python.endsWith("\\py.exe") || python.endsWith("/py")) {
    args.push("-3");
  }

  const maxVideos = options.maxVideos ?? envInt("TT_SCRAPE_MAX_VIDEOS", 5);
  const maxComments =
    options.maxComments ?? envInt("TT_SCRAPE_MAX_COMMENTS", 20);
  const maxQueries = options.maxQueries ?? envInt("TT_SCRAPE_MAX_QUERIES", 3);
  const timeoutMs =
    options.timeoutMs ?? envInt("TT_SCRAPE_TIMEOUT_MS", 180_000);
  const headed =
    options.headed ??
    (process.env.TT_SCRAPE_HEADED === "1" ||
      process.env.TT_SCRAPE_HEADED === "true");
  const proxy =
    options.proxy?.trim() ||
    process.env.TIKTOK_PROXY?.trim() ||
    process.env.TT_SCRAPE_PROXY?.trim() ||
    "";

  args.push(
    bridge,
    "--max-videos",
    String(maxVideos),
    "--max-comments",
    String(maxComments),
    "--max-queries",
    String(maxQueries),
    "--timeout",
    String(Math.max(15, Math.floor(timeoutMs / 1000)))
  );

  if (options.keywords.length) {
    args.push("--keywords", ...options.keywords.slice(0, 8));
  }
  if (options.cities.length) {
    args.push("--cities", ...options.cities.slice(0, 6));
  }
  if (niches.length) {
    args.push("--niches", ...niches);
  }
  if (headed) args.push("--headed");
  if (proxy) args.push("--proxy", proxy);

  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];

  const browsersPath =
    process.env.PLAYWRIGHT_BROWSERS_PATH?.trim() ||
    (process.platform === "win32"
      ? path.join(
          process.env.LOCALAPPDATA ||
            path.join(process.env.USERPROFILE || "", "AppData", "Local"),
          "ms-playwright"
        )
      : undefined);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(python, args, {
      cwd: getTtScrapeRoot(),
      env: {
        ...process.env,
        PYTHONUTF8: "1",
        PYTHONPATH: path.join(getTtScrapeRoot(), "src"),
        ...(browsersPath
          ? { PLAYWRIGHT_BROWSERS_PATH: browsersPath }
          : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`tokscrape bridge timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout?.on("data", (c: Buffer) => stdout.push(c));
    child.stderr?.on("data", (c: Buffer) => stderr.push(c));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 || stdout.length > 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `tokscrape bridge exited ${code}: ${Buffer.concat(stderr).toString("utf8").slice(0, 400)}`
        )
      );
    });
  });

  const raw = Buffer.concat(stdout).toString("utf8").trim();
  if (!raw) {
    return {
      ok: false,
      error:
        Buffer.concat(stderr).toString("utf8").slice(0, 400) ||
        "Empty bridge output",
      signals: [],
    };
  }

  try {
    const parsed = JSON.parse(raw) as TtScrapeBridgeResult;
    return {
      ok: Boolean(parsed.ok),
      queries: parsed.queries,
      videosTouched: parsed.videosTouched,
      signals: Array.isArray(parsed.signals) ? parsed.signals : [],
      errors: parsed.errors,
      error: parsed.error,
    };
  } catch {
    return {
      ok: false,
      error: `Invalid JSON from bridge: ${raw.slice(0, 200)}`,
      signals: [],
    };
  }
}
