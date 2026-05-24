import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "tracker.db");

let sqlite: Database.Database | null = null;
let db: ReturnType<typeof drizzle<typeof schema>> | null = null;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function getDb() {
  if (!db) {
    ensureDataDir();
    sqlite = new Database(DB_PATH);
    sqlite.pragma("journal_mode = WAL");
    sqlite.pragma("foreign_keys = ON");
    db = drizzle(sqlite, { schema });
    migrate(sqlite);
  }
  return db;
}

export function getSqlite() {
  getDb();
  return sqlite!;
}

function migrate(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS portfolio (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL DEFAULT 'Default',
      max_slots INTEGER NOT NULL DEFAULT 10,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS refresh_sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trigger TEXT NOT NULL,
      started_at TEXT NOT NULL,
      completed_at TEXT,
      status TEXT NOT NULL DEFAULT 'ok'
    );

    CREATE TABLE IF NOT EXISTS positions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      portfolio_id INTEGER NOT NULL REFERENCES portfolio(id),
      ticker TEXT NOT NULL,
      shares_bought REAL NOT NULL,
      avg_cost_per_share REAL NOT NULL,
      latest_quote_id INTEGER,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS positions_portfolio_ticker_active_uidx
      ON positions(portfolio_id, ticker) WHERE is_active = 1;

    CREATE INDEX IF NOT EXISTS positions_portfolio_id_idx ON positions(portfolio_id);
    CREATE INDEX IF NOT EXISTS positions_ticker_idx ON positions(ticker);

    CREATE TABLE IF NOT EXISTS position_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      position_id INTEGER,
      event_type TEXT NOT NULL,
      ticker TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      occurred_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS instrument_quotes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES refresh_sessions(id),
      ticker TEXT NOT NULL,
      short_name TEXT,
      currency TEXT,
      current_price REAL,
      return_on_equity REAL,
      return_on_assets REAL,
      gross_margins REAL,
      profit_margins REAL,
      free_cashflow REAL,
      total_revenue REAL,
      shares_outstanding REAL,
      payout_ratio REAL,
      dividend_yield REAL,
      fetched_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS instrument_quotes_ticker_fetched_idx
      ON instrument_quotes(ticker, fetched_at);

    CREATE TABLE IF NOT EXISTS fx_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES refresh_sessions(id),
      from_currency TEXT NOT NULL,
      to_currency TEXT NOT NULL DEFAULT 'HKD',
      rate REAL NOT NULL,
      fetched_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS portfolio_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL UNIQUE REFERENCES refresh_sessions(id),
      is_mixed_currency INTEGER NOT NULL DEFAULT 0,
      display_currency TEXT,
      total_cost REAL,
      total_value REAL,
      owner_revenue REAL,
      owner_earnings REAL,
      weighted_roe REAL,
      weighted_roa REAL,
      weighted_gross_margin REAL,
      weighted_profit_margin REAL,
      weighted_yield_on_cost REAL,
      snapshot_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS position_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id INTEGER NOT NULL REFERENCES refresh_sessions(id),
      position_id INTEGER NOT NULL REFERENCES positions(id),
      quote_id INTEGER NOT NULL REFERENCES instrument_quotes(id),
      shares_bought REAL NOT NULL,
      avg_cost_per_share REAL NOT NULL,
      total_cost REAL NOT NULL,
      current_value REAL,
      weight REAL,
      ownership_fraction REAL,
      fractional_owner_revenue REAL,
      fractional_owner_earnings REAL,
      yield_on_cost REAL,
      current_value_hkd REAL
    );

    CREATE INDEX IF NOT EXISTS position_snapshots_position_session_idx
      ON position_snapshots(position_id, session_id);

    DROP TABLE IF EXISTS sanity_checks;
  `);

  const quoteCols = database
    .prepare("PRAGMA table_info(instrument_quotes)")
    .all() as { name: string }[];
  if (!quoteCols.some((c) => c.name === "financial_currency")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN financial_currency TEXT",
    );
  }
  if (!quoteCols.some((c) => c.name === "trailing_annual_dividend_rate")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN trailing_annual_dividend_rate REAL",
    );
  }
  if (!quoteCols.some((c) => c.name === "dividend_ttm_per_share")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN dividend_ttm_per_share REAL",
    );
  }
  if (!quoteCols.some((c) => c.name === "ttm_dividend_cash")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN ttm_dividend_cash REAL",
    );
    if (quoteCols.some((c) => c.name === "dividend_ttm_per_share")) {
      database.exec(`
        UPDATE instrument_quotes
        SET ttm_dividend_cash = dividend_ttm_per_share
        WHERE ttm_dividend_cash IS NULL AND dividend_ttm_per_share IS NOT NULL
      `);
    }
  }
  if (!quoteCols.some((c) => c.name === "fiscal_dividend_cash")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN fiscal_dividend_cash REAL",
    );
  }
  if (!quoteCols.some((c) => c.name === "fiscal_dividend_fy")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN fiscal_dividend_fy INTEGER",
    );
  }
  if (!quoteCols.some((c) => c.name === "fiscal_dividend_mode")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN fiscal_dividend_mode TEXT",
    );
  }
  if (!quoteCols.some((c) => c.name === "fiscal_dividend_breakdown_json")) {
    database.exec(
      "ALTER TABLE instrument_quotes ADD COLUMN fiscal_dividend_breakdown_json TEXT",
    );
  }

  const snapshotCols = database
    .prepare("PRAGMA table_info(portfolio_snapshots)")
    .all() as { name: string }[];
  if (!snapshotCols.some((c) => c.name === "dividend_ttm_hkd")) {
    database.exec(
      "ALTER TABLE portfolio_snapshots ADD COLUMN dividend_ttm_hkd REAL",
    );
  }
}

export { DB_PATH };
