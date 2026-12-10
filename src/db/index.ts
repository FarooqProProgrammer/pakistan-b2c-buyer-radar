import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

export type AppDatabase = BetterSQLite3Database<typeof schema>;

function createSqliteAdapter(dbPath: string) {
  const raw = new DatabaseSync(dbPath);
  return {
    exec: (sql: string) => raw.exec(sql),
    close: () => raw.close(),
    pragma: (sql: string) => raw.exec(`PRAGMA ${sql};`),
    transaction: <T>(fn: () => T) => {
      raw.exec("BEGIN");
      try {
        const res = fn();
        raw.exec("COMMIT");
        return res;
      } catch (err) {
        raw.exec("ROLLBACK");
        throw err;
      }
    },
    prepare: (sql: string) => {
      const stmt = raw.prepare(sql);
      let isRaw = false;
      const wrap = {
        raw: () => {
          isRaw = true;
          return wrap;
        },
        values: (...params: unknown[]) => {
          const rows = stmt.all(...(params as never[])) as Record<string, unknown>[];
          return rows.map((r) => Object.values(r));
        },
        all: (...params: unknown[]) => {
          const rows = stmt.all(...(params as never[])) as Record<string, unknown>[];
          return isRaw ? rows.map((r) => Object.values(r)) : rows;
        },
        get: (...params: unknown[]) => {
          const row = stmt.get(...(params as never[])) as Record<string, unknown> | undefined;
          return isRaw && row ? Object.values(row) : row;
        },
        run: (...params: unknown[]) => stmt.run(...(params as never[])),
      };
      return wrap;
    },
  };
}

type SqliteAdapter = ReturnType<typeof createSqliteAdapter>;

function initializeTables(sqlite: SqliteAdapter) {
  sqlite.exec("PRAGMA journal_mode = WAL;");
  sqlite.exec("PRAGMA foreign_keys = ON;");

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS watchlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      keywords_json TEXT NOT NULL,
      cities_json TEXT NOT NULL DEFAULT '[]',
      sources_json TEXT NOT NULL,
      min_intent_score INTEGER NOT NULL DEFAULT 65,
      is_active INTEGER NOT NULL DEFAULT 1,
      poll_interval_minutes INTEGER NOT NULL DEFAULT 30,
      scrape_depth TEXT NOT NULL DEFAULT 'standard',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS raw_signals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      external_id TEXT NOT NULL,
      url TEXT NOT NULL,
      author_handle TEXT NOT NULL DEFAULT 'unknown',
      title TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      published_at TEXT NOT NULL,
      fetched_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS raw_signals_source_ext_idx
      ON raw_signals (source, external_id);

    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watchlist_id INTEGER NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
      raw_signal_id INTEGER NOT NULL REFERENCES raw_signals(id) ON DELETE CASCADE,
      intent_score INTEGER NOT NULL,
      extracted_product TEXT,
      extracted_category TEXT,
      extracted_city TEXT,
      budget_pkr INTEGER,
      intent_reason TEXT NOT NULL DEFAULT '',
      suggested_reply TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      follow_up_at TEXT,
      cluster_key TEXT,
      duplicate_count INTEGER NOT NULL DEFAULT 1,
      handoff_count INTEGER NOT NULL DEFAULT 0,
      last_handoff_at TEXT,
      assigned_to TEXT,
      assigned_at TEXT,
      contact_phone TEXT,
      contact_email TEXT,
      contact_handle TEXT,
      status TEXT NOT NULL DEFAULT 'new',
      alerted_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS leads_watchlist_signal_idx
      ON leads (watchlist_id, raw_signal_id);

    CREATE TABLE IF NOT EXISTS alert_configs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel TEXT NOT NULL,
      target TEXT NOT NULL,
      min_score INTEGER NOT NULL DEFAULT 70,
      is_enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS job_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watchlist_id INTEGER REFERENCES watchlists(id) ON DELETE SET NULL,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      signals_found INTEGER NOT NULL DEFAULT 0,
      leads_created INTEGER NOT NULL DEFAULT 0,
      error_message TEXT,
      started_at TEXT NOT NULL,
      finished_at TEXT
    );

    CREATE TABLE IF NOT EXISTS signal_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      watchlist_id INTEGER NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
      raw_signal_id INTEGER NOT NULL REFERENCES raw_signals(id) ON DELETE CASCADE,
      is_qualified INTEGER NOT NULL DEFAULT 0,
      evaluated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS signal_eval_wl_sig_idx
      ON signal_evaluations (watchlist_id, raw_signal_id);

    CREATE TABLE IF NOT EXISTS reply_templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'English',
      body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS store_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      tone TEXT NOT NULL DEFAULT 'Bilingual',
      cod_terms TEXT NOT NULL DEFAULT 'Cash on Delivery across Pakistan',
      store_url TEXT NOT NULL DEFAULT '',
      objection_handler TEXT NOT NULL DEFAULT '100% original sealed with 7-day replacement',
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppression_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rule_type TEXT NOT NULL,
      pattern TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      lead_time_days INTEGER NOT NULL DEFAULT 3,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      keywords_json TEXT NOT NULL DEFAULT '[]',
      supplier_id INTEGER REFERENCES suppliers(id) ON DELETE SET NULL,
      cost_pkr INTEGER NOT NULL,
      sell_price_pkr INTEGER NOT NULL,
      shipping_cost_pkr INTEGER NOT NULL DEFAULT 250,
      return_rate_pct INTEGER NOT NULL DEFAULT 20,
      in_stock INTEGER NOT NULL DEFAULT 1,
      source_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id INTEGER REFERENCES leads(id) ON DELETE SET NULL,
      product_id INTEGER REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      qty INTEGER NOT NULL DEFAULT 1,
      customer_name TEXT NOT NULL DEFAULT '',
      customer_phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      sell_price_pkr INTEGER NOT NULL,
      cost_pkr INTEGER NOT NULL,
      shipping_cost_pkr INTEGER NOT NULL DEFAULT 0,
      courier TEXT NOT NULL DEFAULT '',
      tracking_no TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending_supplier',
      delivered_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS competitor_monitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      competitor_name TEXT NOT NULL,
      keywords_json TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      offer_summary TEXT NOT NULL,
      target_audience TEXT NOT NULL DEFAULT '',
      daily_limit INTEGER NOT NULL DEFAULT 20,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS prospects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      company_name TEXT NOT NULL,
      website_url TEXT NOT NULL DEFAULT '',
      website_summary TEXT NOT NULL DEFAULT '',
      decision_maker_name TEXT NOT NULL DEFAULT '',
      decision_maker_role TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      email_status TEXT NOT NULL DEFAULT 'unverified',
      picked_reason TEXT NOT NULL DEFAULT '',
      source TEXT NOT NULL DEFAULT 'manual',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outbox_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
      subject TEXT NOT NULL,
      body TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending_approval',
      sent_at TEXT,
      error_message TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS outreach_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      outbox_message_id INTEGER REFERENCES outbox_messages(id) ON DELETE SET NULL,
      prospect_id INTEGER NOT NULL REFERENCES prospects(id) ON DELETE CASCADE,
      from_email TEXT NOT NULL,
      body TEXT NOT NULL,
      classification TEXT NOT NULL DEFAULT 'other',
      suggested_followup TEXT NOT NULL DEFAULT '',
      received_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL DEFAULT 'New chat',
      lead_id INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      is_error INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS agent_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES agent_conversations(id) ON DELETE CASCADE,
      message_id INTEGER,
      tool TEXT NOT NULL,
      args_json TEXT NOT NULL DEFAULT '{}',
      status TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      result_json TEXT,
      created_at TEXT NOT NULL,
      decided_at TEXT
    );

    CREATE TABLE IF NOT EXISTS agent_memories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mcp_servers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      transport TEXT NOT NULL DEFAULT 'http',
      url TEXT NOT NULL DEFAULT '',
      command TEXT NOT NULL DEFAULT '',
      args_json TEXT NOT NULL DEFAULT '[]',
      headers_json TEXT NOT NULL DEFAULT '{}',
      env_json TEXT NOT NULL DEFAULT '{}',
      is_enabled INTEGER NOT NULL DEFAULT 1,
      last_status TEXT NOT NULL DEFAULT 'unknown',
      last_error TEXT,
      tools_count INTEGER NOT NULL DEFAULT 0,
      last_checked_at TEXT,
      created_at TEXT NOT NULL
    );
  `);

  const leadCols = sqlite.prepare("PRAGMA table_info(leads)").all() as Array<{
    name: string;
  }>;
  const colNames = new Set(leadCols.map((c) => c.name));
  if (!colNames.has("notes")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN notes TEXT NOT NULL DEFAULT ''");
  }
  if (!colNames.has("follow_up_at")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN follow_up_at TEXT");
  }
  if (!colNames.has("cluster_key")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN cluster_key TEXT");
  }
  if (!colNames.has("duplicate_count")) {
    sqlite.exec(
      "ALTER TABLE leads ADD COLUMN duplicate_count INTEGER NOT NULL DEFAULT 1"
    );
  }
  if (!colNames.has("handoff_count")) {
    sqlite.exec(
      "ALTER TABLE leads ADD COLUMN handoff_count INTEGER NOT NULL DEFAULT 0"
    );
  }
  if (!colNames.has("last_handoff_at")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN last_handoff_at TEXT");
  }
  if (!colNames.has("assigned_to")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN assigned_to TEXT");
  }
  if (!colNames.has("assigned_at")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN assigned_at TEXT");
  }
  if (!colNames.has("contact_phone")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN contact_phone TEXT");
  }
  if (!colNames.has("contact_email")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN contact_email TEXT");
  }
  if (!colNames.has("contact_handle")) {
    sqlite.exec("ALTER TABLE leads ADD COLUMN contact_handle TEXT");
  }
  const wlCols = new Set(
    (sqlite.prepare("PRAGMA table_info(watchlists)").all() as Array<{ name: string }>).map(
      (c) => c.name
    )
  );
  if (!wlCols.has("scrape_depth")) {
    sqlite.exec(
      "ALTER TABLE watchlists ADD COLUMN scrape_depth TEXT NOT NULL DEFAULT 'standard'"
    );
  }

  const addedCols: Array<[string, string]> = [
    ["contacted_at", "TEXT"],
    ["closed_at", "TEXT"],
    ["deal_value_pkr", "INTEGER"],
    ["lost_reason", "TEXT"],
    ["reply_template_id", "INTEGER"],
    ["reminded_at", "TEXT"],
  ];
  for (const [name, type] of addedCols) {
    if (!colNames.has(name)) {
      sqlite.exec(`ALTER TABLE leads ADD COLUMN ${name} ${type}`);
    }
  }
}

export function createDb(dbPath?: string): {
  db: AppDatabase;
  sqlite: SqliteAdapter;
} {
  const resolvedPath =
    dbPath ?? process.env.DATABASE_URL ?? path.join(process.cwd(), "data", "radar.db");

  if (resolvedPath !== ":memory:") {
    const dir = path.dirname(resolvedPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  const sqlite = createSqliteAdapter(resolvedPath);
  initializeTables(sqlite);
  const db = drizzle(sqlite as never, { schema });
  return { db, sqlite };
}

let singleton: { db: AppDatabase; sqlite: SqliteAdapter } | null = null;

export function getDb(): AppDatabase {
  if (!singleton) {
    singleton = createDb();
  }
  return singleton.db;
}

export function resetDbForTests(db: AppDatabase) {
  singleton = { db, sqlite: null as unknown as SqliteAdapter };
}
