import Link from "next/link";
import { SignOutButton } from "@clerk/nextjs";
import { isClerkConfigured } from "@/lib/auth-config";

export default function AccessDeniedPage() {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <h1 className="text-2xl font-semibold tracking-tight">No access</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        This Google account is not on the allowed list for Buyer Radar. Ask the
        owner to add your email, or sign in with a different account.
      </p>
      {isClerkConfigured() ? (
        <SignOutButton redirectUrl="/sign-in">
          <button className="rounded-md border px-3 py-1.5 text-sm">
            Sign out
          </button>
        </SignOutButton>
      ) : (
        <Link href="/" className="text-sm text-primary underline">
          Back to the app
        </Link>
      )}
    </main>
  );
}
