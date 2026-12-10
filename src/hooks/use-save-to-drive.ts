"use client";

import { useState } from "react";
import { useAuthEnabled } from "@/components/AuthFlag";

/** One-click CSV upload to Drive. `enabled` is false when sign-in is off. */
export function useSaveToDrive() {
  const enabled = useAuthEnabled();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [title, setTitle] = useState("");

  async function save() {
    setState("busy");
    const res = await fetch("/api/drive/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "leads_csv" }),
    });
    const body = (await res.json()) as { error?: string };
    setTitle(res.ok ? "Saved to Drive" : (body.error ?? "Failed"));
    setState(res.ok ? "done" : "error");
    setTimeout(() => setState("idle"), 4000);
  }

  const label =
    state === "busy"
      ? "Saving…"
      : state === "done"
        ? "Saved"
        : state === "error"
          ? "Drive: see Settings"
          : "Save to Drive";

  return { enabled, state, label, title, busy: state === "busy", save };
}
