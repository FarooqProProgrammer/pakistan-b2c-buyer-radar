"use client";

import { Show, SignInButton, UserButton } from "@clerk/nextjs";
import { useAuthEnabled } from "@/components/AuthFlag";

/** Account menu (profile, sign out). Renders nothing when auth is not configured. */
export function UserMenu() {
  const enabled = useAuthEnabled();
  if (!enabled) return null;
  return (
    <Show when="signed-in" fallback={<SignInButton />}>
      <UserButton />
    </Show>
  );
}
