/** What an approval card shows: exactly what will happen if approved. */
import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { leads, outboxMessages, prospects, rawSignals } from "@/db/schema";
import type { ActionPreview } from "@/lib/agent-chat";

export function previewAction(
  db: AppDatabase,
  tool: string,
  args: Record<string, unknown>
): ActionPreview {
  const text = (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value));

  if (tool === "approve_outbox_draft") {
    const draft = db
      .select()
      .from(outboxMessages)
      .where(eq(outboxMessages.id, Number(args.outboxId)))
      .get();
    if (!draft) return { title: `Draft #${text(args.outboxId)} not found`, details: [] };
    const to = db.select().from(prospects).where(eq(prospects.id, draft.prospectId)).get();
    return {
      title: `Send an email to ${to?.companyName ?? "this prospect"}?`,
      details: [
        ["To", to?.email || "No email address: it will be marked approved, not sent"],
        ["Subject", draft.subject],
        ["Message", draft.body],
      ],
    };
  }

  if (tool === "update_lead_status") {
    const lead = db
      .select({ title: rawSignals.title, city: leads.extractedCity, status: leads.status })
      .from(leads)
      .innerJoin(rawSignals, eq(leads.rawSignalId, rawSignals.id))
      .where(eq(leads.id, Number(args.leadId)))
      .get();
    if (!lead) return { title: `Lead #${text(args.leadId)} not found`, details: [] };
    return {
      title: `Mark lead #${text(args.leadId)} as ${text(args.status)}?`,
      details: [
        ["Lead", lead.title],
        ["City", lead.city ?? "unknown"],
        ["Current status", lead.status],
      ],
    };
  }

  if (tool === "remember_fact") {
    return { title: "Remember this in every chat?", details: [["Fact", text(args.content)]] };
  }
  if (tool === "browse_webpage") {
    return { title: "Open this web address?", details: [["Address", text(args.url)]] };
  }
  if (tool === "draft_sellbird_outreach") {
    return {
      title: `Open this website to draft outreach for ${text(args.companyName)}?`,
      details: [["Address", text(args.websiteUrl)]],
    };
  }
  return {
    title: `Run the external tool ${tool}?`,
    details: Object.entries(args).map(([key, value]) => [key, text(value)]),
  };
}
