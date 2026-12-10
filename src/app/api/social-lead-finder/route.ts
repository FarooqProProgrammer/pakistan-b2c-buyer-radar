import { NextResponse } from "next/server";
import { getDb } from "@/db";
import type { SourceName } from "@/connectors/types";
import {
  listRecentSocialLeads,
  runSocialLeadFinder,
} from "@/modules/social-lead-finder";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      keywords?: string[];
      cities?: string[];
      sources?: SourceName[];
      minIntentScore?: number;
      watchlistId?: number;
    };

    const db = getDb();
    const result = await runSocialLeadFinder(db, {
      keywords: body.keywords,
      cities: body.cities,
      sources: body.sources,
      minIntentScore: body.minIntentScore,
      watchlistId: body.watchlistId,
      once: true,
      loop: false,
    });

    const recent = listRecentSocialLeads(db, result.watchlistId, 10);
    return NextResponse.json({ ...result, recent });
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Social lead finder failed",
      },
      { status: 500 }
    );
  }
}

export async function GET() {
  return NextResponse.json({
    module: "social-lead-finder",
    description:
      "Independent YouTube + Facebook lead hunter. POST to run once; or use CLI: pnpm run find-leads",
    defaultSources: [
      "youtube_scrape",
      "facebook_public",
      "facebook_groups",
    ],
    cli: "pnpm run find-leads -- --loop --interval 30",
  });
}
