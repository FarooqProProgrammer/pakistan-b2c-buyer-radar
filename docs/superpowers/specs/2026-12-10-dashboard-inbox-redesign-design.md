# Dashboard redesign: inbox layout

Status: draft, awaiting review

## Intent

An operator opens the app and can read the hottest buyer post and reply to it
without scrolling. Today two action bars, four number cards, six view tabs, six
more numbers and an open filter panel sit above the first lead, and the sidebar
lists 15 items.

## Goals

- The Leads page is an inbox: lead list on the left, selected lead on the right.
- The first lead is visible and answerable on a 1440×900 screen without
  scrolling.
- The sidebar shows six items; everything else stays one click away.
- Every screen of the app shares one shell, page header and spacing.

## Non-goals and anti-goals

- No API, database, scoring or connector changes.
- No change to the marketing pages, sign-in or dark mode.
- No new dependencies.
- It fails if any current feature becomes unreachable, even if it looks better.

## Approaches

| | Layout | Gain | Cost |
|---|---|---|---|
| **A. Inbox (chosen)** | list and detail side by side | fastest read-and-reply | fewer leads per screen than a table |
| B. Pipeline | stage board with a side drawer | follows deals over days | slow for many new posts |
| C. Today | daily action queue and numbers | supports a routine | one extra click to a lead |

References on Mobbin: Hootsuite inbox, Buffer community (list, post and reply
box), folk (detail panel).

## Stages

Each stage is usable on its own and reviewed before the next.

### 1. Shell

- Sidebar: Leads, Today, Outbound, Watchlists, Analytics, Settings. A collapsed
  **More** group holds Numbers, the three scraper pages, Raw Signals,
  Competitor Radar, Store Blueprints and Reply Templates. It opens by itself
  when the current page is inside it.
- Remove the "Inngest Worker" footer: its green dot is hard-coded and does not
  reflect the worker.
- Top bar keeps the sidebar toggle, page name, Ask Agent, user menu and New
  Watchlist.

### 2. Leads page

```
Leads   [Hot now 3][All new 12][Follow-ups 1][Won][Lost][Everything]
[search……………] [Filters 2] [Sort ▾]      [Inbox|Board|Table] [Find leads] [⋯]
3 waiting over 2h · 2 high intent · win rate 20%, PKR 45,000
┌ list (360px) ────────────┬ selected lead ─────────────────────────────┐
│ 98  Need a Shopify dev…  │ title                                      │
│     Lahore · 5m · Web    │ score · age · source · city · budget       │
│ 80  Which phone under…   │ [Open post] [Assign ▾] [Details]           │
│     Karachi · 1h · YT    │ the post                                   │
│                          │ why it is a lead                           │
│                          │ reply: [template ▾] editable text          │
│                          │ [WhatsApp] [Copy]                          │
│                          │ contact · private note                     │
│                          │ [Contacted] [Won] [Lost] [Dismiss]         │
└──────────────────────────┴────────────────────────────────────────────┘
```

- The list and the detail scroll separately. The first lead is selected on load.
- A refresh keeps the selected lead and any unsaved reply or note.
- When an action removes the selected lead from the view, the next one is
  selected.
- Below 1024px only the list shows; opening a lead replaces it, with a Back
  button.
- **Filters** is a side panel with every current filter and Reset. The button
  shows how many are active.
- **Find leads** is a side panel with Hunt once, continuous hunting, Scan
  watchlists and Crawl a website. Closing it does not stop continuous hunting,
  and the button shows a live dot while it runs.
- **⋯** holds Refresh, Export CSV and Save to Drive.
- Board and Table are today's Kanban and table, moved under the view switch.
- Source warnings, loading and empty states stay, restyled. The empty state
  keeps Create watchlist and Load demo data.
- Removed: the four number cards and six stat tiles. The summary line and tab
  counts replace them; per-source counts remain in Analytics.

### 3. Other screens

Apply the shared page header, spacing and card style to every other app page.
Their layouts and features do not change.

## Look

Keep the green primary, current fonts and shadcn components. Denser rows,
1px borders, little shadow, colour only for score, freshness and warnings. No
pulsing or ping animations.

## Constraints

- `Nav.tsx`, `page.tsx`, `leads/[id]/page.tsx`, `settings/page.tsx` and
  `AgentDrawer.tsx` have uncommitted work. Build on top of it and keep it.
  `SiteCrawlBar.tsx` (not yet in Git) moves into the Find leads panel.
- Follow the Next.js docs in `node_modules/next/dist/docs/`.

## Checking it

- Put selection and filter-count logic in `src/lib/` with Vitest tests. The
  project has no component test library, and none is added.
- Check each stage in a real browser at 1440px and 390px with demo data in a
  throwaway database.
- Tests and type check pass apart from the known missing MCP package.

## Left to the builder

Component file split, exact spacing and sizes, icons, and short labels.
