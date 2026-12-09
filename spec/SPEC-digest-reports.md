# Spec: Scheduled PKT Digest Reports (`digest-reports`) — V2

## Objective
Send a daily summary of qualified Pakistani B2C leads (top cities, total PKR pipeline, won deals, overdue SLA leads) to configured Telegram/Webhook alert channels on a PKT schedule via Inngest.

## Tech Stack
- Inngest (`scheduleDigest` cron), Drizzle ORM + SQLite, Telegram/Webhook dispatcher, Vitest.

## Commands
- Typecheck: `npx tsc --noEmit`
- Test: `npx vitest run`

## Project Structure
- `src/inngest/pipeline.ts` → `buildDailyDigest(db)` & `runDailyDigest(db)`
- `src/inngest/functions.ts` → `scheduleDigest` cron function (`0 4 * * *` UTC = 9:00 AM PKT)
- `src/app/api/settings/digest/route.ts` → `POST` manual "Send Digest Now" trigger
- `src/app/settings/page.tsx` → **Send Daily Digest Now** button

## Testing Strategy
- Vitest unit test verifying `buildDailyDigest` aggregates counts/PKR totals accurately and `runDailyDigest` dispatches without throwing on HTTP errors.

## Boundaries
- Always: Respect enabled `alert_configs`; never throw if a channel fails.

## Success Criteria
- `Send Daily Digest Now` in `/settings` sends a formatted summary to enabled Telegram/Webhook targets and returns `{ sent, failed, summary }`.
