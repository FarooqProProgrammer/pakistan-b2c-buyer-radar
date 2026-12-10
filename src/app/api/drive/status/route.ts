import { NextResponse } from "next/server";
import { isClerkConfigured } from "@/lib/auth-config";
import { getSessionUser } from "@/lib/session";
import { DriveError, getGoogleAccess, hasDriveScope } from "@/lib/google-drive";

export async function GET() {
  if (!isClerkConfigured()) return NextResponse.json({ authEnabled: false });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { scopes } = await getGoogleAccess(user.userId);
    return NextResponse.json({
      authEnabled: true,
      googleConnected: true,
      driveGranted: hasDriveScope(scopes),
      email: user.email,
    });
  } catch (e) {
    if (e instanceof DriveError && e.code === "not_connected") {
      return NextResponse.json({ authEnabled: true, googleConnected: false, driveGranted: false, email: user.email });
    }
    throw e;
  }
}
