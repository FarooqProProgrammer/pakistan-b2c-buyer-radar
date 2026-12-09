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
  `);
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
