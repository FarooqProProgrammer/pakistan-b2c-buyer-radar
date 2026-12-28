# Redesign and Seller Features Implementation Plan

**Goal:** Lead-first UI with a 5-item menu, product-priced replies, one-tap blocking and keyboard triage.

**Architecture:** Pure logic in `src/lib` (tested with vitest); thin route handlers; the lead page is
split into a list row, a side panel and a filter sheet. Execution: native, in this session.

**Spec:** ../specs/2026-12-28-redesign-and-seller-features-design.md

## Global Constraints
- No new dependencies, no schema migration. Colours and fonts only through tokens in `globals.css`.
- Welcome and pricing pages render as before.

## Review Focus
1. Lead with a shared placeholder author: "Not a buyer" must not block a whole source.
2. Short product keyword ("ear") must not match inside another word ("year").
3. Key presses while typing in a field must do nothing.
4. Invalid product price (empty, negative, text) is rejected with 400.
5. Deleting a product removes its quote from leads; the scorer draft returns.

## Tasks
- [ ] 1. Product matching: whole-word `matchProduct`; `withProductQuote(lead, catalog)` in `src/lib/product-quote.ts`; test `tests/lib/product-quote.test.ts`.
- [ ] 2. `/api/products` GET/POST/PATCH/DELETE; leads GET (list and by id) add `match` and `productReply`; test `tests/api/products.test.ts`.
- [ ] 3. Not a buyer: `src/lib/authors.ts`, `POST`/`DELETE /api/leads/[id]/block`, pipeline honours `author_exact`; test `tests/api/block.test.ts`.
- [ ] 4. `src/lib/highlight.ts`, `src/lib/shortcuts.ts`, `src/lib/nav.ts` with `tests/lib/ui-logic.test.ts`.
- [ ] 5. Shell: 5-item menu, section tabs, phone bottom bar, theme tokens, dark mode.
- [ ] 6. Lead page: list, side panel, filter sheet, shortcuts; board and table kept.
- [ ] 7. `/products` page.
- [ ] 8. Verify in a browser (desktop, phone, dark), update project rules, commit and push.
