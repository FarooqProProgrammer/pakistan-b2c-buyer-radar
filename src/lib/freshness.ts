/** Intent decays within hours, so ranking blends the score with post age. */

export const MAX_SIGNAL_AGE_DAYS = 30;

export function ageMinutes(iso: string, now: number = Date.now()): number {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.round((now - t) / 60_000));
}

export function formatAge(minutes: number): string {
  if (!Number.isFinite(minutes)) return "unknown";
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

export type FreshnessTier = "hot" | "warm" | "cool" | "cold";

export function freshnessTier(minutes: number): FreshnessTier {
  if (minutes <= 60) return "hot";
  if (minutes <= 6 * 60) return "warm";
  if (minutes <= 48 * 60) return "cool";
  return "cold";
}

/** Multiplier applied to the intent score; 1.0 when brand new, floors at 0.35. */
export function freshnessFactor(minutes: number): number {
  if (!Number.isFinite(minutes)) return 0.35;
  const hours = minutes / 60;
  return Math.max(0.35, Math.exp(-hours / 36));
}

/** Score x freshness, 0-100. Used for the "Hot now" ranking. */
export function hotScore(intentScore: number, publishedAt: string, now?: number) {
  return Math.round(intentScore * freshnessFactor(ageMinutes(publishedAt, now)));
}

export function isTooOld(
  publishedAt: string,
  maxDays: number = MAX_SIGNAL_AGE_DAYS,
  now: number = Date.now()
): boolean {
  const t = new Date(publishedAt).getTime();
  if (Number.isNaN(t)) return false;
  return now - t > maxDays * 24 * 60 * 60 * 1000;
}
