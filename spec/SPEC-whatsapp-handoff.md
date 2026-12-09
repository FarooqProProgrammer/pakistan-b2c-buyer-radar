# Spec: WhatsApp & DM Handoff (`whatsapp-handoff`) — V2

## Objective
Give Pakistani B2C sellers a one-click manual handoff from any Lead Card to open WhatsApp (`https://wa.me/?text=...`) or copy a formatted reply, while tracking `handoffCount` and `lastHandoffAt` on the lead.

## Tech Stack
- Next.js 15 App Router, shadcn/ui (`Button`, `Badge`, `Input`), Drizzle ORM + SQLite, Vitest.

## Commands
- Typecheck: `npx tsc --noEmit`
- Test: `npx vitest run`

## Project Structure
- `src/db/schema.ts`, `src/db/index.ts` → `handoff_count`, `last_handoff_at` on `leads`
- `src/app/api/leads/[id]/route.ts` → increment `handoffCount` on handoff event
- `src/components/LeadCard.tsx` → **Open in WhatsApp** button (opens `wa.me` with pre-filled `draftReply`)

## Testing Strategy
- Vitest API route test verifying `PATCH /api/leads/[id]` increments `handoffCount` and sets `lastHandoffAt`.

## Boundaries
- Always: Require explicit user click (100% human-in-the-loop).
- Never: Automate unsolicited WhatsApp Web/API blasting.

## Success Criteria
- Clicking **Open in WhatsApp** opens `https://wa.me/?text=<encoded reply>` in a new tab and records the handoff timestamp on the lead.
