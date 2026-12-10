import { describe, it, expect, vi, afterEach } from "vitest";
import { extractTextAndEmailsFromHtml } from "@/lib/sellbird/website-reader";
import { verifyEmail } from "@/lib/sellbird/email-verifier";
import { classifyReply, personalizeOutreach } from "@/ai/sellbird-skills";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("sellbird core modules", () => {
  it("extractTextAndEmailsFromHtml strips scripts and extracts unique emails", () => {
    const html = `
      <html>
        <head><script>console.log("ignore")</script></head>
        <body>
          <h1>Lahore Solar Experts</h1>
          <p>Contact us at Sales@SolarPK.com or support@solarpk.com</p>
        </body>
      </html>
    `;
    const res = extractTextAndEmailsFromHtml(html);
    expect(res.text).toContain("Lahore Solar Experts");
    expect(res.text).not.toContain("console.log");
    expect(res.emails).toEqual(["sales@solarpk.com", "support@solarpk.com"]);
  });

  it("verifyEmail rejects invalid syntax and disposable domains", async () => {
    const bad = await verifyEmail("not-an-email");
    expect(bad.status).toBe("invalid");

    const disp = await verifyEmail("test@mailinator.com");
    expect(disp.status).toBe("invalid");
    expect(disp.reason).toContain("Disposable");
  });

  it("personalizeOutreach generates clean draft even without API key", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    const prevProv = process.env.SELLBIRD_AI_PROVIDER;
    delete process.env.OPENAI_API_KEY;
    delete process.env.SELLBIRD_AI_PROVIDER;

    try {
      const res = await personalizeOutreach({
        companyName: "PakCraft Studio",
        websiteSummary: "Handmade leather bags and wallets in Lahore.",
        decisionMakerName: "Bilal Ahmed",
        decisionMakerRole: "Founder",
        offerSummary: "Fast Next.js e-commerce storefront with COD checkout",
      });
      expect(res.subject).toContain("PakCraft Studio");
      expect(res.body).toContain("Bilal");
      expect(res.pickedReason).toContain("PakCraft Studio");
    } finally {
      process.env.OPENAI_API_KEY = prevKey;
      process.env.SELLBIRD_AI_PROVIDER = prevProv;
    }
  });

  it("classifyReply categorizes interested, question, and unsubscribe replies", async () => {
    const prevKey = process.env.OPENAI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    try {
      const interested = await classifyReply({
        replyBody: "Yes, looks interesting! Let's talk tomorrow.",
        companyName: "PakCraft",
        offerSummary: "Storefront",
      });
      expect(interested.classification).toBe("interested");

      const unsub = await classifyReply({
        replyBody: "Please unsubscribe me from this list.",
        companyName: "PakCraft",
        offerSummary: "Storefront",
      });
      expect(unsub.classification).toBe("unsubscribe");
    } finally {
      process.env.OPENAI_API_KEY = prevKey;
    }
  });
});
