# Redesign and seller features — design

**Status:** approved by the owner in chat on 2026-12-28 ("Go with this plan").

## Why
Help a seller spot a real buyer and reply before anyone else. Today no lead is visible on the
first screen, the menu has 14 items, the app does not look like the welcome page, and the product
price data is never used in replies.

## Goals
1. Leads first: one row of controls; everything else behind a Filters button.
2. Clicking a lead opens a side panel: post with buying phrases highlighted, draft reply, WhatsApp.
3. Menu of 5: Leads, Searches, Outreach, Reports, Settings. Every existing page stays reachable.
4. Look matches the welcome page; works on a phone; dark mode.
5. My Products: name, price, stock, keywords. Reply drafts quote the matching product.
6. "Not a buyer": one tap blocks that author and dismisses the lead, with Undo.
7. Keyboard: j/k move, Enter open, w WhatsApp, c copy, d dismiss, b not a buyer, / search, ? help.

## Non-goals
- Welcome and pricing pages do not change.
- No database migration (`products` and `suppression_rules` tables already exist).
- No auto-sending. Telegram/webhook alerts keep the scorer's draft.
- The inner layout of secondary pages is not redesigned; they pick up the new colours, fonts and menu.

## Approaches
- **Match products when leads are read (picked):** a new or edited price shows on old leads at once.
- Match while scoring and store the draft: drafts go stale when prices change; touches the pipeline.

## Rules
- Software-service leads never get a product quote.
- Product terms match whole words only.
- Blocking is an exact author match (new rule type `author_exact`); existing substring rules are unchanged.
- Shared placeholder authors (`public-web`, `olx-pk`, …) are never blocked: the lead is only dismissed.
- Board and table views, CSV export, Drive save, lead hunter, demo data and scan stay available.
