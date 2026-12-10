# Dashboard Inbox Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Leads page into an inbox, cut the sidebar to six items and give every app screen one header style.

**Architecture:** Page state stays in `src/app/page.tsx`; its markup moves into small presentational components under `src/components/leads/`. Decisions that can break (query building, selection, filter counts) are pure functions in `src/lib/inbox.ts` with tests. No API changes.

**Tech Stack:** Next.js 16.5.1, React 19, Tailwind 4, the existing shadcn/Base UI components, Vitest 3 (node environment).

**Spec:** `docs/superpowers/specs/2026-12-10-dashboard-inbox-redesign-design.md`

## Global Constraints

- No API, database, scoring or connector changes; no new dependencies.
- Marketing pages, sign-in and dark mode are not touched.
- Every current feature stays reachable.
- No pulsing or ping animations. Colour only for score, freshness and warnings.
- Inbox list is 360px wide; below 1024px (`lg`) one pane shows at a time.
- Uncommitted work in the tree is kept. Edit files; never restore or reset them.
- **No commits unless the user asks.** Each task ends at a checkpoint instead.
- Read the relevant guide in `node_modules/next/dist/docs/` before writing code.
- Baseline: 114 tests pass; `mcp-client` and `platform-agent` test files fail and
  `tsc` reports `mcp-client` errors because `@modelcontextprotocol/sdk` is not
  installed. Nothing else may fail.

## Review Focus

1. A background refresh drops the selected lead from the view while a reply is
   half typed: the lead stays open and the text stays.
2. The user switches views quickly: an older response must not replace a newer
   list.
3. Closing Find leads during a crawl: reopening shows it still running and does
   not allow a second one.
4. The sidebar is collapsed to icons: every More page is still reachable.
5. A very long title, URL or Urdu post: panes wrap or truncate, with no
   sideways page scroll at 390px.

Line 1 is pinned in Task 2; lines 2–5 are browser checks in Tasks 1, 4 and 6.

## Checkpoint (end of every task)

```bash
pnpm test
pnpm exec tsc --noEmit
```

Expected: only the baseline failures. Then tick the task's boxes.

## Browser check setup

```powershell
$env:DATABASE_URL="$env:TEMP\opencode\redesign\radar.db"; pnpm exec next dev -p 3101
```

Open `http://localhost:3101/`, use **Load demo data**, and check at 1440×900 and
390×844. Never use the project's `data/radar.db`.

---

## Stage 1: Shell

### Task 1: Sidebar and top bar

**Files:**
- Create: `src/components/nav-items.ts`, `tests/lib/nav-items.test.ts`
- Modify: `src/components/Nav.tsx`

**Interfaces:**
- Produces: `PRIMARY_ITEMS`, `MORE_ITEMS: ReadonlyArray<{ href: string; label: string }>`
  and `isMorePath(pathname: string): boolean`. Icons stay in `Nav.tsx`, keyed by
  `href`.

- [x] **Step 1: Write the failing test**

```ts
it("shows six primary items", () => {
  expect(PRIMARY_ITEMS.map((i) => [i.label, i.href])).toEqual([
    ["Leads", "/"], ["Today", "/today"], ["Outbound", "/outbound"],
    ["Watchlists", "/watchlists"], ["Analytics", "/analytics"], ["Settings", "/settings"],
  ]);
});
it("keeps every other page under More", () => {
  expect(MORE_ITEMS.map((i) => i.href)).toEqual([
    "/numbers", "/scrapers", "/tiktok", "/linkedin",
    "/signals", "/competitors", "/stores", "/templates",
  ]);
  expect(isMorePath("/tiktok")).toBe(true);
  expect(isMorePath("/")).toBe(false);
});
```

- [x] **Step 2:** `pnpm exec vitest run tests/lib/nav-items.test.ts` — FAIL, module missing.
- [x] **Step 3:** Add `nav-items.ts`; render it in `Nav.tsx`. **More** is a
  `SidebarMenuButton` with an icon and tooltip, so it survives icon mode; it
  expands its items, and is always open when `isMorePath(pathname)`. Delete the
  "Inngest Worker" footer.
- [x] **Step 4:** Same command — PASS.
- [x] **Step 5:** Browser: open each More page from the sidebar, expanded,
  collapsed to icons, and in the 390px drawer. Run the checkpoint.

**Stop for the user to review Stage 1.**

## Stage 2: Leads inbox

### Task 2: Inbox logic

**Files:**
- Create: `src/lib/inbox.ts`, `tests/lib/inbox.test.ts`
- Source of moved values: `src/app/page.tsx` (`CITIES`, `STAGES`, `VIEWS`,
  `loadData` parameters, `filteredLeads`)

**Interfaces:**
- Produces:
  - `type ViewId = "hot" | "new" | "followups" | "won" | "lost" | "all"`
  - `CITIES`, `STAGES`, `VIEWS` (moved unchanged)
  - `interface LeadFilters { status; city; category; sourceGroup; source; watchlist; assignee; datePreset; dateFrom; dateTo; minBudget; maxBudget: string; minScore: number; hasBudgetOnly: boolean }`
  - `DEFAULT_FILTERS: LeadFilters` (`"all"` / `""` / `50` / `false`, as today)
  - `buildLeadQuery(view: ViewId, f: LeadFilters, sortBy: string): URLSearchParams`
  - `applyClientFilters<T extends LeadItem>(leads: T[], f: LeadFilters, search: string): T[]`
  - `countActiveFilters(view: ViewId, f: LeadFilters): number`
  - `type LoadReason = "load" | "refresh" | "filter" | "action"`
  - `resolveSelection(a: { prevIds: number[]; nextIds: number[]; selectedId: number | null; reason: LoadReason }): number | null`
  - `summaryLine(c: { fresh; slaOverdue; highIntent; winRatePct; revenuePkr: number }): string`

- [ ] **Step 1: Write the failing tests**

```ts
const sel = (reason, selectedId, nextIds, prevIds = [1, 2, 3]) =>
  resolveSelection({ prevIds, nextIds, selectedId, reason });

it("selects the first lead on load", () => expect(sel("load", null, [1, 2])).toBe(1));
it("keeps a lead a background refresh dropped", () => expect(sel("refresh", 2, [1, 3])).toBe(2));
it("moves to the first match after a filter change", () => expect(sel("filter", 2, [3])).toBe(3));
it("moves to the next lead after an action removes one", () => expect(sel("action", 2, [1, 3])).toBe(3));
it("moves back when the removed lead was last", () => expect(sel("action", 3, [1, 2])).toBe(2));
it("selects nothing in an empty view", () => expect(sel("action", 1, [], [1])).toBeNull());

it("builds the hot view query", () => {
  expect(buildLeadQuery("hot", DEFAULT_FILTERS, "hot").toString())
    .toBe("status=new&maxAgeHours=24&sortBy=hot&minScore=50");
});
it("uses the stage filter only in Everything", () => {
  const f = { ...DEFAULT_FILTERS, status: "won" };
  expect(buildLeadQuery("all", f, "hot").get("status")).toBe("won");
  expect(buildLeadQuery("new", f, "hot").get("status")).toBe("new");
});
it("counts active filters once per control", () => {
  expect(countActiveFilters("all", DEFAULT_FILTERS)).toBe(0);
  expect(countActiveFilters("all", { ...DEFAULT_FILTERS, status: "won", city: "Lahore",
    datePreset: "7d", dateFrom: "2026-12-03", dateTo: "2026-12-10" })).toBe(3);
  expect(countActiveFilters("hot", { ...DEFAULT_FILTERS, status: "won" })).toBe(0);
});
it("writes the summary line", () => {
  expect(summaryLine({ fresh: 1, slaOverdue: 3, highIntent: 2, winRatePct: 20, revenuePkr: 45000 }))
    .toBe("1 posted in the last hour · 3 waiting over 2h · 2 high intent · win rate 20%, PKR 45,000");
});
```

Also one `applyClientFilters` test each for category, source group (`youtube`,
`facebook`, `social` by watchlist name) and search, following the current
`filteredLeads` rules.

- [ ] **Step 2:** `pnpm exec vitest run tests/lib/inbox.test.ts` — FAIL, module missing.
- [ ] **Step 3:** Implement. Query parameter order follows today's `loadData`.
  For `action`, if `selectedId` is gone take the first later id of `prevIds`
  still present, else the nearest earlier one, else `nextIds[0]`.
- [ ] **Step 4:** Same command — PASS. Run the checkpoint.

### Task 3: List and detail panes

**Files:**
- Create: `src/components/leads/LeadList.tsx`, `src/components/leads/LeadDetail.tsx`

**Interfaces:**
- Consumes: `LeadItem`, `TemplateOption`, `LeadOutcome` from `LeadCard.tsx`
  (move the three types to `src/components/leads/types.ts`).
- Produces:
  - `LeadList({ leads, selectedId, onSelect }: { leads: LeadItem[]; selectedId: number | null; onSelect: (id: number) => void })`
  - `interface Draft { reply: string; notes: string; templateId: number | null }`
  - `LeadDetail(props)`: today's `LeadCard` props, plus `draft: Draft`,
    `onDraftChange: (d: Draft) => void`, `onBack: () => void`.

- [ ] **Step 1:** `LeadList`: one `<button>` per lead with score, title (one
  line), city, age and source; badges for follow-up due and waiting over 2h;
  `aria-current` on the selected one.
- [ ] **Step 2:** `LeadDetail`: move `LeadCard`'s behaviour in the order of the
  spec's sketch. Every control in `LeadCard` must appear, including copy link,
  copy phone, copy email, template picker, assignee, follow-up, won value and
  lost reason. Reply and note come from `draft`. Show the full post. Back button
  is `lg:hidden`.
- [ ] **Step 3:** Run the checkpoint.

### Task 4: New Leads page

**Files:**
- Create: `src/components/leads/FiltersSheet.tsx`, `FindLeadsSheet.tsx`,
  `LeadBoard.tsx`, `LeadTable.tsx` (all under `src/components/leads/`),
  `src/hooks/use-site-crawl.ts`, `src/hooks/use-save-to-drive.ts`
- Modify: `src/app/page.tsx`, `src/components/SiteCrawlBar.tsx`,
  `src/components/SaveToDriveButton.tsx`
- Delete: `src/components/LeadCard.tsx`

**Interfaces:**
- Consumes: everything from Tasks 2 and 3.
- Produces:
  - `useSiteCrawl(onCrawled: () => void): { ready: boolean | null; url: string; setUrl(v: string): void; crawling: boolean; summary: string | null; crawl(): Promise<void> }`
  - `SiteCrawlBar({ crawl }: { crawl: ReturnType<typeof useSiteCrawl> })`
  - `useSaveToDrive(): { enabled: boolean; label: string; busy: boolean; title: string; save(): Promise<void> }`

- [ ] **Step 1:** Move the Kanban JSX to `LeadBoard` and the table JSX to
  `LeadTable`, unchanged in behaviour.
- [ ] **Step 2:** Move all filter controls and Reset into `FiltersSheet`
  (`value: LeadFilters`, `onChange`). The trigger shows `countActiveFilters`.
- [ ] **Step 3:** Move the crawl state into `useSiteCrawl` and the Drive state
  into `useSaveToDrive`, both called by the page so closing a panel or menu
  loses nothing. `FindLeadsSheet` holds `LeadHunterBar`, Scan watchlists and
  `SiteCrawlBar`. Remove `animate-pulse` from `LeadHunterBar`; its trigger shows
  a static dot while continuous hunting runs.
- [ ] **Step 4:** Rebuild `page.tsx` to the spec's sketch: view tabs with
  counts, search, Filters, Sort, Inbox/Board/Table switch, Find leads, ⋯ menu
  (Refresh, Export CSV, Save to Drive), summary line, source warnings, panes.
  - Selection: a ref holds the `LoadReason`; after leads change, call
    `resolveSelection` with the filtered ids.
  - Keep the last selected `LeadItem` so a dropped lead stays open.
  - Drafts live in `Record<number, Draft>`, starting from the lead's
    `suggestedReply` and `notes`.
  - The empty state keeps **Create watchlist** and **Load demo data**.
  - Skeleton only before the first successful load.
  - A request counter discards stale `loadData` responses.
  - On `lg`, panes have their own scroll: `lg:grid-cols-[360px_1fr]` with a
    viewport-height grid. Below `lg`, a `detailOpen` flag picks the pane.
- [ ] **Step 5:** Browser, 1440×900: first lead and its WhatsApp button visible
  without scrolling; Contacted moves to the next lead; type a reply, press
  Refresh, text stays; switch views quickly, list matches the tab; run Hunt once
  and close the panel; Board drag and Table links work; every filter changes the
  list; Export CSV downloads.
- [ ] **Step 6:** Browser, 390×844: list, open, Back; no sideways scroll with a
  long title. Run the checkpoint.

**Stop for the user to review Stage 2.**

## Stage 3: Other screens

### Task 5: Shared header

**Files:**
- Modify: `src/app/leads/[id]/page.tsx`, `src/app/linkedin/page.tsx`,
  `src/app/scrapers/page.tsx`, `src/app/tiktok/page.tsx`

- [ ] **Step 1:** Replace each hand-written `<h1>` block with
  `PageHeader({ title, description, actions })`, keeping the same words and
  actions. The lead page keeps its Back link above the header.
- [ ] **Step 2:** Make cards on all app pages match the inbox: 1px border, no
  hover shadow, no ping or pulse except loading skeletons. Change classes only.
- [ ] **Step 3:** Run the checkpoint.

### Task 6: Final pass

- [ ] **Step 1:** Browser: visit all 15 app pages at both sizes; no console
  errors, no sideways scroll, every action still present.
- [ ] **Step 2:** Run the checkpoint and `pnpm run build`. Expected: the build
  fails only if the missing MCP package blocks it; record which.
- [ ] **Step 3:** Stop the dev server and report.
