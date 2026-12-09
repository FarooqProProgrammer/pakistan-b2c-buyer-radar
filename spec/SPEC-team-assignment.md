# Spec: Team Assignment & SLA Tracking (`team-assignment`) — V2

## Objective
Allow a store owner to assign leads to team operators (e.g., `Ali`, `Sara`, `Usman`), filter the Lead Feed by assignee, and highlight leads awaiting first response past an SLA threshold (e.g., > 2 hours in `new`).

## Tech Stack
- Next.js 15 App Router, shadcn/ui (`Select`, `Badge`, `Input`), Drizzle ORM + SQLite, Vitest.

## Commands
- Typecheck: `npx tsc --noEmit`
- Test: `npx vitest run`

## Project Structure
- `src/db/schema.ts`, `src/db/index.ts` → `assigned_to`, `assigned_at` on `leads`
- `src/app/api/leads/route.ts` & `src/app/api/leads/[id]/route.ts` → `assignedTo` filter & update
- `src/app/page.tsx` & `src/components/LeadCard.tsx` → Assignee filter + selector + SLA overdue badge

## Testing Strategy
- Vitest API route test verifying `assignedTo` filtering and `PATCH /api/leads/[id]` updates.

## Boundaries
- Always: Keep single-workspace simplicity (no complex auth/RBAC unless requested later).

## Success Criteria
- Leads can be assigned to an operator name, filtered by assignee, and display an `SLA Due` badge when `status === "new"` and age > 2 hours.
