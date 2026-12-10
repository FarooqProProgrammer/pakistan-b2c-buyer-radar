import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export interface RidyFbPost {
  url: string | null;
  group_url: string | null;
  author_name: string | null;
  created_at: string | null;
  text: string | null;
  reaction_count: number | null;
  comment_count: number | null;
  share_count: number | null;
}

export function getRidyScraperRoot(): string {
  return path.join(process.cwd(), "vendor", "facebook-public-group-scraper");
}

export function parseFbGroupUrls(raw?: string | null): string[] {
  if (!raw?.trim()) return [];
  return raw
    .split(/[\n,]+/)
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\/(www\.)?facebook\.com\/groups\//i.test(u));
}

export function mapRidyPostsToSignals(
  posts: RidyFbPost[],
  keywords: string[],
  cities: string[]
): Array<{
  externalId: string;
  url: string;
  authorHandle: string;
  title: string;
  body: string;
  publishedAt: string;
}> {
  const terms = [...keywords, ...cities]
    .map((k) => k.trim())
    .filter(Boolean);
  const termRe =
    terms.length > 0
      ? new RegExp(
          terms
            .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
            .join("|"),
          "i"
        )
      : null;

  const out: Array<{
    externalId: string;
    url: string;
    authorHandle: string;
    title: string;
    body: string;
    publishedAt: string;
  }> = [];

  for (const post of posts) {
    const text = (post.text ?? "").trim();
    const url = (post.url ?? "").trim();
    if (!text || !url) continue;

    const haystack = `${text} ${post.author_name ?? ""}`;
    // If watchlist keywords/cities are set, keep posts that match any term.
    // If none set, keep all scraped posts from the configured public groups.
    if (termRe && !termRe.test(haystack)) continue;

    const idMatch = url.match(/\/posts\/(\d+)/i) || url.match(/story_fbid=(\d+)/i);
    const externalId = idMatch?.[1] ?? Buffer.from(url).toString("base64url").slice(0, 48);
    const publishedAt = post.created_at
      ? new Date(post.created_at).toISOString()
      : new Date().toISOString();

    out.push({
      externalId: `fbgrp_${externalId}`,
      url,
      authorHandle: post.author_name?.trim() || "fb-group",
      title: text.slice(0, 120),
      body: text,
      publishedAt: Number.isNaN(Date.parse(publishedAt))
        ? new Date().toISOString()
        : publishedAt,
    });
  }

  return out;
}

async function readPostsFromOutputDir(outputDir: string): Promise<RidyFbPost[]> {
  const candidates = [
    path.join(outputDir, "output.json"),
    path.join(outputDir, "posts.json"),
  ];

  for (const file of candidates) {
    try {
      const raw = await fs.readFile(file, "utf8");
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        return parsed as RidyFbPost[];
      }
      if (
        parsed &&
        typeof parsed === "object" &&
        Array.isArray((parsed as { posts?: unknown }).posts)
      ) {
        return (parsed as { posts: RidyFbPost[] }).posts;
      }
    } catch {
      // try next
    }
  }

  return [];
}

export async function runRidyPublicGroupScrape(options: {
  groupUrl: string;
  maxPosts?: number;
  cookiesFile?: string | null;
  timeoutMs?: number;
  outputDir?: string;
}): Promise<{ posts: RidyFbPost[]; outputDir: string; stderr: string }> {
  const scraperRoot = getRidyScraperRoot();
  const entry = path.join(scraperRoot, "src", "index.js");
  const groupSlug =
    options.groupUrl.match(/\/groups\/([^/?#]+)/i)?.[1]?.replace(/\W+/g, "_") ||
    "group";
  const outputDir =
    options.outputDir ||
    path.join(process.cwd(), "data", "fb-group-scraper", groupSlug);
  const maxPosts = Math.max(1, Math.min(100, options.maxPosts ?? 20));
  const timeoutMs = options.timeoutMs ?? 120_000;

  await fs.mkdir(outputDir, { recursive: true });

  const args = [
    entry,
    "--no-proxy",
    "--url",
    options.groupUrl,
    "--max-posts",
    String(maxPosts),
    "--output-dir",
    outputDir,
    "--headless",
    "true",
  ];

  if (options.cookiesFile?.trim()) {
    args.push("--cookies-file", path.resolve(options.cookiesFile.trim()));
  }

  const stderrChunks: Buffer[] = [];

  await new Promise<void>((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: scraperRoot,
      env: {
        ...process.env,
        GROUP_URL: options.groupUrl,
        MAX_POSTS: String(maxPosts),
        HEADLESS: "true",
        COOKIES_FILE: options.cookiesFile?.trim() || "",
        // Disable Gemini analyzer side effects
        GEMINI_API_KEY: "",
      },
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error(`Ridy FB scraper timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stderr?.on("data", (chunk: Buffer) => stderrChunks.push(chunk));
    child.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) {
        resolve();
        return;
      }
      reject(
        new Error(
          `Ridy FB scraper exited with code ${code}: ${Buffer.concat(stderrChunks).toString("utf8").slice(0, 500)}`
        )
      );
    });
  });

  const posts = await readPostsFromOutputDir(outputDir);
  return {
    posts,
    outputDir,
    stderr: Buffer.concat(stderrChunks).toString("utf8"),
  };
}

export async function isRidyScraperInstalled(): Promise<boolean> {
  try {
    await fs.access(path.join(getRidyScraperRoot(), "src", "index.js"));
    await fs.access(
      path.join(getRidyScraperRoot(), "node_modules", "playwright", "package.json")
    );
    return true;
  } catch {
    return false;
  }
}
