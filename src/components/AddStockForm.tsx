"use client";

import { FormEvent, useState } from "react";
import { formInputClass } from "@/components/formStyles";
import { TickerAutocomplete } from "@/components/TickerAutocomplete";
import { MAX_PORTFOLIO_SLOTS } from "@/types/portfolio";

interface AddStockFormProps {
  slotsUsed: number;
  maxSlots?: number;
  onAdd: (ticker: string, shares: number, avgCost: number) => Promise<void>;
}

export function AddStockForm({
  slotsUsed,
  maxSlots = MAX_PORTFOLIO_SLOTS,
  onAdd,
}: AddStockFormProps) {
  const [ticker, setTicker] = useState("");
  const [shares, setShares] = useState("");
  const [avgCost, setAvgCost] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const atLimit = slotsUsed >= maxSlots;
  const disabled = atLimit || isSubmitting;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const sharesNum = parseFloat(shares);
    const avgCostNum = parseFloat(avgCost);
    const normalizedTicker = ticker.trim().toUpperCase();

    if (!normalizedTicker) {
      setError("Ticker is required");
      return;
    }
    if (!Number.isFinite(sharesNum) || sharesNum <= 0) {
      setError("Shares must be a positive number");
      return;
    }
    if (!Number.isFinite(avgCostNum) || avgCostNum <= 0) {
      setError("Average cost must be a positive number");
      return;
    }

    setIsSubmitting(true);
    try {
      await onAdd(normalizedTicker, sharesNum, avgCostNum);
      setTicker("");
      setShares("");
      setAvgCost("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add stock");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="mb-8 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-zinc-900">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Add Position
        </h2>
        <span className="rounded-full bg-zinc-200 px-3 py-1 text-xs font-medium text-zinc-700">
          Slots Used: {slotsUsed} / {maxSlots}
        </span>
      </div>
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
      >
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Ticker</span>
          <TickerAutocomplete
            value={ticker}
            onChange={setTicker}
            disabled={disabled}
            placeholder="e.g. 823 or AAPL"
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Shares</span>
          <input
            type="number"
            min="0"
            step="any"
            value={shares}
            onChange={(e) => setShares(e.target.value)}
            placeholder="100"
            disabled={disabled}
            className={formInputClass}
          />
        </label>
        <label className="flex flex-1 flex-col gap-1 text-sm">
          <span className="font-medium text-zinc-700">Avg Cost / Share</span>
          <input
            type="number"
            min="0"
            step="any"
            value={avgCost}
            onChange={(e) => setAvgCost(e.target.value)}
            placeholder="150.00"
            disabled={disabled}
            className={formInputClass}
          />
        </label>
        <button
          type="submit"
          disabled={disabled}
          className="rounded-lg bg-zinc-900 px-5 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSubmitting ? "Adding…" : "Add Stock"}
        </button>
      </form>
      {atLimit && (
        <p className="mt-2 text-sm text-amber-700">
          Portfolio limit reached. Remove a position to add another.
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
    </section>
  );
}
