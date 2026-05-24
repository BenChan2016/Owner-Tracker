import type { PortfolioItem, StockApiData } from "../../src/types/portfolio";

export const rates = { HKD: 1, USD: 7.8343, CNY: 1.1526 };

function stock(
  partial: Partial<StockApiData> & Pick<StockApiData, "currency">,
): StockApiData {
  return {
    shortName: "Test",
    financialCurrency: partial.financialCurrency ?? partial.currency,
    currentPrice: partial.currentPrice ?? 100,
    returnOnEquity: null,
    returnOnAssets: null,
    grossMargins: null,
    profitMargins: null,
    freeCashflow: null,
    totalRevenue: null,
    sharesOutstanding: null,
    payoutRatio: null,
    dividendYield: null,
    trailingAnnualDividendRate: null,
    ttmDividendCash: null,
    fiscalDividendCash: partial.fiscalDividendCash ?? null,
    fiscalDividendFy: partial.fiscalDividendFy ?? null,
    fiscalDividendMode: partial.fiscalDividendMode ?? null,
    fiscalDividendBreakdown: partial.fiscalDividendBreakdown ?? null,
    ...partial,
  };
}

/** Synthetic mixed-currency fixture: US listing (USD) + HK listing (HKD). */
export const usListing: PortfolioItem = {
  ticker: "EXUS",
  sharesBought: 100,
  avgCostPerShare: 50,
  apiData: stock({
    shortName: "Example US",
    currency: "USD",
    financialCurrency: "CNY",
    currentPrice: 120,
    freeCashflow: 1_000_000_000,
    totalRevenue: 5_000_000_000,
    sharesOutstanding: 100_000_000,
    fiscalDividendCash: 0,
  }),
};

export const hkListing: PortfolioItem = {
  ticker: "8888.HK",
  sharesBought: 10_000,
  avgCostPerShare: 10,
  apiData: stock({
    shortName: "Example HK",
    currency: "HKD",
    financialCurrency: "CNY",
    currentPrice: 12,
    fiscalDividendCash: 0.5,
    fiscalDividendFy: 2025,
  }),
};

export const mixedPortfolio: PortfolioItem[] = [usListing, hkListing];
