# Pakistan B2C Buyer-Intent Radar — Design Document

**Date:** 2026-12-09  
**Status:** Draft (Pending User Approval)  
**Target Market:** Pakistan B2C E-Commerce (English + Roman Urdu)

---

## 1. Intent & Why

Pakistani shoppers frequently post public buying requests—such as *"I need a good mechanical keyboard under 15k in Lahore"*, *"anyone selling original skincare in Karachi?"*, or *"ye kurta kahan se milega?"*—across Reddit, public Facebook Groups, X, forums, and YouTube/TikTok comments.

Manual searching across these platforms is slow, noisy (dominated by sellers and spam), and misses time-sensitive buyers who purchase from whoever replies first. This product automates **discovery, intent filtering, and response drafting** so an e-commerce seller can reach high-intent Pakistani B2C buyers within minutes of their request.

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- **Automated Multi-Source Discovery:** Periodically scan public, low-ban-risk Pakistani online spaces for B2C buying requests across any product category.
- **Bilingual AI Intent Scoring (English + Roman Urdu):** Separate genuine buyers from sellers/spam, score buying intent (`0–100`), and extract structured fields: `product`, `category`, `city` (e.g., Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan), `budgetPkr`, and `urgency`.
- **Actionable Lead Dashboard:** Web UI to manage keyword/category watchlists, review scored leads with source links, copy AI-drafted replies (in English or Roman Urdu), and track lead status (`new`, `contacted`, `won`, `dismissed`).
- **Real-Time Alerts:** Notify the user when a high-intent lead (score ≥ threshold) is found, via Telegram Bot, Email/Webhook, or in-app feed.
- **Reliable Background Orchestration:** Use **Inngest** for scheduled polling, fan-out per watchlist/source, retries, rate-limiting, and event-driven AI enrichment.

### Non-Goals (v1)
- **No Private Facebook Group Scraping / Cookie Automation:** Will not use personal Facebook session cookies or headless browser login automation.
- **No Unsolicited Auto-DM / Auto-WhatsApp Spamming:** Replies are drafted for human review and manual sending (human-in-the-loop).
- **No Multi-Tenant SaaS Billing / Auth in v1:** Built as a single-workspace product first (cleanly structured so multi-user auth can be layered on later).

### Anti-Goals
- Surfacing seller advertisements (*"Available in stock, DM for price"*) as buyer leads.
- Crashing the pipeline when one source API key is missing or rate-limited.
- Flooding the user with duplicate posts or low-intent chatter.

---

## 3. Approaches Considered

1. **Approach 1: Multi-Platform Buyer-Intent Radar (Public APIs + Search Index + AI Filter) — *Selected***
   - Uses safe public sources (Reddit public JSON/API, Google Search / SerpAPI indexing public Facebook Groups/X/forums, YouTube Data API for video comments, and an optional Apify connector for *public* Facebook Groups) + LLM intent scoring.
   - **Why selected:** Reliable 24/7 operation, zero account-ban risk, handles Roman Urdu + English natively, and still surfaces public Facebook Group posts via search indexing/managed APIs.
2. **Approach 2: Facebook-Group-First Browser Scraper — *Rejected***
   - Uses Playwright/session cookies to scrape private and public Facebook Groups directly.
   - **Trade-off:** Higher local FB volume, but violates Meta ToS, triggers frequent account bans, and breaks on DOM changes.
3. **Approach 3: Reverse-E-Commerce "Post Your Request" Board — *Rejected***
   - Builds a marketplace where buyers come post requests.
   - **Trade-off:** Zero scraping risk, but suffers from a cold-start marketing problem before any leads exist.

---

## 4. Architecture & Technical Decisions

*Note: The user specified a frontend, backend, and **Inngest** for background jobs. Specific framework, database, and connector choices below are our recommended defaults and can be adjusted.*

### Tech Stack
- **Full-Stack Framework:** **Next.js (App Router, TypeScript)** + **Tailwind CSS** (provides both the frontend UI and backend Route Handlers in one codebase).
- **Background Jobs:** **Inngest** (`inngest` TypeScript SDK) with `/api/inngest` endpoint for scheduled cron jobs, fan-out events, retries, and concurrency control.
- **Database:** **SQLite + Drizzle ORM** (`better-sqlite3` for zero-config local/MVP persistence, cleanly swappable to PostgreSQL via Drizzle schema).
- **AI Intent Engine:** OpenAI-compatible Chat Completions API (structured JSON output) with a deterministic rule/mock fallback for offline testing.

### Data Model (Core Tables)
1. `watchlists`: `id`, `name`, `keywordsJson` (e.g. `["laptop", "skincare", "kurta"]`), `citiesJson` (optional city filter), `sourcesJson` (enabled connectors), `minIntentScore` (default `65`), `isActive`, `pollIntervalMinutes`, `createdAt`.
2. `raw_signals`: `id`, `source` (`reddit` | `serpapi` | `youtube` | `apify_fb`), `externalId`, `url`, `authorHandle`, `title`, `body`, `publishedAt`, `fetchedAt`. Unique constraint on `(source, externalId)` for deduplication.
3. `leads`: `id`, `watchlistId`, `rawSignalId`, `intentScore` (`0–100`), `isBuyer` (boolean), `extractedProduct`, `extractedCategory`, `extractedCity`, `budgetPkr`, `intentReason`, `suggestedReply`, `status` (`new` | `contacted` | `won` | `dismissed`), `alertedAt`, `createdAt`.
4. `alert_configs`: `id`, `channel` (`telegram` | `webhook`), `target` (chat ID or URL), `minScore`, `isEnabled`.
5. `job_runs`: `id`, `source`, `watchlistId`, `status` (`success` | `skipped` | `error`), `itemsFetched`, `leadsCreated`, `errorMessage`, `ranAt` (for UI observability).

### Source Connectors (`SourceConnector` Interface)
Each connector implements `fetchSignals(watchlist, since): Promise<RawSignalInput[]>` and degrades gracefully if its API key is absent:
1. **Reddit Connector:** Queries Pakistani subreddits (`r/pakistan`, `r/PakistaniTech`, `r/PakGamers`, `r/Lahore`, `r/Karachi`, `r/Islamabad`, etc.) via public Reddit search/new JSON endpoints using buyer-intent + watchlist keywords. Works out of the box without paid API keys.
2. **Search Index Connector (SerpAPI / Google Search):** Queries indexed public posts across Pakistan (`site:facebook.com/groups`, `site:x.com`, forums) with intent phrases (`"looking for"`, `"anyone selling"`, `"I need"`, `"chahiye"`, `"kahan se milega"`) + watchlist keywords.
3. **YouTube Comments Connector (YouTube Data API v3):** Searches recent Pakistani product/review videos matching watchlist keywords and scans comments for buying intent (*"price?"*, *"where to buy in Pakistan?"*, *"link please"*).
4. **Optional Public FB Group Connector (Apify):** Triggers an Apify public-group actor for configured public group URLs when `APIFY_API_TOKEN` is provided.

### Inngest Background Pipeline
1. **`radar/schedule-poll` (Cron, e.g., every 30 min):** Queries active `watchlists` due for polling and emits `radar/watchlist.poll` events (fan-out).
2. **`radar/watchlist.poll` (Event, concurrency-limited):** Runs enabled connectors for the watchlist, deduplicates against `raw_signals`, inserts new signals, records `job_runs`, and emits `radar/signal.score` for each new signal.
3. **`radar/signal.score` (Event, rate-limited):** Calls the AI Intent Engine to classify buyer vs. seller/noise, extract Pakistani context (`city`, `budgetPkr`, `product`), and generate a tailored reply. If `isBuyer && intentScore >= watchlist.minIntentScore`, creates a `lead` and emits `radar/lead.qualified`.
4. **`radar/lead.qualified` (Event):** Dispatches notifications to enabled `alert_configs` (Telegram Bot API / Webhook) and marks `alertedAt`.

### Frontend Pages
- **Lead Feed (`/`):** Filterable list of qualified B2C buyer leads (by status, city, source, min score, watchlist), showing the original post snippet, extracted product/city/budget badges, intent score, one-click "Copy Draft Reply", external link to reply on the platform, and status buttons.
- **Watchlists (`/watchlists`):** Create/edit/toggle watchlists (keywords, target cities, enabled sources, min intent threshold) + "Run Now" button that triggers an immediate Inngest `radar/watchlist.poll` event.
- **Sources & Alerts (`/settings`):** Shows which connectors are configured/active (env key status), recent `job_runs` health logs, and Telegram/Webhook alert configuration + test alert button.

---

## 5. What's Left to the Builder

- Exact Tailwind visual styling, component library choices (e.g., plain Tailwind vs. shadcn/ui), and pagination details.
- Specific prompt wording/tuning for the AI Intent Engine (within the required JSON schema and Roman Urdu + English support).
- Exact subreddit list and default Pakistan city list (Karachi, Lahore, Islamabad, Rawalpindi, Faisalabad, Multan, Peshawar, Quetta, Sialkot, Gujranwala, etc.).
- Deployment target specifics (Vercel + Inngest Cloud vs. self-hosted Docker/VPS).
