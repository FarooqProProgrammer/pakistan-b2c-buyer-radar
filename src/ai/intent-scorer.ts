export interface IntentScoreResult {
  isBuyer: boolean;
  intentScore: number;
  extractedProduct: string | null;
  extractedCategory: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
}

const PAKISTAN_CITIES = [
  "Lahore",
  "Karachi",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Sialkot",
  "Gujranwala",
  "Hyderabad",
  "Bahawalpur",
  "Abbottabad",
] as const;

const BUYER_PATTERNS = [
  /\b(need|looking for|want to buy|wtb|anyone selling|where can i buy|where to buy|recommend|suggest|best place to buy)\b/i,
  /\b(chahiye|chahie|kahan se milega|kahan se mil sakta|kidhar se milega|kitne ka milega|price kia hai|price kya hai|lena hai|kharidna)\b/i,
  /\?/i,
];

const SELLER_PATTERNS = [
  /\b(available in stock|in stock|dm for price|dm for order|inbox for price|wholesale|we sell|our store|cash on delivery available|order now|limited stock|price rs\.?|brand new sealed available)\b/i,
  /\b(dastiyab hai|stock available|order karein|rabta karein)\b/i,
];

export function extractCity(text: string): string | null {
  const lower = text.toLowerCase();
  for (const city of PAKISTAN_CITIES) {
    if (new RegExp(`\\b${city.toLowerCase()}\\b`, "i").test(lower)) {
      return city;
    }
  }
  return null;
}

export function extractBudgetPkr(text: string): number | null {
  const lakhMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac)\b/i);
  if (lakhMatch) {
    return Math.round(parseFloat(lakhMatch[1]) * 100_000);
  }

  const kMatch = text.match(
    /(?:under|budget|around|upto|up to|max|rs\.?|pkr)?\s*(\d{1,4}(?:\.\d+)?)\s*k\b/i
  );
  if (kMatch) {
    return Math.round(parseFloat(kMatch[1]) * 1_000);
  }

  const numMatch = text.match(
    /(?:under|budget|around|upto|up to|rs\.?|pkr)\s*(\d{3,7})\b/i
  );
  if (numMatch) {
    return parseInt(numMatch[1], 10);
  }

  return null;
}

export function matchesCityFilter(
  extractedCity: string | null,
  allowedCities: string[]
): boolean {
  if (!allowedCities || allowedCities.length === 0) return true;
  if (!extractedCity) return true;
  const normalized = extractedCity.trim().toLowerCase();
  return allowedCities.some((c) => c.trim().toLowerCase() === normalized);
}

function heuristicScore(
  signal: { title: string; body: string; source: string },
  watchlistKeywords: string[]
): IntentScoreResult {
  const combined = `${signal.title}\n${signal.body}`.trim();
  const extractedCity = extractCity(combined);
  const budgetPkr = extractBudgetPkr(combined);

  const matchedKeyword =
    watchlistKeywords.find((kw) =>
      combined.toLowerCase().includes(kw.toLowerCase())
    ) ?? null;

  let sellerHits = 0;
  for (const pat of SELLER_PATTERNS) {
    if (pat.test(combined)) sellerHits++;
  }

  let buyerHits = 0;
  for (const pat of BUYER_PATTERNS) {
    if (pat.test(combined)) buyerHits++;
  }

  if (sellerHits > 0 && buyerHits === 0) {
    return {
      isBuyer: false,
      intentScore: 15,
      extractedProduct: matchedKeyword,
      extractedCategory: null,
      extractedCity,
      budgetPkr,
      intentReason: "Matches seller/promotional listing pattern.",
      suggestedReply: "",
    };
  }

  if (sellerHits >= 2) {
    return {
      isBuyer: false,
      intentScore: 20,
      extractedProduct: matchedKeyword,
      extractedCategory: null,
      extractedCity,
      budgetPkr,
      intentReason: "Multiple seller/store keywords detected.",
      suggestedReply: "",
    };
  }

  let score = 35;
  if (buyerHits >= 1) score += 30;
  if (buyerHits >= 2) score += 10;
  if (extractedCity) score += 10;
  if (budgetPkr) score += 10;
  if (matchedKeyword) score += 5;

  score = Math.min(98, Math.max(0, score));
  const isBuyer = buyerHits > 0 && score >= 50;

  const productLabel = matchedKeyword ?? "this item";
  const cityNote = extractedCity ? ` in ${extractedCity}` : "";
  const suggestedReply = isBuyer
    ? `Assalam-o-Alaikum! Saw you're looking for ${productLabel}${cityNote}. We have verified options available with cash on delivery. Happy to share specs and pricing if you're still looking!`
    : "";

  return {
    isBuyer,
    intentScore: score,
    extractedProduct: matchedKeyword,
    extractedCategory: null,
    extractedCity,
    budgetPkr,
    intentReason: isBuyer
      ? `Detected buyer-intent phrasing${cityNote}${budgetPkr ? ` with PKR ${budgetPkr.toLocaleString()} budget` : ""}.`
      : "No clear buyer-intent request detected.",
    suggestedReply,
  };
}

export async function scoreBuyerIntent(
  signal: { title: string; body: string; source: string },
  watchlistKeywords: string[]
): Promise<IntentScoreResult> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return heuristicScore(signal, watchlistKeywords);
  }

  const baseUrl =
    process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const model = process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  try {
    const res = await fetch(`${baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        response_format: { type: "json_object" },
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You classify Pakistani B2C social posts (English & Roman Urdu) for genuine buyer intent. Reject sellers/spammers. Return strict JSON with keys: isBuyer (boolean), intentScore (0-100 integer), extractedProduct (string|null), extractedCategory (string|null), extractedCity (string|null), budgetPkr (integer|null), intentReason (string), suggestedReply (string).",
          },
          {
            role: "user",
            content: JSON.stringify({
              source: signal.source,
              watchlistKeywords,
              title: signal.title,
              body: signal.body,
            }),
          },
        ],
      }),
    });

    if (!res.ok) {
      return heuristicScore(signal, watchlistKeywords);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return heuristicScore(signal, watchlistKeywords);

    const parsed = JSON.parse(raw) as Partial<IntentScoreResult>;
    return {
      isBuyer: Boolean(parsed.isBuyer),
      intentScore: Math.min(100, Math.max(0, Number(parsed.intentScore ?? 0))),
      extractedProduct: parsed.extractedProduct ?? null,
      extractedCategory: parsed.extractedCategory ?? null,
      extractedCity: parsed.extractedCity ?? null,
      budgetPkr:
        typeof parsed.budgetPkr === "number" ? Math.round(parsed.budgetPkr) : null,
      intentReason: parsed.intentReason ?? "",
      suggestedReply: parsed.suggestedReply ?? "",
    };
  } catch {
    return heuristicScore(signal, watchlistKeywords);
  }
}
