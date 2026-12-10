export type OpenSourceScraperCategory = "web_ai" | "social";

export interface OpenSourceScraperDef {
  id: string;
  name: string;
  repo: string;
  githubUrl: string;
  category: OpenSourceScraperCategory;
  language: string;
  keyStrength: string;
  bestFor: string;
  installCmd: string;
  pythonModule?: string;
  npmPackage?: string;
  envVarHint?: string;
  supportsUrlScrape: boolean;
  defaultTargetHint: string;
}

export const OPEN_SOURCE_SCRAPERS: ReadonlyArray<OpenSourceScraperDef> = [
  {
    id: "crawlee",
    name: "Crawlee",
    repo: "apify/crawlee · crawlee-python",
    githubUrl: "https://github.com/apify/crawlee",
    category: "web_ai",
    language: "TypeScript / Node.js & Python",
    keyStrength:
      "Switches seamlessly between fast HTTP (Cheerio) and Playwright/Puppeteer, built-in retries, queues & proxy rotation",
    bestFor: "Production-grade e-commerce & multi-page crawling (Next.js/Node)",
    installCmd: "pnpm add crawlee playwright",
    npmPackage: "crawlee",
    pythonModule: "crawlee",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.daraz.pk/",
  },
  {
    id: "crawl4ai",
    name: "Crawl4AI",
    repo: "unclecode/crawl4ai",
    githubUrl: "https://github.com/unclecode/crawl4ai",
    category: "web_ai",
    language: "Python",
    keyStrength:
      "Async Playwright, strips nav/ads/footers, outputs clean Markdown or structured JSON for LLMs",
    bestFor: "Turning product/forum pages into clean AI-ready data",
    installCmd: "py -3 -m pip install -U crawl4ai && py -3 -m crawl4ai-setup",
    pythonModule: "crawl4ai",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.pakwheels.com/forums/",
  },
  {
    id: "firecrawl",
    name: "Firecrawl",
    repo: "firecrawl/firecrawl",
    githubUrl: "https://github.com/firecrawl/firecrawl",
    category: "web_ai",
    language: "TypeScript / Python SDK",
    keyStrength:
      "Self-hostable crawler that turns entire websites into Markdown/JSON via one API",
    bestFor: "Full-site indexing & AI agent pipelines",
    installCmd: "pnpm add @mendable/firecrawl-js",
    envVarHint: "FIRECRAWL_API_URL or FIRECRAWL_API_KEY",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.olx.com.pk/",
  },
  {
    id: "scrapling",
    name: "Scrapling",
    repo: "D4Vinci/Scrapling",
    githubUrl: "https://github.com/D4Vinci/Scrapling",
    category: "web_ai",
    language: "Python",
    keyStrength:
      "Built-in stealth/anti-bot bypass + adaptive selectors that survive HTML layout changes",
    bestFor: "Heavily protected e-commerce sites",
    installCmd: "py -3 -m pip install scrapling[all]",
    pythonModule: "scrapling",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.daraz.pk/",
  },
  {
    id: "scrapy",
    name: "Scrapy + scrapy-playwright",
    repo: "scrapy/scrapy",
    githubUrl: "https://github.com/scrapy/scrapy",
    category: "web_ai",
    language: "Python",
    keyStrength: "Mature, ultra-fast, low-memory crawling framework",
    bestFor: "Large-scale structured catalog scraping",
    installCmd: "py -3 -m pip install scrapy scrapy-playwright",
    pythonModule: "scrapy",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.daraz.pk/",
  },
  {
    id: "social-media-scraper",
    name: "Multi-Platform Social Scraper",
    repo: "PLA-yi/social-media-scraper",
    githubUrl: "https://github.com/PLA-yi/social-media-scraper",
    category: "social",
    language: "Python (FastAPI) + Vue 3 + Playwright",
    keyStrength:
      "Unified web dashboard covering TikTok, Reddit, X, and YouTube with session management",
    bestFor: "All-in-one multi-network social monitoring",
    installCmd:
      "git clone https://github.com/PLA-yi/social-media-scraper.git vendor/social-media-scraper",
    envVarHint: "SOCIAL_MEDIA_SCRAPER_URL",
    supportsUrlScrape: false,
    defaultTargetHint: "http://127.0.0.1:8000",
  },
  {
    id: "twscrape",
    name: "X / Twitter (twscrape)",
    repo: "vladkens/twscrape",
    githubUrl: "https://github.com/vladkens/twscrape",
    category: "social",
    language: "Python (Async)",
    keyStrength:
      "Async Python scraper using account/cookie rotation for tweets, search, and profiles",
    bestFor: "X / Twitter search & buyer-intent tweets",
    installCmd: "py -3 -m pip install twscrape",
    pythonModule: "twscrape",
    supportsUrlScrape: false,
    defaultTargetHint: "looking for website developer Pakistan",
  },
  {
    id: "instaloader",
    name: "Instagram (Instaloader)",
    repo: "instaloader/instaloader",
    githubUrl: "https://github.com/instaloader/instaloader",
    category: "social",
    language: "Python",
    keyStrength:
      "CLI/library for public profiles, posts, captions, and comments (works best with session cookie)",
    bestFor: "Instagram e-commerce store & comment lead discovery",
    installCmd: "py -3 -m pip install instaloader",
    pythonModule: "instaloader",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.instagram.com/",
  },
  {
    id: "tiktok-api",
    name: "TikTok-Api",
    repo: "davidteather/TikTok-Api",
    githubUrl: "https://github.com/davidteather/TikTok-Api",
    category: "social",
    language: "Python + Playwright",
    keyStrength:
      "Playwright wrapper for trending feeds, hashtags, and video metadata",
    bestFor: "TikTok hashtag & trending product discovery",
    installCmd: "py -3 -m pip install TikTokApi && py -3 -m playwright install",
    pythonModule: "TikTokApi",
    supportsUrlScrape: false,
    defaultTargetHint: "#pakistanonlineshopping",
  },
  {
    id: "camoufox",
    name: "Stealth Browser (Camoufox)",
    repo: "daijro/camoufox",
    githubUrl: "https://github.com/daijro/camoufox",
    category: "social",
    language: "Python (Playwright Firefox)",
    keyStrength:
      "Anti-detect Firefox-based Playwright driver for sites that block standard headless Chromium",
    bestFor: "Anti-bot protected social & marketplace targets",
    installCmd: "py -3 -m pip install camoufox[geoip] && py -3 -m camoufox fetch",
    pythonModule: "camoufox",
    supportsUrlScrape: true,
    defaultTargetHint: "https://www.daraz.pk/",
  },
];
