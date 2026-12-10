import { NextResponse } from "next/server";
import type { NextFetchEvent, NextRequest } from "next/server";
import {
  clerkClient,
  clerkMiddleware,
  createRouteMatcher,
} from "@clerk/nextjs/server";
import {
  PUBLIC_ROUTE_PATTERNS,
  allowedEmails,
  isClerkConfigured,
  isEmailAllowed,
} from "@/lib/auth-config";

const isPublicRoute = createRouteMatcher(PUBLIC_ROUTE_PATTERNS);
const isApiRoute = createRouteMatcher(["/api(.*)"]);

// Best-effort cache so the allowlist does not cost a Clerk API call per request.
const emailCache = new Map<string, { email: string | null; at: number }>();
const EMAIL_TTL_MS = 5 * 60_000;

async function primaryEmail(userId: string): Promise<string | null> {
  const hit = emailCache.get(userId);
  if (hit && Date.now() - hit.at < EMAIL_TTL_MS) return hit.email;
  const client = await clerkClient();
  const user = await client.users.getUser(userId);
  const email =
    user.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
      ?.emailAddress ?? null;
  emailCache.set(userId, { email, at: Date.now() });
  return email;
}

const guarded = clerkMiddleware(async (auth, req) => {
  if (isPublicRoute(req)) return;

  const { userId, redirectToSignIn } = await auth();
  if (!userId) {
    if (isApiRoute(req)) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }
    return redirectToSignIn({ returnBackUrl: req.url });
  }

  const allowlist = allowedEmails();
  if (allowlist.length > 0) {
    const email = await primaryEmail(userId);
    if (!isEmailAllowed(email, allowlist)) {
      if (isApiRoute(req)) {
        return NextResponse.json({ error: "Not allowed" }, { status: 403 });
      }
      return NextResponse.redirect(new URL("/access-denied", req.url));
    }
  }
});

export default function proxy(req: NextRequest, evt: NextFetchEvent) {
  if (!isClerkConfigured()) return NextResponse.next();
  return guarded(req, evt);
}

export const config = {
  matcher: [
    // Skip Next.js internals and static files, always run for API routes.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
