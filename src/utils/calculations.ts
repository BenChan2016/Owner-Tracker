/** Cross-ticker FX / weights: see docs/CURRENCY_CONVERSION.md */
import type { RatesToHkd } from "@/types/fx";
import type { PortfolioItem, StockApiData } from "@/types/portfolio";

export function isValidNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function normalizeDividendYield(yieldValue: number | null | undefined): number | null {
  if (!isValidNumber(yieldValue) || yieldValue <= 0) return null;
  return yieldValue > 1 ? yieldValue / 100 : yieldValue;
}

export function getTotalCost(item: PortfolioItem): number {
  return item.sharesBought * item.avgCostPerShare;
}

export function getCurrentValue(item: PortfolioItem): number | null {
  const price = item.apiData?.currentPrice;
  if (!isValidNumber(price)) return null;
  return item.sharesBought * price;
}

export function getSharesOutstanding(item: PortfolioItem): number | null {
  const n = item.apiData?.sharesOutstanding;
  return isValidNumber(n) && n > 0 ? n : null;
}

export function getOwnershipFraction(item: PortfolioItem): number | null {
  const outstanding = getSharesOutstanding(item);
  if (!outstanding) return null;
  return item.sharesBought / outstanding;
}

export function getFractionalOwnerRevenue(item: PortfolioItem): number | null {
  const sharesOutstanding = getSharesOutstanding(item);
  const totalRevenue = item.apiData?.totalRevenue;
  if (!sharesOutstanding) return null;
  if (!isValidNumber(totalRevenue)) return null;
  return (item.sharesBought / sharesOutstanding) * totalRevenue;
}

export function getFractionalOwnerEarnings(item: PortfolioItem): number | null {
  const sharesOutstanding = getSharesOutstanding(item);
  const freeCashflow = item.apiData?.freeCashflow;
  if (!sharesOutstanding) return null;
  if (!isValidNumber(freeCashflow)) return null;
  return (item.sharesBought / sharesOutstanding) * freeCashflow;
}

export function getDisplayPayoutRatio(item: PortfolioItem): number | null {
  const payout = item.apiData?.payoutRatio;
  if (!isValidNumber(payout) || payout <= 0) return null;
  const cash = getDividendCashPerShare(item);
  if (!isValidNumber(cash) || cash <= 0) return null;
  return payout;
}

/** Fiscal-year policy per share, falling back to legacy TTM from DB. */
export function getDividendCashPerShare(item: PortfolioItem): number | null {
  const fiscal = item.apiData?.fiscalDividendCash;
  if (isValidNumber(fiscal)) return fiscal;
  const ttm = item.apiData?.ttmDividendCash;
  if (!isValidNumber(ttm)) return null;
  return ttm;
}

/** Per-share FY dividend (fiscal policy, with legacy TTM fallback). */
export function getFiscalDividendCash(item: PortfolioItem): number | null {
  return getDividendCashPerShare(item);
}

export function getFiscalDividendFy(item: PortfolioItem): number | null {
  const fy = item.apiData?.fiscalDividendFy;
  if (!isValidNumber(fy)) return null;
  return fy;
}

/** @deprecated Use getDividendCashPerShare. */
export function getTtmDividendCash(item: PortfolioItem): number | null {
  return getDividendCashPerShare(item);
}

/** Total FY dividend cash for position: fiscalDividendCash × shares. */
export function getFiscalDividendReceived(item: PortfolioItem): number | null {
  const perShare = getDividendCashPerShare(item);
  if (!isValidNumber(perShare)) return null;
  return item.sharesBought * perShare;
}

/** @deprecated Use getFiscalDividendReceived. */
export function getTtmDividendReceived(item: PortfolioItem): number | null {
  return getFiscalDividendReceived(item);
}

export function hasDeclaredFutureDividends(item: PortfolioItem): boolean {
  const breakdown = item.apiData?.fiscalDividendBreakdown;
  if (!breakdown || breakdown.mode !== "declared") return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const check = (row: { exDate: string } | null) => {
    if (!row) return false;
    const ex = new Date(row.exDate);
    ex.setHours(0, 0, 0, 0);
    return ex.getTime() > today.getTime();
  };
  return (
    check(breakdown.final) ||
    check(breakdown.interim) ||
    breakdown.specials.some((s) => {
      const ex = new Date(s.exDate);
      ex.setHours(0, 0, 0, 0);
      return ex.getTime() > today.getTime();
    })
  );
}

/** FY dividend yield: fiscalDividendCash / currentPrice (not Yahoo summaryDetail). */
export function getCurrentDividendYield(item: PortfolioItem): number | null {
  const cash = getDividendCashPerShare(item);
  const price = item.apiData?.currentPrice;
  if (!isValidNumber(cash) || !isValidNumber(price) || price <= 0) return null;
  return cash / price;
}

/** Alias emphasizing fiscal-year basis. */
export const getFiscalDividendYield = getCurrentDividendYield;

/** FY yield on cost: fiscalDividendCash / avgCostPerShare. */
export function getYieldOnCost(item: PortfolioItem): number | null {
  const cash = getDividendCashPerShare(item);
  if (!isValidNumber(cash) || item.avgCostPerShare <= 0) return null;
  return cash / item.avgCostPerShare;
}

/** Alias emphasizing fiscal-year basis. */
export const getFiscalYieldOnCost = getYieldOnCost;

export interface PositionMetrics {
  totalCost: number;
  currentValue: number | null;
  fractionalOwnerRevenue: number | null;
  fractionalOwnerEarnings: number | null;
  yieldOnCost: number | null;
  weight: number | null;
}

/** Value basis for weight: HKD-converted when portfolio needs HKD summary. */
export function getCurrentValueForWeight(
  item: PortfolioItem,
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  const raw = getCurrentValue(item);
  if (!needsHkdSummary(portfolio)) return raw;
  return convertToHkd(raw, getPositionCurrency(item), rates);
}

export function getTotalPortfolioValueForWeight(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  if (needsHkdSummary(portfolio)) {
    return getTotalPortfolioValueHkd(portfolio, rates);
  }
  return getTotalPortfolioValue(portfolio);
}

export function getPositionMetrics(
  item: PortfolioItem,
  portfolio: PortfolioItem[],
  rates: RatesToHkd = { HKD: 1 },
): PositionMetrics {
  const currentValue = getCurrentValue(item);
  const valueForWeight = getCurrentValueForWeight(item, portfolio, rates);
  const totalForWeight = getTotalPortfolioValueForWeight(portfolio, rates);
  const weight =
    isValidNumber(valueForWeight) &&
    isValidNumber(totalForWeight) &&
    totalForWeight > 0
      ? valueForWeight / totalForWeight
      : null;

  return {
    totalCost: getTotalCost(item),
    currentValue,
    fractionalOwnerRevenue: getFractionalOwnerRevenue(item),
    fractionalOwnerEarnings: getFractionalOwnerEarnings(item),
    yieldOnCost: getYieldOnCost(item),
    weight,
  };
}

export function getTotalPortfolioValue(portfolio: PortfolioItem[]): number | null {
  const values = portfolio
    .map(getCurrentValue)
    .filter((v): v is number => isValidNumber(v));
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0);
}

export function getTotalPortfolioCost(portfolio: PortfolioItem[]): number {
  return portfolio.reduce((sum, item) => sum + getTotalCost(item), 0);
}

export function getAggregateOwnerRevenue(portfolio: PortfolioItem[]): number | null {
  const values = portfolio
    .map(getFractionalOwnerRevenue)
    .filter((v): v is number => isValidNumber(v));
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0);
}

export function getAggregateOwnerEarnings(portfolio: PortfolioItem[]): number | null {
  const values = portfolio
    .map(getFractionalOwnerEarnings)
    .filter((v): v is number => isValidNumber(v));
  if (values.length === 0) return null;
  return values.reduce((sum, v) => sum + v, 0);
}

type MetricKey =
  | "returnOnEquity"
  | "returnOnAssets"
  | "grossMargins"
  | "profitMargins";

function getMetricFromItem(item: PortfolioItem, key: MetricKey): number | null {
  const value = item.apiData?.[key];
  return isValidNumber(value) ? value : null;
}

export function getWeightedMetric(
  portfolio: PortfolioItem[],
  key: MetricKey,
  rates: RatesToHkd = { HKD: 1 },
): number | null {
  return getWeightedMetricByFn(portfolio, (item) => getMetricFromItem(item, key), rates);
}

export function getWeightedYieldOnCost(
  portfolio: PortfolioItem[],
  rates: RatesToHkd = { HKD: 1 },
): number | null {
  return getWeightedMetricByFn(portfolio, getYieldOnCost, rates);
}

/** Value-weighted FY dividend yield across holdings. */
export function getWeightedFiscalDividendYield(
  portfolio: PortfolioItem[],
  rates: RatesToHkd = { HKD: 1 },
): number | null {
  return getWeightedMetricByFn(portfolio, getCurrentDividendYield, rates);
}

function getWeightedMetricByFn(
  portfolio: PortfolioItem[],
  metricFn: (item: PortfolioItem) => number | null,
  rates: RatesToHkd = { HKD: 1 },
): number | null {
  const totalValue = getTotalPortfolioValueForWeight(portfolio, rates);
  if (!isValidNumber(totalValue) || totalValue <= 0) return null;

  let weightedSum = 0;
  let weightTotal = 0;

  for (const item of portfolio) {
    const metric = metricFn(item);
    const valueForWeight = getCurrentValueForWeight(item, portfolio, rates);
    if (!isValidNumber(metric) || !isValidNumber(valueForWeight)) continue;

    const weight = valueForWeight / totalValue;
    weightedSum += metric * weight;
    weightTotal += weight;
  }

  if (weightTotal === 0) return null;
  return weightedSum / weightTotal;
}

export function getPortfolioCurrencies(portfolio: PortfolioItem[]): string[] {
  const currencies = portfolio
    .map((item) => item.apiData?.currency)
    .filter((c): c is string => Boolean(c));
  return [...new Set(currencies)];
}

export function hasMixedCurrencies(portfolio: PortfolioItem[]): boolean {
  return getPortfolioCurrencies(portfolio).length > 1;
}

export function getPrimaryCurrency(portfolio: PortfolioItem[]): string | null {
  const currencies = getPortfolioCurrencies(portfolio);
  if (currencies.length === 0) return null;
  return currencies[0];
}

export function getNonHkdCurrencies(portfolio: PortfolioItem[]): string[] {
  const codes = new Set<string>();
  for (const item of portfolio) {
    for (const c of [getPositionCurrency(item), getFiscalCurrency(item)]) {
      if (c && c.toUpperCase() !== "HKD") codes.add(c.toUpperCase());
    }
  }
  return [...codes];
}

/** True when any quote or fiscal currency is non-HKD (summary should show HKD totals). */
export function needsHkdSummary(portfolio: PortfolioItem[]): boolean {
  return getNonHkdCurrencies(portfolio).length > 0;
}

export function getActiveFxCurrencies(portfolio: PortfolioItem[]): string[] {
  return getNonHkdCurrencies(portfolio).sort();
}

const FX_DISPLAY_NAMES: Record<string, string> = {
  CNY: "RMB",
  CNH: "RMB",
};

export function getCurrencyDisplayName(code: string): string {
  const upper = code.toUpperCase();
  return FX_DISPLAY_NAMES[upper] ?? upper;
}

export function formatFxRateLine(
  code: string,
  rate: number | null | undefined,
): string | null {
  if (!isValidNumber(rate)) return null;
  const name = getCurrencyDisplayName(code);
  return `1 ${name} = ${rate.toFixed(3)} HKD`;
}

export function formatFxRateLines(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): string[] {
  return getActiveFxCurrencies(portfolio)
    .map((code) => formatFxRateLine(code, rates[code]))
    .filter((line): line is string => line != null);
}

export function getPositionCurrency(item: PortfolioItem): string | null {
  return item.apiData?.currency ?? null;
}

/** Currency of Yahoo fiscal fields (revenue, FCF) used for owner metrics. */
export function getFiscalCurrency(item: PortfolioItem): string | null {
  return (
    item.apiData?.financialCurrency ?? item.apiData?.currency ?? null
  );
}

/**
 * Currency for fiscal-year dividend (per share × shares).
 * Uses quote/listing currency only — never fiscal (e.g. CNY financials on .HK names).
 */
export function getDividendCurrency(item: PortfolioItem): string | null {
  const ticker = item.ticker.toUpperCase();
  if (ticker.endsWith(".HK")) return "HKD";
  return getPositionCurrency(item);
}

export function convertToHkd(
  amount: number | null | undefined,
  currency: string | null | undefined,
  rates: RatesToHkd,
): number | null {
  if (!isValidNumber(amount)) return null;
  if (!currency) return null;
  const code = currency.toUpperCase();
  if (code === "HKD") return amount;
  const rate = rates[code];
  if (!isValidNumber(rate)) return null;
  return amount * rate;
}

export function getTotalPortfolioCostHkd(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  if (portfolio.length === 0) return 0;
  let sum = 0;
  let anyConverted = false;
  for (const item of portfolio) {
    const cost = getTotalCost(item);
    const currency = getPositionCurrency(item);
    const converted = convertToHkd(cost, currency, rates);
    if (converted == null) return null;
    sum += converted;
    anyConverted = true;
  }
  return anyConverted ? sum : null;
}

export function getTotalPortfolioValueHkd(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  let sum = 0;
  let count = 0;
  for (const item of portfolio) {
    const converted = convertToHkd(
      getCurrentValue(item),
      getPositionCurrency(item),
      rates,
    );
    if (!isValidNumber(converted)) continue;
    sum += converted;
    count += 1;
  }
  if (count === 0) return null;
  return sum;
}

export function getAggregateOwnerRevenueHkd(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  let sum = 0;
  let count = 0;
  for (const item of portfolio) {
    const converted = convertToHkd(
      getFractionalOwnerRevenue(item),
      getFiscalCurrency(item),
      rates,
    );
    if (!isValidNumber(converted)) continue;
    sum += converted;
    count += 1;
  }
  if (count === 0) return null;
  return sum;
}

/** @deprecated Use getAggregateDividendFiscalHkd. */
export const getAggregateDividendTtmHkd = getAggregateDividendFiscalHkd;

export function getAggregateOwnerEarningsHkd(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  let sum = 0;
  let count = 0;
  for (const item of portfolio) {
    const converted = convertToHkd(
      getFractionalOwnerEarnings(item),
      getFiscalCurrency(item),
      rates,
    );
    if (!isValidNumber(converted)) continue;
    sum += converted;
    count += 1;
  }
  if (count === 0) return null;
  return sum;
}

/** Portfolio total FY dividend (HKD): sum of fiscalDividendCash × shares per holding. */
export function getAggregateDividendFiscalHkd(
  portfolio: PortfolioItem[],
  rates: RatesToHkd,
): number | null {
  if (portfolio.length === 0) return 0;

  let sum = 0;
  let count = 0;
  for (const item of portfolio) {
    const collected = getFiscalDividendReceived(item);
    if (!isValidNumber(collected)) continue;
    const converted = convertToHkd(
      collected,
      getDividendCurrency(item),
      rates,
    );
    if (!isValidNumber(converted)) continue;
    sum += converted;
    count += 1;
  }
  if (count === 0) return null;
  return sum;
}

export function formatCurrencyHkd(
  value: number | null | undefined,
): string {
  return formatCurrency(value, "HKD");
}

export function formatCompactHkd(
  value: number | null | undefined,
): string {
  if (!isValidNumber(value)) return "N/A";
  return `HK$${formatCompact(value)}`;
}

export function formatCompact(value: number | null | undefined): string {
  if (!isValidNumber(value)) return "N/A";

  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";

  if (abs >= 1_000_000_000) {
    return `${sign}${(abs / 1_000_000_000).toFixed(1)}B`;
  }
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toFixed(1)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toFixed(1)}K`;
  }
  return `${sign}${abs.toFixed(2)}`;
}

export function formatCurrency(
  value: number | null | undefined,
  currency: string | null | undefined,
): string {
  if (!isValidNumber(value)) return "N/A";
  if (!currency) return value.toFixed(2);

  try {
    return new Intl.NumberFormat("en", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export function formatPercent(
  value: number | null | undefined,
  options?: { asDecimal?: boolean },
): string {
  if (!isValidNumber(value)) return "N/A";
  const pct = options?.asDecimal !== false ? value * 100 : value;
  return `${pct.toFixed(2)}%`;
}

export function formatOwnershipPercent(
  fraction: number | null | undefined,
): string {
  if (!isValidNumber(fraction)) return "N/A";
  const pct = fraction * 100;
  if (pct >= 1) return `${pct.toFixed(2)}%`;
  if (pct >= 0.0001) return `${pct.toFixed(4)}%`;
  if (pct >= 0.000001) return `${pct.toFixed(6)}%`;
  return "< 0.0001%";
}

export function formatNA(
  value: number | null | undefined,
  formatter: (v: number) => string,
): string {
  if (!isValidNumber(value)) return "N/A";
  return formatter(value);
}

export function formatRatio(value: number | null | undefined): string {
  if (!isValidNumber(value)) return "N/A";
  const normalized = value > 1 ? value / 100 : value;
  return formatPercent(normalized, { asDecimal: false });
}
