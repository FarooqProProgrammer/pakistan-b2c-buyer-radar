"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Lets client components know whether Clerk is mounted, without reading env keys. */
const AuthEnabledContext = createContext(false);

export function AuthEnabledProvider({
  enabled,
  children,
}: {
  enabled: boolean;
  children: ReactNode;
}) {
  return (
    <AuthEnabledContext.Provider value={enabled}>
      {children}
    </AuthEnabledContext.Provider>
  );
}

export function useAuthEnabled(): boolean {
  return useContext(AuthEnabledContext);
}
