import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { getSourceHealth } from "@/inngest/pipeline";

export async function GET() {
  const sources = getSourceHealth(getDb());
  const problems = sources.filter(
    (s) => s.status === "down" || s.status === "degraded"
  );
  return NextResponse.json({ sources, problems });
}
