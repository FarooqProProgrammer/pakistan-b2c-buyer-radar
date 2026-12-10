import { desc, eq } from "drizzle-orm";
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
import { runLeadAlert, runSignalScore, runWatchlistPoll } from "@/inngest/pipeline";
import { readTargetWebsite } from "@/lib/sellbird/website-reader";
import { verifyEmail } from "@/lib/sellbird/email-verifier";
import { personalizeOutreach } from "./sellbird-skills";
import { approveOutboxDraft } from "@/lib/sellbird/outbox";
import { updateLead } from "@/lib/lead-update";
import { isPublicUrl } from "@/lib/url-guard";
import {
  browseWebpage,
  browserSearch,
  deepResearch,
} from "@/lib/agent-browser";
import { remember } from "./store";

/** One MCP call, as reported by the MCP tool wrapper. */
export interface AgentToolTrace {
  tool: string;
  args: Record<string, unknown>;
  summary: string;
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
          if (scored.leadId) {
            totalLeads++;
            await runLeadAlert(db, scored.leadId);
          }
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

    case "update_lead_status":
    case "set_follow_up": {
      const id = Number(args.leadId);
      const status = String(args.status ?? "");
      // Only a follow-up has hours; building a date without them throws.
      const followUpAt =
        name === "set_follow_up"
          ? new Date(Date.now() + Number(args.hours) * 3_600_000).toISOString()
          : "";
      const result = updateLead(db, id, name === "set_follow_up" ? { followUpAt } : { status });
      if ("error" in result) {
        return { data: { error: result.error }, summary: `Lead #${id}: ${result.error}`, mutated: false };
      }
      return {
        data: { id, status: result.lead.status, followUpAt: result.lead.followUpAt },
        summary:
          name === "set_follow_up" ? `Lead #${id} follow-up at ${followUpAt}` : `Lead #${id} -> ${status}`,
        mutated: true,
      };
    }

    case "remember_fact": {
      const fact = remember(db, String(args.content).trim());
      return { data: fact, summary: `Remembered: ${fact.content}`, mutated: false };
    }
    case "draft_sellbird_outreach": {
      const companyName = String(args.companyName ?? "").trim();
      const websiteUrl = String(args.websiteUrl ?? "").trim();
      let email = String(args.email ?? "").trim();
      const decisionMakerName = String(args.decisionMakerName ?? "").trim();

      const campaign = args.campaignId
        ? db.select().from(campaigns).where(eq(campaigns.id, Number(args.campaignId))).get()
        : db.select().from(campaigns).orderBy(desc(campaigns.id)).get();
      if (!campaign) {
        const error = "No campaign yet. Create one on the Outbound page first.";
        return { data: { error }, summary: error, mutated: false };
      }
      const address = websiteUrl && !/^https?:\/\//i.test(websiteUrl) ? `https://${websiteUrl}` : websiteUrl;
      if (address && !(await isPublicUrl(address))) {
        const error = `${websiteUrl} is not a public website`;
        return { data: { error }, summary: error, mutated: false };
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
      const result = await approveOutboxDraft(db, outboxId);
      if ("error" in result) {
        return { data: { error: result.error }, summary: result.error, mutated: false };
      }
      const { status, errorMessage } = result.item;
      const summary =
        status === "sent"
          ? `Draft #${outboxId} sent`
          : status === "failed"
            ? `Draft #${outboxId} failed to send: ${errorMessage ?? "unknown error"}`
            : `Draft #${outboxId} approved but not sent: email sending is in dry-run mode`;
      return {
        data: status === "failed" ? { error: summary } : result.item,
        summary,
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

const leadId = z.number().int().positive();

/** Name, description and argument schema of every built-in tool. */
export const TOOL_DEFS: Array<{ name: string; description: string; schema: z.ZodObject }> = [
  {
    name: "get_platform_summary",
    description:
      "Get live counts of watchlists, leads, prospects, pending outbound approvals, and replies.",
    schema: z.object({}),
  },
  {
    name: "list_top_leads",
    description: "List top buyer-intent leads with product, city, budget, contact info, and status.",
    schema: z.object({ limit: z.number().optional().describe("Max leads to return (default 5)") }),
  },
  {
    name: "scan_watchlists",
    description: "Poll active watchlists right now to fetch and score fresh buyer signals.",
    schema: z.object({
      watchlistId: z.number().optional().describe("Omit to scan all active watchlists"),
    }),
  },
  {
    name: "create_watchlist",
    description: "Create a new buyer-intent watchlist for e-commerce or software dev.",
    schema: z.object({
      name: z.string(),
      keywords: z.array(z.string()),
      cities: z.array(z.string()).optional(),
    }),
  },
  {
    name: "update_lead_status",
    description: "Set a lead's status. Won, lost and dismissed wait for the operator's approval.",
    schema: z.object({
      leadId,
      status: z.enum(["new", "contacted", "won", "lost", "dismissed"]),
    }),
  },
  {
    name: "set_follow_up",
    description: "Schedule a follow-up reminder on a lead, a number of hours from now.",
    schema: z.object({ leadId, hours: z.number().positive().max(24 * 90) }),
  },
  {
    name: "draft_sellbird_outreach",
    description:
      "Read a target company's website, verify the email and queue an outreach draft. Needs an existing campaign.",
    schema: z.object({
      campaignId: z.number().optional(),
      companyName: z.string(),
      websiteUrl: z.string().optional(),
      email: z.string().optional(),
      decisionMakerName: z.string().optional(),
    }),
  },
  {
    name: "approve_outbox_draft",
    description: "Send a pending outreach draft by ID. Always waits for the operator's approval.",
    schema: z.object({ outboxId: z.number().int().positive() }),
  },
  {
    name: "browse_webpage",
    description:
      "Open a public web page and extract its text, links and contact details. Addresses the operator did not give and search did not return wait for approval.",
    schema: z.object({ url: z.string(), scroll: z.boolean().optional() }),
  },
  {
    name: "browser_search",
    description: "Search the live web for buyers, companies, forums, or product discussions.",
    schema: z.object({ query: z.string(), maxResults: z.number().optional() }),
  },
  {
    name: "deep_research",
    description: "Search the web, open the top pages and extract contacts and insights.",
    schema: z.object({ topic: z.string(), maxPages: z.number().optional() }),
  },
  {
    name: "remember_fact",
    description:
      "Save a short fact for all future chats. Only when the operator asks you to remember it.",
    schema: z.object({ content: z.string().min(1).max(500) }),
  },
];