# Spec: Competitor & Stockout Radar (`competitor-radar`) — V2

## Objective
Allow sellers to monitor public Pakistani buyer posts mentioning competitors (e.g., `"out of stock on PriceOye"`, `"Daraz seller cancelled"`, `"too expensive"`) and surface them as high-intent opportunities.

## Tech Stack
- Next.js 15 App Router, shadcn/ui (`Card`, `Badge`, `Input`, `Button`), Drizzle ORM + SQLite, Vitest.

## Commands
- Typecheck: `npx tsc --noEmit`
- Test: `npx vitest run`

## Project Structure
- `src/db/schema.ts`, `src/db/index.ts` → `competitor_monitors` table (`id`, `competitorName`, `keywordsJson`, `isActive`, `createdAt`)
- `src/app/api/competitors/route.ts` → `GET`, `POST`, `DELETE`
- `src/app/competitors/page.tsx` → Competitor Radar UI + sidebar link in `src/components/Nav.tsx`

## Testing Strategy
- Vitest unit test verifying competitor monitor CRUD and stockout/complaint intent boost in `intent-scorer.ts`.

## Boundaries
- Always: Only scan public indexed posts/forums.
- Never: Scrape private customer databases or authenticated competitor portals.

## Success Criteria
- Sellers can add competitor names + complaint keywords, trigger a scan, and see matching buyer opportunities in the Lead Feed.
