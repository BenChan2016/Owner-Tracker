import type { DividendMode, FiscalDividendBreakdown } from "@/types/dividend";

export interface StockApiData {
  shortName: string | null;
  /** Quote / trading currency (price, market value). */
  currency: string | null;
  /** Currency of totalRevenue, freeCashflow, etc. from Yahoo financialData. */
  financialCurrency: string | null;
  currentPrice: number | null;
  returnOnEquity: number | null;
  returnOnAssets: number | null;
  grossMargins: number | null;
  profitMargins: number | null;
  freeCashflow: number | null;
  totalRevenue: number | null;
  sharesOutstanding: number | null;
  payoutRatio: number | null;
  dividendYield: number | null;
  /** Yahoo summaryDetail trailing rate (often wrong currency for some HK tickers). */
  trailingAnnualDividendRate: number | null;
  /** @deprecated Legacy rolling 12mo chart sum; use fiscalDividendCash. */
  ttmDividendCash: number | null;
  /** Fiscal-year policy total per share (listing currency). */
  fiscalDividendCash: number | null;
  /** Reference fiscal year end (e.g. 2025 for FY2025/12). */
  fiscalDividendFy: number | null;
  fiscalDividendMode: DividendMode | null;
  fiscalDividendBreakdown: FiscalDividendBreakdown | null;
}

export interface PortfolioItem {
  ticker: string;
  sharesBought: number;
  avgCostPerShare: number;
  apiData?: StockApiData;
}

export const PORTFOLIO_STORAGE_KEY = "portfolio-tracker-v1";
export const MAX_PORTFOLIO_SLOTS = 10;
