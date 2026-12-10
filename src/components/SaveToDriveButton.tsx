"use client";

import { useState } from "react";
import { CloudUpload } from "lucide-react";
import { useAuthEnabled } from "@/components/AuthFlag";
import { Button } from "@/components/ui/button";

/** One-click CSV upload to Drive. Hidden when sign-in is off. */
export function SaveToDriveButton() {
  const enabled = useAuthEnabled();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [title, setTitle] = useState("");
  if (!enabled) return null;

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

  return (
    <Button variant="outline" size="sm" onClick={save} disabled={state === "busy"} title={title}>
      <CloudUpload className="mr-1.5 size-3.5" />
      {state === "busy" ? "Saving…" : state === "done" ? "Saved" : state === "error" ? "Drive: see Settings" : "Save to Drive"}
    </Button>
  );
}
