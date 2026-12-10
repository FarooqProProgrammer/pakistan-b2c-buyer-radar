"use client";

import { useCallback, useEffect, useState } from "react";
import { useUser } from "@clerk/nextjs";
import { CloudUpload, ExternalLink, HardDrive } from "lucide-react";
import { DRIVE_SCOPE } from "@/lib/auth-config";
import { useAuthEnabled } from "@/components/AuthFlag";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface Status {
  authEnabled: boolean;
  googleConnected?: boolean;
  driveGranted?: boolean;
  email?: string | null;
}
interface DriveFile {
  id: string;
  name: string;
  createdTime?: string;
  webViewLink?: string;
}

/** Outer shell: renders nothing unless Clerk is mounted (hooks need ClerkProvider). */
export function DriveCard() {
  const enabled = useAuthEnabled();
  if (!enabled) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="size-4" /> Google Drive storage
          </CardTitle>
          <CardDescription>
            Sign-in is not configured. Add Clerk keys (see
            docs/clerk-google-drive-setup.md) to back up leads to your Drive.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }
  return <DriveCardInner />;
}

function DriveCardInner() {
  const { user, isLoaded } = useUser();
  const [status, setStatus] = useState<Status | null>(null);
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const res = await fetch("/api/drive/status");
    if (!res.ok) return;
    const s = (await res.json()) as Status;
    setStatus(s);
    if (s.driveGranted) {
      const f = await fetch("/api/drive/files");
      if (f.ok) setFiles(((await f.json()) as { files: DriveFile[] }).files);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function grant() {
    if (!user) return;
    setMsg(null);
    setBusy("grant");
    const redirectUrl = `${window.location.origin}/settings`;
    try {
      const existing = user.externalAccounts.find(
        (a) => a.provider === "google"
      );
      const acct = existing
        ? await existing.reauthorize({
            additionalScopes: [DRIVE_SCOPE],
            redirectUrl,
          })
        : await user.createExternalAccount({
            strategy: "oauth_google",
            redirectUrl,
            additionalScopes: [DRIVE_SCOPE],
          });
      const url = acct.verification?.externalVerificationRedirectURL;
      if (url) window.location.href = url.toString();
      else setMsg("Google did not return a consent link.");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not start Google consent.");
    } finally {
      setBusy(null);
    }
  }

  async function save(kind: "leads_csv" | "backup") {
    setBusy(kind);
    setMsg(null);
    const res = await fetch("/api/drive/export", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    const body = (await res.json()) as { error?: string; file?: DriveFile };
    setBusy(null);
    if (!res.ok) setMsg(body.error ?? "Upload failed");
    else {
      setMsg(`Saved ${body.file?.name} to Drive.`);
      void refresh();
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-2">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="size-4" /> Google Drive storage
          </CardTitle>
          <CardDescription>
            Saves exports into a &quot;Buyer Radar&quot; folder. The app can only
            see files it creates itself (drive.file scope).
          </CardDescription>
        </div>
        <Badge variant={status?.driveGranted ? "default" : "secondary"}>
          {status?.driveGranted ? "Permission granted" : "Not granted"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-3">
        {!status?.driveGranted ? (
          <Button size="sm" onClick={grant} disabled={!isLoaded || busy === "grant"}>
            <CloudUpload className="mr-1.5 size-3.5" />
            {busy === "grant" ? "Opening Google…" : "Grant Drive permission"}
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => save("leads_csv")} disabled={busy !== null}>
              {busy === "leads_csv" ? "Saving…" : "Save leads CSV"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => save("backup")} disabled={busy !== null}>
              {busy === "backup" ? "Saving…" : "Full backup (JSON)"}
            </Button>
          </div>
        )}
        {msg && <p className="text-xs text-muted-foreground">{msg}</p>}
        {files.length > 0 && (
          <ul className="divide-y rounded-md border text-xs">
            {files.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 px-3 py-2">
                <span className="truncate font-mono">{f.name}</span>
                {f.webViewLink && (
                  <a href={f.webViewLink} target="_blank" rel="noreferrer" className="text-muted-foreground hover:text-foreground">
                    <ExternalLink className="size-3.5" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
