import { auth, currentUser } from "@clerk/nextjs/server";
import { isClerkConfigured } from "@/lib/auth-config";

export interface SessionUser {
  userId: string;
  email: string | null;
  name: string | null;
}

/** The signed-in user, or a single "local" user when auth is not configured. */
export async function getSessionUser(): Promise<SessionUser | null> {
  if (!isClerkConfigured()) {
    return { userId: "local", email: null, name: "Local user" };
  }
  const { userId } = await auth();
  if (!userId) return null;
  const user = await currentUser();
  const email =
    user?.emailAddresses.find((e) => e.id === user.primaryEmailAddressId)
      ?.emailAddress ?? null;
  return {
    userId,
    email,
    name: [user?.firstName, user?.lastName].filter(Boolean).join(" ") || null,
  };
}
