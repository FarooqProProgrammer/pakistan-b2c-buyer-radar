const SELLER_HANDLE =
  /\b(shop|store|mart|traders?|official|wholesale|collection|boutique|enterprises?|brand|outlet|bazaar|zone|hub|pk|gallery|deals?)\b|_(pk|store|shop)$|^(shop|store)[_.-]/i;

/** True when an author handle looks like a business account, not a shopper. */
export function looksLikeSellerHandle(handle: string): boolean {
  const h = (handle ?? "").trim();
  if (!h || h === "unknown") return false;
  return SELLER_HANDLE.test(h);
}

/** Handles shared by many unrelated posts (search engines etc.); useless for identity. */
const GENERIC_AUTHORS = new Set([
  "unknown",
  "olx-pk",
  "public-web",
  "facebook-public",
  "instagram-public",
  "x-public",
]);

export function isIdentifiableAuthor(handle: string): boolean {
  const h = (handle ?? "").trim().toLowerCase();
  return h.length > 2 && !GENERIC_AUTHORS.has(h) && !h.endsWith("-public");
}

/** Pakistani mobile numbers: 03XX-XXXXXXX, +92 3XX XXXXXXX, 923XXXXXXXXX. */
export function extractContactPhone(text: string): string | null {
  const m = text.match(/(?:\+?92[\s-]?|0)3\d{2}[\s-]?\d{7}\b/);
  if (!m) return null;
  const digits = m[0].replace(/\D/g, "");
  const national = digits.startsWith("92") ? digits.slice(2) : digits.replace(/^0/, "");
  if (national.length !== 10 || !national.startsWith("3")) return null;
  return `+92${national}`;
}

export function whatsappLink(phone: string | null, text: string): string {
  const q = encodeURIComponent(text);
  if (phone) return `https://wa.me/${phone.replace(/\D/g, "")}?text=${q}`;
  return `https://wa.me/?text=${q}`;
}

const DELIVERY_ETA: Record<string, string> = {
  Lahore: "same-day or next-day",
  Karachi: "1-2 days",
  Islamabad: "1-2 days",
  Rawalpindi: "1-2 days",
  Faisalabad: "2-3 days",
  Multan: "2-3 days",
  Gujranwala: "2-3 days",
  Sialkot: "2-3 days",
};

export function deliveryEta(city: string | null): string {
  if (!city) return "2-4 working days";
  return DELIVERY_ETA[city] ?? "3-4 working days";
}
