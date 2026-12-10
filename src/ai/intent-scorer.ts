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

// Software / web / mobile-app client demand (someone who wants to HIRE a developer).
const DEV_TERMS =
  "(?:web ?developer|website|web ?site|web ?app|mobile app|android app|ios app|app developer|software developer|software house|developer|web designer|ecommerce store|e-commerce store|shopify|woocommerce|wordpress|react native|flutter|mvp|landing page|erp|crm|pos system)";

const DEV_BUYER_PATTERNS = [
  new RegExp(
    `\\b(need|needs|looking for|looking to hire|want|wanted|hire|hiring|require|required|seeking|recommend|suggest)\\b[^.\\n]{0,40}\\b${DEV_TERMS}\\b`,
    "i"
  ),
  new RegExp(
    `\\b${DEV_TERMS}\\b[^.\\n]{0,30}\\b(banwani|banwana|banani|banana|banvana|banwa do|develop karwani|chahiye|chahie|chahiye hai|kon bana|kaun bana|batao|suggest karein|recommend karein)\\b`,
    "i"
  ),
  /\b(kisi ko pata|koi acha|koi achi|koi achha)\b[^.\n]{0,30}\b(developer|software house|web designer|website|app)\b/i,
];

const DEV_SELLER_PATTERNS = [
  /\b(we offer|we provide|we build|we develop|our services|hire us|hire me|i am a (?:web|app|freelance|full ?stack)|freelancer available|available for (?:work|projects|hire)|my portfolio|our portfolio|contact us for|dm for (?:web|app|development)|services offered|web development services|app development services|software house in)\b/i,
];

export function isDevServicesContext(text: string): boolean {
  return new RegExp(`\\b${DEV_TERMS}\\b`, "i").test(text);
}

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

function normalizePakPhone(rawInput: string): string | null {
  let raw = rawInput.replace(/[^\d+]/g, "");
  if (raw.startsWith("00")) raw = `+${raw.slice(2)}`;
  if (raw.startsWith("+")) {
    const digits = raw.slice(1);
    if (/^923\d{9}$/.test(digits)) return `+${digits}`;
    if (/^92\d{10}$/.test(digits)) return `+${digits}`;
  }
  if (/^923\d{9}$/.test(raw)) return `+${raw}`;
  if (/^03\d{9}$/.test(raw)) return `+92${raw.slice(1)}`;
  if (/^3\d{9}$/.test(raw)) return `+92${raw}`;
  return null;
}

export function extractContactInfo(text: string): {
  contactPhone: string | null;
  contactEmail: string | null;
  contactHandle: string | null;
} {
  const haystack = text || "";

  const emailMatch = haystack.match(
    /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/
  );
  const contactEmail = emailMatch ? emailMatch[0].toLowerCase() : null;

  let contactPhone: string | null = null;
  const phonePatterns = [
    /(?:https?:\/\/)?(?:api\.)?whatsapp\.com\/send\?[^.\s]*?(?:phone|text)=([+\d%]{10,20})/i,
    /(?:https?:\/\/)?wa\.me\/(\+?92\d{10}|\d{10,13})/i,
    /(?:whats?app|call|phone|mobile|number|nmbr|contact)[:\s]*([+0]?\d[\d\s-]{9,16}\d)/i,
    /(?:\+?92[\s-]?)?0?3\d{2}[\s-]?\d{7}\b/,
    /\+?923\d{2}[\s-]?\d{7}\b/,
  ];
  for (const pattern of phonePatterns) {
    const match = haystack.match(pattern);
    if (!match) continue;
    const candidate = decodeURIComponent(match[1] ?? match[0]);
    const normalized = normalizePakPhone(candidate);
    if (normalized) {
      contactPhone = normalized;
      break;
    }
  }

  let working = haystack;
  if (contactEmail) working = working.replace(emailMatch![0], " ");
  if (contactPhone) {
    working = working.replace(/\+?92[\s-]?\d[\d\s-]{8,14}\d/g, " ");
  }

  const handleMatch =
    working.match(/(?:^|\s)(@[a-zA-Z0-9._]{3,30})\b/) ||
    working.match(/(?:https?:\/\/)?(?:www\.)?t\.me\/([a-zA-Z0-9_]{4,32})/i) ||
    working.match(
      /(?:https?:\/\/)?(?:www\.)?(?:instagram|x|twitter)\.com\/([a-zA-Z0-9._]{2,30})/i
    );
  let contactHandle: string | null = null;
  if (handleMatch) {
    const raw = handleMatch[1] ?? handleMatch[0];
    contactHandle = raw.startsWith("@") ? raw : `@${raw.replace(/^@/, "")}`;
  }

  return { contactPhone, contactEmail, contactHandle };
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

  const devHits = DEV_BUYER_PATTERNS.filter((p) => p.test(combined)).length;
  const isDev = devHits > 0;

  let sellerHits = 0;
  for (const pat of SELLER_PATTERNS) {
    if (pat.test(combined)) sellerHits++;
  }
  for (const pat of DEV_SELLER_PATTERNS) {
    if (pat.test(combined)) sellerHits++;
  }

  let buyerHits = devHits;
  for (const pat of BUYER_PATTERNS) {
    // Generic "best/recommend" phrasing must not count for dev posts twice.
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

  const devLabel =
    matchedKeyword ?? (combined.match(new RegExp(DEV_TERMS, "i"))?.[0] ?? "your project");
  const rawReply = isBuyer && isDev
    ? brandProfile?.tone === "Roman Urdu"
      ? `Assalam-o-Alaikum!${storeTag} ${devLabel} pe hum kaam karte hain. Apni requirement share karein, free consultation aur quote de dein ge.${urlNote}`
      : `Assalam-o-Alaikum! Saw you're looking for ${devLabel}.${storeTag} Happy to share relevant work and a quick quote if you send your requirements.${urlNote}`
    : isBuyer
    ? brandProfile?.tone === "Roman Urdu"
      ? `Walaikum Assalam!${storeTag} ${productLabel}${cityNote} ke liye verified stock available hai (${codNote}). Delivery ${eta}.${guarantee}${urlNote}`
      : `Assalam-o-Alaikum! Saw you're looking for ${productLabel}${cityNote}.${storeTag} We have verified options with ${codNote}, delivery ${eta}.${guarantee}${urlNote}`
    : "";
  const suggestedReply = rawReply ? humanizeReply(rawReply) : "";

  return {
    isBuyer,
    intentScore: score,
    extractedProduct: matchedKeyword,
    extractedCategory: isDev ? "software_services" : null,
    extractedCity,
    budgetPkr,
    intentReason: isBuyer
      ? `Detected ${isDev ? "software/web/app client" : "buyer"}-intent phrasing${cityNote}${budgetPkr ? ` with PKR ${budgetPkr.toLocaleString()} budget` : ""}.`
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
    process.env.OPENAI_BASE_URL?.trim() || "http://127.0.0.1:3425/v1";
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
              "You classify Pakistani social posts (English, Roman Urdu and Urdu script) for genuine buyer intent. Two lead types count: (1) people wanting to buy a physical product (set extractedCategory to null or the product category), and (2) people wanting to HIRE a developer / software house for a website, web app, mobile app, Shopify/WooCommerce store or custom software (set extractedCategory to \"software_services\"). A buyer is someone asking where to buy, asking for price/recommendation, or wanting a product or service. Reject sellers, shops, promotions, news, and freelancers advertising their own services. Prefer higher scores for explicit budget, city, urgency and a purchase-ready tone. If the brandProfile is given, write suggestedReply in its tone, mention COD and a realistic delivery time for the buyer's city, under 60 words, no marketing fluff. Return strict JSON with keys: isBuyer (boolean), intentScore (0-100 integer), extractedProduct (string|null), extractedCategory (string|null), extractedCity (string|null), budgetPkr (integer|null), intentReason (string), suggestedReply (string).",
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
