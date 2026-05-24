"use client";

import { Trash2 } from "lucide-react";
import type { RatesToHkd } from "@/types/fx";
import type { PortfolioItem } from "@/types/portfolio";
import {
  formatCompact,
  formatCurrency,
  formatNA,
  formatPercent,
  formatOwnershipPercent,
  getDisplayPayoutRatio,
  getCurrencyDisplayName,
  getFiscalCurrency,
  getFractionalOwnerEarnings,
  getPositionCurrency,
  getFractionalOwnerRevenue,
  getOwnershipFraction,
  getPositionMetrics,
  getSharesOutstanding,
  getTotalCost,
  getCurrentDividendYield,
  getDividendCurrency,
  getDividendCashPerShare,
  getFiscalDividendFy,
  getFiscalDividendReceived,
  hasDeclaredFutureDividends,
  getYieldOnCost,
} from "@/utils/calculations";

interface HoldingsTableProps {
  portfolio: PortfolioItem[];
  fxRatesToHkd: RatesToHkd | null;
  onDelete: (ticker: string) => void;
}

export function HoldingsTable({
  portfolio,
  fxRatesToHkd,
  onDelete,
}: HoldingsTableProps) {
  const rates: RatesToHkd = fxRatesToHkd ?? { HKD: 1 };

  if (portfolio.length === 0) {
    return (
      <section className="rounded-xl border border-dashed border-zinc-300 p-12 text-center text-zinc-500">
        No holdings yet. Add a stock above to get started.
      </section>
    );
  }

  return (
    <section className="overflow-x-auto rounded-xl border border-zinc-200">
      <table className="min-w-full divide-y divide-zinc-200 text-sm">
        <thead className="bg-zinc-50">
          <tr>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Ticker
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Name
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Position
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Current Value
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Fundamentals
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Ownership
            </th>
            <th className="px-4 py-3 text-left font-semibold text-zinc-600">
              Dividends
            </th>
            <th className="px-4 py-3 text-right font-semibold text-zinc-600">
              Action
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 bg-white">
          {portfolio.map((item) => {
            const currency = getPositionCurrency(item);
            const dividendCurrency = getDividendCurrency(item);
            const fiscalCurrency = getFiscalCurrency(item);
            const fiscalLabel =
              fiscalCurrency &&
              currency &&
              fiscalCurrency.toUpperCase() !== currency.toUpperCase()
                ? getCurrencyDisplayName(fiscalCurrency)
                : null;
            const metrics = getPositionMetrics(item, portfolio, rates);
            const d = item.apiData;

            return (
              <tr key={item.ticker} className="hover:bg-zinc-50">
                <td className="px-4 py-3 font-mono font-medium text-zinc-900">
                  {item.ticker}
                </td>
                <td className="px-4 py-3 text-zinc-700">
                  {d?.shortName ?? "—"}
                </td>
                <td className="px-4 py-3 text-zinc-700">
                  <div>{item.sharesBought.toLocaleString()} shares</div>
                  <div className="text-xs text-zinc-500">
                    @ {formatCurrency(item.avgCostPerShare, currency)} (
                    {formatCurrency(getTotalCost(item), currency)} cost)
                  </div>
                </td>
                <td className="px-4 py-3 font-medium text-zinc-900">
                  {formatCurrency(metrics.currentValue, currency)}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-600">
                  <div>ROE: {formatPercent(d?.returnOnEquity ?? null)}</div>
                  <div>ROA: {formatPercent(d?.returnOnAssets ?? null)}</div>
                  <div>GPM: {formatPercent(d?.grossMargins ?? null)}</div>
                  <div>PM: {formatPercent(d?.profitMargins ?? null)}</div>
                </td>
                <td className="px-4 py-3 text-xs text-zinc-600">
                  <div>
                    Outstanding:{" "}
                    {formatCompact(getSharesOutstanding(item))}
                  </div>
                  <div>
                    Ownership:{" "}
                    {formatOwnershipPercent(getOwnershipFraction(item))}
                  </div>
                  <div>
                    Revenue{fiscalLabel ? ` (${fiscalLabel})` : ""}:{" "}
                    {formatCurrency(
                      getFractionalOwnerRevenue(item),
                      fiscalCurrency,
                    )}
                  </div>
                  <div>
                    Earnings{fiscalLabel ? ` (${fiscalLabel})` : ""}:{" "}
                    {formatCurrency(
                      getFractionalOwnerEarnings(item),
                      fiscalCurrency,
                    )}
                  </div>
                  {metrics.weight != null && (
                    <div className="mt-1 text-zinc-400">
                      Weight: {(metrics.weight * 100).toFixed(1)}%
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-zinc-600">
                  <div>
                    FY{getFiscalDividendFy(item) ?? "—"} cash:{" "}
                    {formatCurrency(
                      getDividendCashPerShare(item),
                      dividendCurrency,
                    )}
                    /sh
                  </div>
                  <div>
                    FY dividend total:{" "}
                    {formatCurrency(
                      getFiscalDividendReceived(item),
                      dividendCurrency,
                    )}
                  </div>
                  {hasDeclaredFutureDividends(item) && (
                    <div className="text-zinc-400">
                      Includes declared, not yet ex
                    </div>
                  )}
                  <div>
                    FY dividend yield:{" "}
                    {formatNA(getCurrentDividendYield(item), (v) =>
                      formatPercent(v),
                    )}
                  </div>
                  <div>
                    Payout:{" "}
                    {formatNA(getDisplayPayoutRatio(item), (v) =>
                      formatPercent(v > 1 ? v / 100 : v),
                    )}
                  </div>
                  <div>
                    FY yield on cost: {formatPercent(getYieldOnCost(item))}
                  </div>
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    onClick={() => onDelete(item.ticker)}
                    className="inline-flex items-center justify-center rounded-lg p-2 text-red-600 transition hover:bg-red-50"
                    aria-label={`Delete ${item.ticker}`}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
