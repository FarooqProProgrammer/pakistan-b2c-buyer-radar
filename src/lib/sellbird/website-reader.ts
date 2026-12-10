export interface WebsiteReadResult {
  websiteUrl: string;
  summary: string;
  emails: string[];
  pagesRead: number;
}

export function extractTextAndEmailsFromHtml(html: string): {
  text: string;
  emails: string[];
} {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ");
  const text = withoutScripts
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const emailMatches =
    html.match(/\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g) ?? [];
  const emails = Array.from(
    new Set(
      emailMatches
        .map((e) => e.toLowerCase())
        .filter((e) => !e.endsWith(".png") && !e.endsWith(".jpg"))
    )
  );

  return { text, emails };
}

export async function readTargetWebsite(
  rawUrl: string
): Promise<WebsiteReadResult> {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { websiteUrl: "", summary: "", emails: [], pagesRead: 0 };
  }

  const baseUrl = trimmed.startsWith("http") ? trimmed : `https://${trimmed}`;
  let origin: string;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    return { websiteUrl: trimmed, summary: "", emails: [], pagesRead: 0 };
  }

  const candidatePaths = [baseUrl, `${origin}/about`, `${origin}/contact`];
  const uniqueUrls = Array.from(new Set(candidatePaths)).slice(0, 3);
  const allEmails = new Set<string>();
  const textSnippets: string[] = [];
  let pagesRead = 0;

  for (const url of uniqueUrls) {
    try {
      const res = await fetch(url, {
        headers: {
          "User-Agent": "SellbirdReader/1.0 (+https://github.com/ethanplusai/sellbird)",
        },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const html = await res.text();
      pagesRead++;
      const { text, emails } = extractTextAndEmailsFromHtml(html);
      for (const e of emails) allEmails.add(e);
      if (text) textSnippets.push(text.slice(0, 400));
    } catch {
      // Ignore unreachable subpage
    }
  }

  return {
    websiteUrl: baseUrl,
    summary: textSnippets.join(" ").slice(0, 600).trim(),
    emails: Array.from(allEmails),
    pagesRead,
  };
}
