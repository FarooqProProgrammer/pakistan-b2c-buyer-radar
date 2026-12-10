import { getDb } from "@/db";
import type { SourceName } from "@/connectors/types";
import { loadProjectEnv } from "./load-env";
import {
  DEFAULT_SOCIAL_SOURCES,
  resolveSocialLeadFinderOptions,
} from "./config";
import { listRecentSocialLeads, runSocialLeadFinder } from "./runner";

function parseArgs(argv: string[]) {
  const out: {
    loop?: boolean;
    once?: boolean;
    interval?: number;
    keywords?: string[];
    cities?: string[];
    sources?: SourceName[];
    minScore?: number;
    watchlistId?: number;
  } = {};

  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = argv[i + 1];
    if (a === "--loop") out.loop = true;
    else if (a === "--once") out.once = true;
    else if (a === "--interval" && next) {
      out.interval = Number(next);
      i++;
    } else if (a === "--keywords" && next) {
      out.keywords = next.split(",").map((s) => s.trim()).filter(Boolean);
      i++;
    } else if (a === "--cities" && next) {
      out.cities = next.split(",").map((s) => s.trim()).filter(Boolean);
      i++;
    } else if (a === "--sources" && next) {
      out.sources = next
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean) as SourceName[];
      i++;
    } else if (a === "--min-score" && next) {
      out.minScore = Number(next);
      i++;
    } else if (a === "--watchlist-id" && next) {
      out.watchlistId = Number(next);
      i++;
    } else if (a === "--help" || a === "-h") {
      printHelp();
      process.exit(0);
    }
  }
  return out;
}

function printHelp() {
  console.log(`Social Lead Finder — independent YT + Facebook lead hunter

Usage:
  pnpm run find-leads
  pnpm run find-leads -- --loop --interval 30
  pnpm run find-leads -- --keywords "laptop,shopify,website" --cities "Lahore,Karachi"
  pnpm run find-leads -- --sources youtube_scrape,facebook_public,facebook_groups

Env:
  SOCIAL_FINDER_KEYWORDS, SOCIAL_FINDER_CITIES, SOCIAL_FINDER_SOURCES
  SOCIAL_FINDER_MIN_SCORE, SOCIAL_FINDER_INTERVAL_MINUTES
  FB_GROUP_URLS (for facebook_groups), YT_SCRAPE_* (for youtube_scrape)
`);
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

async function main() {
  loadProjectEnv();
  const args = parseArgs(process.argv.slice(2));
  const options = resolveSocialLeadFinderOptions({
    loop: args.loop,
    once: args.once ?? !args.loop,
    intervalMinutes: args.interval,
    keywords: args.keywords,
    cities: args.cities,
    sources: args.sources ?? DEFAULT_SOCIAL_SOURCES,
    minIntentScore: args.minScore,
    watchlistId: args.watchlistId,
  });

  const db = getDb();
  console.log(
    `[social-lead-finder] starting | sources=${options.sources.join(",")} | keywords=${options.keywords.slice(0, 5).join("|")} | loop=${options.loop}`
  );

  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const result = await runSocialLeadFinder(db, options);
      console.log(
        `[social-lead-finder] done | watchlist=#${result.watchlistId} | signals=${result.signalsQueued} | leads=${result.leadsCreated}`
      );
      if (result.leadIds.length) {
        const recent = listRecentSocialLeads(db, result.watchlistId, 5);
        for (const lead of recent) {
          console.log(
            `  lead #${lead.id} score=${lead.intentScore} ${lead.product ?? "?"} @ ${lead.city ?? "PK"} [${lead.status}]`
          );
        }
      }
    } catch (err) {
      console.error(
        "[social-lead-finder] error:",
        err instanceof Error ? err.message : err
      );
    }

    if (!options.loop) break;
    const waitMs = Math.max(1, options.intervalMinutes) * 60_000;
    console.log(
      `[social-lead-finder] sleeping ${options.intervalMinutes}m before next run…`
    );
    await sleep(waitMs);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
