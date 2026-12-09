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

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatTelegramMessage(lead: LeadPayload): string {
  const lines = [
    `🎯 <b>New Buyer Lead</b> (Score: ${lead.intentScore}/100)`,
    lead.extractedProduct
      ? `<b>Product:</b> ${escapeHtml(lead.extractedProduct)}`
      : null,
    lead.extractedCity
      ? `<b>City:</b> ${escapeHtml(lead.extractedCity)}`
      : null,
    lead.budgetPkr
      ? `<b>Budget:</b> PKR ${lead.budgetPkr.toLocaleString()}`
      : null,
    `<b>Source:</b> ${escapeHtml(lead.source)}`,
    `<b>Post:</b> ${escapeHtml(lead.title)}`,
    `<b>Link:</b> ${escapeHtml(lead.url)}`,
    lead.suggestedReply
      ? `\n<b>Draft Reply:</b>\n${escapeHtml(lead.suggestedReply)}`
      : null,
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
          console.error("Alert dispatch failed: TELEGRAM_BOT_TOKEN is not set", {
            configId: config.id,
            channel: config.channel,
          });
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
              parse_mode: "HTML",
              disable_web_page_preview: true,
            }),
          }
        );
        if (res.ok) sent++;
        else {
          console.error("Telegram alert dispatch failed", {
            configId: config.id,
            status: res.status,
          });
          failed++;
        }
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
        else {
          console.error("Webhook alert dispatch failed", {
            configId: config.id,
            target: config.target,
            status: res.status,
          });
          failed++;
        }
      }
    } catch (err) {
      console.error("Alert dispatch threw error", {
        configId: config.id,
        channel: config.channel,
        error: err instanceof Error ? err.message : String(err),
      });
      failed++;
    }
  }

  return { sent, failed };
}

export async function dispatchDigestAlert(params: {
  summaryText: string;
  configs: AlertConfig[];
  event?: string;
}): Promise<{ sent: number; failed: number }> {
  const { summaryText, configs } = params;
  const event = params.event ?? "buyer_radar.daily_digest";
  let sent = 0;
  let failed = 0;

  for (const config of configs) {
    if (!config.isEnabled) continue;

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
              text: summaryText,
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
            event,
            summaryText,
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
