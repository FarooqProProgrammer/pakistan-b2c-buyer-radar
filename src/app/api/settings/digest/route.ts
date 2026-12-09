import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { runDailyDigest } from "@/inngest/pipeline";

export async function POST() {
  const result = await runDailyDigest(getDb());
  return NextResponse.json(result);
}
