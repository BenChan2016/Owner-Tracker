import YahooFinance from "yahoo-finance2";
import { fetchFiscalDividend } from "@/lib/fiscal-dividend-fetch";
import type { RatesToHkd } from "@/types/fx";
import type { StockApiData } from "@/types/portfolio";

const yahooFinance = new YahooFinance();

function toNumber(value: unknown): number | null {
  if (value == null || typeof value === "boolean") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

interface QuoteSummaryResult {
  price?: {
    shortName?: string;
    longName?: string;
    currency?: string;
    regularMarketPrice?: number;
  };
  financialData?: {
    currentPrice?: number;
    returnOnEquity?: number;
    returnOnAssets?: number;
    grossMargins?: number;
    profitMargins?: number;
    freeCashflow?: number;
    totalRevenue?: number;
    financialCurrency?: string | null;
  };
  defaultKeyStatistics?: {
    sharesOutstanding?: number;
  };
  summaryDetail?: {
    payoutRatio?: number;
    dividendYield?: number;
    trailingAnnualDividendRate?: number;
  };
}

export function mapQuoteSummaryToStockApiData(
  result: QuoteSummaryResult,
): StockApiData {
  const { price, financialData, defaultKeyStatistics, summaryDetail } = result;

  return {
    shortName: price?.shortName ?? price?.longName ?? null,
    currency: price?.currency ?? null,
    financialCurrency:
      financialData?.financialCurrency ?? price?.currency ?? null,
    currentPrice:
      toNumber(financialData?.currentPrice) ??
      toNumber(price?.regularMarketPrice) ??
      null,
    returnOnEquity: toNumber(financialData?.returnOnEquity),
    returnOnAssets: toNumber(financialData?.returnOnAssets),
    grossMargins: toNumber(financialData?.grossMargins),
    profitMargins: toNumber(financialData?.profitMargins),
    freeCashflow: toNumber(financialData?.freeCashflow),
    totalRevenue: toNumber(financialData?.totalRevenue),
    sharesOutstanding: toNumber(defaultKeyStatistics?.sharesOutstanding),
    payoutRatio: toNumber(summaryDetail?.payoutRatio),
    dividendYield: toNumber(summaryDetail?.dividendYield),
    trailingAnnualDividendRate: toNumber(
      summaryDetail?.trailingAnnualDividendRate,
    ),
    ttmDividendCash: null,
    fiscalDividendCash: null,
    fiscalDividendFy: null,
    fiscalDividendMode: null,
    fiscalDividendBreakdown: null,
  };
}

export interface FetchStockOptions {
  rates?: RatesToHkd;
}

export async function fetchStockDataFromYahoo(
  ticker: string,
  options?: FetchStockOptions,
): Promise<StockApiData> {
  const result = await yahooFinance.quoteSummary(ticker, {
    modules: [
      "price",
      "financialData",
      "defaultKeyStatistics",
      "summaryDetail",
    ],
  });

  const apiData = mapQuoteSummaryToStockApiData(result as QuoteSummaryResult);
  const rates: RatesToHkd = options?.rates ?? { HKD: 1, CNY: 1.15, USD: 7.8 };
  const fiscal = await fetchFiscalDividend(ticker, rates);
  Object.assign(apiData, fiscal);
  apiData.ttmDividendCash = null;
  return apiData;
}
