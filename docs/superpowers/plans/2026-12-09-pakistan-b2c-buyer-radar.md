# Pakistan B2C Buyer-Intent Radar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a Next.js + Inngest full-stack application that continuously discovers B2C buyer-intent posts across Pakistan (English + Roman Urdu), scores them with AI, and surfaces qualified leads with drafted replies and Telegram/Webhook alerts.

**Architecture:** Next.js App Router provides the frontend dashboard (`/`, `/watchlists`, `/settings`) and REST API routes, backed by SQLite + Drizzle ORM. Inngest orchestrates the background pipeline (`schedulePoll` cron → `pollWatchlist` fan-out → `scoreSignal` AI enrichment → `dispatchLeadAlert` notifications), with modular `SourceConnector` implementations that degrade gracefully when optional API keys are absent.

**Tech Stack:** Next.js 15 (App Router, TypeScript, Tailwind CSS), Inngest (`inngest`), Drizzle ORM + `better-sqlite3`, OpenAI-compatible API, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-pakistan-b2c-buyer-radar-design.md`

## Global Constraints

- No private Facebook Group scraping or personal-account cookie/browser-login automation.
- Human-in-the-loop only: draft replies for manual sending; no automated unsolicited DM/WhatsApp spamming.
- Single-workspace v1 (no multi-tenant auth/billing).
- Every external API key (`SERPAPI_API_KEY`, `YOUTUBE_API_KEY`, `APIFY_API_TOKEN`, `OPENAI_API_KEY`, `TELEGRAM_BOT_TOKEN`) must be read from `.env` and degrade gracefully (`skipped` job run or fallback) when absent.
- Deduplicate raw signals by `(source, externalId)` before AI scoring.

## Review Focus

1. **Duplicate signals across polls:** Inserting an already-seen `(source, externalId)` into `raw_signals` must idempotently skip it without throwing a SQLite `UNIQUE constraint failed` error.
2. **Missing API keys:** Running `pollWatchlist` when `SERPAPI_API_KEY` or `YOUTUBE_API_KEY` is unset must record a `job_runs` row with `status: "skipped"` and continue polling remaining enabled sources.
3. **Seller/spam posts in Roman Urdu or English:** Posts like *"Original Nike shoes available DM for price"* or *"Stock available in Lahore"* must be classified `isBuyer: false` and not inserted into `leads`.
4. **Watchlist city filter:** When `watchlist.citiesJson` is non-empty and `extractedCity` is non-null and not in `citiesJson` (case-insensitive), the signal must not create a `lead` for that watchlist.
5. **Alert dispatch failure:** If Telegram/Webhook delivery returns non-2xx or throws, the `lead` row remains saved with `alertedAt: null` and the error is logged without rolling back lead creation.

---

### Task 1: Project Scaffolding, Drizzle Schema & DB Factory

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `drizzle.config.ts`, `.env.example`
- Create: `src/db/schema.ts`
- Create: `src/db/index.ts`
- Test: `tests/db/schema.test.ts`

**Interfaces:**
- Produces:
  - `src/db/schema.ts`: `watchlists`, `rawSignals`, `leads`, `alertConfigs`, `jobRuns` Drizzle tables + inferred types (`Watchlist`, `RawSignal`, `Lead`, `AlertConfig`, `JobRun`).
  - `src/db/index.ts`: `createDb(dbPath?: string)` returning `{ db, sqlite }` and singleton `getDb()`.

- [ ] **Step 1: Initialize Next.js + TypeScript + Tailwind + dependencies**

Run:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --no-turbopack --yes
npm install drizzle-orm better-sqlite3 inngest lucide-react
npm install -D drizzle-kit @types/better-sqlite3 vitest @vitejs/plugin-react
```
Expected: `package.json` created with Next.js, Drizzle, Inngest, and Vitest installed.

- [ ] **Step 2: Configure `vitest.config.ts`, `drizzle.config.ts`, and `.env.example`**

Create `vitest.config.ts` with `@/` path alias pointing to `./src`, `drizzle.config.ts` pointing to `./src/db/schema.ts` and `./data/radar.db`, and `.env.example` listing `DATABASE_URL`, `OPENAI_API_KEY`, `OPENAI_BASE_URL`, `OPENAI_MODEL`, `SERPAPI_API_KEY`, `YOUTUBE_API_KEY`, `APIFY_API_TOKEN`, `TELEGRAM_BOT_TOKEN`, `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`.

- [ ] **Step 3: Write the failing test in `tests/db/schema.test.ts`**

```ts
import { describe, it, expect } from "vitest";
import { createDb } from "@/db";
import { watchlists, rawSignals } from "@/db/schema";

describe("database schema", () => {
  it("creates tables and enforces unique (source, externalId) on raw_signals", () => {
    const { db, sqlite } = createDb(":memory:");
    const wl = db
      .insert(watchlists)
      .values({
        name: "Laptops PK",
        keywordsJson: JSON.stringify(["laptop", "macbook"]),
        citiesJson: JSON.stringify(["Lahore"]),
        sourcesJson: JSON.stringify(["reddit"]),
        minIntentScore: 65,
        isActive: true,
        pollIntervalMinutes: 30,
      })
      .returning()
      .get();

    expect(wl.id).toBeGreaterThan(0);

    db.insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_abc123",
        url: "https://reddit.com/r/pakistan/comments/abc123",
        authorHandle: "u/buyer1",
        title: "Need laptop under 80k in Lahore",
        body: "Looking for ThinkPad or Dell",
        publishedAt: new Date().toISOString(),
      })
      .run();

    const dup = db
      .insert(rawSignals)
      .values({
        source: "reddit",
        externalId: "t3_abc123",
        url: "https://reddit.com/r/pakistan/comments/abc123",
        authorHandle: "u/buyer1",
        title: "Need laptop under 80k in Lahore",
        body: "Looking for ThinkPad or Dell",
        publishedAt: new Date().toISOString(),
      })
      .onConflictDoNothing()
      .returning()
      .all();

    expect(dup).toHaveLength(0);
    sqlite.close();
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npx vitest run tests/db/schema.test.ts`
Expected: FAIL because `@/db` and `@/db/schema` do not exist yet.

- [ ] **Step 5: Implement `src/db/schema.ts` and `src/db/index.ts`**

Define `watchlists`, `rawSignals` (with `uniqueIndex("raw_signals_source_ext_idx").on(table.source, table.externalId)`), `leads` (FKs to `watchlists.id` and `rawSignals.id`, plus `uniqueIndex("leads_watchlist_signal_idx").on(table.watchlistId, table.rawSignalId)`), `alertConfigs`, and `jobRuns` in `src/db/schema.ts`. Implement `createDb(dbPath?: string)` in `src/db/index.ts` running `CREATE TABLE IF NOT EXISTS` statements (or Drizzle push/migrate) so `:memory:` and fresh file DBs initialize automatically.

- [ ] **Step 6: Run test to verify it passes**

Run: `npx vitest run tests/db/schema.test.ts`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts drizzle.config.ts .env.example src/db tests/db
git commit -m "chore: scaffold Next.js project and Drizzle SQLite schema"
```

---

### Task 2: Source Connector Interface & Reddit Connector

**Files:**
- Create: `src/connectors/types.ts`
- Create: `src/connectors/reddit.ts`
- Test: `tests/connectors/reddit.test.ts`

**Interfaces:**
- Produces:
  - `src/connectors/types.ts`: `SourceName = "reddit" | "serpapi" | "youtube" | "apify_fb"`, `RawSignalInput`, `ConnectorFetchResult`, `SourceConnector`.
  - `src/connectors/reddit.ts`: `PAKISTAN_SUBREDDITS`, `buildRedditSearchQueries(keywords: string[])`, `parseRedditListing(json: unknown): RawSignalInput[]`, `redditConnector: SourceConnector`.

- [ ] **Step 1: Write the failing test in `tests/connectors/reddit.test.ts`**

Test `buildRedditSearchQueries(["laptop"])` includes buyer-intent terms and `parseRedditListing` extracts `externalId`, `url`, `authorHandle`, `title`, `body`, `publishedAt` from a mock Reddit JSON listing while skipping entries missing `id` or `permalink`. Also test `redditConnector.fetchSignals` with mocked `fetch` returning a valid Reddit JSON payload.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/connectors/reddit.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/connectors/types.ts` and `src/connectors/reddit.ts`**

Define `SourceConnector` with `name: SourceName`, `isConfigured(): boolean`, and `fetchSignals(params: { keywords: string[]; cities: string[]; since?: Date }): Promise<ConnectorFetchResult>`. In `reddit.ts`, query `https://www.reddit.com/r/${sub}/search.json?q=...&restrict_sr=1&sort=new&limit=25` across `PAKISTAN_SUBREDDITS` (`pakistan`, `PakistaniTech`, `PakGamers`, `Lahore`, `Karachi`, `islamabad`, `PakistaniSkincare`) with a descriptive `User-Agent` header.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/connectors/reddit.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/connectors/types.ts src/connectors/reddit.ts tests/connectors/reddit.test.ts
git commit -m "feat: add SourceConnector interface and Reddit Pakistan connector"
```

---

### Task 3: SerpAPI, YouTube, Apify Connectors & Registry

**Files:**
- Create: `src/connectors/serpapi.ts`
- Create: `src/connectors/youtube.ts`
- Create: `src/connectors/apify-fb.ts`
- Create: `src/connectors/registry.ts`
- Test: `tests/connectors/registry.test.ts`

**Interfaces:**
- Consumes: `SourceConnector`, `ConnectorFetchResult`, `SourceName` from `src/connectors/types.ts`.
- Produces: `getConnector(name: SourceName): SourceConnector`, `listConnectorStatuses(): Array<{ name: SourceName; configured: boolean; label: string }>`.

- [ ] **Step 1: Write the failing test in `tests/connectors/registry.test.ts`**

Verify:
1. When `SERPAPI_API_KEY`, `YOUTUBE_API_KEY`, and `APIFY_API_TOKEN` are unset, `serpapiConnector.fetchSignals(...)`, `youtubeConnector.fetchSignals(...)`, and `apifyFbConnector.fetchSignals(...)` return `{ status: "skipped", signals: [], reason: "..." }` without calling `fetch`.
2. When `SERPAPI_API_KEY` is set and `fetch` returns mock `organic_results`, `serpapiConnector` maps them to `RawSignalInput[]`.
3. When `YOUTUBE_API_KEY` is set and `fetch` returns mock search + commentThreads JSON, `youtubeConnector` maps comments to `RawSignalInput[]`.
4. `listConnectorStatuses()` reports `reddit` as always configured and others based on env vars.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/connectors/registry.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `serpapi.ts`, `youtube.ts`, `apify-fb.ts`, and `registry.ts`**

- `serpapi.ts`: Searches Google via `https://serpapi.com/search.json` with `gl=pk`, `hl=en`, targeting indexed `site:facebook.com/groups OR site:x.com` + buyer-intent phrases (`"looking for" OR "anyone selling" OR "chahiye" OR "kahan se milega"`) + watchlist keywords.
- `youtube.ts`: Calls YouTube Data API v3 `search` (`regionCode=PK`) for recent videos matching keywords, then `commentThreads` to extract top-level comments.
- `apify-fb.ts`: Calls Apify public Facebook Groups actor run-sync-get-dataset-items endpoint when `APIFY_API_TOKEN` and `APIFY_FB_GROUP_URLS` (or configured public group URLs) are present; skips cleanly otherwise.
- `registry.ts`: Exports `getConnector` and `listConnectorStatuses`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/connectors/registry.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/connectors tests/connectors
git commit -m "feat: add SerpAPI, YouTube, Apify public FB connectors and registry"
```

---

### Task 4: Bilingual AI Intent Scorer (English + Roman Urdu)

**Files:**
- Create: `src/ai/intent-scorer.ts`
- Test: `tests/ai/intent-scorer.test.ts`

**Interfaces:**
- Produces:
  - `IntentScoreResult`: `{ isBuyer: boolean; intentScore: number; extractedProduct: string | null; extractedCategory: string | null; extractedCity: string | null; budgetPkr: number | null; intentReason: string; suggestedReply: string }`
  - `scoreBuyerIntent(signal: { title: string; body: string; source: string }, watchlistKeywords: string[]): Promise<IntentScoreResult>`
  - `matchesCityFilter(extractedCity: string | null, allowedCities: string[]): boolean`

- [ ] **Step 1: Write the failing test in `tests/ai/intent-scorer.test.ts`**

Test:
1. Deterministic fallback (when `OPENAI_API_KEY` is unset):
   - `"I need a mechanical keyboard under 15000 in Lahore"` → `isBuyer: true`, `intentScore >= 65`, `extractedCity: "Lahore"`, `budgetPkr: 15000`.
   - `"Original Nike shoes available in stock DM for price Karachi delivery"` → `isBuyer: false`, `intentScore < 40`.
   - `"Ye skincare serum kahan se milega Islamabad mein?"` → `isBuyer: true`, `extractedCity: "Islamabad"`.
2. OpenAI API path (mocked `fetch` when `OPENAI_API_KEY` is set) parses structured JSON response safely.
3. `matchesCityFilter("Karachi", ["Lahore"]) === false`, `matchesCityFilter(null, ["Lahore"]) === true`, `matchesCityFilter("lahore", ["Lahore"]) === true`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ai/intent-scorer.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/ai/intent-scorer.ts`**

Implement `scoreBuyerIntent` with OpenAI-compatible JSON mode when `OPENAI_API_KEY` is present, and a bilingual (English + Roman Urdu) heuristic scorer fallback for offline/dev/test use (detecting buyer phrases like `need`, `looking for`, `where can i buy`, `anyone selling`, `chahiye`, `kahan se milega`, `price kia hai` vs. seller phrases like `available in stock`, `dm for order`, `wholesale`, `we sell`, plus Pakistani city extraction and `k`/`lakh`/PKR budget parsing).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ai/intent-scorer.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/ai/intent-scorer.ts tests/ai/intent-scorer.test.ts
git commit -m "feat: add bilingual English/Roman Urdu AI buyer-intent scorer"
```

---

### Task 5: Alert Dispatcher (Telegram & Webhook)

**Files:**
- Create: `src/alerts/dispatcher.ts`
- Test: `tests/alerts/dispatcher.test.ts`

**Interfaces:**
- Produces: `dispatchLeadAlerts(params: { lead: LeadPayload; configs: AlertConfig[] }): Promise<{ sent: number; failed: number }>`

- [ ] **Step 1: Write the failing test in `tests/alerts/dispatcher.test.ts`**

Test:
1. Sends Telegram `sendMessage` POST when `channel === "telegram"` and `TELEGRAM_BOT_TOKEN` is set, and skips configs where `lead.intentScore < config.minScore` or `isEnabled === false`.
2. Sends JSON POST to `config.target` when `channel === "webhook"`.
3. When `fetch` returns HTTP 500, returns `{ sent: 0, failed: 1 }` without throwing.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/alerts/dispatcher.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `src/alerts/dispatcher.ts`**

Implement `dispatchLeadAlerts` formatting a concise lead summary (product, city, budget PKR, score, source URL, and drafted reply) for Telegram and JSON payload for webhooks, catching network/HTTP errors per config so one failure doesn't abort others.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/alerts/dispatcher.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/alerts/dispatcher.ts tests/alerts/dispatcher.test.ts
git commit -m "feat: add Telegram and Webhook alert dispatcher"
```

---

### Task 6: Inngest Client, Background Functions & `/api/inngest` Route

**Files:**
- Create: `src/inngest/client.ts`
- Create: `src/inngest/pipeline.ts` (pure testable handler helpers for poll/score/alert)
- Create: `src/inngest/functions.ts` (Inngest function wrappers: `schedulePoll`, `pollWatchlist`, `scoreSignal`, `dispatchLeadAlert`)
- Create: `src/app/api/inngest/route.ts`
- Test: `tests/inngest/pipeline.test.ts`

**Interfaces:**
- Consumes: `getDb`/`createDb`, `getConnector`, `scoreBuyerIntent`, `matchesCityFilter`, `dispatchLeadAlerts`.
- Produces:
  - `src/inngest/client.ts`: `inngest` client instance.
  - `src/inngest/pipeline.ts`: `runWatchlistPoll(db, watchlistId)`, `runSignalScore(db, { watchlistId, rawSignalId })`, `runLeadAlert(db, leadId)`.
  - `src/inngest/functions.ts`: `functions` array exported to `src/app/api/inngest/route.ts`.

- [ ] **Step 1: Write the failing test in `tests/inngest/pipeline.test.ts`**

Using an in-memory SQLite DB (`createDb(":memory:")`) and a mocked connector:
1. `runWatchlistPoll` inserts new `raw_signals`, skips duplicate `(source, externalId)` inserts, logs `job_runs` (`status: "success"` or `"skipped"`), and returns `rawSignalId`s not yet scored for that `watchlistId` (so overlapping watchlists still evaluate shared signals).
2. `runSignalScore` scores a buyer signal, respects `matchesCityFilter` and `watchlist.minIntentScore`, inserts a `leads` row, and ignores seller posts (`isBuyer: false`).
3. `runLeadAlert` dispatches alerts and sets `alertedAt` only when `sent > 0`, leaving `alertedAt` null on dispatch failure.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/inngest/pipeline.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement `client.ts`, `pipeline.ts`, `functions.ts`, and `src/app/api/inngest/route.ts`**

- `pipeline.ts` holds the core database/connector/AI/alert logic so it is 100% unit-testable without Inngest runtime overhead.
- `functions.ts` wraps them in `inngest.createFunction`:
  - `schedulePoll` (`cron: "*/30 * * * *"`) fans out `radar/watchlist.poll` events for active watchlists.
  - `pollWatchlist` (`event: "radar/watchlist.poll"`, `concurrency: { limit: 3 }`) calls `runWatchlistPoll` and emits `radar/signal.score` events via `step.sendEvent`.
  - `scoreSignal` (`event: "radar/signal.score"`, `concurrency: { limit: 5 }`) calls `runSignalScore` and emits `radar/lead.qualified` if a lead was created.
  - `dispatchLeadAlert` (`event: "radar/lead.qualified"`) calls `runLeadAlert`.
- `src/app/api/inngest/route.ts` exports `{ GET, POST, PUT } = serve({ client: inngest, functions })`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/inngest/pipeline.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/inngest src/app/api/inngest tests/inngest
git commit -m "feat: add Inngest background job pipeline and API route"
```

---

### Task 7: Backend REST API Routes (Watchlists, Leads, Settings)

**Files:**
- Create: `src/app/api/watchlists/route.ts` (`GET`, `POST`)
- Create: `src/app/api/watchlists/[id]/route.ts` (`PATCH`, `DELETE`)
- Create: `src/app/api/watchlists/[id]/poll/route.ts` (`POST` — triggers Inngest `radar/watchlist.poll` or runs inline fallback if Inngest Dev Server isn't running)
- Create: `src/app/api/leads/route.ts` (`GET` with filters: `status`, `city`, `source`, `minScore`, `watchlistId`)
- Create: `src/app/api/leads/[id]/route.ts` (`PATCH` status)
- Create: `src/app/api/settings/route.ts` (`GET` connector statuses, recent `job_runs`, `alert_configs`; `POST` upsert alert config)
- Create: `src/app/api/settings/test-alert/route.ts` (`POST`)
- Test: `tests/api/routes.test.ts`

**Interfaces:**
- Consumes: `getDb`, `watchlists`, `leads`, `rawSignals`, `alertConfigs`, `jobRuns`, `inngest`, `listConnectorStatuses`, `dispatchLeadAlerts`.

- [ ] **Step 1: Write the failing test in `tests/api/routes.test.ts`**

Test `POST /api/watchlists` creates a watchlist and `GET /api/watchlists` returns it; `GET /api/leads` filters by `status` and `city`; `PATCH /api/leads/[id]` updates `status` to `"contacted"` and rejects invalid statuses with `400`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/api/routes.test.ts`
Expected: FAIL with module not found.

- [ ] **Step 3: Implement all API route handlers**

Validate inputs cleanly, return proper HTTP status codes (`200`, `201`, `400`, `404`), and in `/api/watchlists/[id]/poll` send `radar/watchlist.poll` to Inngest (with graceful fallback to `runWatchlistPoll` if Inngest Dev Server is unreachable in local dev).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/api/routes.test.ts`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/app/api tests/api
git commit -m "feat: add Watchlists, Leads, and Settings REST API routes"
```

---

### Task 8: Frontend Dashboard (`/`, `/watchlists`, `/settings`)

**Files:**
- Modify: `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/components/Nav.tsx`
- Create: `src/components/LeadCard.tsx`
- Create: `src/app/page.tsx` (Lead Feed)
- Create: `src/app/watchlists/page.tsx` (Watchlist Manager + Run Now)
- Create: `src/app/settings/page.tsx` (Connectors, Job Runs & Alert Configs)

- [ ] **Step 1: Build shared navigation (`Nav.tsx`) and `LeadCard.tsx`**

Clean, high-contrast Tailwind UI with links to **Lead Feed** (`/`), **Watchlists** (`/watchlists`), and **Sources & Alerts** (`/settings`). `LeadCard` displays intent score badge, source badge, extracted product/city/budget PKR tags, original post snippet, external link, one-click "Copy Draft Reply" button, and status action buttons (`Contacted`, `Won`, `Dismiss`).

- [ ] **Step 2: Implement `/` (`src/app/page.tsx`)**

Filter bar (`Status`, `City`, `Source`, `Min Score`, `Watchlist`), live stats summary, and list of `LeadCard`s wired to `/api/leads` and `/api/leads/[id]`.

- [ ] **Step 3: Implement `/watchlists` (`src/app/watchlists/page.tsx`)**

Form to create a new watchlist (name, comma-separated keywords, target Pakistan cities, enabled sources checkboxes, min intent score slider), list of existing watchlists with toggle active/delete, and a **Run Now** button wired to `POST /api/watchlists/[id]/poll`.

- [ ] **Step 4: Implement `/settings` (`src/app/settings/page.tsx`)**

Displays connector status cards (Reddit, SerpAPI, YouTube, Apify Public FB), recent `job_runs` observability table, and Telegram/Webhook alert configuration form + **Send Test Alert** button.

- [ ] **Step 5: Verify full build & all tests pass**

Run:
```bash
npx vitest run
npm run build
```
Expected: All Vitest tests PASS and `next build` succeeds with 0 TypeScript or build errors.

- [ ] **Step 6: Commit**

```bash
git add src/app src/components
git commit -m "feat: add Lead Feed, Watchlists, and Settings dashboard UI"
```

---

## Self-Review

1. **Spec coverage:**
   - Multi-source discovery (Reddit, SerpAPI, YouTube, optional Apify public FB) → Tasks 2 & 3.
   - Bilingual English + Roman Urdu AI intent scoring & entity extraction → Task 4.
   - Inngest background pipeline (`schedulePoll`, `pollWatchlist`, `scoreSignal`, `dispatchLeadAlert`) → Task 6.
   - Telegram & Webhook alerts → Task 5.
   - Dashboard (`/`, `/watchlists`, `/settings`) + REST API → Tasks 7 & 8.
2. **Step scan:** Every task has explicit files, interfaces, failing test assertions, implementation notes, verification commands, and commit steps.
3. **Type consistency:** `SourceName`, `RawSignalInput`, `ConnectorFetchResult`, `IntentScoreResult`, `Watchlist`, `RawSignal`, `Lead`, `AlertConfig`, `JobRun` match across all tasks.
4. **Review Focus:** All 5 Review Focus items have explicit tests in Tasks 1, 3, 4, 5, and 6.
5. **Proportion:** Concise plan proportional to the spec, without duplicating full implementation code.
