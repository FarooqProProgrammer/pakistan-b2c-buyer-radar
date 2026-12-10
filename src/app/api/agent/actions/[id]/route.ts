import { NextResponse } from "next/server";
import { approve, reject } from "@/ai/gate";
import { getAction } from "@/ai/store";
import { getDb } from "@/db";

/** The operator's answer to an approval card. */
export async function POST(req: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id);
  const body = await req.json().catch(() => ({}));
  const decision = body?.decision;
  if (decision !== "approve" && decision !== "reject") {
    return NextResponse.json({ error: "decision must be approve or reject" }, { status: 400 });
  }

  const db = getDb();
  const decided = decision === "approve" ? await approve(db, id) : reject(db, id);
  if (!decided) {
    return NextResponse.json({ error: "This card was already decided" }, { status: 409 });
  }
  return NextResponse.json({ action: getAction(db, id) });
}
