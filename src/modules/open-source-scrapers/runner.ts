import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { rawSignals, watchlists } from "@/db/schema";
import { runSignalScore } from "@/inngest/pipeline";
import { OPEN_SOURCE_SCRAPERS, type OpenSourceScraperDef } from "./catalog";

export interface OpenSourceScraperStatus extends OpenSourceScraperDef {
  installed: boolean;
  statusLabel: string;
}

function resolvePythonBin(): string {
  return (
    process.env.PYTHON?.trim() ||
    (process.platform === "win32" ? "py" : "python3")
  );
}

async function checkPythonModules(modules: string[]): Promise<Set<string>> {
  if (modules.length === 0) return new Set();
  const python = resolvePythonBin();
  const args: string[] = [];
  if (python === "py" || python.endsWith("\\py.exe") || python.endsWith("/py")) {
    args.push("-3");
  }
  const script = `import importlib.util, json; mods=${JSON.stringify(modules)}; print(json.dumps([m for m in mods if importlib.util.find_spec(m) is not None]))`;
  args.push("-c", script);

  return new Promise((resolve) => {
    const child = spawn(python, args, {
      cwd: process.cwd(),
      stdio: ["ignore", "pipe", "ignore"],
    });
    let stdout = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(new Set());
    }, 5000);

    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", () => {
      clearTimeout(timer);
      resolve(new Set());
    });
    child.on("close", () => {
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim()) as string[];
        resolve(new Set(Array.isArray(parsed) ? parsed : []));
      } catch {
        resolve(new Set());
      }
    });
  });
}

async function hasNodePackage(pkg: string): Promise<boolean> {
  try {
    await fs.access(path.join(process.cwd(), "node_modules", pkg));
    return true;
  } catch {
    return false;
  }
}

export async function listOpenSourceScraperStatuses(): Promise<
  OpenSourceScraperStatus[]
> {
  const pyMods = OPEN_SOURCE_SCRAPERS.map((s) => s.pythonModule).filter(
    (m): m is string => Boolean(m)
  );
  const installedPy = await checkPythonModules(pyMods);

  const results: OpenSourceScraperStatus[] = [];
  for (const def of OPEN_SOURCE_SCRAPERS) {
    let installed = false;
    if (def.pythonModule && installedPy.has(def.pythonModule)) {
      installed = true;
    } else if (def.npmPackage && (await hasNodePackage(def.npmPackage))) {
      installed = true;
    } else if (
      def.id === "firecrawl" &&
      (process.env.FIRECRAWL_API_URL?.trim() ||
        process.env.FIRECRAWL_API_KEY?.trim())
    ) {
      installed = true;
    } else if (
      def.id === "social-media-scraper" &&
      process.env.SOCIAL_MEDIA_SCRAPER_URL?.trim()
    ) {
      installed = true;
    }

    const statusLabel = installed
      ? "Ready"
      : def.id === "crawlee"
        ? "Built-in HTTP/Playwright Fallback"
        : def.envVarHint
          ? "Needs Config / Self-Host"
          : "Install Required";

    results.push({
      ...def,
      installed,
      statusLabel,
    });
  }

  return results;
}

function stripHtmlToText(html: string): { title: string; body: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 2500);
  return { title: title || "Scraped Page", body };
}

function ensureOpenSourceWatchlist(db: AppDatabase): number {
  const name = "Open-Source Scrapers";
  const existing = db
    .select({ id: watchlists.id })
    .from(watchlists)
    .where(eq(watchlists.name, name))
    .get();
  if (existing) return existing.id;

  const created = db
    .insert(watchlists)
    .values({
      name,
      keywordsJson: JSON.stringify(["ecommerce", "buy", "price", "shopify"]),
      citiesJson: JSON.stringify(["Karachi", "Lahore", "Islamabad"]),
      sourcesJson: JSON.stringify(["public_web"]),
      minIntentScore: 40,
      isActive: true,
      pollIntervalMinutes: 60,
    })
    .returning({ id: watchlists.id })
    .get();
  return created.id;
}

export async function runOpenSourceQuickScrape(
  db: AppDatabase,
  options: {
    scraperId: string;
    target: string;
    saveToLeads?: boolean;
  }
): Promise<{
  ok: boolean;
  scraperId: string;
  items: Array<{
    externalId: string;
    url: string;
    title: string;
    body: string;
  }>;
  signalsCreated: number;
  leadsCreated: number;
  errors: string[];
}> {
  const def = OPEN_SOURCE_SCRAPERS.find((s) => s.id === options.scraperId);
  if (!def) {
    return {
      ok: false,
      scraperId: options.scraperId,
      items: [],
      signalsCreated: 0,
      leadsCreated: 0,
      errors: [`Unknown scraper: ${options.scraperId}`],
    };
  }

  const target = options.target.trim() || def.defaultTargetHint;
  const items: Array<{
    externalId: string;
    url: string;
    title: string;
    body: string;
  }> = [];
  const errors: string[] = [];

  // Firecrawl API if configured
  if (def.id === "firecrawl" && process.env.FIRECRAWL_API_URL?.trim()) {
    try {
      const apiBase = process.env.FIRECRAWL_API_URL.replace(/\/+$/, "");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (process.env.FIRECRAWL_API_KEY?.trim()) {
        headers.Authorization = `Bearer ${process.env.FIRECRAWL_API_KEY.trim()}`;
      }
      const res = await fetch(`${apiBase}/v1/scrape`, {
        method: "POST",
        headers,
        body: JSON.stringify({ url: target, formats: ["markdown"] }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        data?: { markdown?: string; metadata?: { title?: string } };
        error?: string;
      };
      if (!res.ok || !json.success) {
        errors.push(json.error || `Firecrawl HTTP ${res.status}`);
      } else {
        const md = (json.data?.markdown || "").slice(0, 2500);
        const hash = crypto
          .createHash("sha1")
          .update(target)
          .digest("hex")
          .slice(0, 14);
        items.push({
          externalId: `os_firecrawl_${hash}`,
          url: target,
          title: json.data?.metadata?.title || target,
          body: md,
        });
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : "Firecrawl failed");
    }
  } else if (target.startsWith("http://") || target.startsWith("https://")) {
    try {
      const res = await fetch(target, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        },
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        errors.push(`Target returned HTTP ${res.status}`);
      } else {
        const html = await res.text();
        const { title, body } = stripHtmlToText(html);
        const hash = crypto
          .createHash("sha1")
          .update(`${def.id}:${target}`)
          .digest("hex")
          .slice(0, 14);
        items.push({
          externalId: `os_${def.id}_${hash}`,
          url: target,
          title,
          body,
        });
      }
    } catch (err) {
      errors.push(
        err instanceof Error ? err.message : "Failed to fetch target URL"
      );
    }
  } else {
    errors.push(
      `Install ${def.name} (${def.installCmd}) or provide a full https:// URL to scrape.`
    );
  }

  let signalsCreated = 0;
  let leadsCreated = 0;

  if (options.saveToLeads !== false && items.length > 0) {
    const watchlistId = ensureOpenSourceWatchlist(db);
    for (const item of items) {
      const existing = db
        .select({ id: rawSignals.id })
        .from(rawSignals)
        .where(
          and(
            eq(rawSignals.source, "public_web"),
            eq(rawSignals.externalId, item.externalId)
          )
        )
        .get();

      let rawSignalId = existing?.id;
      if (!rawSignalId) {
        const inserted = db
          .insert(rawSignals)
          .values({
            source: "public_web",
            externalId: item.externalId,
            url: item.url,
            authorHandle: def.name,
            title: item.title,
            body: item.body || item.title,
            publishedAt: new Date().toISOString(),
          })
          .returning({ id: rawSignals.id })
          .get();
        rawSignalId = inserted.id;
        signalsCreated += 1;
      }

      const { leadId } = await runSignalScore(db, { watchlistId, rawSignalId });
      if (leadId) leadsCreated += 1;
    }
  }

  return {
    ok: items.length > 0 && errors.length === 0,
    scraperId: def.id,
    items,
    signalsCreated,
    leadsCreated,
    errors,
  };
}
