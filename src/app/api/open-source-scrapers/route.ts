import { NextResponse } from "next/server";
import { getDb } from "@/db";
import {
  listOpenSourceScraperStatuses,
  runOpenSourceQuickScrape,
} from "@/modules/open-source-scrapers";

export async function GET() {
  try {
    const scrapers = await listOpenSourceScraperStatuses();
    return NextResponse.json({ scrapers });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to load open-source scrapers",
      },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      scraperId?: string;
      target?: string;
      saveToLeads?: boolean;
    };

    if (!body.scraperId?.trim()) {
      return NextResponse.json(
        { error: "scraperId is required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const result = await runOpenSourceQuickScrape(db, {
      scraperId: body.scraperId.trim(),
      target: body.target ?? "",
      saveToLeads: body.saveToLeads ?? true,
    });

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : "Open-source scrape failed",
      },
      { status: 500 }
    );
  }
}
