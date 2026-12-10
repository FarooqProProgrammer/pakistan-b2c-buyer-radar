import {
  sqliteTable,
  integer,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const watchlists = sqliteTable("watchlists", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  keywordsJson: text("keywords_json").notNull(),
  citiesJson: text("cities_json").notNull().default("[]"),
  sourcesJson: text("sources_json").notNull(),
  minIntentScore: integer("min_intent_score").notNull().default(65),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  pollIntervalMinutes: integer("poll_interval_minutes").notNull().default(30),
  scrapeDepth: text("scrape_depth").notNull().default("standard"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const rawSignals = sqliteTable(
  "raw_signals",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    source: text("source").notNull(),
    externalId: text("external_id").notNull(),
    url: text("url").notNull(),
    authorHandle: text("author_handle").notNull().default("unknown"),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    publishedAt: text("published_at").notNull(),
    fetchedAt: text("fetched_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    uniqueIndex("raw_signals_source_ext_idx").on(
      table.source,
      table.externalId
    ),
  ]
);

export const leads = sqliteTable(
  "leads",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    watchlistId: integer("watchlist_id")
      .notNull()
      .references(() => watchlists.id, { onDelete: "cascade" }),
    rawSignalId: integer("raw_signal_id")
      .notNull()
      .references(() => rawSignals.id, { onDelete: "cascade" }),
    intentScore: integer("intent_score").notNull(),
    extractedProduct: text("extracted_product"),
    extractedCategory: text("extracted_category"),
    extractedCity: text("extracted_city"),
    budgetPkr: integer("budget_pkr"),
    intentReason: text("intent_reason").notNull().default(""),
    suggestedReply: text("suggested_reply").notNull().default(""),
    notes: text("notes").notNull().default(""),
    followUpAt: text("follow_up_at"),
    clusterKey: text("cluster_key"),
    duplicateCount: integer("duplicate_count").notNull().default(1),
    handoffCount: integer("handoff_count").notNull().default(0),
    lastHandoffAt: text("last_handoff_at"),
    assignedTo: text("assigned_to"),
    assignedAt: text("assigned_at"),
    contactPhone: text("contact_phone"),
    contactEmail: text("contact_email"),
    contactHandle: text("contact_handle"),
    contactedAt: text("contacted_at"),
    closedAt: text("closed_at"),
    dealValuePkr: integer("deal_value_pkr"),
    lostReason: text("lost_reason"),
    replyTemplateId: integer("reply_template_id"),
    remindedAt: text("reminded_at"),
    status: text("status").notNull().default("new"),
    alertedAt: text("alerted_at"),
    createdAt: text("created_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    uniqueIndex("leads_watchlist_signal_idx").on(
      table.watchlistId,
      table.rawSignalId
    ),
  ]
);

export const alertConfigs = sqliteTable("alert_configs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  channel: text("channel").notNull(),
  target: text("target").notNull(),
  minScore: integer("min_score").notNull().default(70),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const jobRuns = sqliteTable("job_runs", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  watchlistId: integer("watchlist_id").references(() => watchlists.id, {
    onDelete: "set null",
  }),
  source: text("source").notNull(),
  status: text("status").notNull(),
  signalsFound: integer("signals_found").notNull().default(0),
  leadsCreated: integer("leads_created").notNull().default(0),
  errorMessage: text("error_message"),
  startedAt: text("started_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
  finishedAt: text("finished_at"),
});

export const signalEvaluations = sqliteTable(
  "signal_evaluations",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    watchlistId: integer("watchlist_id")
      .notNull()
      .references(() => watchlists.id, { onDelete: "cascade" }),
    rawSignalId: integer("raw_signal_id")
      .notNull()
      .references(() => rawSignals.id, { onDelete: "cascade" }),
    isQualified: integer("is_qualified", { mode: "boolean" })
      .notNull()
      .default(false),
    evaluatedAt: text("evaluated_at")
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  (table) => [
    uniqueIndex("signal_eval_wl_sig_idx").on(
      table.watchlistId,
      table.rawSignalId
    ),
  ]
);

export const replyTemplates = sqliteTable("reply_templates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  language: text("language").notNull().default("English"),
  body: text("body").notNull(),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const storeProfiles = sqliteTable("store_profiles", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  tone: text("tone").notNull().default("Bilingual"),
  codTerms: text("cod_terms")
    .notNull()
    .default("Cash on Delivery across Pakistan"),
  storeUrl: text("store_url").notNull().default(""),
  objectionHandler: text("objection_handler")
    .notNull()
    .default("100% original sealed with 7-day replacement"),
  isDefault: integer("is_default", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const suppressionRules = sqliteTable("suppression_rules", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ruleType: text("rule_type").notNull(), // author | keyword | domain
  pattern: text("pattern").notNull(),
  reason: text("reason").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const competitorMonitors = sqliteTable("competitor_monitors", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  competitorName: text("competitor_name").notNull(),
  keywordsJson: text("keywords_json").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const campaigns = sqliteTable("campaigns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  offerSummary: text("offer_summary").notNull(),
  targetAudience: text("target_audience").notNull().default(""),
  dailyLimit: integer("daily_limit").notNull().default(20),
  status: text("status").notNull().default("active"), // active | paused
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const prospects = sqliteTable("prospects", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  companyName: text("company_name").notNull(),
  websiteUrl: text("website_url").notNull().default(""),
  websiteSummary: text("website_summary").notNull().default(""),
  decisionMakerName: text("decision_maker_name").notNull().default(""),
  decisionMakerRole: text("decision_maker_role").notNull().default(""),
  email: text("email").notNull().default(""),
  emailStatus: text("email_status").notNull().default("unverified"), // unverified | valid | risky | invalid
  pickedReason: text("picked_reason").notNull().default(""),
  source: text("source").notNull().default("manual"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const outboxMessages = sqliteTable("outbox_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  campaignId: integer("campaign_id")
    .notNull()
    .references(() => campaigns.id, { onDelete: "cascade" }),
  prospectId: integer("prospect_id")
    .notNull()
    .references(() => prospects.id, { onDelete: "cascade" }),
  subject: text("subject").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("pending_approval"), // pending_approval | approved | sent | skipped | failed
  sentAt: text("sent_at"),
  errorMessage: text("error_message"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const outreachReplies = sqliteTable("outreach_replies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  outboxMessageId: integer("outbox_message_id").references(
    () => outboxMessages.id,
    { onDelete: "set null" }
  ),
  prospectId: integer("prospect_id")
    .notNull()
    .references(() => prospects.id, { onDelete: "cascade" }),
  fromEmail: text("from_email").notNull(),
  body: text("body").notNull(),
  classification: text("classification").notNull().default("other"), // interested | question | not_now | unsubscribe | other
  suggestedFollowup: text("suggested_followup").notNull().default(""),
  receivedAt: text("received_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const suppliers = sqliteTable("suppliers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  phone: text("phone").notNull().default(""),
  city: text("city").notNull().default(""),
  leadTimeDays: integer("lead_time_days").notNull().default(3),
  notes: text("notes").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const products = sqliteTable("products", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  keywordsJson: text("keywords_json").notNull().default("[]"),
  supplierId: integer("supplier_id").references(() => suppliers.id, {
    onDelete: "set null",
  }),
  costPkr: integer("cost_pkr").notNull(),
  sellPricePkr: integer("sell_price_pkr").notNull(),
  shippingCostPkr: integer("shipping_cost_pkr").notNull().default(250),
  returnRatePct: integer("return_rate_pct").notNull().default(20),
  inStock: integer("in_stock", { mode: "boolean" }).notNull().default(true),
  sourceUrl: text("source_url").notNull().default(""),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export const orders = sqliteTable("orders", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  leadId: integer("lead_id").references(() => leads.id, {
    onDelete: "set null",
  }),
  productId: integer("product_id").references(() => products.id, {
    onDelete: "set null",
  }),
  productName: text("product_name").notNull(),
  qty: integer("qty").notNull().default(1),
  customerName: text("customer_name").notNull().default(""),
  customerPhone: text("customer_phone").notNull().default(""),
  address: text("address").notNull().default(""),
  city: text("city").notNull().default(""),
  sellPricePkr: integer("sell_price_pkr").notNull(),
  costPkr: integer("cost_pkr").notNull(),
  shippingCostPkr: integer("shipping_cost_pkr").notNull().default(0),
  courier: text("courier").notNull().default(""),
  trackingNo: text("tracking_no").notNull().default(""),
  // pending_supplier | ordered | dispatched | delivered | returned | cancelled
  status: text("status").notNull().default("pending_supplier"),
  deliveredAt: text("delivered_at"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export type Supplier = typeof suppliers.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;

export const mcpServers = sqliteTable("mcp_servers", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  transport: text("transport").notNull().default("http"), // http | sse | stdio
  url: text("url").notNull().default(""),
  command: text("command").notNull().default(""),
  argsJson: text("args_json").notNull().default("[]"),
  headersJson: text("headers_json").notNull().default("{}"),
  envJson: text("env_json").notNull().default("{}"),
  isEnabled: integer("is_enabled", { mode: "boolean" }).notNull().default(true),
  lastStatus: text("last_status").notNull().default("unknown"), // unknown | connected | error
  lastError: text("last_error"),
  toolsCount: integer("tools_count").notNull().default(0),
  lastCheckedAt: text("last_checked_at"),
  createdAt: text("created_at")
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
});

export type McpServer = typeof mcpServers.$inferSelect;
export type NewMcpServer = typeof mcpServers.$inferInsert;

export type Watchlist = typeof watchlists.$inferSelect;
export type NewWatchlist = typeof watchlists.$inferInsert;
export type RawSignal = typeof rawSignals.$inferSelect;
export type NewRawSignal = typeof rawSignals.$inferInsert;
export type Lead = typeof leads.$inferSelect;
export type NewLead = typeof leads.$inferInsert;
export type AlertConfig = typeof alertConfigs.$inferSelect;
export type NewAlertConfig = typeof alertConfigs.$inferInsert;
export type JobRun = typeof jobRuns.$inferSelect;
export type NewJobRun = typeof jobRuns.$inferInsert;
export type ReplyTemplate = typeof replyTemplates.$inferSelect;
export type NewReplyTemplate = typeof replyTemplates.$inferInsert;
export type StoreProfile = typeof storeProfiles.$inferSelect;
export type NewStoreProfile = typeof storeProfiles.$inferInsert;
export type SuppressionRule = typeof suppressionRules.$inferSelect;
export type NewSuppressionRule = typeof suppressionRules.$inferInsert;
export type CompetitorMonitor = typeof competitorMonitors.$inferSelect;
export type NewCompetitorMonitor = typeof competitorMonitors.$inferInsert;
export type Campaign = typeof campaigns.$inferSelect;
export type NewCampaign = typeof campaigns.$inferInsert;
export type Prospect = typeof prospects.$inferSelect;
export type NewProspect = typeof prospects.$inferInsert;
export type OutboxMessage = typeof outboxMessages.$inferSelect;
export type NewOutboxMessage = typeof outboxMessages.$inferInsert;
export type OutreachReply = typeof outreachReplies.$inferSelect;
export type NewOutreachReply = typeof outreachReplies.$inferInsert;

export const agentConversations = sqliteTable("agent_conversations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull().default("New chat"),
  leadId: integer("lead_id"),
  createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  updatedAt: text("updated_at").notNull().$defaultFn(() => new Date().toISOString()),
});

export const agentMessages = sqliteTable("agent_messages", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => agentConversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(), // user | assistant
  content: text("content").notNull(),
  isError: integer("is_error", { mode: "boolean" }).notNull().default(false),
  createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
});

export const agentActions = sqliteTable("agent_actions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  conversationId: integer("conversation_id")
    .notNull()
    .references(() => agentConversations.id, { onDelete: "cascade" }),
  messageId: integer("message_id"),
  tool: text("tool").notNull(),
  argsJson: text("args_json").notNull().default("{}"),
  status: text("status").notNull(), // pending | approved | rejected | done | failed
  summary: text("summary").notNull().default(""),
  resultJson: text("result_json"),
  createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
  decidedAt: text("decided_at"),
});

export const agentMemories = sqliteTable("agent_memories", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  content: text("content").notNull(),
  createdAt: text("created_at").notNull().$defaultFn(() => new Date().toISOString()),
});
