import { clerkClient } from "@clerk/nextjs/server";
import { DRIVE_SCOPE } from "@/lib/auth-config";

const API = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3/files";
export const APP_FOLDER_NAME = "Buyer Radar";

export type DriveErrorCode =
  | "not_connected"
  | "missing_scope"
  | "token_expired"
  | "drive_api_error";

export class DriveError extends Error {
  constructor(
    public code: DriveErrorCode,
    message: string,
    public status = 400
  ) {
    super(message);
  }
}

export interface GoogleAccess {
  token: string;
  scopes: string[];
}

/** Fetch the user's current Google OAuth token from Clerk (Clerk refreshes it). */
export async function getGoogleAccess(userId: string): Promise<GoogleAccess> {
  const client = await clerkClient();
  const res = await client.users.getUserOauthAccessToken(userId, "google");
  const tok = res.data?.[0];
  if (!tok?.token) {
    throw new DriveError(
      "not_connected",
      "Google account is not connected. Sign in with Google first.",
      409
    );
  }
  return { token: tok.token, scopes: tok.scopes ?? [] };
}

export function hasDriveScope(scopes: string[]): boolean {
  return scopes.some(
    (s) => s === DRIVE_SCOPE || s === "https://www.googleapis.com/auth/drive"
  );
}

async function driveFetch(token: string, url: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, ...(init?.headers ?? {}) },
  });
  if (res.ok) return res;
  if (res.status === 401) {
    throw new DriveError(
      "token_expired",
      "Google session expired. Sign in again.",
      401
    );
  }
  if (res.status === 403) {
    throw new DriveError(
      "missing_scope",
      "Drive access was refused. Grant Drive permission, and make sure the Google Drive API is enabled for your Google Cloud project.",
      403
    );
  }
  throw new DriveError(
    "drive_api_error",
    `Google Drive error ${res.status}`,
    502
  );
}

/** Find (or create) the app's folder. drive.file only sees folders this app made. */
export async function ensureAppFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name='${APP_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const found = await driveFetch(
    token,
    `${API}/files?q=${q}&fields=files(id,name)&spaces=drive`
  );
  const body = (await found.json()) as { files?: { id: string }[] };
  if (body.files?.[0]?.id) return body.files[0].id;

  const created = await driveFetch(token, `${API}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: APP_FOLDER_NAME,
      mimeType: "application/vnd.google-apps.folder",
    }),
  });
  return ((await created.json()) as { id: string }).id;
}

export interface DriveFile {
  id: string;
  name: string;
  mimeType?: string;
  createdTime?: string;
  webViewLink?: string;
}

export async function uploadFile(
  token: string,
  folderId: string,
  name: string,
  mimeType: string,
  content: string
): Promise<DriveFile> {
  const boundary = `radar${Math.random().toString(36).slice(2)}`;
  const meta = JSON.stringify({ name, parents: [folderId] });
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n` +
    `--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n${content}\r\n--${boundary}--`;
  const res = await driveFetch(
    token,
    `${UPLOAD}?uploadType=multipart&fields=id,name,mimeType,createdTime,webViewLink`,
    {
      method: "POST",
      headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
      body,
    }
  );
  return (await res.json()) as DriveFile;
}

export async function listFolderFiles(
  token: string,
  folderId: string,
  limit = 20
): Promise<DriveFile[]> {
  const q = encodeURIComponent(`'${folderId}' in parents and trashed=false`);
  const res = await driveFetch(
    token,
    `${API}/files?q=${q}&orderBy=createdTime desc&pageSize=${limit}&fields=files(id,name,mimeType,createdTime,webViewLink)`
  );
  return ((await res.json()) as { files?: DriveFile[] }).files ?? [];
}
