import { isIdentifiableAuthor } from "@/lib/lead-quality";

/** Names connectors fill in when the real author is unknown. Blocking one would mute a whole source. */
const PLACEHOLDERS = new Set([
  "unknown",
  "anonymous",
  "public-web",
  "youtube-user",
  "daraz-buyer",
  "linkedin",
  "upwork-client",
  "pakwheels-member",
  "fb-group",
  "fb-public",
  "ig-public",
]);

export function normalizeAuthor(handle: string): string {
  return (handle ?? "").trim().toLowerCase().replace(/^(@|u\/)+/, "");
}

export function isBlockableAuthor(handle: string): boolean {
  const h = normalizeAuthor(handle);
  return isIdentifiableAuthor(h) && !PLACEHOLDERS.has(h) && !h.endsWith("-post");
}

export function sameAuthor(a: string, b: string): boolean {
  return normalizeAuthor(a) === normalizeAuthor(b);
}
