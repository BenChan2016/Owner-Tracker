"use client";

import type { RatesToHkd } from "@/types/fx";
import type { PortfolioItem } from "@/types/portfolio";
import {
  formatCurrencyHkd,
  formatFxRateLines,
  formatPercent,
  getAggregateDividendFiscalHkd,
  getAggregateOwnerEarningsHkd,
  getAggregateOwnerRevenueHkd,
  getTotalPortfolioCostHkd,
  getTotalPortfolioValueHkd,
  getWeightedMetric,
  getWeightedFiscalDividendYield,
  getWeightedYieldOnCost,
  needsHkdSummary,
} from "@/utils/calculations";

interface PortfolioSummaryProps {
  portfolio: PortfolioItem[];
  fxRatesToHkd: RatesToHkd | null;
  fxLoading: boolean;
  fxPartial: boolean;
}

function SummaryCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="flex h-full min-h-[8.5rem] flex-col rounded-xl border border-zinc-200 bg-white p-4 shadow-sm">
      <p className="text-xs font-medium uppercase tracking-wide text-zinc-500">
        {label}
      </p>
      <p className="mt-2 text-xl font-semibold tabular-nums text-zinc-900">
        {value}
      </p>
      <p className="mt-1 min-h-[2.5rem] text-xs text-zinc-400">{sub ?? "\u00A0"}</p>
    </div>
  );
}

export function PortfolioSummary({
  portfolio,
  fxRatesToHkd,
  fxLoading,
  fxPartial,
}: PortfolioSummaryProps) {
  const showHkd = needsHkdSummary(portfolio);
  const rates = fxRatesToHkd ?? { HKD: 1 };

  const totalCostHkd = getTotalPortfolioCostHkd(portfolio, rates);
  const totalValueHkd = getTotalPortfolioValueHkd(portfolio, rates);
  const ownerRevenueHkd = getAggregateOwnerRevenueHkd(portfolio, rates);
  const ownerEarningsHkd = getAggregateOwnerEarningsHkd(portfolio, rates);
  const dividendFiscalHkd = getAggregateDividendFiscalHkd(portfolio, rates);
  const weightedRoe = getWeightedMetric(portfolio, "returnOnEquity", rates);
  const weightedGpm = getWeightedMetric(portfolio, "grossMargins", rates);
  const weightedPm = getWeightedMetric(portfolio, "profitMargins", rates);
  const overallYoc = getWeightedYieldOnCost(portfolio, rates);
  const weightedDividendYield = getWeightedFiscalDividendYield(portfolio, rates);

  const canConvert = showHkd && fxRatesToHkd != null && !fxLoading;

  const moneyHkd = (value: number | null) => {
    if (fxLoading) return "Loading…";
    if (!canConvert) {
      if (showHkd) return "Mixed currencies";
      return formatCurrencyHkd(value);
    }
    return formatCurrencyHkd(value);
  };

  const totalCostDisplay = showHkd
    ? moneyHkd(totalCostHkd)
    : formatCurrencyHkd(totalCostHkd);

  const totalValueDisplay = showHkd
    ? moneyHkd(totalValueHkd)
    : formatCurrencyHkd(totalValueHkd);

  const ownerRevenueDisplay = showHkd
    ? moneyHkd(ownerRevenueHkd)
    : formatCurrencyHkd(ownerRevenueHkd);

  const ownerEarningsDisplay = showHkd
    ? moneyHkd(ownerEarningsHkd)
    : formatCurrencyHkd(ownerEarningsHkd);

  const dividendFiscalDisplay = showHkd
    ? moneyHkd(dividendFiscalHkd)
    : formatCurrencyHkd(dividendFiscalHkd);

  const fxRateLines = canConvert ? formatFxRateLines(portfolio, rates) : [];

  return (
    <section className="mb-6">
      <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Portfolio Summary
        </h2>
        {fxRateLines.length > 0 && (
          <div className="text-xs text-zinc-500">
            {fxRateLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </div>
      {showHkd && fxPartial && canConvert && (
        <p className="mb-3 text-sm text-amber-700">
          Some FX rates unavailable; totals may be incomplete.
        </p>
      )}
      <div className="grid auto-rows-fr grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
        <SummaryCard label="Total Cost" value={totalCostDisplay} />
        <SummaryCard label="Portfolio Value" value={totalValueDisplay} />
        <SummaryCard
          label="Owner Revenue"
          value={ownerRevenueDisplay}
          sub="Fractional aggregate"
        />
        <SummaryCard
          label="Owner Earnings"
          value={ownerEarningsDisplay}
          sub="Based on free cash flow"
        />
        <SummaryCard
          label="Fiscal-year dividend total"
          value={dividendFiscalDisplay}
          sub="FY cash/sh × shares (≤1 final per FY)"
        />
        <SummaryCard
          label="Weighted FY dividend yield"
          value={formatPercent(weightedDividendYield)}
          sub="FY cash/sh ÷ price, value-weighted"
        />
        <SummaryCard
          label="Weighted ROE"
          value={formatPercent(weightedRoe)}
        />
        <SummaryCard
          label="Weighted FY yield on cost"
          value={formatPercent(overallYoc)}
          sub="FY cash/sh ÷ avg cost, value-weighted"
        />
        <SummaryCard
          label="Weighted Gross Margin"
          value={formatPercent(weightedGpm)}
        />
        <SummaryCard
          label="Weighted Profit Margin"
          value={formatPercent(weightedPm)}
        />
      </div>
    </section>
  );
}
