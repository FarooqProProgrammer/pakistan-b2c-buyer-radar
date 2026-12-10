# AI Agent Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/agent` page that runs the platform by chat, saves everything in SQLite and asks before risky actions.

**Architecture:** The existing LangChain tools stay. A store module owns four new tables, a gate decides run-or-ask for every tool call, and a runner drives the model and emits step events. The page and the drawer read the same saved chats.

**Tech Stack:** Next.js 16.5.1, `@langchain/openai`, Drizzle on `node:sqlite`, `@modelcontextprotocol/sdk` 1.32, Vitest 3.

**Spec:** `docs/superpowers/specs/2026-12-10-ai-agent-page-design.md`

## Global Constraints

- The approval rule is enforced in server code, never by the prompt.
- An approved action runs exactly once; a rejected one never runs.
- The agent never claims success for something that did not happen.
- Never: add or change MCP servers, show keys or secrets, load demo data, run shell commands.
- 15 steps per run; 60 s per model call.
- No new dependencies. No existing table changes.
- Uncommitted work is kept. **No commits unless the user asks.**
- Read the relevant guide in `node_modules/next/dist/docs/` before writing code.
- Baseline: 136 tests pass and `tsc --noEmit` is clean.

## Review Focus

1. Approve clicked twice, or in two tabs: the action runs once.
2. A tool throws halfway: the step shows failed and the model is told.
3. The user types a new message while a card is pending: the card stays pending and the chat still works.
4. The chat is deleted while a run is going: no crash and no orphan rows.
5. The model returns an unknown tool or bad arguments: an error step, not a broken chat.

Each is a test in the task that owns it.

## Checkpoint (end of every task)

`pnpm test` and `pnpm exec tsc --noEmit`, both clean. Tick the boxes.

---

## Stage 1: Foundation

### Task 1: Tables and store

**Files:**
- Modify: `src/db/schema.ts`, `src/db/index.ts` (`CREATE TABLE IF NOT EXISTS`, cascade delete)
- Create: `src/ai/store.ts`, `tests/ai/store.test.ts`

**Interfaces:**
- Produces, all taking `db` first:
  - `createChat(title?: string, leadId?: number): Chat`, `listChats(): Chat[]`, `renameChat(id, title)`, `deleteChat(id)`
  - `addMessage(chatId, role: "user" | "assistant", content): Message`, `listMessages(chatId): Message[]`
  - `addAction(chatId, messageId, tool, args, status: ActionStatus): Action`, `finishAction(id, status: "done" | "failed", result)`, `claimAction(id): Action | null` (pending to approved, only once), `rejectAction(id): boolean`, `listActions(chatId): Action[]`
  - `remember(content)`, `listMemories()`, `forget(id)`
  - `type ActionStatus = "pending" | "approved" | "rejected" | "done" | "failed"`

- [x] Tests first: chats, messages and actions reload from a file database; `claimAction` twice returns the row then `null`; `deleteChat` removes its messages and actions; `addMessage` to a deleted chat returns without throwing; memories add, list, forget.
- [x] Implement. `claimAction` is one `UPDATE … WHERE status = 'pending' … RETURNING`.
- [x] Checkpoint.

### Task 2: Approval gate and web address guard

**Files:**
- Create: `src/ai/gate.ts`, `src/lib/url-guard.ts`, `tests/ai/gate.test.ts`, `tests/lib/url-guard.test.ts`
- Modify: `src/ai/platform-agent.ts`, `src/lib/agent-browser.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces:
  - `needsApproval(tool: string, args, ctx: { seenUrls: Set<string> }): boolean`
  - `runTool(db, chatId, messageId, tool, args): Promise<Action>` (runs, or stores `pending`)
  - `approve(db, actionId): Promise<Action | null>`, `reject(db, actionId): boolean`
  - `isPublicUrl(url: string): Promise<boolean>`
  - New tool `remember_fact({ content })`.

- [x] Tests first. `needsApproval` is true for: status `won`, `lost`, `dismissed`; `approve_outbox_draft`; `remember_fact`; any `mcp__` tool; any tool not on the known list; `browse_webpage` with a URL outside `seenUrls`. It is false for: status `contacted`, `list_top_leads`, `scan_watchlists`, `browser_search`, `browse_webpage` with a seen URL.
- [x] Tests first: `seenUrls` comes from the operator's messages and earlier `browser_search` results; `approve` runs once, `reject` never runs; a throwing tool gives `failed` with the message; an unknown tool or invalid args give `failed`.
- [x] Tests first: `isPublicUrl` rejects `localhost`, `127.0.0.1`, `10.x`, `192.168.x`, `169.254.x`, `[::1]`, non-http schemes and a name resolving to a private address.
- [x] Implement. `agent-browser` checks the first URL and every redirect and page it opens. `update_lead_status` gains `lost`, plus `set_follow_up`. `draft_sellbird_outreach` fails with a clear message when there is no campaign. A scan sends alerts as the app's watchlist poll route does.
- [x] Update `tests/ai/platform-agent.test.ts` for the campaign change. Checkpoint.

### Task 3: Context, runner and API

**Files:**
- Create: `src/ai/context.ts`, `src/ai/runner.ts`, `tests/ai/runner.test.ts`, `src/app/api/agent/chats/route.ts`, `chats/[id]/route.ts`, `actions/[id]/route.ts`, `memories/route.ts`
- Modify: `src/app/api/agent/route.ts`

**Interfaces:**
- Consumes: Tasks 1 and 2.
- Produces:
  - `buildMessages(db, chatId, opts: { maxChars: number }): BaseMessage[]`
  - `interface AgentModel { invoke(messages: BaseMessage[]): Promise<AIMessage> }`
  - `type AgentEvent = { type: "step"; action: Action } | { type: "text"; content: string } | { type: "error"; error: string } | { type: "done" }`
  - `runAgent(db, { chatId, message?, model: AgentModel | null, signal }, emit: (e: AgentEvent) => void): Promise<void>` (no `message` means carry on after approvals)
  - `POST /api/agent` `{ chatId?, message, model? }` streams `AgentEvent` as server-sent events.
  - `POST /api/agent/actions/:id` `{ decision: "approve" | "reject" }`; when no card of that step is pending, the client calls the run again.

- [x] Tests first with a scripted `AgentModel`: a tool call then a reply is saved; context holds memories, counts, attached lead, a summary of old turns and stays within `maxChars`; a run stops after a pending card and carries on once all are decided; a new message while pending works; model failure emits `error` and saves it, with no keyword fallback; `model: null` answers in Basic mode; stops at 15 steps; an aborted signal starts no further tool.
- [x] Implement, moving the model loop out of `platform-agent.ts`.
- [x] Checkpoint.

**Stop for the user to review Stage 1.**

## Stage 2: Page

### Task 4: `/agent`

**Files:**
- Create: `src/app/agent/page.tsx`, `src/components/agent/` (`ChatList`, `Conversation`, `StepRow`, `ApprovalCard`, `MemoryList`), `src/hooks/use-agent-chat.ts`
- Modify: `src/components/nav-items.ts` (Agent after Leads), its test, `Nav.tsx`, `AgentDrawer.tsx`, `src/components/leads/LeadDetail.tsx` ("Ask agent" links to `/agent?lead=<id>`)

**Interfaces:**
- Consumes: Task 3's routes and `AgentEvent`.
- Produces: `useAgentChat(chatId): { messages, actions, running, send(text), decide(actionId, decision), stop() }`, used by page and drawer.

- [x] Update the sidebar test first (seven primary items), then build to the spec's sketch.
- [x] Browser, throwaway database, with a local stand-in model server: steps appear live, a pending card survives reload, Approve runs once, Stop works, chats rename and delete, memories delete, the drawer shows the same chat, 390 px has no sideways scroll.
- [x] Checkpoint.

**Stop for the user to review Stage 2.**

## Stage 3: Full control

### Task 5: Tools for every area

**Files:**
- Create: `src/ai/tools/` (`leads.ts`, `watchlists.ts`, `find.ts`, `outbound.ts`, `setup.ts`, `reports.ts`), `tests/ai/tools.test.ts`

**Interfaces:**
- Produces: `interface AgentTool { name; description; schema: z.ZodType; approval: boolean | ((args) => boolean); run(db, args): Promise<{ data; summary; mutated }> }` and `ALL_TOOLS: AgentTool[]`. `needsApproval` reads `approval`.

- [ ] Tests first: one table-driven test lists every tool with its expected approval flag, copied from the spec's table; one behaviour test per writing tool against an in-memory database.
- [ ] Implement every row of the spec's table, calling the same library code the API routes call. Where logic lives only in a route, move it to a library function both use.
- [ ] Checkpoint.

### Task 6: Final pass

- [ ] Ask the agent, in the browser, for one thing from every area. Try with the operator's real model if `.env` has one.
- [ ] `pnpm test`, `pnpm exec tsc --noEmit`, `pnpm run build`. Report.
