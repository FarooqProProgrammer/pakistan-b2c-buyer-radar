import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  getLinkedInScraperStatus,
  listRecentLinkedInLeads,
  runLinkedInScraper,
  type LinkedInScrapeMode,
} from "@/modules/linkedin-scraper";

const VALID_MODES = new Set<LinkedInScrapeMode>([
  "jobs",
  "company_posts",
  "company",
  "person",
]);

export async function GET() {
  try {
    const db = getDb();
    const status = await getLinkedInScraperStatus();
    const recentLeads = listRecentLinkedInLeads(db, 25);
    return NextResponse.json({
      module: "linkedin-scraper",
      status,
      recentLeads,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load LinkedIn scraper status",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      mode?: LinkedInScrapeMode;
      keywords?: string;
      location?: string;
      targetUrl?: string;
      limit?: number;
      saveToLeads?: boolean;
    };

    const mode: LinkedInScrapeMode =
      body.mode && VALID_MODES.has(body.mode) ? body.mode : "jobs";

    if (mode !== "jobs" && !body.targetUrl?.trim()) {
      return NextResponse.json(
        { error: `A LinkedIn URL is required for ${mode} mode.` },
        { status: 400 }
      );
    }

    const db = getDb();
    const result = await runLinkedInScraper(db, {
      mode,
      keywords: body.keywords,
      location: body.location,
      targetUrl: body.targetUrl,
      limit: body.limit,
      saveToLeads: body.saveToLeads ?? true,
    });

    const recentLeads = listRecentLinkedInLeads(db, 25);
    return NextResponse.json({ ...result, recentLeads });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "LinkedIn scraper run failed",
      },
      { status: 500 }
    );
  }
}
