import type { AlertConfig } from "@/db/schema";

export interface LeadPayload {
  id: number;
  intentScore: number;
  extractedProduct: string | null;
  extractedCity: string | null;
  budgetPkr: number | null;
  intentReason: string;
  suggestedReply: string;
  source: string;
  url: string;
  title: string;
}

function formatTelegramMessage(lead: LeadPayload): string {
  const lines = [
    `🎯 *New Buyer Lead* (Score: ${lead.intentScore}/100)`,
    lead.extractedProduct ? `*Product:* ${lead.extractedProduct}` : null,
    lead.extractedCity ? `*City:* ${lead.extractedCity}` : null,
    lead.budgetPkr ? `*Budget:* PKR ${lead.budgetPkr.toLocaleString()}` : null,
    `*Source:* ${lead.source}`,
    `*Post:* ${lead.title}`,
    `*Link:* ${lead.url}`,
    lead.suggestedReply ? `\n*Draft Reply:*\n${lead.suggestedReply}` : null,
  ].filter(Boolean);

  return lines.join("\n");
}

export async function dispatchLeadAlerts(params: {
  lead: LeadPayload;
  configs: AlertConfig[];
}): Promise<{ sent: number; failed: number }> {
  const { lead, configs } = params;
  let sent = 0;
  let failed = 0;

  for (const config of configs) {
    if (!config.isEnabled) continue;
    if (lead.intentScore < config.minScore) continue;

    try {
      if (config.channel === "telegram") {
        const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
        if (!token) {
          failed++;
          continue;
        }
        const res = await fetch(
          `https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: config.target,
              text: formatTelegramMessage(lead),
              parse_mode: "Markdown",
              disable_web_page_preview: true,
            }),
          }
        );
        if (res.ok) sent++;
        else failed++;
      } else if (config.channel === "webhook") {
        const res = await fetch(config.target, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            event: "buyer_lead.qualified",
            lead,
          }),
        });
        if (res.ok) sent++;
        else failed++;
      }
    } catch {
      failed++;
    }
  }

  return { sent, failed };
}
