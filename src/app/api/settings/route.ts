import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { alertConfigs, jobRuns } from "@/db/schema";
import { listConnectorStatuses } from "@/connectors/registry";

export async function GET() {
  const db = getDb();
  const connectors = listConnectorStatuses();
  const recentRuns = db
    .select()
    .from(jobRuns)
    .orderBy(desc(jobRuns.startedAt))
    .limit(20)
    .all();
  const alerts = db
    .select()
    .from(alertConfigs)
    .orderBy(desc(alertConfigs.createdAt))
    .all();

  return NextResponse.json({
    connectors,
    jobRuns: recentRuns,
    alertConfigs: alerts,
  });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const channel = typeof body.channel === "string" ? body.channel.trim() : "";
    const target = typeof body.target === "string" ? body.target.trim() : "";
    const minScore =
      typeof body.minScore === "number"
        ? Math.min(100, Math.max(0, Math.round(body.minScore)))
        : 70;
    const isEnabled = body.isEnabled !== false;

    if (!["telegram", "webhook"].includes(channel) || !target) {
      return NextResponse.json(
        { error: "channel (telegram|webhook) and target are required" },
        { status: 400 }
      );
    }

    const db = getDb();
    const existing = db
      .select()
      .from(alertConfigs)
      .where(eq(alertConfigs.channel, channel))
      .get();

    if (existing) {
      const updated = db
        .update(alertConfigs)
        .set({ target, minScore, isEnabled })
        .where(eq(alertConfigs.id, existing.id))
        .returning()
        .get();
      return NextResponse.json({ alertConfig: updated });
    }

    const created = db
      .insert(alertConfigs)
      .values({ channel, target, minScore, isEnabled })
      .returning()
      .get();
    return NextResponse.json({ alertConfig: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }
}
