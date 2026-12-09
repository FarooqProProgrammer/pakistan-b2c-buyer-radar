import { deliveryEta, looksLikeSellerHandle } from "@/lib/lead-quality";

export interface BrandBlueprint {
  name: string;
  tone: string;
  codTerms: string;
  storeUrl?: string;
  objectionHandler?: string;
}

export function humanizeReply(raw: string): string {
  return raw
    .replace(/\b(I hope this finds you well|kindly note|please feel free to|do not hesitate to|seamless|revolutionize|game-changing)\b[,!]?\s*/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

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
  "Sargodha",
  "Sukkur",
  "Larkana",
  "Mardan",
  "Jhelum",
  "Sahiwal",
  "Rahim Yar Khan",
] as const;

const CITY_ALIASES: Record<string, (typeof PAKISTAN_CITIES)[number]> = {
  pindi: "Rawalpindi",
  lhr: "Lahore",
  khi: "Karachi",
  isb: "Islamabad",
  isl: "Islamabad",
  fsd: "Faisalabad",
  "لاہور": "Lahore",
  "کراچی": "Karachi",
  "اسلام آباد": "Islamabad",
  "راولپنڈی": "Rawalpindi",
  "فیصل آباد": "Faisalabad",
  "ملتان": "Multan",
  "پشاور": "Peshawar",
};

const BUYER_PATTERNS = [
  /\b(need|looking for|looking to buy|planning to buy|want to buy|wtb|anyone selling|where can i buy|where to buy|recommend|recommendation|recommendations|suggest|suggestion|best|which one|should i buy|worth buying|worth it|help me choose|trusted seller|authentic|original)\b/i,
  /\b(chahiye|chahie|kahan se milega|kahan se mil sakta|kidhar se milega|kidhar se|kitne ka|kitne ki|price kia|price kya|rate kya chal raha|kisi k pas|kisi ke pass|cod mil|lena hai|leni hai|kharidna|khareedna|kaisa hai|kaisi hai|konsa|kon sa|suggest karein|bata dein|koi bata de|mil jayega|mil jayegi)\b/i,
  /\b(under|budget|around)\s+\d+/i,
  // More Roman Urdu phrasing seen in PK buyer posts
  /\b(price (?:btao|batao|bata do|bataen|btayen|kia hai|kya hai)|rate (?:btao|batao|bata do|kia|kya)|kitne mein|kitne me|kitna ka|kitnay ka|kidhar milega|kahan milega|kahan se (?:khareed|kharid|le)|kaha se|mil jaye ga|milegi|mil sakta hai|lena chahta|lena chahti|khareedna chahta|kharidna chahta|dhoondh raha|dhoond rahi|talash|inbox price|available hai\?|available hay\?|cod available\?|delivery hogi|delivery ho jayegi|original hai\?|genuine hai\?|trusted seller|sasta|saste mein|budget mein|zaroorat hai|zarurat hai|urgent chahiye|abhi chahiye)\b/i,
  // Urdu script: چاہیے، کہاں سے ملے گا، قیمت، خریدنا
  /(چاہیے|چاہئے|کہاں سے|کہاں ملے|قیمت کیا|ریٹ کیا|خریدنا|لینا ہے|بتائیں|دستیاب ہے\؟)/,
  /\b(wtb|wanted|required|urgently required|need urgently)\b/i,
];

const SELLER_PATTERNS = [
  /\b(available in stock|in stock|dm for price|dm for order|dm for details|inbox for price|inbox me|wholesale|wholesaler|we sell|our store|our shop|visit our page|all pakistan delivery|cash on delivery available|order now|limited stock|price rs\.?|brand new sealed available|for sale|we are selling|i am selling)\b/i,
  /\b(dastiyab hai|stock available|available hain|order karein|rabta karein|inbox karein)\b/i,
  /\b(whatsapp (?:us|for order)|contact (?:us|for order)|call (?:us|now)|home delivery available|brand warranty available|fresh stock|new arrival|buy 1 get|discount offer|sale sale|use code|promo code|click (?:the )?link|link in bio)\b/i,
  /(دستیاب ہے|آرڈر کریں|رابطہ کریں|ہول سیل)/,
];

export function extractCity(text: string): string | null {
  const lower = text.toLowerCase();
  for (const city of PAKISTAN_CITIES) {
    if (new RegExp(`\\b${city.toLowerCase()}\\b`, "i").test(lower)) {
      return city;
    }
  }
  for (const [alias, city] of Object.entries(CITY_ALIASES)) {
    const isAscii = /^[a-z]+$/i.test(alias);
    const hit = isAscii
      ? new RegExp(`\\b${alias}\\b`, "i").test(lower)
      : text.includes(alias);
    if (hit) return city;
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

type ScorableSignal = {
  title: string;
  body: string;
  source: string;
  authorHandle?: string;
};

function heuristicScore(
  signal: ScorableSignal,
  watchlistKeywords: string[],
  brandProfile?: BrandBlueprint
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

  const sellerHandle = looksLikeSellerHandle(signal.authorHandle ?? "");

  if (sellerHits > 0 || (sellerHandle && buyerHits === 0)) {
    return {
      isBuyer: false,
      intentScore: 15,
      extractedProduct: matchedKeyword,
      extractedCategory: null,
      extractedCity,
      budgetPkr,
      intentReason: sellerHandle
        ? "Author handle looks like a business account."
        : "Matches seller/promotional listing pattern.",
      suggestedReply: "",
    };
  }

  let score = 40;
  const hasQuestion = combined.includes("?");
  if (buyerHits >= 1) score += 30;
  if (buyerHits >= 2) score += 10;
  if (hasQuestion) score += 10;
  if (extractedCity) score += 10;
  if (budgetPkr) score += 10;
  if (matchedKeyword) score += 10;

  if (sellerHandle) score -= 20;
  score = Math.min(98, Math.max(0, score));
  const isBuyer = (buyerHits > 0 || (hasQuestion && Boolean(matchedKeyword))) && score >= 50;

  const productLabel = matchedKeyword ?? "this item";
  const cityNote = extractedCity ? ` in ${extractedCity}` : "";
  const storeTag = brandProfile?.name ? ` (${brandProfile.name})` : "";
  const codNote = brandProfile?.codTerms || "cash on delivery";
  const guarantee = brandProfile?.objectionHandler
    ? ` ${brandProfile.objectionHandler}.`
    : "";
  const urlNote = brandProfile?.storeUrl ? ` Details: ${brandProfile.storeUrl}` : "";
  const eta = deliveryEta(extractedCity);

  const rawReply = isBuyer
    ? brandProfile?.tone === "Roman Urdu"
      ? `Walaikum Assalam!${storeTag} ${productLabel}${cityNote} ke liye verified stock available hai (${codNote}). Delivery ${eta}.${guarantee}${urlNote}`
      : `Assalam-o-Alaikum! Saw you're looking for ${productLabel}${cityNote}.${storeTag} We have verified options with ${codNote}, delivery ${eta}.${guarantee}${urlNote}`
    : "";
  const suggestedReply = rawReply ? humanizeReply(rawReply) : "";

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
  signal: ScorableSignal,
  watchlistKeywords: string[],
  brandProfile?: BrandBlueprint
): Promise<IntentScoreResult> {
  const heuristic = heuristicScore(signal, watchlistKeywords, brandProfile);
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return heuristic;

  // LLM-first: the model decides intent so Roman Urdu / Urdu phrasing missed by
  // regex still qualifies. Obvious seller spam is rejected locally to save cost.
  const clearSeller =
    !heuristic.isBuyer && heuristic.intentReason.startsWith("Matches seller");
  if (clearSeller) return heuristic;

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
              "You classify Pakistani B2C social posts (English, Roman Urdu and Urdu script) for genuine buyer intent. A buyer is someone asking where to buy, asking for price/recommendation, or wanting a product. Reject sellers, shops, promotions and news. Prefer higher scores for explicit budget, city, urgency and a purchase-ready tone. If the brandProfile is given, write suggestedReply in its tone, mention COD and a realistic delivery time for the buyer's city, under 60 words, no marketing fluff. Return strict JSON with keys: isBuyer (boolean), intentScore (0-100 integer), extractedProduct (string|null), extractedCategory (string|null), extractedCity (string|null), budgetPkr (integer|null), intentReason (string), suggestedReply (string).",
          },
          {
            role: "user",
            content: JSON.stringify({
              source: signal.source,
              watchlistKeywords,
              brandProfile,
              title: signal.title,
              body: signal.body,
            }),
          },
        ],
      }),
    });

    if (!res.ok) {
      return heuristic;
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const raw = data.choices?.[0]?.message?.content;
    if (!raw) return heuristic;

    const parsed = JSON.parse(raw) as Partial<IntentScoreResult>;
    const parsedScore = Number(parsed.intentScore ?? 0);
    return {
      isBuyer: Boolean(parsed.isBuyer),
      intentScore: Number.isFinite(parsedScore)
        ? Math.min(100, Math.max(0, parsedScore))
        : 0,
      extractedProduct: parsed.extractedProduct ?? null,
      extractedCategory: parsed.extractedCategory ?? null,
      extractedCity: parsed.extractedCity ?? null,
      budgetPkr:
        typeof parsed.budgetPkr === "number" ? Math.round(parsed.budgetPkr) : null,
      intentReason: parsed.intentReason ?? "",
      suggestedReply: parsed.suggestedReply ?? "",
    };
  } catch {
    return heuristic;
  }
}
