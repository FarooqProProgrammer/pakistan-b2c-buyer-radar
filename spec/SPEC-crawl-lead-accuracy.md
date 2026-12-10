# Spec: Crawl Lead Accuracy — V1

Module id: `crawl-lead-accuracy` (see `capability-map.md`)
Status: implemented

## Objective

A radar operator crawls a website and gets leads they can trust: different
buyers stay separate, no lead names the scraper as its contact, and crawling the
same site again does not inflate anything.

## Current Behavior

- `runner.ts` saves every item with the scraper's name as `authorHandle`
  ("Firecrawl"). `isIdentifiableAuthor` accepts it, so `runSignalScore` treats
  all crawled pages as one person. Pages with the same extracted product (or
  none) collapse into one lead.
- The same name becomes the lead's `contactHandle`.
- An already-saved page is scored again on every run. This raises
  `duplicateCount` on its lead each time.
- `computeClusterKey` drops every character outside `a-z0-9`, so all Urdu titles
  look identical and different Urdu posts merge.

## New Behavior

1. Items saved by the quick runner (all its scrapers) use the author
   `public-web`, which the app already treats as anonymous.
2. A page is scored only if this watchlist has no evaluation for it yet.
3. `computeClusterKey` keeps letters and digits of any script. This applies to
   **every source**, not only crawls.

## Success Criteria

- Two pages with different URLs and titles, same matched keyword and city,
  create 2 leads.
- A crawled lead's `contactHandle` is null unless the page text contains a
  handle.
- Running the same crawl twice: the second run creates 0 signals and 0 leads,
  and every `duplicateCount` is unchanged.
- Two different Urdu titles produce different cluster keys; identical Urdu
  titles produce the same key.
- English titles produce the same cluster key as before.
- Merging of the same identifiable author across other sources still works.

## Tech Stack

TypeScript, Next.js 16.5.1, Drizzle ORM on SQLite (`node:sqlite`), Vitest 3.
No new dependencies.

## Commands

```bash
pnpm exec vitest run tests/modules/firecrawl-crawl.test.ts
pnpm test
pnpm exec tsc --noEmit
pnpm run dev
```

## Project Structure

```
src/modules/open-source-scrapers/runner.ts  → author name, score-once check
src/inngest/pipeline.ts                     → computeClusterKey
tests/modules/                              → quick runner tests
tests/inngest/pipeline.test.ts              → cluster key tests
```

## Code Style

Match the surrounding code: Drizzle query builder with `.get()` / `.run()`,
short comments that explain why.

```ts
const evaluated = db
  .select()
  .from(signalEvaluations)
  .where(
    and(
      eq(signalEvaluations.watchlistId, watchlistId),
      eq(signalEvaluations.rawSignalId, rawSignalId)
    )
  )
  .get();
if (!evaluated) await runSignalScore(db, { watchlistId, rawSignalId });
```

## Testing Strategy

Write each test first and watch it fail. Use a real in-memory database
(`createDb(":memory:")`); fake only the Firecrawl HTTP server. Cover each
success criterion with one test.

## Boundaries

- **Always:** run tests and the type check before calling it done.
- **Ask first:** database schema changes, new dependencies, scoring rule changes.
- **Never:** edit `vendor/`, touch the unfinished MCP files, commit without
  being asked.

Known before this work: two test files fail to load and the type check reports
errors because `@modelcontextprotocol/sdk` is not installed.

## Out of Scope (Deferred)

- One lead per post on a forum page: `crawl-post-extraction`.
- Real post dates and authors: `crawl-post-extraction`.
- The 2,500 character limit and whole-page seller rejection:
  `crawl-post-extraction`.
- Re-reading a page whose content changed: `crawl-saved-sites`.
- Background crawls with progress: `crawl-progress`.
- Repairing old rows: no local database exists yet, so there are none here.

## Open Questions

- Fix Urdu cluster keys here (affects every source), or leave them for a
  separate change? Proposed: fix here.
