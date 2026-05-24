/**
 * Regression: US-like holding (USD quote, CNY fiscal) must not use USD rate on fiscal amounts.
 */
import {
  convertToHkd,
  getAggregateOwnerRevenueHkd,
  getFiscalCurrency,
  getFractionalOwnerRevenue,
  getPositionCurrency,
} from "../src/utils/calculations";
import type { PortfolioItem } from "../src/types/portfolio";

const rates = { HKD: 1, USD: 7.8343, CNY: 1.1526 };

const usListing: PortfolioItem = {
  ticker: "EXUS",
  sharesBought: 100,
  avgCostPerShare: 50,
  apiData: {
    shortName: "Example US",
    currency: "USD",
    financialCurrency: "CNY",
    currentPrice: 120,
    returnOnEquity: null,
    returnOnAssets: null,
    grossMargins: null,
    profitMargins: null,
    freeCashflow: 1_000_000_000,
    totalRevenue: 5_000_000_000,
    sharesOutstanding: 100_000_000,
    payoutRatio: null,
    dividendYield: null,
    trailingAnnualDividendRate: null,
    ttmDividendCash: null,
    fiscalDividendCash: null,
    fiscalDividendFy: null,
    fiscalDividendMode: null,
    fiscalDividendBreakdown: null,
  },
};

const frac = getFractionalOwnerRevenue(usListing);
const wrong = convertToHkd(frac, getPositionCurrency(usListing), rates);
const right = convertToHkd(frac, getFiscalCurrency(usListing), rates);
const aggregate = getAggregateOwnerRevenueHkd([usListing], rates);

if (wrong == null || right == null || aggregate == null) {
  console.error("FAIL: null conversion");
  process.exit(1);
}

if (Math.abs(wrong - right) < 1000) {
  console.error("FAIL: USD and CNY conversion should differ materially", {
    wrong,
    right,
  });
  process.exit(1);
}

if (Math.abs(aggregate - right) > 0.01) {
  console.error("FAIL: aggregate should match fiscal conversion", {
    aggregate,
    right,
  });
  process.exit(1);
}

console.log("OK: US listing fiscal uses CNY rate", {
  frac,
  rightHkd: right,
  wrongHkd: wrong,
});
