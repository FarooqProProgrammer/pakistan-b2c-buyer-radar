import { chromium, type Browser } from "playwright-core";
import { extractContactInfo } from "@/ai/intent-scorer";
import { parseBingWebHtml } from "@/connectors/public-web";
import { isPublicUrl } from "@/lib/url-guard";

export interface BrowsePageResult {
  url: string;
  title: string;
  text: string;
  links: Array<{ text: string; href: string }>;
  contact: {
    contactPhone: string | null;
    contactEmail: string | null;
    contactHandle: string | null;
  };
  engine: "playwright" | "fetch";
}

export interface SearchResultItem {
  title: string;
  url: string;
  snippet: string;
}

export interface DeepResearchResult {
  topic: string;
  searchResults: SearchResultItem[];
  pagesVisited: BrowsePageResult[];
  discoveredContacts: Array<{
    url: string;
    title: string;
    phone: string | null;
    email: string | null;
    handle: string | null;
  }>;
}

async function launchBrowser(): Promise<Browser | null> {
  for (const channel of ["chrome", "msedge"] as const) {
    try {
      return await chromium.launch({
        channel,
        headless: true,
        args: ["--disable-blink-features=AutomationControlled", "--no-sandbox"],
      });
    } catch {
      // try next browser channel
    }
  }
  return null;
}

/** Follows redirects by hand, so that every hop is checked before it is requested. */
async function publicAddress(url: string): Promise<string> {
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    if (!(await isPublicUrl(current))) {
      throw new Error(`${current} is not a public web address`);
    }
    const res = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(10_000) });
    await res.body?.cancel();
    const location = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !location) return current;
    current = new URL(location, current).href;
  }
  throw new Error(`Too many redirects from ${url}`);
}

export async function browseWebpage(
  rawUrl: string,
  options?: { scroll?: boolean }
): Promise<BrowsePageResult> {
  const url = await publicAddress(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
  const browser = await launchBrowser();

  if (browser) {
    try {
      const context = await browser.newContext({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      });
      const page = await context.newPage();
      await page.route("**/*", async (route) =>
        (await isPublicUrl(route.request().url())) ? route.continue() : route.abort()
      );
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15_000 });
      if (!(await isPublicUrl(page.url()))) {
        throw new Error("The page redirected to a private address");
      }
      await page.waitForTimeout(800);

      if (options?.scroll) {
        await page.evaluate(() => window.scrollBy(0, 1200));
        await page.waitForTimeout(400);
      }

      const extracted = await page.evaluate(() => {
        const title = document.title || "";
        const text = (document.body?.innerText || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 4000);
        const links = Array.from(document.querySelectorAll("a[href]"))
          .slice(0, 25)
          .map((a) => ({
            text: (a.textContent || "").trim().slice(0, 80),
            href: (a as HTMLAnchorElement).href,
          }))
          .filter((l) => l.href.startsWith("http"));
        return { title, text, links };
      });

      const contact = extractContactInfo(`${extracted.title}\n${extracted.text}`);
      return {
        url,
        title: extracted.title,
        text: extracted.text,
        links: extracted.links,
        contact,
        engine: "playwright",
      };
    } finally {
      await browser.close();
    }
  }

  // Lightweight HTTP fallback if no local Chrome/Edge binary is available
  const res = await fetch(url, {
    redirect: "error",
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
    signal: AbortSignal.timeout(10_000),
  });
  const html = await res.text();
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = (titleMatch?.[1] ?? "").trim();
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 4000);
  const contact = extractContactInfo(`${title}\n${text}`);
  return {
    url,
    title,
    text,
    links: [],
    contact,
    engine: "fetch",
  };
}

export async function browserSearch(
  query: string,
  maxResults = 6
): Promise<SearchResultItem[]> {
  const searchUrl = `https://www.bing.com/search?q=${encodeURIComponent(query)}`;
  const browser = await launchBrowser();

  if (browser) {
    try {
      const context = await browser.newContext({
        userAgent:
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      });
      const page = await context.newPage();
      await page.goto(searchUrl, {
        waitUntil: "domcontentloaded",
        timeout: 15_000,
      });
      const html = await page.content();
      return parseBingWebHtml(html)
        .slice(0, maxResults)
        .map((r) => ({ title: r.title, url: r.url, snippet: r.body }));
    } finally {
      await browser.close();
    }
  }

  const res = await fetch(searchUrl, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
    },
    signal: AbortSignal.timeout(10_000),
  });
  const html = await res.text();
  return parseBingWebHtml(html)
    .slice(0, maxResults)
    .map((r) => ({ title: r.title, url: r.url, snippet: r.body }));
}

export async function deepResearch(
  topic: string,
  maxPages = 3
): Promise<DeepResearchResult> {
  const searchResults = await browserSearch(topic, Math.max(maxPages, 5));
  const pagesVisited: BrowsePageResult[] = [];
  const discoveredContacts: DeepResearchResult["discoveredContacts"] = [];

  for (const item of searchResults.slice(0, maxPages)) {
    try {
      const page = await browseWebpage(item.url, { scroll: true });
      pagesVisited.push(page);
      if (
        page.contact.contactPhone ||
        page.contact.contactEmail ||
        page.contact.contactHandle
      ) {
        discoveredContacts.push({
          url: page.url,
          title: page.title || item.title,
          phone: page.contact.contactPhone,
          email: page.contact.contactEmail,
          handle: page.contact.contactHandle,
        });
      }
    } catch {
      // Skip unreachable page and continue research
    }
  }

  return {
    topic,
    searchResults,
    pagesVisited,
    discoveredContacts,
  };
}
