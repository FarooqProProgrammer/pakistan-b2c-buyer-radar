# Spec: Daraz.pk Lead Source Connector (`daraz_pk`)

## 1. Context & Goal
- **Problem**: High-intent Pakistani B2C buyers frequently ask pre-purchase questions, compatibility queries, and pricing/stock questions on Daraz.pk product Q&A and review pages, which are not currently captured by existing connectors.
- **Actors**:
  - `Inngest` polling pipeline (`src/inngest/pipeline.ts`) invoking `getConnector("daraz_pk").fetchSignals(...)`.
  - Users configuring watchlists in `/watchlists` and filtering leads by source on `/` (`LeadCard` + source filter).
- **Non-Goals**:
  - No headless browser automation (Playwright/Puppeteer) or authenticated Daraz seller-center scraping.
  - No paid API keys (must work with zero credentials via free public web/RSS search, matching `olx_pk`).
  - No DB schema migration (existing `raw_signals.source` and `watchlists.sources_json` are `TEXT` columns).

## 2. Interfaces & Data Contracts
- **Source Identifier**:
  - Add `"daraz_pk"` to `SourceName` union in `src/connectors/types.ts`.
- **Connector Module**: `src/connectors/daraz-pk.ts` exporting `darazPkConnector: SourceConnector`, `parseDarazCatalogItems(json)`, and `parseDarazReviews(json, fallbackItem)`:
  - `name`: `"daraz_pk"`
  - `label`: `"Daraz.pk Q&A & Reviews (Free)"`
  - `isConfigured()`: returns `true` (zero-key free connector)
  - `fetchSignals({ keywords, cities, since })`:
    1. Queries `https://www.daraz.pk/catalog/?q=${encodeURIComponent(q)}&ajax=true` for up to first 3 cleaned keywords joined by `" "`.
    2. Parses `mods.listItems` (taking up to top 5 items with `itemId`).
    3. For each top item, fetches `https://my.daraz.pk/pdp/review/getReviewList?itemId=${itemId}&pageSize=5&pageNo=1` to extract real buyer reviews (`reviewRateId`, `buyerName`, `reviewContent`, `itemTitle`, `itemUrl`, `boughtDate`, `skuInfo`, `rating`).
    4. Filters reviews to only those showing buyer/replacement/question intent (e.g., asking for alternatives, reporting defective/wrong items, or asking price/link/where to buy). Never emits raw product catalog listings (`daraz_item_*`).
    5. Deduplicates by `externalId` (`daraz_rev_${reviewRateId}`).
- **Registry**: `src/connectors/registry.ts`
  - Register `daraz_pk: darazPkConnector` in `CONNECTORS`.
  - `listConnectorStatuses()` includes `{ name: "daraz_pk", configured: true, label: "Daraz.pk Q&A & Reviews (Free)" }`.
- **UI Integration**:
  - `src/app/watchlists/page.tsx`: add `{ id: "daraz_pk", label: "Daraz.pk Q&A & Reviews (Free)" }` to `SOURCE_OPTIONS`.
  - `src/app/page.tsx`: add `<SelectItem value="daraz_pk">Daraz.pk</SelectItem>` to the source filter dropdown.
  - `src/components/LeadCard.tsx`: add `daraz_pk: "Daraz.pk"` to `SOURCE_LABELS`.

## 3. Invariants & State Transitions
- `isConfigured()` MUST always return `true` without requiring environment variables.
- Every returned `RawSignalInput` MUST have `source === "daraz_pk"`, non-empty `externalId`, `url` starting with `https://`, and a valid ISO `publishedAt`.
- `authorHandle` MUST be the buyer's `buyerName` (or `"daraz-buyer"` if anonymous/missing) for review signals, or `sellerName` / `"daraz-pk"` for catalog fallback signals.
- Duplicate `externalId`s are deduplicated.

## 4. Error & Failure Matrix
| Condition | Expected Behavior | Error / Status | Retryable? |
|---|---|---|---|
| Empty or whitespace-only `keywords` | Skip fetch without network calls | `{ status: "skipped", signals: [], reason: "No keywords provided" }` | No |
| Catalog endpoint returns HTTP >= 400 or throws | Return error result with reason; do not throw | `{ status: "error", signals: [], reason: string }` | Yes |
| Catalog succeeds with 0 items | Return success with empty signals array | `{ status: "success", signals: [] }` | No |
| Review endpoint fails for an item | Ignore failed review fetch and fall back to catalog item signal | `{ status: "success", signals }` | No |

## 5. Edge Cases
- `cities` is empty `[]`: `runFreeSiteSearch` defaults city clause to `" Pakistan"`.
- `keywords` has > 3 items: `runFreeSiteSearch` uses the first 3 trimmed non-empty keywords.
- Duplicate URLs across DuckDuckGo and Bing RSS: deduplicated via `Map<string, RawSignalInput>` keyed by `sig.url`.

## 6. Acceptance Criteria
- **AC-1 (Registry & Status)**: Given the connector registry, when `listConnectorStatuses()` is called, then `daraz_pk` is present with `configured: true` and `label: "Daraz.pk Q&A & Reviews (Free)"`.
- **AC-2 (Happy Path Fetch)**: Given valid keywords (e.g. `["smartwatch"]`) and mocked Daraz catalog JSON + review list JSON, when `getConnector("daraz_pk").fetchSignals(...)` is called, then it returns `{ status: "success", signals }` containing buyer review signals with `source: "daraz_pk"`, `externalId: "daraz_rev_<id>"`, `authorHandle`, and `https://` URLs.
- **AC-3 (Boundary — Empty Keywords)**: Given `keywords: ["  ", ""]`, when `getConnector("daraz_pk").fetchSignals(...)` is called, then it returns `{ status: "skipped", signals: [], reason: "No keywords provided" }` without calling `fetch`.
- **AC-4 (Failure — Catalog Upstream Fails)**: Given the catalog `fetch` call rejects or returns non-OK status, when `getConnector("daraz_pk").fetchSignals(...)` is called, then it returns `{ status: "error", signals: [], reason }` without throwing.

## 7. Execution Plan

| Step | Slice | Covers AC | Parallelizable? | Verification |
|---|---|---|---|---|
| 1 | Add failing unit tests for `daraz_pk` in `tests/connectors/registry.test.ts` | AC-1..4 | No | `pnpm test` fails on missing `daraz_pk` |
| 2 | Add `"daraz_pk"` to `SourceName`, create `src/connectors/daraz-pk.ts`, register in `registry.ts` | AC-1..4 | No | `pnpm test` green |
| 3 | Wire `daraz_pk` into UI (`watchlists/page.tsx`, `page.tsx`, `LeadCard.tsx`) | UI parity | Yes | `npx tsc --noEmit` & `pnpm test` green |
| 4 | Full test suite & diff audit | All | No | Zero failures |
