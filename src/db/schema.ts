import { relations, sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

export const portfolio = sqliteTable("portfolio", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull().default("Default"),
  maxSlots: integer("max_slots").notNull().default(10),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const positions = sqliteTable(
  "positions",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    portfolioId: integer("portfolio_id")
      .notNull()
      .references(() => portfolio.id),
    ticker: text("ticker").notNull(),
    sharesBought: real("shares_bought").notNull(),
    avgCostPerShare: real("avg_cost_per_share").notNull(),
    latestQuoteId: integer("latest_quote_id"),
    isActive: integer("is_active").notNull().default(1),
    createdAt: text("created_at").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (table) => [
    index("positions_portfolio_id_idx").on(table.portfolioId),
    index("positions_ticker_idx").on(table.ticker),
    uniqueIndex("positions_portfolio_ticker_active_uidx")
      .on(table.portfolioId, table.ticker)
      .where(sql`${table.isActive} = 1`),
  ],
);

export const positionEvents = sqliteTable("position_events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  positionId: integer("position_id"),
  eventType: text("event_type").notNull(),
  ticker: text("ticker").notNull(),
  payloadJson: text("payload_json").notNull(),
  occurredAt: text("occurred_at").notNull(),
});

export const refreshSessions = sqliteTable("refresh_sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  trigger: text("trigger").notNull(),
  startedAt: text("started_at").notNull(),
  completedAt: text("completed_at"),
  status: text("status").notNull().default("ok"),
});

export const instrumentQuotes = sqliteTable(
  "instrument_quotes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => refreshSessions.id),
    ticker: text("ticker").notNull(),
    shortName: text("short_name"),
    currency: text("currency"),
    financialCurrency: text("financial_currency"),
    currentPrice: real("current_price"),
    returnOnEquity: real("return_on_equity"),
    returnOnAssets: real("return_on_assets"),
    grossMargins: real("gross_margins"),
    profitMargins: real("profit_margins"),
    freeCashflow: real("free_cashflow"),
    totalRevenue: real("total_revenue"),
    sharesOutstanding: real("shares_outstanding"),
    payoutRatio: real("payout_ratio"),
    dividendYield: real("dividend_yield"),
    trailingAnnualDividendRate: real("trailing_annual_dividend_rate"),
    ttmDividendCash: real("ttm_dividend_cash"),
    fiscalDividendCash: real("fiscal_dividend_cash"),
    fiscalDividendFy: integer("fiscal_dividend_fy"),
    fiscalDividendMode: text("fiscal_dividend_mode"),
    fiscalDividendBreakdownJson: text("fiscal_dividend_breakdown_json"),
    fetchedAt: text("fetched_at").notNull(),
  },
  (table) => [
    index("instrument_quotes_ticker_fetched_idx").on(
      table.ticker,
      table.fetchedAt,
    ),
  ],
);

export const fxRates = sqliteTable("fx_rates", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  sessionId: integer("session_id")
    .notNull()
    .references(() => refreshSessions.id),
  fromCurrency: text("from_currency").notNull(),
  toCurrency: text("to_currency").notNull().default("HKD"),
  rate: real("rate").notNull(),
  fetchedAt: text("fetched_at").notNull(),
});

export const portfolioSnapshots = sqliteTable(
  "portfolio_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => refreshSessions.id)
      .unique(),
    isMixedCurrency: integer("is_mixed_currency").notNull().default(0),
    displayCurrency: text("display_currency"),
    totalCost: real("total_cost"),
    totalValue: real("total_value"),
    ownerRevenue: real("owner_revenue"),
    ownerEarnings: real("owner_earnings"),
    dividendTtmHkd: real("dividend_ttm_hkd"),
    weightedRoe: real("weighted_roe"),
    weightedRoa: real("weighted_roa"),
    weightedGrossMargin: real("weighted_gross_margin"),
    weightedProfitMargin: real("weighted_profit_margin"),
    weightedYieldOnCost: real("weighted_yield_on_cost"),
    snapshotAt: text("snapshot_at").notNull(),
  },
);

export const positionSnapshots = sqliteTable(
  "position_snapshots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    sessionId: integer("session_id")
      .notNull()
      .references(() => refreshSessions.id),
    positionId: integer("position_id")
      .notNull()
      .references(() => positions.id),
    quoteId: integer("quote_id")
      .notNull()
      .references(() => instrumentQuotes.id),
    sharesBought: real("shares_bought").notNull(),
    avgCostPerShare: real("avg_cost_per_share").notNull(),
    totalCost: real("total_cost").notNull(),
    currentValue: real("current_value"),
    weight: real("weight"),
    ownershipFraction: real("ownership_fraction"),
    fractionalOwnerRevenue: real("fractional_owner_revenue"),
    fractionalOwnerEarnings: real("fractional_owner_earnings"),
    yieldOnCost: real("yield_on_cost"),
    currentValueHkd: real("current_value_hkd"),
  },
  (table) => [
    index("position_snapshots_position_session_idx").on(
      table.positionId,
      table.sessionId,
    ),
  ],
);

export const positionsRelations = relations(positions, ({ one }) => ({
  portfolio: one(portfolio, {
    fields: [positions.portfolioId],
    references: [portfolio.id],
  }),
  latestQuote: one(instrumentQuotes, {
    fields: [positions.latestQuoteId],
    references: [instrumentQuotes.id],
  }),
}));
