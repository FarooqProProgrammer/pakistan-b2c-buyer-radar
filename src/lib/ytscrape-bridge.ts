import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export interface YtScrapeCommentSignal {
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

export interface YtScrapeBridgeResult {
  ok: boolean;
  queries?: string[];
  videosTouched?: number;
  signals: YtScrapeCommentSignal[];
  errors?: string[];
  error?: string;
}

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function getYtScrapeRoot(): string {
  return path.join(process.cwd(), "vendor", "ytscrape");
}

export function getYtScrapeBridgePath(): string {
  return path.join(getYtScrapeRoot(), "radar_bridge.py");
}

export async function isYtScrapeInstalled(): Promise<boolean> {
  try {
    await fs.access(getYtScrapeBridgePath());
    await fs.access(
      path.join(getYtScrapeRoot(), "src", "ytscrape", "__init__.py")
    );
    return true;
  } catch {
    return false;
  }
}

function resolvePythonBin(): string {
  return (
    process.env.YT_SCRAPE_PYTHON?.trim() ||
    process.env.PYTHON?.trim() ||
    (process.platform === "win32" ? "py" : "python3")
  );
}

export function buildYtScrapeQueries(
  keywords: string[],
  cities: string[],
  niches: string[] = ["ecommerce", "software"]
): string[] {
  const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
  const city =
    cities.map((c) => c.trim()).filter(Boolean).join(" ") || "Pakistan";
  const base = cleaned.slice(0, 4).join(" ") || "Pakistan";
  const nicheSet = new Set(
    (niches.length ? niches : ["ecommerce", "software"]).map((n) =>
      n.trim().toLowerCase()
    )
  );
  const queries: string[] = [];
  if (nicheSet.has("ecommerce")) {
    queries.push(`${base} ${city} buy review price`);
    queries.push(`${base} Pakistan daraz OR shopping OR unboxing`);
  }
  if (nicheSet.has("software")) {
    queries.push(`${base} ${city} developer OR freelance OR agency`);
    queries.push(`${base} Pakistan software OR saas OR website`);
  }
  return [...new Set(queries.map((q) => q.trim()).filter(Boolean))];
}

export async function runYtScrapeBridge(options: {
  keywords: string[];
  cities: string[];
  niches?: string[];
  maxVideos?: number;
  maxComments?: number;
  maxQueries?: number;
  region?: string;
  timeoutMs?: number;
}): Promise<YtScrapeBridgeResult> {
  const bridge = getYtScrapeBridgePath();
  const python = resolvePythonBin();
  const niches =
    options.niches && options.niches.length > 0
      ? options.niches
      : (process.env.YT_SCRAPE_NICHES || "ecommerce,software")
          .split(/[,\s]+/)
          .map((s) => s.trim())
          .filter(Boolean);

  const args: string[] = [];
  if (python === "py" || python.endsWith("\\py.exe") || python.endsWith("/py")) {
    args.push("-3");
  }
  const maxVideos = options.maxVideos ?? envInt("YT_SCRAPE_MAX_VIDEOS", 3);
  const maxComments = options.maxComments ?? envInt("YT_SCRAPE_MAX_COMMENTS", 25);
  const maxQueries = options.maxQueries ?? envInt("YT_SCRAPE_MAX_QUERIES", 3);
  const timeoutMs = options.timeoutMs ?? envInt("YT_SCRAPE_TIMEOUT_MS", 120_000);

  args.push(
    bridge,
    "--max-videos",
    String(maxVideos),
    "--max-comments",
    String(maxComments),
    "--max-queries",
    String(maxQueries),
    "--region",
    options.region || process.env.YT_SCRAPE_REGION?.trim() || "PK",
    "--timeout",
    String(Math.max(10, Math.floor(timeoutMs / 1000)))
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

  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];

  await new Promise<void>((resolve, reject) => {
    const child = spawn(python, args, {
      cwd: getYtScrapeRoot(),
      env: {
        ...process.env,
        PYTHONUTF8: "1",
        PYTHONPATH: path.join(getYtScrapeRoot(), "src"),
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`ytscrape bridge timed out after ${timeoutMs}ms`));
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
          `ytscrape bridge exited ${code}: ${Buffer.concat(stderr).toString("utf8").slice(0, 400)}`
        )
      );
    });
  });

  const raw = Buffer.concat(stdout).toString("utf8").trim();
  if (!raw) {
    return {
      ok: false,
      error: Buffer.concat(stderr).toString("utf8").slice(0, 400) || "Empty bridge output",
      signals: [],
    };
  }

  try {
    const parsed = JSON.parse(raw) as YtScrapeBridgeResult;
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
