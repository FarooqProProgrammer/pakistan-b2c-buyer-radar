# AI Agent page

Status: draft, awaiting review

## Intent

The operator runs the whole platform by asking an agent on its own page. The
agent does the work, keeps every conversation in the database and remembers
context across visits.

## Goals

- A page at `/agent`, in the sidebar, with past conversations and a chat.
- Anything the operator can do in the app, the agent can do, except the items
  under "Never".
- Conversations, tool runs, approvals and remembered facts survive a reload and
  a server restart.
- Risky actions wait for the operator's **Approve**. Everything else just runs.

## Non-goals and anti-goals

- No scheduled or unattended agent runs.
- No voice, file uploads or per-user accounts.
- It fails if a risky action can run without approval, or if the agent reports
  success for something that did not happen.

## Approaches

| | How | Gain | Cost |
|---|---|---|---|
| **A. Extend the current agent (chosen)** | keep the LangChain agent and its tools, add storage, approvals and the page | reuses 10 tools and the MCP work | streaming and approvals are written by hand |
| B. Rebuild on the Vercel AI SDK (`ai`, already installed) | new agent loop and tools | streaming and approvals built in | rewrites working tools and the unfinished MCP work |
| C. Expose the app as an MCP server | an outside AI client drives it | little UI work | no page inside the app, which was the request |

## What it can do

| Area | Runs by itself | Needs Approve |
|---|---|---|
| Leads | list, search, read, assign, add note, mark contacted, set follow-up, draft reply | mark won, lost or dismissed |
| Watchlists | list, create, edit, pause, scan | delete |
| Finding leads | social hunt, TikTok and LinkedIn scrapers, site crawl, enrich contacts | none |
| Outbound | campaigns, prospects, draft email, read replies, record a reply | create campaign, send an email to a prospect |
| Setup | read settings, sources, stores, templates, blocklist, competitors; add templates and competitors | change settings or stores, add or remove blocklist rules, delete anything, send test alert or digest |
| Research | search, deep research, open an address the operator typed or a search returned | open any other address |
| Memory | recall | save a fact |
| Reports | analytics, today, numbers, health | export to Google Drive |
| External MCP tools | none | every call |

**Never:** add or change MCP servers, read or show keys and secrets, load demo
data, run shell commands.

The approval rule lives in server code, not in the model's instructions. The
agent reads posts and web pages written by strangers, and such text must not be
able to send or delete anything, plant a lasting instruction in memory, or carry data
out in a web address.

New work this needs: browsing refuses local and private network addresses,
including after redirects; the status tool learns lost and follow-up; drafting
outreach no longer creates a "Default AI Outreach" campaign on its own.

A scan by the agent behaves like the Scan button, including your configured
lead alerts.

Emailing buyer leads is out of scope: the app only emails outreach prospects.

## The page

```
┌ chats ─────────┬ conversation ─────────────────────────────┐
│ + New chat     │ you: email the three Lahore prospects     │
│ Today's leads  │ agent: ✓ Listed 3         ✓ Drafted 3     │
│ TikTok scan    │   ┌ Send email to Ali Traders? ─────────┐ │
│                │   │ subject, body   [Approve] [Reject]  │ │
│ Memory (4)     │   └─────────────────────────────────────┘ │
│                │ [ message …                 ] [model] [➤] │
└────────────────┴───────────────────────────────────────────┘
```

- Each step appears as it runs, with its result and a link to the record.
- An approval card shows exactly what will happen. A pending card is still
  there after a reload. Approving runs it once. When every card from a step is
  decided, the agent carries on.
- **Stop**, closing the page or reloading ends the run after the current step.
  Finished steps stay saved. A scraper already running finishes, and nothing
  further is started.
- Chats can be renamed and deleted by the operator.
- The existing Ask Agent drawer stays and uses the same saved chats.
- "Ask agent" on a lead opens a chat that already knows that lead.

## Context

Each request sends: standing instructions, remembered facts, current counts, a
summary of older turns, the recent turns in full, and the attached lead if any.

- **Memory** holds short facts the operator asks it to remember ("we only
  deliver in Punjab"). The operator can see and delete each one.
- Long chats are summarised so they do not outgrow the model.
- Tool results are stored in full and shortened when sent to the model.

## Data

New SQLite tables: `agent_conversations`, `agent_messages`, `agent_actions`
(tool, arguments, status, result) and `agent_memories`, created the same way as
the existing tables. No existing table changes.

## Model and failures

- Any OpenAI-compatible endpoint, set with `OPENAI_API_KEY`, `OPENAI_BASE_URL`
  and `OPENAI_MODEL`, as today.
- If the model fails, the chat says so and why. It no longer switches silently
  to the keyword router. With no key at all, the keyword router still answers,
  labelled "Basic mode".
- A run allows 15 steps and 60 seconds per model call (today 5 and 15).

## Needed before building

- Install `@modelcontextprotocol/sdk`. The unfinished MCP code imports it, so
  the agent cannot start without it. It is the only new dependency.
- Model access from the operator, for testing against a real model.

## Stages

1. **Foundation:** the tables, saved chats, context, and the approval rule for
   the existing tools.
2. **Page:** `/agent`, live steps, approval cards, memory list, drawer sharing.
3. **Full control:** tools for every area in the table above.

The dashboard redesign's Stage 3 (shared page headers) is still open and can
follow.

## Checking it

- Vitest with a real in-memory database and a stand-in model: every "Needs
  Approve" tool is refused without approval, runs once when approved, never when
  rejected; chats and memories reload; long chats stay within the size limit.
- The page is checked in a browser with a throwaway database.

## Left to the builder

File layout, exact table columns, size limits, wording and styling.
