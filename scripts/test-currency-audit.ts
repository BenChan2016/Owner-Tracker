/**
 * Mixed-currency regression audit — see docs/CURRENCY_CONVERSION.md
 */
import {
  convertToHkd,
  getCurrentValue,
  getFiscalCurrency,
  getFractionalOwnerRevenue,
  getPositionCurrency,
  getPositionMetrics,
  getTotalPortfolioCostHkd,
  getTotalPortfolioValue,
  getTotalPortfolioValueHkd,
  getWeightedYieldOnCost,
  getYieldOnCost,
} from "../src/utils/calculations";
import {
  hkListing,
  mixedPortfolio,
  usListing,
  rates,
} from "./fixtures/mixed-portfolio";

function fail(msg: string, detail?: unknown): never {
  console.error("FAIL:", msg, detail ?? "");
  process.exit(1);
}

function approx(a: number, b: number, tol = 1e-6): boolean {
  return Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
}

// --- Test 1: US listing weight uses HKD (not raw USD + HKD sum) ---
const usValue = getCurrentValue(usListing);
if (usValue == null) fail("US listing current value missing");

const expectedWeight =
  (convertToHkd(usValue, getPositionCurrency(usListing), rates) ?? NaN) /
  (getTotalPortfolioValueHkd(mixedPortfolio, rates) ?? NaN);

const { weight: actualWeight } = getPositionMetrics(usListing, mixedPortfolio, rates);
if (actualWeight == null || !Number.isFinite(expectedWeight)) {
  fail("US listing weight or expected HKD weight is null", {
    actualWeight,
    expectedWeight,
  });
}
if (!approx(actualWeight, expectedWeight, 1e-4)) {
  fail("US listing weight must match HKD value / HKD total", {
    actualWeight,
    expectedWeight,
  });
}

const rawTotal = getTotalPortfolioValue(mixedPortfolio);
if (rawTotal == null) fail("raw total missing");
const buggyWeight = usValue / rawTotal;
if (actualWeight <= 0.05) {
  fail("US listing HKD weight should be well above 5%", {
    actualWeight,
    buggyWeight,
  });
}
if (approx(actualWeight, buggyWeight, 0.001)) {
  fail("weight must not equal raw mixed-currency ratio", {
    actualWeight,
    buggyWeight,
  });
}

// --- Test 2: Total cost requires USD rate ---
const incompleteRates = { HKD: 1, CNY: 1.15 };
if (getTotalPortfolioCostHkd(mixedPortfolio, incompleteRates) != null) {
  fail("total cost should be null without USD in rates");
}
const totalCostHkd = getTotalPortfolioCostHkd(mixedPortfolio, rates);
if (totalCostHkd == null || !Number.isFinite(totalCostHkd) || totalCostHkd <= 0) {
  fail("total cost HKD should be finite with full rates", { totalCostHkd });
}

// --- Test 3: Fiscal vs quote (US listing owner revenue) ---
const frac = getFractionalOwnerRevenue(usListing);
const wrongHkd = convertToHkd(frac, getPositionCurrency(usListing), rates);
const rightHkd = convertToHkd(frac, getFiscalCurrency(usListing), rates);
if (wrongHkd == null || rightHkd == null) {
  fail("US listing fiscal conversion null");
}
if (Math.abs(wrongHkd - rightHkd) < 1000) {
  fail("USD vs CNY fiscal conversion should differ materially", {
    wrongHkd,
    rightHkd,
  });
}

// --- Test 4: Weighted YoC uses HKD weights ---
const weightedHkd = getWeightedYieldOnCost(mixedPortfolio, rates);
if (weightedHkd == null) fail("weighted YoC null with full rates");

let wrongWeightedSum = 0;
let wrongWeightTotal = 0;
for (const item of mixedPortfolio) {
  const metric = getYieldOnCost(item);
  const value = getCurrentValue(item);
  if (metric == null || value == null) continue;
  const w = value / rawTotal;
  wrongWeightedSum += metric * w;
  wrongWeightTotal += w;
}
const weightedRaw =
  wrongWeightTotal > 0 ? wrongWeightedSum / wrongWeightTotal : null;
if (weightedRaw == null) fail("raw weighted YoC could not be computed");
if (approx(weightedHkd, weightedRaw, 1e-4)) {
  fail("weighted YoC must differ when using HKD vs raw mixed weights", {
    weightedHkd,
    weightedRaw,
  });
}

console.log("OK: currency audit", {
  usWeightPct: `${(actualWeight * 100).toFixed(2)}%`,
  buggyWeightPct: `${(buggyWeight * 100).toFixed(2)}%`,
  totalCostHkd: Math.round(totalCostHkd),
  weightedYieldOnCost: weightedHkd.toFixed(4),
});
