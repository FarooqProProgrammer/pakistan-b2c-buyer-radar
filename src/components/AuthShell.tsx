import Link from "next/link";
import type { ReactNode } from "react";

/** Centered frame for the Clerk sign-in / sign-up widgets. */
export function AuthShell({
  title,
  configured,
  children,
}: {
  title: string;
  configured: boolean;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-[100dvh] flex-col items-center justify-center gap-6 bg-background p-6">
      <div className="text-center">
        <p className="font-mono text-[11px] tracking-wider uppercase text-muted-foreground">
          Pakistan B2C Buyer Radar
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">{title}</h1>
      </div>
      {configured ? (
        children
      ) : (
        <div className="max-w-md rounded-xl border border-border/80 bg-card p-5 text-sm text-muted-foreground">
          <p className="font-medium text-foreground">Sign-in is not set up yet</p>
          <p className="mt-1">
            Add <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
            <code>CLERK_SECRET_KEY</code> to <code>.env.local</code> and restart.
            Until then the app runs without login.
          </p>
          <Link href="/" className="mt-3 inline-block text-primary underline">
            Continue without sign-in
          </Link>
        </div>
      )}
    </main>
  );
}
