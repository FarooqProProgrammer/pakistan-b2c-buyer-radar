import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { dispatchLeadAlerts, type LeadPayload } from "@/alerts/dispatcher";
import type { AlertConfig } from "@/db/schema";

const sampleLead: LeadPayload = {
  id: 1,
  intentScore: 85,
  extractedProduct: "Mechanical Keyboard",
  extractedCity: "Lahore",
  budgetPkr: 15000,
  intentReason: "Buyer asking for recommendation",
  suggestedReply: "Assalam-o-Alaikum, we have mechanical keyboards in Lahore.",
  source: "reddit",
  url: "https://reddit.com/r/PakistaniTech/comments/1",
  title: "Need mechanical keyboard in Lahore",
};

describe("alert dispatcher", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env.TELEGRAM_BOT_TOKEN = "bot-token-123";
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    vi.restoreAllMocks();
  });

  it("sends Telegram message and skips disabled or below-minScore configs", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const configs: AlertConfig[] = [
      {
        id: 1,
        channel: "telegram",
        target: "123456",
        minScore: 70,
        isEnabled: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 2,
        channel: "telegram",
        target: "999999",
        minScore: 95,
        isEnabled: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 3,
        channel: "webhook",
        target: "https://example.com/hook",
        minScore: 50,
        isEnabled: false,
        createdAt: new Date().toISOString(),
      },
    ];

    const res = await dispatchLeadAlerts({ lead: sampleLead, configs });
    expect(res).toEqual({ sent: 1, failed: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toContain("api.telegram.org/bot");
  });

  it("sends JSON POST to webhook and handles HTTP 500 without throwing", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 500 });
    vi.stubGlobal("fetch", fetchMock);

    const configs: AlertConfig[] = [
      {
        id: 1,
        channel: "webhook",
        target: "https://hooks.example.com/leads",
        minScore: 60,
        isEnabled: true,
        createdAt: new Date().toISOString(),
      },
    ];

    const res = await dispatchLeadAlerts({ lead: sampleLead, configs });
    expect(res).toEqual({ sent: 0, failed: 1 });
  });
});
