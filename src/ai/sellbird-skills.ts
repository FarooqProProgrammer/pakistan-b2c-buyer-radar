import { humanizeReply } from "./intent-scorer";
import { runSellbirdPrompt } from "./sellbird-runner";

export interface OutreachDraftResult {
  pickedReason: string;
  subject: string;
  body: string;
  provider: string;
}

export interface ReplyClassificationResult {
  classification:
    | "interested"
    | "question"
    | "not_now"
    | "unsubscribe"
    | "other";
  suggestedFollowup: string;
  provider: string;
}

function tryParseJson<T>(raw: string | null): T | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) return null;
    try {
      return JSON.parse(match[0]) as T;
    } catch {
      return null;
    }
  }
}

export async function personalizeOutreach(params: {
  companyName: string;
  websiteSummary: string;
  decisionMakerName: string;
  decisionMakerRole: string;
  offerSummary: string;
}): Promise<OutreachDraftResult> {
  const prompt = [
    "You are Sellbird, an outbound sales writer. Write a short, plain-text personal cold email (under 90 words, zero buzzwords, zero emojis).",
    `Company: ${params.companyName}`,
    `Decision maker: ${params.decisionMakerName || "Founder"} (${params.decisionMakerRole || "Owner"})`,
    `Website context: ${params.websiteSummary || "No website summary available"}`,
    `Our offer: ${params.offerSummary}`,
    'Return strict JSON: {"pickedReason": "1 sentence why they fit", "subject": "short natural subject", "body": "plain text email"}',
  ].join("\n");

  const { text, provider } = await runSellbirdPrompt(prompt);
  const parsed = tryParseJson<{
    pickedReason?: string;
    subject?: string;
    body?: string;
  }>(text);

  if (parsed?.subject && parsed?.body) {
    return {
      pickedReason:
        parsed.pickedReason?.trim() ||
        `${params.companyName} matches the target offer criteria.`,
      subject: humanizeReply(parsed.subject),
      body: humanizeReply(parsed.body),
      provider,
    };
  }

  const firstName = params.decisionMakerName.split(" ")[0] || "there";
  const snippet = params.websiteSummary
    ? `Saw ${params.companyName}'s focus on ${params.websiteSummary.slice(0, 80).trim()}...`
    : `Checked out ${params.companyName} and noticed a fit for what we build.`;

  return {
    pickedReason: params.websiteSummary
      ? `${params.companyName} website context aligns with: ${params.offerSummary.slice(0, 70)}`
      : `${params.companyName} added to campaign target list.`,
    subject: `Quick question for ${params.companyName}`,
    body: `Hi ${firstName},\n\n${snippet}\n\nWe help teams like yours with ${params.offerSummary}. Worth a quick 10-minute chat this week?\n\nBest`,
    provider: "heuristic",
  };
}

export async function classifyReply(params: {
  replyBody: string;
  companyName: string;
  offerSummary: string;
}): Promise<ReplyClassificationResult> {
  const prompt = [
    "Classify this outreach reply into one of: interested, question, not_now, unsubscribe, other.",
    `Company: ${params.companyName}`,
    `Offer: ${params.offerSummary}`,
    `Reply: ${params.replyBody}`,
    'Return strict JSON: {"classification": "...", "suggestedFollowup": "1-2 sentence plain-text reply"}',
  ].join("\n");

  const { text, provider } = await runSellbirdPrompt(prompt);
  const parsed = tryParseJson<{
    classification?: ReplyClassificationResult["classification"];
    suggestedFollowup?: string;
  }>(text);

  if (parsed?.classification && parsed?.suggestedFollowup) {
    return {
      classification: parsed.classification,
      suggestedFollowup: humanizeReply(parsed.suggestedFollowup),
      provider,
    };
  }

  const lower = params.replyBody.toLowerCase();
  if (/\b(unsubscribe|remove|stop|not interested|no thanks)\b/.test(lower)) {
    return {
      classification: "unsubscribe",
      suggestedFollowup: "Understood — I have removed you from follow-ups.",
      provider: "heuristic",
    };
  }
  if (/\b(later|next month|q[1-4]|not now|busy)\b/.test(lower)) {
    return {
      classification: "not_now",
      suggestedFollowup:
        "No problem at all. Happy to check back in a few weeks if helpful.",
      provider: "heuristic",
    };
  }
  if (/\?|\b(price|cost|how much|details|more info)\b/.test(lower)) {
    return {
      classification: "question",
      suggestedFollowup:
        "Happy to share specifics — what is the best time for a quick 10-minute call or WhatsApp voice note?",
      provider: "heuristic",
    };
  }
  if (/\b(yes|sure|interested|let's talk|call|demo|send)\b/.test(lower)) {
    return {
      classification: "interested",
      suggestedFollowup:
        "Great! Does tomorrow at 3 PM PKT work for a quick 10-minute walkthrough?",
      provider: "heuristic",
    };
  }

  return {
    classification: "other",
    suggestedFollowup: "Thanks for getting back to me — let me know if you'd like any details.",
    provider: "heuristic",
  };
}
