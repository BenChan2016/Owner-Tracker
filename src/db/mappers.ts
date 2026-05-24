import type { instrumentQuotes } from "@/db/schema";
import type { FiscalDividendBreakdown } from "@/types/dividend";
import type { StockApiData } from "@/types/portfolio";
import type { PortfolioItem } from "@/types/portfolio";

function parseBreakdownJson(json: string | null): FiscalDividendBreakdown | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as FiscalDividendBreakdown;
  } catch {
    return null;
  }
}

type QuoteRow = typeof instrumentQuotes.$inferSelect;

export function quoteRowToApiData(row: QuoteRow | null | undefined): StockApiData | undefined {
  if (!row) return undefined;

  return {
    shortName: row.shortName,
    currency: row.currency,
    financialCurrency: row.financialCurrency ?? row.currency,
    currentPrice: row.currentPrice,
    returnOnEquity: row.returnOnEquity,
    returnOnAssets: row.returnOnAssets,
    grossMargins: row.grossMargins,
    profitMargins: row.profitMargins,
    freeCashflow: row.freeCashflow,
    totalRevenue: row.totalRevenue,
    sharesOutstanding: row.sharesOutstanding,
    payoutRatio: row.payoutRatio,
    dividendYield: row.dividendYield,
    trailingAnnualDividendRate: row.trailingAnnualDividendRate,
    ttmDividendCash: row.ttmDividendCash,
    fiscalDividendCash: row.fiscalDividendCash,
    fiscalDividendFy: row.fiscalDividendFy,
    fiscalDividendMode: row.fiscalDividendMode as StockApiData["fiscalDividendMode"],
    fiscalDividendBreakdown: parseBreakdownJson(row.fiscalDividendBreakdownJson),
  };
}

export function apiDataToQuoteInsert(
  apiData: StockApiData,
  sessionId: number,
  ticker: string,
  fetchedAt: string,
) {
  return {
    sessionId,
    ticker: ticker.toUpperCase(),
    shortName: apiData.shortName,
    currency: apiData.currency,
    financialCurrency: apiData.financialCurrency,
    currentPrice: apiData.currentPrice,
    returnOnEquity: apiData.returnOnEquity,
    returnOnAssets: apiData.returnOnAssets,
    grossMargins: apiData.grossMargins,
    profitMargins: apiData.profitMargins,
    freeCashflow: apiData.freeCashflow,
    totalRevenue: apiData.totalRevenue,
    sharesOutstanding: apiData.sharesOutstanding,
    payoutRatio: apiData.payoutRatio,
    dividendYield: apiData.dividendYield,
    trailingAnnualDividendRate: apiData.trailingAnnualDividendRate,
    ttmDividendCash: apiData.ttmDividendCash,
    fiscalDividendCash: apiData.fiscalDividendCash,
    fiscalDividendFy: apiData.fiscalDividendFy,
    fiscalDividendMode: apiData.fiscalDividendMode,
    fiscalDividendBreakdownJson: apiData.fiscalDividendBreakdown
      ? JSON.stringify(apiData.fiscalDividendBreakdown)
      : null,
    fetchedAt,
  };
}

export function buildPortfolioItem(
  ticker: string,
  sharesBought: number,
  avgCostPerShare: number,
  apiData?: StockApiData,
): PortfolioItem {
  return {
    ticker: ticker.toUpperCase(),
    sharesBought,
    avgCostPerShare,
    apiData,
  };
}
