import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  extractContactInfo,
  humanizeReply,
  matchesCityFilter,
  scoreBuyerIntent,
} from "@/ai/intent-scorer";

describe("bilingual buyer intent scorer", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("scores English buyer post with city and PKR budget", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "reddit",
        title: "I need a mechanical keyboard under 15000 in Lahore",
        body: "Looking for red switches",
      },
      ["mechanical keyboard", "keyboard"]
    );

    expect(res.isBuyer).toBe(true);
    expect(res.intentScore).toBeGreaterThanOrEqual(65);
    expect(res.extractedCity).toBe("Lahore");
    expect(res.budgetPkr).toBe(15000);
  });

  it("rejects seller/spam post", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "serpapi",
        title: "Original Nike shoes available in stock DM for price Karachi delivery",
        body: "Cash on delivery available order now",
      },
      ["Nike shoes"]
    );

    expect(res.isBuyer).toBe(false);
    expect(res.intentScore).toBeLessThan(40);
  });

  it("scores Roman Urdu buyer post", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "youtube",
        title: "Ye skincare serum kahan se milega Islamabad mein?",
        body: "Original chahiye",
      },
      ["skincare serum"]
    );

    expect(res.isBuyer).toBe(true);
    expect(res.extractedCity).toBe("Islamabad");
  });

  it("uses OpenAI-compatible API when OPENAI_API_KEY is set", async () => {
    process.env.OPENAI_API_KEY = "test-openai-key";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                isBuyer: true,
                intentScore: 91,
                extractedProduct: "ThinkPad X1",
                extractedCategory: "Laptops",
                extractedCity: "Karachi",
                budgetPkr: 95000,
                intentReason: "Explicit purchase request",
                suggestedReply: "Assalam-o-Alaikum, we have ThinkPad X1 in Karachi.",
              }),
            },
          },
        ],
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const res = await scoreBuyerIntent(
      { source: "reddit", title: "WTB ThinkPad X1", body: "Karachi budget 95k" },
      ["ThinkPad"]
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.isBuyer).toBe(true);
    expect(res.intentScore).toBe(91);
    expect(res.extractedCity).toBe("Karachi");
  });

  it("matchesCityFilter handles null, empty, and case-insensitive cities", () => {
    expect(matchesCityFilter("Karachi", ["Lahore"])).toBe(false);
    expect(matchesCityFilter(null, ["Lahore"])).toBe(true);
    expect(matchesCityFilter("lahore", ["Lahore"])).toBe(true);
    expect(matchesCityFilter("Multan", [])).toBe(true);
  });

  it("humanizeReply strips robotic AI phrases and incorporates brandProfile", async () => {
    expect(
      humanizeReply("I hope this finds you well! Please feel free to reach out for seamless delivery.")
    ).toBe("reach out for delivery.");

    const res = await scoreBuyerIntent(
      {
        source: "reddit",
        title: "Need mechanical keyboard in Lahore",
        body: "Looking for red switches",
      },
      ["mechanical keyboard"],
      {
        name: "TechZone PK",
        tone: "English",
        codTerms: "Same-day COD in Lahore",
        storeUrl: "https://techzone.pk",
        objectionHandler: "7-day replacement warranty",
      }
    );

    expect(res.suggestedReply).toContain("TechZone PK");
    expect(res.suggestedReply).toContain("Same-day COD in Lahore");
    expect(res.suggestedReply).toContain("https://techzone.pk");
  });

  it("rejects seller posts even when they contain a question mark or Roman Urdu seller wording", async () => {
    const qSeller = await scoreBuyerIntent(
      {
        source: "reddit",
        title: "Original Nike shoes available DM for price? Karachi delivery",
        body: "",
      },
      ["shoes"]
    );
    const romanSeller = await scoreBuyerIntent(
      {
        source: "public_web",
        title: "Imported watches available hain inbox karein Lahore",
        body: "For sale",
      },
      ["watches"]
    );
    expect(qSeller.isBuyer).toBe(false);
    expect(romanSeller.isBuyer).toBe(false);
  });

  it("detects software/web/app client leads in English and Roman Urdu", async () => {
    const en = await scoreBuyerIntent(
      {
        source: "reddit",
        title: "Looking for a Flutter developer for our startup app?",
        body: "Budget around 150k, Lahore based preferred",
      },
      ["flutter developer"]
    );
    const ur = await scoreBuyerIntent(
      {
        source: "facebook_public",
        title: "Mujhe apni website banwani hai, koi acha developer batao",
        body: "Ecommerce store, Karachi",
      },
      ["website banwani"]
    );
    expect(en.isBuyer).toBe(true);
    expect(en.extractedCategory).toBe("software_services");
    expect(ur.isBuyer).toBe(true);
    expect(ur.extractedCategory).toBe("software_services");
  });

  it("rejects freelancers advertising web/app services", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "facebook_public",
        title: "We offer web development services, hire us for your website!",
        body: "Check our portfolio. DM for web projects",
      },
      ["website developer"]
    );
    expect(res.isBuyer).toBe(false);
  });

  it("extractContactInfo extracts Pakistani phone/WhatsApp, email, and @handle", () => {
    const res = extractContactInfo(
      "Need smartwatch in Lahore, WhatsApp 0300-1234567 or email buyer.pk@gmail.com @ali_pk"
    );
    expect(res).toEqual({
      contactPhone: "+923001234567",
      contactEmail: "buyer.pk@gmail.com",
      contactHandle: "@ali_pk",
    });

    const wa = extractContactInfo("Ping me at wa.me/923211112233");
    expect(wa.contactPhone).toBe("+923211112233");
    expect(wa.contactEmail).toBeNull();

    const api = extractContactInfo(
      "https://api.whatsapp.com/send?phone=923001112233&text=hi"
    );
    expect(api.contactPhone).toBe("+923001112233");

    const ig = extractContactInfo("DM me https://instagram.com/pak.buyer");
    expect(ig.contactHandle).toBe("@pak.buyer");
  });
});

describe("expanded Roman Urdu / Urdu / city coverage", () => {
  beforeEach(() => {
    delete process.env.OPENAI_API_KEY;
  });

  it("recognises newer Roman Urdu phrasing", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "facebook_public",
        title: "Air fryer price btao Pindi mein, COD available?",
        body: "budget 15k hai",
      },
      ["air fryer"]
    );
    expect(res.isBuyer).toBe(true);
    expect(res.extractedCity).toBe("Rawalpindi");
    expect(res.budgetPkr).toBe(15000);
  });

  it("recognises Urdu script requests and city names", async () => {
    const res = await scoreBuyerIntent(
      { source: "x_public", title: "لاہور میں اچھا موبائل چاہیے", body: "" },
      ["موبائل"]
    );
    expect(res.isBuyer).toBe(true);
    expect(res.extractedCity).toBe("Lahore");
  });

  it("rejects business-account authors without buyer phrasing", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "instagram_public",
        title: "Premium sneakers collection Karachi",
        body: "Quality shoes",
        authorHandle: "karachi_shoes_store",
      },
      ["sneakers"]
    );
    expect(res.isBuyer).toBe(false);
  });

  it("puts a city-specific delivery ETA in the draft reply", async () => {
    const res = await scoreBuyerIntent(
      {
        source: "reddit",
        title: "Need a dashcam in Lahore under 20k",
        body: "Where can I buy?",
      },
      ["dashcam"],
      { name: "Shop", tone: "English", codTerms: "COD" }
    );
    expect(res.suggestedReply).toContain("same-day or next-day");
  });
});
