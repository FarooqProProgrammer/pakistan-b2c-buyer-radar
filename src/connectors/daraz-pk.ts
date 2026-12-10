import type {
  ConnectorFetchResult,
  RawSignalInput,
  SourceConnector,
} from "./types";

interface DarazCatalogItem {
  itemId?: string | number;
  name?: string;
  itemUrl?: string;
  priceShow?: string;
  sellerName?: string;
  location?: string;
}

interface DarazCatalogResponse {
  mods?: {
    listItems?: DarazCatalogItem[];
  };
}

interface DarazReviewItem {
  reviewRateId?: string | number;
  buyerName?: string;
  reviewContent?: string;
  boughtDate?: string;
  itemTitle?: string;
  itemUrl?: string;
  skuInfo?: string;
  rating?: number;
}

interface DarazReviewResponse {
  model?: {
    items?: DarazReviewItem[];
  };
}

const DARAZ_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "application/json, text/plain, */*",
};

const BUYER_INTENT_PATTERN =
  /\b(buy|need|looking|want|chahiye|kahan|where|price|link|replace|replacement|alternative|recommend|not working|broken|defective|fake|poor|scam|return|refund|waste|nahi|nai|kharab|toot)\b|\?/i;

function normalizeDarazUrl(raw?: string, itemId?: string | number): string {
  if (raw && raw.startsWith("http")) return raw;
  if (raw && raw.startsWith("//")) return `https:${raw}`;
  if (raw && raw.startsWith("/")) return `https://www.daraz.pk${raw}`;
  if (itemId) return `https://www.daraz.pk/products/-i${itemId}.html`;
  return "https://www.daraz.pk";
}

function safeIsoDate(raw?: string): string {
  if (raw) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date().toISOString();
}

export function parseDarazCatalogItems(json: unknown): DarazCatalogItem[] {
  const data = json as DarazCatalogResponse | null | undefined;
  return (data?.mods?.listItems ?? []).filter((item) => Boolean(item?.itemId));
}

export function parseDarazReviews(
  json: unknown,
  fallbackItem?: DarazCatalogItem
): RawSignalInput[] {
  const data = json as DarazReviewResponse | null | undefined;
  const signals: RawSignalInput[] = [];

  for (const rev of data?.model?.items ?? []) {
    if (!rev.reviewRateId) continue;
    const content = rev.reviewContent?.trim() ?? "";
    if (!content) continue;
    if (!BUYER_INTENT_PATTERN.test(content) && (rev.rating ?? 5) > 2) continue;

    const url = normalizeDarazUrl(
      rev.itemUrl ?? fallbackItem?.itemUrl,
      fallbackItem?.itemId
    );
    const title = rev.itemTitle ?? fallbackItem?.name ?? "Daraz.pk Buyer";
    const meta = [
      rev.rating ? `${rev.rating}/5` : null,
      rev.skuInfo ?? null,
      fallbackItem?.priceShow ?? null,
      fallbackItem?.location ?? null,
    ]
      .filter(Boolean)
      .join(" · ");

    signals.push({
      source: "daraz_pk",
      externalId: `daraz_rev_${rev.reviewRateId}`,
      url,
      authorHandle: rev.buyerName?.trim() || "daraz-buyer",
      title,
      body: meta ? `${content} (${meta})` : content,
      publishedAt: safeIsoDate(rev.boughtDate),
    });
  }

  return signals;
}

export const darazPkConnector: SourceConnector = {
  name: "daraz_pk",
  label: "Daraz.pk Buyer Intent Reviews (Free)",
  isConfigured() {
    return true;
  },
  async fetchSignals({ keywords }): Promise<ConnectorFetchResult> {
    const cleaned = keywords.map((k) => k.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { status: "skipped", signals: [], reason: "No keywords provided" };
    }

    const q = cleaned.slice(0, 3).join(" ");
    try {
      const catalogUrl = `https://www.daraz.pk/catalog/?q=${encodeURIComponent(
        q
      )}&ajax=true`;
      const catalogRes = await fetch(catalogUrl, { headers: DARAZ_HEADERS });
      if (!catalogRes.ok) {
        return {
          status: "error",
          signals: [],
          reason: `Daraz.pk catalog HTTP ${catalogRes.status}`,
        };
      }

      const catalogJson = await catalogRes.json();
      const items = parseDarazCatalogItems(catalogJson).slice(0, 5);
      if (items.length === 0) {
        return { status: "success", signals: [] };
      }

      const collected = new Map<string, RawSignalInput>();

      await Promise.all(
        items.map(async (item) => {
          try {
            const revUrl = `https://my.daraz.pk/pdp/review/getReviewList?itemId=${encodeURIComponent(
              String(item.itemId)
            )}&pageSize=5&pageNo=1`;
            const revRes = await fetch(revUrl, { headers: DARAZ_HEADERS });
            if (revRes.ok) {
              const revJson = await revRes.json();
              const revSignals = parseDarazReviews(revJson, item);
              for (const sig of revSignals) {
                collected.set(sig.externalId, sig);
              }
            }
          } catch {
            // Skip failed review fetch; never emit raw product catalog listings
          }
        })
      );

      return { status: "success", signals: Array.from(collected.values()) };
    } catch (err) {
      return {
        status: "error",
        signals: [],
        reason: err instanceof Error ? err.message : "Daraz.pk fetch failed",
      };
    }
  },
};
