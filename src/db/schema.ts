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
