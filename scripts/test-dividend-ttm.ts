/**
 * TTM dividend: chart cash sum per share × shares; YoC and yield from ttmDividendCash.
 */
import { fetchTtmDividendCash } from "../src/lib/yahoo-dividends";
import {
  convertToHkd,
  getAggregateDividendTtmHkd,
  getCurrentDividendYield,
  getDividendCurrency,
  getTtmDividendCash,
  getTtmDividendReceived,
  getYieldOnCost,
} from "../src/utils/calculations";
import type { PortfolioItem, StockApiData } from "../src/types/portfolio";

const rates = { HKD: 1, USD: 7.8343, CNY: 1.1526 };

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
    dividendYield: partial.dividendYield ?? null,
    trailingAnnualDividendRate: partial.trailingAnnualDividendRate ?? null,
    ttmDividendCash: partial.ttmDividendCash ?? null,
    fiscalDividendCash: partial.fiscalDividendCash ?? partial.ttmDividendCash ?? null,
    fiscalDividendFy: partial.fiscalDividendFy ?? null,
    fiscalDividendMode: partial.fiscalDividendMode ?? null,
    fiscalDividendBreakdown: partial.fiscalDividendBreakdown ?? null,
    ...partial,
  };
}

const hk: PortfolioItem = {
  ticker: "7777.HK",
  sharesBought: 1000,
  avgCostPerShare: 10,
  apiData: stock({
    currency: "HKD",
    currentPrice: 25,
    ttmDividendCash: 1.621,
  }),
};

const collected = getTtmDividendReceived(hk);
if (collected !== 1621) {
  console.error("FAIL: HK dividend TTM received", { collected, expected: 1621 });
  process.exit(1);
}

const yoc = getYieldOnCost(hk);
if (yoc !== 1.621 / 10) {
  console.error("FAIL: YoC should be ttm/avgCost", { yoc, expected: 0.1621 });
  process.exit(1);
}

const curYield = getCurrentDividendYield(hk);
if (curYield !== 1.621 / 25) {
  console.error("FAIL: current yield should be ttm/price", { curYield });
  process.exit(1);
}

const hsbc: PortfolioItem = {
  ticker: "0005.HK",
  sharesBought: 1000,
  avgCostPerShare: 70,
  apiData: stock({
    currency: "HKD",
    ttmDividendCash: 5.8618,
  }),
};

const hsbcCollected = getTtmDividendReceived(hsbc);
if (Math.abs(hsbcCollected! - 5861.8) > 0.5) {
  console.error("FAIL: HSBC should use chart TTM cash", { hsbcCollected });
  process.exit(1);
}

const hkCnyFiscal: PortfolioItem = {
  ticker: "7777.HK",
  sharesBought: 1000,
  avgCostPerShare: 1,
  apiData: stock({
    currency: "CNY",
    financialCurrency: "CNY",
    ttmDividendCash: 1.702,
  }),
};

const hkWithDividendCur = convertToHkd(
  getTtmDividendReceived(hkCnyFiscal)!,
  getDividendCurrency(hkCnyFiscal),
  rates,
)!;
if (hkWithDividendCur !== 1702) {
  console.error("FAIL: .HK dividend must use HKD not CNY", { hkWithDividendCur });
  process.exit(1);
}

const usdPayer: PortfolioItem = {
  ticker: "X",
  sharesBought: 10,
  avgCostPerShare: 1,
  apiData: stock({ currency: "USD", ttmDividendCash: 2 }),
};

const usdConverted = getAggregateDividendTtmHkd([usdPayer], rates);
const expectedUsd = 10 * 2 * rates.USD;
if (Math.abs((usdConverted ?? 0) - expectedUsd) > 0.01) {
  console.error("FAIL: USD conversion", { usdConverted, expectedUsd });
  process.exit(1);
}

(async () => {
  for (const ticker of ["8888.HK", "0823.HK"]) {
    const ttm = await fetchTtmDividendCash(ticker);
    if (ttm == null || !Number.isFinite(ttm)) {
      console.error(`FAIL: fetchTtmDividendCash(${ticker})`, { ttm });
      process.exit(1);
    }
    console.log(`fetch ${ticker}:`, ttm);
  }
})();

console.log("OK: TTM dividend calculations", {
  collected,
  yoc,
  curYield,
  hsbcCollected,
  usdConverted,
});
