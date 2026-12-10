import { NextResponse } from "next/server";
import { isClerkConfigured } from "@/lib/auth-config";
import { getSessionUser } from "@/lib/session";
import { DriveError, getGoogleAccess, hasDriveScope, type GoogleAccess } from "@/lib/google-drive";

type Ctx = { userId: string; access: GoogleAccess };

/** Shared guard + error mapping for the /api/drive/* routes. */
export async function withDrive(
  fn: (ctx: Ctx) => Promise<unknown>,
  opts: { requireAccess?: boolean } = {}
) {
  if (!isClerkConfigured()) {
    return NextResponse.json(
      { error: "Sign-in is not configured. Add Clerk keys to enable Google Drive.", code: "auth_disabled" },
      { status: 503 }
    );
  }
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const access = await getGoogleAccess(user.userId);
    if (opts.requireAccess !== false) {
      
      if (!hasDriveScope(access.scopes)) {
        throw new DriveError("missing_scope", "Drive permission not granted yet.", 403);
      }
    }
    return NextResponse.json(await fn({ userId: user.userId, access }));
  } catch (e) {
    if (e instanceof DriveError) {
      return NextResponse.json({ error: e.message, code: e.code }, { status: e.status });
    }
    throw e;
  }
}
