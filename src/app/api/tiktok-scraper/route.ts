import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  getTikTokScraperStatus,
  listRecentTikTokLeads,
  runTikTokScraper,
} from "@/modules/tiktok-scraper";

function splitList(raw: unknown): string[] | undefined {
  if (Array.isArray(raw)) {
    return raw.map(String).map((s) => s.trim()).filter(Boolean);
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return undefined;
}

export async function GET() {
  try {
    const db = getDb();
    const status = await getTikTokScraperStatus();
    const recentLeads = listRecentTikTokLeads(db, 25);
    return NextResponse.json({
      module: "tiktok-scraper",
      status,
      recentLeads,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load TikTok scraper status",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      keywords?: string[] | string;
      cities?: string[] | string;
      maxVideos?: number;
      maxPosts?: number;
      maxComments?: number;
      maxQueries?: number;
      headed?: boolean;
      saveToLeads?: boolean;
    };

    const db = getDb();
    const result = await runTikTokScraper(db, {
      keywords: splitList(body.keywords),
      cities: splitList(body.cities),
      maxVideos: body.maxVideos ?? body.maxPosts,
      maxComments: body.maxComments,
      maxQueries: body.maxQueries,
      headed: body.headed,
      saveToLeads: body.saveToLeads ?? true,
    });

    const recentLeads = listRecentTikTokLeads(db, 25);
    return NextResponse.json({ ...result, recentLeads });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "TikTok scraper run failed",
      },
      { status: 500 }
    );
  }
}
