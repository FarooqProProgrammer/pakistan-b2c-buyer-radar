import { desc, eq } from "drizzle-orm";
import { ChatOpenAI } from "@langchain/openai";
import { tool } from "@langchain/core/tools";
import {
  AIMessage,
  type BaseMessage,
  HumanMessage,
  SystemMessage,
  ToolMessage,
} from "@langchain/core/messages";
import { z } from "zod";
import type { AppDatabase } from "@/db";
import {
  campaigns,
  leads,
  outboxMessages,
  outreachReplies,
  prospects,
  rawSignals,
  watchlists,
} from "@/db/schema";
import { runSignalScore, runWatchlistPoll } from "@/inngest/pipeline";
import { readTargetWebsite } from "@/lib/sellbird/website-reader";
import { verifyEmail } from "@/lib/sellbird/email-verifier";
import { personalizeOutreach } from "./sellbird-skills";
import { sendOutreachEmail } from "@/lib/sellbird/mailer";
import {
  browseWebpage,
  browserSearch,
  deepResearch,
} from "@/lib/agent-browser";

export interface AgentToolItem {
  id: string;
  label: string;
  meta?: string;
  href?: string;
}

export interface AgentToolTrace {
  tool: string;
  args: Record<string, unknown>;
  summary: string;
  href?: string;
  items?: AgentToolItem[];
}

export interface AgentResponse {
  reply: string;
  toolCalls: AgentToolTrace[];
  provider: "langchain" | "local_router";
  mutated: boolean;
}

function toolHref(name: string): string | undefined {
  switch (name) {
    case "list_top_leads":
    case "update_lead_status":
      return "/";
    case "scan_watchlists":
    case "create_watchlist":
      return "/watchlists";
    case "draft_sellbird_outreach":
    case "approve_outbox_draft":
      return "/outbound";
    case "get_platform_summary":
      return "/today";
    default:
      return undefined;
  }
}

function toolItems(name: string, data: unknown): AgentToolItem[] | undefined {
  if (name === "list_top_leads" && Array.isArray(data)) {
    return data.slice(0, 8).map((row) => {
      const r = row as {
        id: number;
        product: string | null;
        title?: string;
        city: string | null;
        intentScore: number;
        budgetPkr: number | null;
      };
      const meta = [
        r.city,
        r.intentScore != null ? `score ${r.intentScore}` : null,
        r.budgetPkr != null ? `PKR ${r.budgetPkr}` : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        id: String(r.id),
        label: r.product || r.title?.slice(0, 72) || `Lead #${r.id}`,
        meta: meta || undefined,
        href: "/",
      };
    });
  }

  if (name === "get_platform_summary" && data && typeof data === "object") {
    const d = data as Record<string, number>;
    return [
      {
        id: "watchlists",
        label: `${d.activeWatchlists ?? 0} active watchlists`,
        href: "/watchlists",
      },
      {
        id: "leads",
        label: `${d.qualifiedLeads ?? 0} buyer leads`,
        href: "/",
      },
      {
        id: "outbox",
        label: `${d.pendingOutboxApprovals ?? 0} pending drafts`,
        href: "/outbound",
      },
    ];
  }

  if (name === "scan_watchlists" && data && typeof data === "object") {
    const d = data as {
      scannedWatchlists?: number;
      totalSignals?: number;
      totalLeads?: number;
    };
    return [
      {
        id: "scan",
        label: `${d.scannedWatchlists ?? 0} scanned · ${d.totalSignals ?? 0} signals · ${d.totalLeads ?? 0} leads`,
        href: "/",
      },
    ];
  }

  return undefined;
}

function makeTrace(
  name: string,
  args: Record<string, unknown>,
  res: { data: unknown; summary: string }
): AgentToolTrace {
  return {
    tool: name,
    args,
    summary: res.summary,
    href: toolHref(name),
    items: toolItems(name, res.data),
  };
}

export async function executeAgentTool(
  db: AppDatabase,
  name: string,
  args: Record<string, unknown>
): Promise<{ data: unknown; summary: string; mutated: boolean }> {
  switch (name) {
    case "get_platform_summary": {
      const wlCount = db
        .select({ id: watchlists.id })
        .from(watchlists)
        .where(eq(watchlists.isActive, true))
        .all().length;
      const leadCount = db.select({ id: leads.id }).from(leads).all().length;
      const prospectCount = db
        .select({ id: prospects.id })
        .from(prospects)
        .all().length;
      const pendingOutbox = db
        .select({ id: outboxMessages.id })
        .from(outboxMessages)
        .where(eq(outboxMessages.status, "pending_approval"))
        .all().length;
      const replyCount = db
        .select({ id: outreachReplies.id })
        .from(outreachReplies)
        .all().length;
      const data = {
        activeWatchlists: wlCount,
        qualifiedLeads: leadCount,
        sellbirdProspects: prospectCount,
        pendingOutboxApprovals: pendingOutbox,
        replies: replyCount,
      };
      return {
        data,
        summary: `${wlCount} watchlists, ${leadCount} leads, ${pendingOutbox} pending drafts`,
        mutated: false,
      };
    }

    case "list_top_leads": {
      const limit = Math.max(1, Math.min(15, Number(args.limit ?? 5)));
      const rows = db
        .select({
          id: leads.id,
          intentScore: leads.intentScore,
          product: leads.extractedProduct,
          city: leads.extractedCity,
          budgetPkr: leads.budgetPkr,
          contactPhone: leads.contactPhone,
          contactEmail: leads.contactEmail,
          status: leads.status,
          source: rawSignals.source,
          title: rawSignals.title,
          url: rawSignals.url,
        })
        .from(leads)
        .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
        .orderBy(desc(leads.intentScore), desc(leads.id))
        .limit(limit)
        .all();
      return {
        data: rows,
        summary: `Fetched top ${rows.length} leads`,
        mutated: false,
      };
    }

    case "scan_watchlists": {
      const targetId = args.watchlistId ? Number(args.watchlistId) : null;
      const targets = targetId
        ? db
            .select({ id: watchlists.id, name: watchlists.name })
            .from(watchlists)
            .where(eq(watchlists.id, targetId))
            .all()
        : db
            .select({ id: watchlists.id, name: watchlists.name })
            .from(watchlists)
            .where(eq(watchlists.isActive, true))
            .all();

      let totalSignals = 0;
      let totalLeads = 0;
      for (const wl of targets.slice(0, 5)) {
        const polled = await runWatchlistPoll(db, wl.id);
        totalSignals += polled.rawSignalIds.length;
        for (const sigId of polled.rawSignalIds) {
          const scored = await runSignalScore(db, {
            watchlistId: wl.id,
            rawSignalId: sigId,
          });
          if (scored.leadId) totalLeads++;
        }
      }
      return {
        data: {
          scannedWatchlists: targets.slice(0, 5).length,
          totalSignals,
          totalLeads,
        },
        summary: `Scanned ${targets.slice(0, 5).length} watchlists: ${totalSignals} signals, ${totalLeads} new leads`,
        mutated: true,
      };
    }

    case "create_watchlist": {
      const wlName = String(args.name ?? "").trim();
      const keywords = Array.isArray(args.keywords)
        ? args.keywords.map(String).filter(Boolean)
        : [];
      const cities = Array.isArray(args.cities)
        ? args.cities.map(String).filter(Boolean)
        : [];
      if (!wlName || keywords.length === 0) {
        return {
          data: { error: "name and keywords are required" },
          summary: "Missing watchlist name or keywords",
          mutated: false,
        };
      }
      const created = db
        .insert(watchlists)
        .values({
          name: wlName,
          keywordsJson: JSON.stringify(keywords),
          citiesJson: JSON.stringify(cities),
          sourcesJson: JSON.stringify([
            "tiktok_scrape",
            "zernio",
            "facebook_public",
            "instagram_public",
            "olx_pk",
            "x_public",
            "reddit",
            "public_web",
          ]),
          minIntentScore: 60,
          isActive: true,
        })
        .returning()
        .get();
      return {
        data: created,
        summary: `Created watchlist "${created.name}" (#${created.id})`,
        mutated: true,
      };
    }

    case "update_lead_status": {
      const leadId = Number(args.leadId);
      const status = String(args.status ?? "");
      if (!Number.isInteger(leadId) || !status) {
        return {
          data: { error: "Invalid leadId or status" },
          summary: "Invalid lead update args",
          mutated: false,
        };
      }
      const updated = db
        .update(leads)
        .set({ status })
        .where(eq(leads.id, leadId))
        .returning({ id: leads.id, status: leads.status })
        .get();
      return {
        data: updated ?? { error: "Lead not found" },
        summary: updated
          ? `Lead #${leadId} -> ${status}`
          : `Lead #${leadId} not found`,
        mutated: Boolean(updated),
      };
    }

    case "draft_sellbird_outreach": {
      const companyName = String(args.companyName ?? "").trim();
      const websiteUrl = String(args.websiteUrl ?? "").trim();
      let email = String(args.email ?? "").trim();
      const decisionMakerName = String(args.decisionMakerName ?? "").trim();

      let campaign = args.campaignId
        ? db
            .select()
            .from(campaigns)
            .where(eq(campaigns.id, Number(args.campaignId)))
            .get()
        : db.select().from(campaigns).orderBy(desc(campaigns.id)).get();

      if (!campaign) {
        campaign = db
          .insert(campaigns)
          .values({
            name: "Default AI Outreach",
            offerSummary:
              "Custom Next.js e-commerce & AI automation solutions in Pakistan",
            dailyLimit: 20,
            status: "active",
          })
          .returning()
          .get();
      }

      const site = websiteUrl
        ? await readTargetWebsite(websiteUrl)
        : { websiteUrl: "", summary: "", emails: [], pagesRead: 0 };
      if (!email && site.emails.length > 0) email = site.emails[0];
      const verified = email
        ? await verifyEmail(email)
        : { email: "", status: "unverified" as const, reason: "No email" };

      const draft = await personalizeOutreach({
        companyName,
        websiteSummary: site.summary,
        decisionMakerName,
        decisionMakerRole: "Founder",
        offerSummary: campaign.offerSummary,
      });

      const prospect = db
        .insert(prospects)
        .values({
          campaignId: campaign.id,
          companyName,
          websiteUrl: site.websiteUrl || websiteUrl,
          websiteSummary: site.summary,
          decisionMakerName,
          email: verified.email,
          emailStatus: verified.status,
          pickedReason: draft.pickedReason,
          source: "platform_agent",
        })
        .returning()
        .get();

      const outbox = db
        .insert(outboxMessages)
        .values({
          campaignId: campaign.id,
          prospectId: prospect.id,
          subject: draft.subject,
          body: draft.body,
          status: "pending_approval",
        })
        .returning()
        .get();

      return {
        data: { prospect, outbox },
        summary: `Queued draft #${outbox.id} for ${companyName} (${verified.status})`,
        mutated: true,
      };
    }

    case "approve_outbox_draft": {
      const outboxId = Number(args.outboxId);
      const item = db
        .select()
        .from(outboxMessages)
        .where(eq(outboxMessages.id, outboxId))
        .get();
      if (!item) {
        return {
          data: { error: "Draft not found" },
          summary: `Draft #${outboxId} not found`,
          mutated: false,
        };
      }
      const prospect = db
        .select()
        .from(prospects)
        .where(eq(prospects.id, item.prospectId))
        .get();

      let nextStatus = "approved";
      let sentAt: string | null = null;
      if (prospect?.email) {
        const res = await sendOutreachEmail({
          to: prospect.email,
          subject: item.subject,
          body: item.body,
        });
        nextStatus = res.sent
          ? "sent"
          : res.mode === "dry_run"
            ? "approved"
            : "failed";
        if (res.sent) sentAt = new Date().toISOString();
      }
      const updated = db
        .update(outboxMessages)
        .set({ status: nextStatus, sentAt })
        .where(eq(outboxMessages.id, outboxId))
        .returning()
        .get();
      return {
        data: updated,
        summary: `Outbox #${outboxId} -> ${nextStatus}`,
        mutated: true,
      };
    }

    case "browse_webpage": {
      const url = String(args.url ?? "").trim();
      if (!url) {
        return {
          data: { error: "url is required" },
          summary: "Missing URL",
          mutated: false,
        };
      }
      const page = await browseWebpage(url, { scroll: Boolean(args.scroll) });
      return {
        data: page,
        summary: `Browsed ${page.title || url} (${page.engine})`,
        mutated: false,
      };
    }

    case "browser_search": {
      const query = String(args.query ?? "").trim();
      if (!query) {
        return {
          data: { error: "query is required" },
          summary: "Missing search query",
          mutated: false,
        };
      }
      const results = await browserSearch(query, Number(args.maxResults ?? 6));
      return {
        data: results,
        summary: `Found ${results.length} live results for "${query}"`,
        mutated: false,
      };
    }

    case "deep_research": {
      const topic = String(args.topic ?? "").trim();
      if (!topic) {
        return {
          data: { error: "topic is required" },
          summary: "Missing research topic",
          mutated: false,
        };
      }
      const report = await deepResearch(topic, Number(args.maxPages ?? 3));
      return {
        data: report,
        summary: `Researched ${report.pagesVisited.length} pages, ${report.discoveredContacts.length} contacts found`,
        mutated: false,
      };
    }

    default:
      return {
        data: { error: `Unknown tool: ${name}` },
        summary: `Unknown tool ${name}`,
        mutated: false,
      };
  }
}

function buildLangChainTools(
  db: AppDatabase,
  traces: AgentToolTrace[],
  onMutated: () => void
) {
  const wrap = async (name: string, args: Record<string, unknown>) => {
    const res = await executeAgentTool(db, name, args);
    if (res.mutated) onMutated();
    traces.push(makeTrace(name, args, res));
    return JSON.stringify(res.data);
  };

  return [
    tool(async () => wrap("get_platform_summary", {}), {
      name: "get_platform_summary",
      description:
        "Get live counts of watchlists, leads, prospects, pending outbound approvals, and replies.",
      schema: z.object({}),
    }),
    tool(async (args) => wrap("list_top_leads", args), {
      name: "list_top_leads",
      description:
        "List top buyer-intent leads with product, city, budget, contact info, and status.",
      schema: z.object({
        limit: z.number().optional().describe("Max leads to return (default 5)"),
      }),
    }),
    tool(async (args) => wrap("scan_watchlists", args), {
      name: "scan_watchlists",
      description:
        "Poll active watchlists right now to fetch and score fresh buyer signals.",
      schema: z.object({
        watchlistId: z
          .number()
          .optional()
          .describe("Optional watchlist ID; omit to scan all active watchlists"),
      }),
    }),
    tool(async (args) => wrap("create_watchlist", args), {
      name: "create_watchlist",
      description: "Create a new buyer-intent watchlist for e-commerce or software dev.",
      schema: z.object({
        name: z.string(),
        keywords: z.array(z.string()),
        cities: z.array(z.string()).optional(),
      }),
    }),
    tool(async (args) => wrap("update_lead_status", args), {
      name: "update_lead_status",
      description: "Update a lead status to new, contacted, won, or dismissed.",
      schema: z.object({
        leadId: z.number(),
        status: z.enum(["new", "contacted", "won", "dismissed"]),
      }),
    }),
    tool(async (args) => wrap("draft_sellbird_outreach", args), {
      name: "draft_sellbird_outreach",
      description:
        "Enrich a target company website, verify email, and queue an approval-gated Sellbird outreach draft.",
      schema: z.object({
        campaignId: z.number().optional(),
        companyName: z.string(),
        websiteUrl: z.string().optional(),
        email: z.string().optional(),
        decisionMakerName: z.string().optional(),
      }),
    }),
    tool(async (args) => wrap("approve_outbox_draft", args), {
      name: "approve_outbox_draft",
      description: "Approve and send (or dry-run) a pending Sellbird outbox draft by ID.",
      schema: z.object({
        outboxId: z.number(),
      }),
    }),
    tool(async (args) => wrap("browse_webpage", args), {
      name: "browse_webpage",
      description:
        "Open a URL in a real headless browser, render JS, and extract page text, links, and contact info (phone/email/handle).",
      schema: z.object({
        url: z.string(),
        scroll: z.boolean().optional(),
      }),
    }),
    tool(async (args) => wrap("browser_search", args), {
      name: "browser_search",
      description:
        "Search the live web in real time for buyers, companies, forums, or product discussions.",
      schema: z.object({
        query: z.string(),
        maxResults: z.number().optional(),
      }),
    }),
    tool(async (args) => wrap("deep_research", args), {
      name: "deep_research",
      description:
        "Perform multi-page deep research on a topic: searches the web, opens top pages in a real browser, and extracts contacts & insights.",
      schema: z.object({
        topic: z.string(),
        maxPages: z.number().optional(),
      }),
    }),
  ];
}

async function runLocalRouter(
  db: AppDatabase,
  message: string
): Promise<AgentResponse> {
  const lower = message.toLowerCase();
  const traces: AgentToolTrace[] = [];

  if (/\b(research|browse|search web|deep research)\b/.test(lower)) {
    const topic = message
      .replace(/\b(deep\s+research|research|browse|search\s+web)\b/gi, "")
      .trim() || "Pakistan ecommerce buyer intent";
    const res = await executeAgentTool(db, "deep_research", {
      topic,
      maxPages: 2,
    });
    traces.push(makeTrace("deep_research", { topic, maxPages: 2 }, res));
    const report = res.data as {
      pagesVisited: Array<{ url: string; title: string }>;
      discoveredContacts: Array<{
        url: string;
        phone: string | null;
        email: string | null;
      }>;
    };
    const pagesText = report.pagesVisited
      .map((p) => `• ${p.title || p.url} (${p.url})`)
      .join("\n");
    return {
      reply: `Deep research complete for "${topic}" (${res.summary}):\n${pagesText || "No pages reachable."}`,
      toolCalls: traces,
      provider: "local_router",
      mutated: false,
    };
  }

  if (/\b(scan|poll|fetch|scrape)\b/.test(lower)) {
    const res = await executeAgentTool(db, "scan_watchlists", {});
    traces.push(makeTrace("scan_watchlists", {}, res));
    return {
      reply: `Done — ${res.summary}. Refreshing your dashboard now.`,
      toolCalls: traces,
      provider: "local_router",
      mutated: res.mutated,
    };
  }

  if (/\b(lead|leads|client|clients|top|best)\b/.test(lower)) {
    const res = await executeAgentTool(db, "list_top_leads", { limit: 5 });
    traces.push(makeTrace("list_top_leads", { limit: 5 }, res));
    const rows = res.data as Array<{
      id: number;
      intentScore: number;
      product: string | null;
      title: string;
      source: string;
    }>;
    const lines = rows.map(
      (r) =>
        `• #${r.id} [${r.intentScore}] ${r.product || r.title.slice(0, 60)} (${r.source})`
    );
    return {
      reply:
        rows.length > 0
          ? `Here are your top ${rows.length} leads:\n${lines.join("\n")}`
          : "No qualified leads yet. Ask me to 'scan watchlists' to fetch fresh buyer posts.",
      toolCalls: traces,
      provider: "local_router",
      mutated: false,
    };
  }

  const draftMatch = message.match(
    /(?:draft|outreach)\s+(?:sellbird\s+)?(?:outreach\s+)?(?:for\s+)?([A-Za-z0-9 ._-]{2,40})/i
  );
  if (draftMatch) {
    const companyName = draftMatch[1].trim();
    const res = await executeAgentTool(db, "draft_sellbird_outreach", {
      companyName,
    });
    traces.push(makeTrace("draft_sellbird_outreach", { companyName }, res));
    return {
      reply: `Queued Sellbird draft: ${res.summary}. Review it on /outbound.`,
      toolCalls: traces,
      provider: "local_router",
      mutated: res.mutated,
    };
  }

  const approveMatch = lower.match(/\bapprove\s+#?(\d+)\b/);
  if (approveMatch) {
    const outboxId = Number(approveMatch[1]);
    const res = await executeAgentTool(db, "approve_outbox_draft", { outboxId });
    traces.push(makeTrace("approve_outbox_draft", { outboxId }, res));
    return {
      reply: `Updated Outbox #${outboxId}: ${res.summary}.`,
      toolCalls: traces,
      provider: "local_router",
      mutated: res.mutated,
    };
  }

  const res = await executeAgentTool(db, "get_platform_summary", {});
  traces.push(makeTrace("get_platform_summary", {}, res));
  const d = res.data as {
    activeWatchlists: number;
    qualifiedLeads: number;
    sellbirdProspects: number;
    pendingOutboxApprovals: number;
    replies: number;
  };
  return {
    reply: `Platform status: ${d.activeWatchlists} active watchlists, ${d.qualifiedLeads} buyer leads, ${d.sellbirdProspects} Sellbird prospects, and ${d.pendingOutboxApprovals} drafts waiting for your approval. Ask me to "scan watchlists", "show top leads", or "approve #1".`,
    toolCalls: traces,
    provider: "local_router",
    mutated: false,
  };
}

export async function runPlatformAgent(
  db: AppDatabase,
  params: {
    message: string;
    model?: string;
    history?: Array<{ role: "user" | "assistant"; content: string }>;
  }
): Promise<AgentResponse> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  const baseUrl =
    process.env.OPENAI_BASE_URL?.trim() || "http://127.0.0.1:3425/v1";
  const modelName =
    params.model?.trim() || process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";

  if (!apiKey) {
    return runLocalRouter(db, params.message);
  }

  const traces: AgentToolTrace[] = [];
  let mutated = false;
  const lcTools = buildLangChainTools(db, traces, () => {
    mutated = true;
  });

  try {
    const llm = new ChatOpenAI({
      apiKey,
      model: modelName,
      temperature: 0.2,
      timeout: 15_000,
      maxRetries: 0,
      configuration: { baseURL: baseUrl },
    }).bindTools(lcTools);

    const messages: BaseMessage[] = [
      new SystemMessage(
        "You are the built-in LangChain operator for Pakistan B2C Buyer Radar & Sellbird. Use the provided tools to inspect stats, scan watchlists, list/update leads, create watchlists, draft Sellbird outreach, and approve outbox drafts. Be concise and report exact IDs and counts."
      ),
      ...(params.history ?? [])
        .slice(-6)
        .map((m) =>
          m.role === "user"
            ? new HumanMessage(m.content)
            : new AIMessage(m.content)
        ),
      new HumanMessage(params.message),
    ];

    for (let step = 0; step < 5; step++) {
      const response = await llm.invoke(messages);
      messages.push(response);

      const calls = response.tool_calls ?? [];
      if (calls.length === 0) {
        const text =
          typeof response.content === "string"
            ? response.content
            : JSON.stringify(response.content);
        return {
          reply: text.trim() || "Done.",
          toolCalls: traces,
          provider: "langchain",
          mutated,
        };
      }

      for (const tc of calls) {
        const parsedArgs = (tc.args ?? {}) as Record<string, unknown>;
        const result = await executeAgentTool(db, tc.name, parsedArgs);
        if (result.mutated) mutated = true;
        traces.push(makeTrace(tc.name, parsedArgs, result));
        messages.push(
          new ToolMessage({
            tool_call_id: tc.id ?? tc.name,
            content: JSON.stringify(result.data),
          })
        );
      }
    }
  } catch {
    return runLocalRouter(db, params.message);
  }

  return runLocalRouter(db, params.message);
}
