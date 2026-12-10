/** Auth is opt-in: with no Clerk keys the app runs open, as it did before. */
export function isClerkConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY?.trim() &&
      process.env.CLERK_SECRET_KEY?.trim()
  );
}

/** Google Drive scope that only touches files this app created (least privilege). */
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";

/** Routes reachable without signing in. */
export const PUBLIC_ROUTE_PATTERNS = [
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/access-denied",
  // Public marketing pages
  "/welcome",
  "/pricing",
  // Inngest calls this server-to-server and signs its requests.
  "/api/inngest(.*)",
];

/** ALLOWED_EMAILS="a@x.com, b@y.com" restricts who may use the app after Google sign-in. */
export function parseAllowedEmails(raw: string | undefined): string[] {
  return (raw ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function allowedEmails(): string[] {
  return parseAllowedEmails(process.env.ALLOWED_EMAILS);
}

/** Empty allowlist means everyone who can sign in is allowed. */
export function isEmailAllowed(
  email: string | null | undefined,
  allowlist: string[] = allowedEmails()
): boolean {
  if (allowlist.length === 0) return true;
  if (!email) return false;
  return allowlist.includes(email.trim().toLowerCase());
}
