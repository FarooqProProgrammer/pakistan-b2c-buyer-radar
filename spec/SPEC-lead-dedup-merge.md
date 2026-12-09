# Spec: Lead Dedup & Cross-Source Merge (`lead-dedup-merge`) — V2

## Objective
Prevent duplicate buyer outreach when the same Pakistani shopper posts across multiple sources (e.g. Reddit + Facebook Public + X). Group matching signals into a single canonical lead with a `duplicateCount` and linked source URLs.

## Tech Stack
- Next.js 15 App Router, TypeScript, Drizzle ORM + SQLite (`node:sqlite`), Vitest.

## Commands
- Typecheck: `npx tsc --noEmit`
- Test: `npx vitest run`
- Dev: `pnpm dev`

## Project Structure
- `src/db/schema.ts`, `src/db/index.ts` → `cluster_key` column on `leads`
- `src/inngest/pipeline.ts` → fingerprint/cluster matching before inserting a new `leads` row
- `src/app/api/leads/route.ts` → return `duplicateCount` / sibling URLs
- `tests/inngest/pipeline.test.ts` → unit tests for cross-source clustering

## Testing Strategy
- Vitest unit tests using `:memory:` SQLite verifying two signals with matching normalized title/product + author/city merge into one canonical lead.

## Boundaries
- Always: Preserve existing `raw_signals` rows; never delete raw evidence.
- Ask first: Changing unique index constraints on `leads`.
- Never: Auto-merge leads from different cities when both cities are explicitly non-null and different.

## Success Criteria
- Cross-posted signals with identical normalized `(product, city, title_prefix)` within 48h increment `duplicateCount` instead of creating duplicate lead cards.
- Lead Feed displays a `Merged (N sources)` badge when `duplicateCount > 1`.
