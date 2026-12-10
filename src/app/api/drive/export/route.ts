import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { buildBackupJson, buildLeadsCsv } from "@/lib/exports";
import { ensureAppFolder, uploadFile } from "@/lib/google-drive";
import { withDrive } from "@/lib/drive-route";

export async function POST(req: NextRequest) {
  const { kind } = (await req.json().catch(() => ({}))) as { kind?: string };
  if (kind !== "leads_csv" && kind !== "backup") {
    return NextResponse.json({ error: "kind must be leads_csv or backup" }, { status: 400 });
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  return withDrive(async ({ access }) => {
    const folder = await ensureAppFolder(access.token);
    const db = getDb();
    const file =
      kind === "leads_csv"
        ? await uploadFile(access.token, folder, `leads-${stamp}.csv`, "text/csv", buildLeadsCsv(db))
        : await uploadFile(access.token, folder, `backup-${stamp}.json`, "application/json", buildBackupJson(db));
    return { file };
  });
}
