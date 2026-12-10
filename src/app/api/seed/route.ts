import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { leads, rawSignals, watchlists } from "@/db/schema";

const ECOMMERCE_WATCHLISTS = [
  {
    name: "Electronics & Laptops PK",
    keywords: [
      "laptop",
      "thinkpad",
      "macbook",
      "mechanical keyboard",
      "gaming mouse",
      "monitor",
    ],
    cities: ["Lahore", "Karachi", "Islamabad", "Rawalpindi"],
    sources: ["reddit", "public_web", "facebook_public", "x_public", "olx_pk"],
    minIntentScore: 60,
  },
  {
    name: "Smartphones & Wearables PK",
    keywords: [
      "iphone",
      "samsung",
      "smartwatch",
      "earbuds",
      "airpods",
      "power bank",
    ],
    cities: ["Lahore", "Karachi", "Islamabad", "Faisalabad"],
    sources: [
      "reddit",
      "public_web",
      "facebook_public",
      "instagram_public",
      "olx_pk",
    ],
    minIntentScore: 60,
  },
  {
    name: "Skincare & Beauty PK",
    keywords: [
      "skincare serum",
      "sunscreen",
      "niacinamide",
      "cleanser",
      "moisturizer",
      "hair oil",
    ],
    cities: ["Lahore", "Karachi", "Islamabad"],
    sources: ["reddit", "public_web", "instagram_public", "facebook_public"],
    minIntentScore: 60,
  },
  {
    name: "Fashion, Watches & Sneakers PK",
    keywords: [
      "watches",
      "wristwatch",
      "sneakers",
      "running shoes",
      "perfume",
      "hoodie",
    ],
    cities: ["Lahore", "Karachi", "Islamabad", "Multan"],
    sources: ["reddit", "public_web", "instagram_public", "facebook_public"],
    minIntentScore: 60,
  },
  {
    name: "Auto & Bike Accessories PK",
    keywords: [
      "dashcam",
      "car charger",
      "android panel",
      "bike helmet",
      "led headlights",
    ],
    cities: ["Lahore", "Karachi", "Islamabad", "Rawalpindi"],
    sources: ["pakwheels", "public_web", "facebook_public", "olx_pk"],
    minIntentScore: 60,
  },
  {
    name: "Home & Kitchen Appliances PK",
    keywords: [
      "air fryer",
      "espresso machine",
      "coffee maker",
      "air purifier",
      "vacuum cleaner",
    ],
    cities: ["Lahore", "Karachi", "Islamabad"],
    sources: ["reddit", "public_web", "facebook_public", "olx_pk"],
    minIntentScore: 60,
  },
  // Dropshipping: small, high-margin, COD-friendly gadgets. Edit to match your catalogue.
  {
    name: "Dropshipping Gadgets PK",
    keywords: [
      "smart watch",
      "led strip lights",
      "mini projector",
      "neck massager",
      "portable blender",
      "car vacuum cleaner",
      "ring light",
      "trimmer",
      "bluetooth speaker",
      "phone holder",
    ],
    cities: [],
    sources: ["facebook_public", "instagram_public", "olx_pk", "daraz_pk", "public_web", "x_public"],
    minIntentScore: 55,
  },
  // Software clients: people who want to HIRE a developer / software house.
  {
    name: "Website & Ecommerce Clients PK",
    keywords: [
      "website developer",
      "web developer",
      "website banwani",
      "ecommerce website",
      "shopify store",
      "woocommerce",
      "wordpress developer",
      "landing page",
    ],
    cities: [],
    sources: ["linkedin_public", "upwork_public", "reddit", "facebook_public", "x_public", "public_web", "olx_pk"],
    minIntentScore: 60,
  },
  {
    name: "Mobile App Clients PK",
    keywords: [
      "app developer",
      "mobile app developer",
      "android app",
      "ios app",
      "flutter developer",
      "react native",
      "app banwani",
    ],
    cities: [],
    sources: ["linkedin_public", "upwork_public", "reddit", "facebook_public", "x_public", "public_web", "olx_pk"],
    minIntentScore: 60,
  },
  {
    name: "Custom Software & Startups PK",
    keywords: [
      "software house",
      "software developer chahiye",
      "custom software",
      "erp",
      "crm",
      "pos system",
      "mvp developer",
      "ai chatbot",
    ],
    cities: [],
    sources: ["linkedin_public", "upwork_public", "reddit", "facebook_public", "x_public", "public_web"],
    minIntentScore: 60,
  },
];

const DEMO_SIGNALS = [
  {
    watchlistName: "Electronics & Laptops PK",
    source: "reddit",
    externalId: "demo_t3_kb_lhr",
    url: "https://www.reddit.com/r/PakistaniTech/",
    authorHandle: "u/lahore_dev",
    title: "Need a mechanical keyboard under 15k in Lahore",
    body: "Looking for a hot-swappable 75% mechanical keyboard with red switches. Any trusted store in Lahore offering COD?",
    intentScore: 91,
    extractedProduct: "mechanical keyboard",
    extractedCity: "Lahore",
    budgetPkr: 15000,
    intentReason:
      "Explicit purchase request in Lahore with a PKR 15,000 budget and COD preference.",
    suggestedReply:
      "Assalam-o-Alaikum! We carry hot-swappable 75% mechanical keyboards (red switches) under PKR 15,000 with same-day dispatch in Lahore and COD available.",
    status: "new",
  },
  {
    watchlistName: "Auto & Bike Accessories PK",
    source: "pakwheels",
    externalId: "demo_pw_dashcam_isb",
    url: "https://www.pakwheels.com/forums/",
    authorHandle: "civic_isb",
    title: "70mai dashcam kahan se milega Islamabad mein?",
    body: "Bhai original 70mai A500S dashcam chahiye Islamabad mein, budget around 28k hai.",
    intentScore: 86,
    extractedProduct: "dashcam",
    extractedCity: "Islamabad",
    budgetPkr: 28000,
    intentReason:
      "Roman Urdu buyer request asking where to buy an original 70mai dashcam in Islamabad.",
    suggestedReply:
      "Walaikum Assalam! Original sealed 70mai A500S dashcam with warranty is in stock for Islamabad delivery (COD available) within your 28k budget.",
    status: "new",
  },
  {
    watchlistName: "Skincare & Beauty PK",
    source: "instagram_public",
    externalId: "demo_ig_serum_khi",
    url: "https://www.instagram.com/",
    authorHandle: "karachi_shopper",
    title: "Looking for original niacinamide skincare serum in Karachi",
    body: "Where can I buy authentic niacinamide serum without fakes? Budget 4500 PKR.",
    intentScore: 79,
    extractedProduct: "skincare serum",
    extractedCity: "Karachi",
    budgetPkr: 4500,
    intentReason:
      "Buyer seeking authentic skincare serum in Karachi with a PKR 4,500 budget.",
    suggestedReply:
      "Hi! All our niacinamide serums are batch-verified authentic with 24-hour delivery in Karachi and COD.",
    status: "contacted",
  },
  {
    watchlistName: "Fashion, Watches & Sneakers PK",
    source: "facebook_public",
    externalId: "demo_fb_watch_lhr",
    url: "https://www.facebook.com/",
    authorHandle: "lahore_buyer",
    title: "Best wristwatch under 20k in Lahore? Anyone selling original Casio?",
    body: "Looking for Casio Edifice or G-Shock in Lahore with box and warranty.",
    intentScore: 84,
    extractedProduct: "wristwatch",
    extractedCity: "Lahore",
    budgetPkr: 20000,
    intentReason:
      "Direct buyer request for an original wristwatch in Lahore under PKR 20,000.",
    suggestedReply:
      "Assalam-o-Alaikum! We have original Casio Edifice & G-Shock models with official warranty and COD in Lahore.",
    status: "won",
  },
  {
    watchlistName: "Home & Kitchen Appliances PK",
    source: "olx_pk",
    externalId: "demo_olx_airfryer_isb",
    url: "https://www.olx.com.pk/",
    authorHandle: "isb_home",
    title: "Air fryer chahiye Islamabad mein 25k budget",
    body: "4L ya 5L digital air fryer lena hai Islamabad mein, COD mil jayegi?",
    intentScore: 82,
    extractedProduct: "air fryer",
    extractedCity: "Islamabad",
    budgetPkr: 25000,
    intentReason:
      "Roman Urdu buyer request for a 4L-5L air fryer in Islamabad with COD.",
    suggestedReply:
      "Walaikum Assalam! 5L digital air fryer brand-new warranty ke sath PKR 23,500 mein Islamabad COD available hai.",
    status: "new",
  },
];

export async function POST() {
  const db = getDb();
  const wlByName = new Map<string, number>();
  let createdWatchlists = 0;

  for (const item of ECOMMERCE_WATCHLISTS) {
    let wl = db
      .select()
      .from(watchlists)
      .where(eq(watchlists.name, item.name))
      .get();

    if (!wl) {
      wl = db
        .insert(watchlists)
        .values({
          name: item.name,
          keywordsJson: JSON.stringify(item.keywords),
          citiesJson: JSON.stringify(item.cities),
          sourcesJson: JSON.stringify(item.sources),
          minIntentScore: item.minIntentScore,
          isActive: true,
          pollIntervalMinutes: 30,
        })
        .returning()
        .get();
      createdWatchlists++;
    }

    wlByName.set(item.name, wl.id);
  }

  let createdLeads = 0;

  // Spread demo posts across ages so freshness chips and "Hot now" are visible.
  const DEMO_AGES_MIN = [12, 40, 95, 300, 900, 2000, 4000, 7000];

  for (const [idx, item] of DEMO_SIGNALS.entries()) {
    const ageMin = DEMO_AGES_MIN[idx % DEMO_AGES_MIN.length];
    const published = new Date(Date.now() - ageMin * 60_000).toISOString();
    const watchlistId = wlByName.get(item.watchlistName);
    if (!watchlistId) continue;

    db.insert(rawSignals)
      .values({
        source: item.source,
        externalId: item.externalId,
        url: item.url,
        authorHandle: item.authorHandle,
        title: item.title,
        body: item.body,
        publishedAt: published,
      })
      .onConflictDoNothing()
      .run();

    const sig = db
      .select()
      .from(rawSignals)
      .where(
        and(
          eq(rawSignals.source, item.source),
          eq(rawSignals.externalId, item.externalId)
        )
      )
      .get();

    if (!sig) continue;

    const insertedLead = db
      .insert(leads)
      .values({
        watchlistId,
        rawSignalId: sig.id,
        intentScore: item.intentScore,
        extractedProduct: item.extractedProduct,
        extractedCategory: null,
        extractedCity: item.extractedCity,
        budgetPkr: item.budgetPkr,
        intentReason: item.intentReason,
        suggestedReply: item.suggestedReply,
        contactPhone: idx === 0 ? "+923001234567" : null,
        dealValuePkr: item.status === "won" ? (item.budgetPkr ?? null) : null,
        closedAt: item.status === "won" ? new Date().toISOString() : null,
        contactedAt:
          item.status === "contacted" || item.status === "won"
            ? new Date().toISOString()
            : null,
        createdAt: published,
        status: item.status,
      })
      .onConflictDoNothing()
      .returning({ id: leads.id })
      .get();

    if (insertedLead) createdLeads++;
  }

  return NextResponse.json({
    seeded: true,
    createdWatchlists,
    totalWatchlists: ECOMMERCE_WATCHLISTS.length,
    createdLeads,
  });
}
