"use client";

import type { RatesToHkd } from "@/types/fx";
import type { PortfolioItem } from "@/types/portfolio";
import { formatPercent, getWeightedMetric } from "@/utils/calculations";

interface WeightedMetricsGridProps {
  portfolio: PortfolioItem[];
  fxRatesToHkd: RatesToHkd | null;
}

export function WeightedMetricsGrid({
  portfolio,
  fxRatesToHkd,
}: WeightedMetricsGridProps) {
  const rates: RatesToHkd = fxRatesToHkd ?? { HKD: 1 };
  const weightedRoa = getWeightedMetric(portfolio, "returnOnAssets", rates);

  return (
    <section className="mb-8">
      <div className="rounded-lg border border-zinc-100 bg-zinc-50 px-4 py-3 text-sm">
        <span className="text-zinc-500">Weighted ROA: </span>
        <span className="font-medium text-zinc-800">
          {formatPercent(weightedRoa)}
        </span>
      </div>
    </section>
  );
}
