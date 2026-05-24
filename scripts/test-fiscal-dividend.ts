/**
 * Fiscal-year dividend policy: at most one final per FY.
 */
import { applyFiscalDividendPolicy } from "../src/lib/fiscal-dividend-policy";
import { parseEtnetDividendHtml } from "../src/lib/hk-dividends";
import {
  getAggregateDividendFiscalHkd,
  getCurrentDividendYield,
  getDividendCashPerShare,
  getFiscalDividendReceived,
  getWeightedFiscalDividendYield,
  getWeightedYieldOnCost,
  getYieldOnCost,
} from "../src/utils/calculations";
import type { DividendAnnouncement } from "../src/types/dividend";
import type { PortfolioItem, StockApiData } from "../src/types/portfolio";

const rates = { HKD: 1, CNY: 1.1526, USD: 7.8343 };

function ann(
  partial: Pick<
    DividendAnnouncement,
    "fiscalYearEnd" | "kind" | "exDate" | "amount" | "amountCurrency"
  > &
    Partial<DividendAnnouncement>,
): DividendAnnouncement {
  return {
    payableDate: null,
    announcedAt: null,
    ...partial,
    ticker: "8888.HK",
    source: partial.source ?? "etnet",
  };
}

// Synthetic HK listing May 2026: FY2025 only — exclude prior FY final 0.262418
const sampleRows: DividendAnnouncement[] = [
  ann({
    fiscalYearEnd: 2024,
    kind: "final",
    exDate: "2025-07-07",
    amount: 0.262418,
    amountCurrency: "HKD",
  }),
  ann({
    fiscalYearEnd: 2025,
    kind: "interim",
    exDate: "2025-11-28",
    amount: 0.083308,
    amountCurrency: "HKD",
  }),
  ann({
    fiscalYearEnd: 2025,
    kind: "final",
    exDate: "2026-07-06",
    amount: 0.1055,
    amountCurrency: "HKD",
  }),
  ann({
    fiscalYearEnd: 2025,
    kind: "special",
    exDate: "2026-07-06",
    amount: 0.0482,
    amountCurrency: "HKD",
  }),
];

const breakdown = applyFiscalDividendPolicy(sampleRows, {
  asOf: new Date("2026-05-23"),
  mode: "declared",
});

if (!breakdown) {
  console.error("FAIL: expected breakdown");
  process.exit(1);
}

if (breakdown.referenceFyEndYear !== 2025) {
  console.error("FAIL: reference FY", breakdown.referenceFyEndYear);
  process.exit(1);
}

if (breakdown.final?.amount === 0.262418) {
  console.error("FAIL: must not include FY2024 final");
  process.exit(1);
}

const finalCount = [breakdown.final].filter(Boolean).length;
if (finalCount > 1) {
  console.error("FAIL: more than one final included");
  process.exit(1);
}

const expected = 0.083308 + 0.1055 + 0.0482;
if (Math.abs(breakdown.totalPerShare - expected) > 0.0001) {
  console.error("FAIL: total", breakdown.totalPerShare, "expected", expected);
  process.exit(1);
}

// Portfolio item uses fiscal fields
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

const SHARES = 10_000;

const hk: PortfolioItem = {
  ticker: "8888.HK",
  sharesBought: SHARES,
  avgCostPerShare: 2,
  apiData: stock({
    currency: "HKD",
    fiscalDividendCash: breakdown.totalPerShare,
    fiscalDividendFy: 2025,
    fiscalDividendMode: "declared",
    fiscalDividendBreakdown: breakdown,
  }),
};

const received = getFiscalDividendReceived(hk);
if (received !== SHARES * breakdown.totalPerShare) {
  console.error("FAIL: FY received", received);
  process.exit(1);
}

const yoc = getYieldOnCost(hk);
if (yoc !== breakdown.totalPerShare / 2) {
  console.error("FAIL: YoC", yoc);
  process.exit(1);
}

const hkWithPrice = {
  ...hk,
  apiData: stock({
    currency: "HKD",
    currentPrice: 2.1,
    fiscalDividendCash: breakdown.totalPerShare,
    fiscalDividendFy: 2025,
    fiscalDividendMode: "declared",
  }),
};
const divYield = getCurrentDividendYield(hkWithPrice);
if (divYield !== breakdown.totalPerShare / 2.1) {
  console.error("FAIL: FY dividend yield", divYield);
  process.exit(1);
}

const usdPayer = {
  ticker: "X",
  sharesBought: 10,
  avgCostPerShare: 1,
  apiData: stock({
    currency: "USD",
    currentPrice: 50,
    fiscalDividendCash: 2,
    fiscalDividendFy: 2026,
  }),
};
const aggHkd = getAggregateDividendFiscalHkd([hk, usdPayer], rates);
const expectedAgg =
  breakdown.totalPerShare * SHARES +
  10 * 2 * rates.USD;
if (Math.abs((aggHkd ?? 0) - expectedAgg) > 0.5) {
  console.error("FAIL: aggregate FY dividend HKD", { aggHkd, expectedAgg });
  process.exit(1);
}

const weightedYoc = getWeightedYieldOnCost([hkWithPrice, usdPayer]);
const weightedDiv = getWeightedFiscalDividendYield([hkWithPrice, usdPayer]);
if (!isValidWeighted(weightedYoc) || !isValidWeighted(weightedDiv)) {
  console.error("FAIL: weighted yields", { weightedYoc, weightedDiv });
  process.exit(1);
}

function isValidWeighted(v: number | null): boolean {
  return v != null && Number.isFinite(v) && v > 0;
}

// etnet HTML parser (fixture snippet)
const etnetSnippet = `
<tr>
<td>28/03/2025</td><td>2024/12</td><td>Fin Div RMB 0.24 or HKD 0.262418</td>
<td>07/07/2025</td><td>09/07/2025</td><td>14/07/2025</td><td>18/07/2025</td>
</tr>
<tr>
<td>22/08/2025</td><td>2025/12</td><td>Int Div RMB 0.076 or HKD 0.083308</td>
<td>28/11/2025</td><td>02/12/2025</td><td>05/12/2025</td><td>15/12/2025</td>
</tr>
<tr>
<td>30/03/2026</td><td>2025/12</td><td>Fin Div RMB 0.0916</td>
<td>06/07/2026</td><td>08/07/2026</td><td>13/07/2026</td><td>17/07/2026</td>
</tr>
`;

const parsed = parseEtnetDividendHtml(etnetSnippet, "8888.HK", rates);
if (parsed.length < 3) {
  console.error("FAIL: etnet parse count", parsed.length);
  process.exit(1);
}

const fromEtnet = applyFiscalDividendPolicy(parsed, {
  asOf: new Date("2026-05-23"),
  mode: "declared",
});
if (!fromEtnet || fromEtnet.final?.fiscalYearEnd !== 2025) {
  console.error("FAIL: etnet policy", fromEtnet);
  process.exit(1);
}

if (fromEtnet.final && fromEtnet.final.amount > 0.2) {
  console.error("FAIL: should not pick FY2024 final", fromEtnet.final.amount);
  process.exit(1);
}

console.log("OK: fiscal dividend policy", {
  fy: breakdown.referenceFyEndYear,
  totalPerShare: breakdown.totalPerShare,
  received,
  yoc,
  divYield,
  aggHkd,
  weightedYoc,
  weightedDiv,
  etnetTotal: fromEtnet.totalPerShare,
  cashPerShare: getDividendCashPerShare(hk),
});
