import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import {
  apiDataToQuoteInsert,
  buildPortfolioItem,
  quoteRowToApiData,
} from "@/db/mappers";
import {
  fxRates,
  instrumentQuotes,
  portfolio,
  portfolioSnapshots,
  positionEvents,
  positionSnapshots,
  positions,
  refreshSessions,
} from "@/db/schema";
import { fetchFxRatesFromYahoo } from "@/lib/yahoo-fx";
import { fetchStockDataFromYahoo } from "@/lib/yahoo-stock";
import type { RatesToHkd } from "@/types/fx";
import type { PortfolioItem, StockApiData } from "@/types/portfolio";
import {
  convertToHkd,
  getAggregateDividendFiscalHkd,
  getAggregateOwnerEarnings,
  getAggregateOwnerEarningsHkd,
  getAggregateOwnerRevenue,
  getAggregateOwnerRevenueHkd,
  getCurrentValue,
  getFractionalOwnerEarnings,
  getFractionalOwnerRevenue,
  getNonHkdCurrencies,
  getOwnershipFraction,
  getPositionMetrics,
  getTotalPortfolioCost,
  getTotalPortfolioCostHkd,
  getTotalPortfolioValue,
  getTotalPortfolioValueHkd,
  getWeightedMetric,
  getWeightedYieldOnCost,
  needsHkdSummary,
  getPrimaryCurrency,
  getYieldOnCost,
} from "@/utils/calculations";

const DEFAULT_PORTFOLIO_ID = 1;

function nowIso() {
  return new Date().toISOString();
}

export function ensureDefaultPortfolio() {
  const db = getDb();
  const existing = db
    .select()
    .from(portfolio)
    .where(eq(portfolio.id, DEFAULT_PORTFOLIO_ID))
    .get();

  const ts = nowIso();
  if (!existing) {
    db.insert(portfolio)
      .values({
        id: DEFAULT_PORTFOLIO_ID,
        name: "Default",
        maxSlots: 10,
        createdAt: ts,
        updatedAt: ts,
      })
      .run();
  }
}

function getPortfolioConfig() {
  ensureDefaultPortfolio();
  const row = getDb()
    .select()
    .from(portfolio)
    .where(eq(portfolio.id, DEFAULT_PORTFOLIO_ID))
    .get();
  return row!;
}

function getQuoteById(quoteId: number | null | undefined) {
  if (!quoteId) return null;
  return getDb()
    .select()
    .from(instrumentQuotes)
    .where(eq(instrumentQuotes.id, quoteId))
    .get();
}

/** FX codes from cached quotes + tickers (stub items have no apiData). */
function collectFxCurrencyCodes(
  activeRows: { ticker: string; latestQuoteId: number | null }[],
): string[] {
  const codes = new Set<string>(["CNY"]);
  for (const row of activeRows) {
    const quote = getQuoteById(row.latestQuoteId);
    const apiData = quoteRowToApiData(quote);
    for (const c of [apiData?.currency, apiData?.financialCurrency]) {
      if (c && c.toUpperCase() !== "HKD") codes.add(c.toUpperCase());
    }
    const ticker = row.ticker.toUpperCase();
    if (!apiData?.currency && !ticker.endsWith(".HK")) {
      codes.add("USD");
    }
  }
  return [...codes];
}

function mergeMissingFxRates(
  fx: RatesToHkd,
  portfolioItems: PortfolioItem[],
): Promise<{ rates: RatesToHkd; partial: boolean }> {
  const required = [
    ...new Set([...getNonHkdCurrencies(portfolioItems), "CNY"]),
  ];
  const missing = required.filter(
    (code) => code !== "HKD" && fx[code] == null,
  );
  if (missing.length === 0) {
    return Promise.resolve({ rates: fx, partial: false });
  }
  return fetchFxRatesFromYahoo([...new Set([...required, ...missing])]).then(
    (result) => ({
      rates: { ...fx, ...result.rates },
      partial: result.partial,
    }),
  );
}

export function getPortfolioMeta() {
  const config = getPortfolioConfig();
  return {
    maxSlots: config.maxSlots,
    name: config.name,
  };
}

export function getActivePositionCount(): number {
  ensureDefaultPortfolio();
  const rows = getDb()
    .select()
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.isActive, 1),
      ),
    )
    .all();
  return rows.length;
}

export function getActivePortfolioItems(): PortfolioItem[] {
  ensureDefaultPortfolio();
  const rows = getDb()
    .select()
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.isActive, 1),
      ),
    )
    .all();

  return rows.map((row) => {
    const quote = getQuoteById(row.latestQuoteId);
    return buildPortfolioItem(
      row.ticker,
      row.sharesBought,
      row.avgCostPerShare,
      quoteRowToApiData(quote),
    );
  });
}

function insertQuote(
  sessionId: number,
  ticker: string,
  apiData: StockApiData,
  fetchedAt: string,
) {
  const db = getDb();
  const inserted = db
    .insert(instrumentQuotes)
    .values(apiDataToQuoteInsert(apiData, sessionId, ticker, fetchedAt))
    .returning({ id: instrumentQuotes.id })
    .get();
  return inserted.id;
}

function insertFxRates(
  sessionId: number,
  rates: RatesToHkd,
  fetchedAt: string,
) {
  const db = getDb();
  for (const [currency, rate] of Object.entries(rates)) {
    if (currency === "HKD") continue;
    db.insert(fxRates)
      .values({
        sessionId,
        fromCurrency: currency,
        toCurrency: "HKD",
        rate,
        fetchedAt,
      })
      .run();
  }
}

function getLatestFxRatesFromDb(): {
  rates: RatesToHkd;
  partial: boolean;
} | null {
  const latestFx = getDb()
    .select({ sessionId: fxRates.sessionId })
    .from(fxRates)
    .orderBy(desc(fxRates.id))
    .limit(1)
    .get();

  if (!latestFx) return null;

  const session = getDb()
    .select()
    .from(refreshSessions)
    .where(eq(refreshSessions.id, latestFx.sessionId))
    .get();

  const rows = getDb()
    .select()
    .from(fxRates)
    .where(eq(fxRates.sessionId, latestFx.sessionId))
    .all();

  const rates: RatesToHkd = { HKD: 1 };
  for (const row of rows) {
    rates[row.fromCurrency] = row.rate;
  }
  return {
    rates,
    partial: session?.status === "partial",
  };
}

function saveSnapshots(
  sessionId: number,
  items: PortfolioItem[],
  quoteIdsByTicker: Map<string, number>,
  fx: RatesToHkd,
  fxPartial: boolean,
) {
  const db = getDb();
  const snapshotAt = nowIso();
  const convertToHkdTotals = needsHkdSummary(items);
  const displayCurrency = convertToHkdTotals ? "HKD" : getPrimaryCurrency(items);

  const totalValue = getTotalPortfolioValue(items);
  const ratesForCalc = convertToHkdTotals ? fx : { HKD: 1 };

  const totalCostStored = convertToHkdTotals
    ? getTotalPortfolioCostHkd(items, ratesForCalc)
    : getTotalPortfolioCost(items);
  const totalValueStored = convertToHkdTotals
    ? getTotalPortfolioValueHkd(items, ratesForCalc)
    : totalValue;
  const ownerRevenueStored = convertToHkdTotals
    ? getAggregateOwnerRevenueHkd(items, ratesForCalc)
    : getAggregateOwnerRevenue(items);
  const ownerEarningsStored = convertToHkdTotals
    ? getAggregateOwnerEarningsHkd(items, ratesForCalc)
    : getAggregateOwnerEarnings(items);
  const dividendTtmStored = getAggregateDividendFiscalHkd(items, ratesForCalc);

  db.insert(portfolioSnapshots)
    .values({
      sessionId,
      // 1 when summary totals were converted to HKD (any non-HKD quote or fiscal currency).
      isMixedCurrency: convertToHkdTotals ? 1 : 0,
      displayCurrency,
      totalCost: totalCostStored,
      totalValue: totalValueStored,
      ownerRevenue: ownerRevenueStored,
      ownerEarnings: ownerEarningsStored,
      dividendTtmHkd: dividendTtmStored,
      weightedRoe: getWeightedMetric(items, "returnOnEquity", ratesForCalc),
      weightedRoa: getWeightedMetric(items, "returnOnAssets", ratesForCalc),
      weightedGrossMargin: getWeightedMetric(items, "grossMargins", ratesForCalc),
      weightedProfitMargin: getWeightedMetric(items, "profitMargins", ratesForCalc),
      weightedYieldOnCost: getWeightedYieldOnCost(items, ratesForCalc),
      snapshotAt,
    })
    .run();

  for (const item of items) {
    const quoteId = quoteIdsByTicker.get(item.ticker);
    if (!quoteId) continue;

    const metrics = getPositionMetrics(item, items, ratesForCalc);
    const currentValueHkd = convertToHkdTotals
      ? convertToHkd(
          getCurrentValue(item),
          item.apiData?.currency ?? null,
          ratesForCalc,
        )
      : null;

    db.insert(positionSnapshots)
      .values({
        sessionId,
        positionId: getPositionIdByTicker(item.ticker)!,
        quoteId,
        sharesBought: item.sharesBought,
        avgCostPerShare: item.avgCostPerShare,
        totalCost: metrics.totalCost,
        currentValue: metrics.currentValue,
        weight: metrics.weight,
        ownershipFraction: getOwnershipFraction(item),
        fractionalOwnerRevenue: getFractionalOwnerRevenue(item),
        fractionalOwnerEarnings: getFractionalOwnerEarnings(item),
        yieldOnCost: getYieldOnCost(item),
        currentValueHkd,
      })
      .run();
  }

  db.update(refreshSessions)
    .set({
      completedAt: snapshotAt,
      status: fxPartial ? "partial" : "ok",
    })
    .where(eq(refreshSessions.id, sessionId))
    .run();
}

function getPositionIdByTicker(ticker: string): number | null {
  const row = getDb()
    .select({ id: positions.id })
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.ticker, ticker.toUpperCase()),
        eq(positions.isActive, 1),
      ),
    )
    .get();
  return row?.id ?? null;
}

export type RefreshTrigger = "manual" | "startup" | "add_position";

export async function refreshPortfolio(trigger: RefreshTrigger): Promise<{
  portfolio: PortfolioItem[];
  fxRatesToHkd: RatesToHkd | null;
  fxPartial: boolean;
}> {
  ensureDefaultPortfolio();
  const db = getDb();
  const startedAt = nowIso();

  const session = db
    .insert(refreshSessions)
    .values({
      trigger,
      startedAt,
      status: "ok",
    })
    .returning({ id: refreshSessions.id })
    .get();

  const activeRows = db
    .select()
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.isActive, 1),
      ),
    )
    .all();

  const portfolioItems: PortfolioItem[] = [];
  const quoteIdsByTicker = new Map<string, number>();
  let hadQuoteFailure = false;

  let fx: RatesToHkd = { HKD: 1 };
  let fxPartial = false;

  const prefetchCurrencies = collectFxCurrencyCodes(activeRows);
  const needsFx =
    prefetchCurrencies.length > 0 ||
    activeRows.some((row) => row.ticker.toUpperCase().endsWith(".HK"));

  if (needsFx && prefetchCurrencies.length > 0) {
    try {
      const fxResult = await fetchFxRatesFromYahoo(prefetchCurrencies);
      fx = fxResult.rates;
      fxPartial = fxResult.partial;
    } catch {
      fxPartial = true;
    }
  }

  for (const row of activeRows) {
    const ticker = row.ticker;
    let apiData: StockApiData | undefined;
    let quoteId: number | null = null;

    try {
      apiData = await fetchStockDataFromYahoo(ticker, { rates: fx });
      quoteId = insertQuote(session.id, ticker, apiData, nowIso());
      db.update(positions)
        .set({ latestQuoteId: quoteId, updatedAt: nowIso() })
        .where(eq(positions.id, row.id))
        .run();
    } catch {
      hadQuoteFailure = true;
      const fallback = getQuoteById(row.latestQuoteId);
      apiData = quoteRowToApiData(fallback);
      if (row.latestQuoteId) {
        quoteId = row.latestQuoteId;
      }
    }

    if (quoteId) {
      quoteIdsByTicker.set(ticker, quoteId);
    }

    portfolioItems.push(
      buildPortfolioItem(row.ticker, row.sharesBought, row.avgCostPerShare, apiData),
    );
  }

  fxPartial = fxPartial || hadQuoteFailure;

  if (needsHkdSummary(portfolioItems) || needsFx) {
    try {
      const merged = await mergeMissingFxRates(fx, portfolioItems);
      fx = merged.rates;
      fxPartial = fxPartial || merged.partial;
    } catch {
      fxPartial = true;
      const cached = getLatestFxRatesFromDb();
      if (cached) {
        fx = cached.rates;
        fxPartial = fxPartial || cached.partial;
      }
    }
  }

  if (needsFx || needsHkdSummary(portfolioItems)) {
    insertFxRates(session.id, fx, nowIso());
  }

  if (portfolioItems.length > 0) {
    saveSnapshots(session.id, portfolioItems, quoteIdsByTicker, fx, fxPartial);
  } else {
    db.update(refreshSessions)
      .set({ completedAt: nowIso(), status: fxPartial ? "partial" : "ok" })
      .where(eq(refreshSessions.id, session.id))
      .run();
  }

  return {
    portfolio: portfolioItems,
    fxRatesToHkd: needsHkdSummary(portfolioItems) ? fx : null,
    fxPartial,
  };
}

export async function addPosition(
  ticker: string,
  sharesBought: number,
  avgCostPerShare: number,
): Promise<PortfolioItem[]> {
  const config = getPortfolioConfig();
  const normalizedTicker = ticker.trim().toUpperCase();

  if (getActivePositionCount() >= config.maxSlots) {
    throw new Error("Portfolio limit reached");
  }

  const existing = getDb()
    .select()
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.ticker, normalizedTicker),
        eq(positions.isActive, 1),
      ),
    )
    .get();

  if (existing) {
    throw new Error("Ticker already in portfolio");
  }

  const db = getDb();
  const ts = nowIso();

  const inserted = db
    .insert(positions)
    .values({
      portfolioId: DEFAULT_PORTFOLIO_ID,
      ticker: normalizedTicker,
      sharesBought,
      avgCostPerShare,
      isActive: 1,
      createdAt: ts,
      updatedAt: ts,
    })
    .returning({ id: positions.id })
    .get();

  db.insert(positionEvents)
    .values({
      positionId: inserted.id,
      eventType: "ADD",
      ticker: normalizedTicker,
      payloadJson: JSON.stringify({ sharesBought, avgCostPerShare }),
      occurredAt: ts,
    })
    .run();

  await refreshPortfolio("add_position");
  return getActivePortfolioItems();
}

export function deletePosition(ticker: string): PortfolioItem[] {
  const normalizedTicker = ticker.trim().toUpperCase();
  const db = getDb();
  const ts = nowIso();

  const row = db
    .select()
    .from(positions)
    .where(
      and(
        eq(positions.portfolioId, DEFAULT_PORTFOLIO_ID),
        eq(positions.ticker, normalizedTicker),
        eq(positions.isActive, 1),
      ),
    )
    .get();

  if (!row) {
    return getActivePortfolioItems();
  }

  db.update(positions)
    .set({ isActive: 0, updatedAt: ts })
    .where(eq(positions.id, row.id))
    .run();

  db.insert(positionEvents)
    .values({
      positionId: row.id,
      eventType: "DELETE",
      ticker: normalizedTicker,
      payloadJson: JSON.stringify({
        sharesBought: row.sharesBought,
        avgCostPerShare: row.avgCostPerShare,
      }),
      occurredAt: ts,
    })
    .run();

  return getActivePortfolioItems();
}

export function importFromLocalStorageItems(items: PortfolioItem[]): {
  imported: number;
  portfolio: PortfolioItem[];
} {
  ensureDefaultPortfolio();
  if (getActivePositionCount() > 0) {
    throw new Error("Portfolio already has data; import skipped");
  }

  const db = getDb();
  const ts = nowIso();

  const session = db
    .insert(refreshSessions)
    .values({
      trigger: "startup",
      startedAt: ts,
      completedAt: ts,
      status: "ok",
    })
    .returning({ id: refreshSessions.id })
    .get();

  const quoteIdsByTicker = new Map<string, number>();
  const portfolioItems: PortfolioItem[] = [];

  for (const item of items.slice(0, 10)) {
    const ticker = item.ticker.toUpperCase();
    const inserted = db
      .insert(positions)
      .values({
        portfolioId: DEFAULT_PORTFOLIO_ID,
        ticker,
        sharesBought: item.sharesBought,
        avgCostPerShare: item.avgCostPerShare,
        isActive: 1,
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: positions.id })
      .get();

    db.insert(positionEvents)
      .values({
        positionId: inserted.id,
        eventType: "ADD",
        ticker,
        payloadJson: JSON.stringify({
          sharesBought: item.sharesBought,
          avgCostPerShare: item.avgCostPerShare,
          source: "localStorage-import",
        }),
        occurredAt: ts,
      })
      .run();

    let quoteId: number | null = null;
    if (item.apiData) {
      quoteId = insertQuote(session.id, ticker, item.apiData, ts);
      db.update(positions)
        .set({ latestQuoteId: quoteId })
        .where(eq(positions.id, inserted.id))
        .run();
      quoteIdsByTicker.set(ticker, quoteId);
    }

    portfolioItems.push(
      buildPortfolioItem(
        ticker,
        item.sharesBought,
        item.avgCostPerShare,
        item.apiData,
      ),
    );
  }

  if (portfolioItems.length > 0) {
    const fx = { HKD: 1 };
    saveSnapshots(session.id, portfolioItems, quoteIdsByTicker, fx, false);
  }

  return { imported: portfolioItems.length, portfolio: portfolioItems };
}

export async function getLatestFxForClient(): Promise<{
  fxRatesToHkd: RatesToHkd | null;
  fxPartial: boolean;
}> {
  const items = getActivePortfolioItems();
  const needsFx = needsHkdSummary(items);
  if (!needsFx) {
    return { fxRatesToHkd: null, fxPartial: false };
  }

  const latest = getLatestFxRatesFromDb();
  let rates: RatesToHkd = latest?.rates ?? { HKD: 1 };
  let fxPartial = latest?.partial ?? false;

  const required = [...new Set([...getNonHkdCurrencies(items), "CNY"])];
  const missing = required.filter((code) => rates[code] == null);
  if (missing.length > 0) {
    try {
      const fxResult = await fetchFxRatesFromYahoo(required);
      rates = { ...rates, ...fxResult.rates };
      fxPartial = fxPartial || fxResult.partial;
    } catch {
      fxPartial = true;
    }
  }

  return {
    fxRatesToHkd: rates,
    fxPartial,
  };
}
