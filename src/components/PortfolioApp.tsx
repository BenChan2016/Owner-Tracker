"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AddStockForm } from "@/components/AddStockForm";
import { Header } from "@/components/Header";
import { HoldingsTable } from "@/components/HoldingsTable";
import { PortfolioSummary } from "@/components/PortfolioSummary";
import { WeightedMetricsGrid } from "@/components/WeightedMetricsGrid";
import type { RatesToHkd } from "@/types/fx";
import {
  MAX_PORTFOLIO_SLOTS,
  PORTFOLIO_STORAGE_KEY,
  type PortfolioItem,
} from "@/types/portfolio";

function isPortfolioItem(value: unknown): value is PortfolioItem {
  if (!value || typeof value !== "object") return false;
  const item = value as PortfolioItem;
  return (
    typeof item.ticker === "string" &&
    typeof item.sharesBought === "number" &&
    Number.isFinite(item.sharesBought) &&
    typeof item.avgCostPerShare === "number" &&
    Number.isFinite(item.avgCostPerShare)
  );
}

function parseStoredPortfolio(raw: string): PortfolioItem[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isPortfolioItem).slice(0, MAX_PORTFOLIO_SLOTS);
  } catch {
    return [];
  }
}

type PortfolioApiResponse = {
  portfolio: PortfolioItem[];
  fxRatesToHkd: RatesToHkd | null;
  fxPartial: boolean;
  maxSlots?: number;
  error?: string;
};

async function fetchPortfolio(): Promise<PortfolioApiResponse> {
  const res = await fetch("/api/portfolio");
  const data = (await res.json()) as PortfolioApiResponse;
  if (!res.ok) {
    throw new Error(data.error ?? "Failed to load portfolio");
  }
  return data;
}

async function importFromLocalStorage(
  items: PortfolioItem[],
): Promise<PortfolioApiResponse> {
  const res = await fetch("/api/portfolio/import", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ items }),
  });
  const data = (await res.json()) as PortfolioApiResponse & {
    imported?: number;
  };
  if (!res.ok) {
    if (res.status === 409) {
      return fetchPortfolio();
    }
    throw new Error(data.error ?? "Failed to import portfolio");
  }
  if (data.imported && data.imported > 0) {
    localStorage.removeItem(PORTFOLIO_STORAGE_KEY);
  }
  return data;
}

async function refreshOnServer(
  trigger: "manual" | "startup",
): Promise<PortfolioApiResponse> {
  const res = await fetch("/api/portfolio/refresh", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trigger }),
  });
  const data = (await res.json()) as PortfolioApiResponse;
  if (!res.ok) {
    throw new Error(data.error ?? "Failed to refresh portfolio");
  }
  return data;
}

function applyPortfolioResponse(
  data: PortfolioApiResponse,
  setPortfolio: (items: PortfolioItem[]) => void,
  setFxRatesToHkd: (rates: RatesToHkd | null) => void,
  setFxPartial: (partial: boolean) => void,
  setMaxSlots: (n: number) => void,
) {
  setPortfolio(data.portfolio);
  setFxRatesToHkd(data.fxRatesToHkd);
  setFxPartial(data.fxPartial);
  if (data.maxSlots != null) {
    setMaxSlots(data.maxSlots);
  }
}

export function PortfolioApp() {
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);
  const [maxSlots, setMaxSlots] = useState(MAX_PORTFOLIO_SLOTS);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [fxRatesToHkd, setFxRatesToHkd] = useState<RatesToHkd | null>(null);
  const [fxPartial, setFxPartial] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const initialLoadDone = useRef(false);

  const loadPortfolio = useCallback(async () => {
    setLoadError(null);
    let data = await fetchPortfolio();

    if (data.portfolio.length === 0) {
      const stored = localStorage.getItem(PORTFOLIO_STORAGE_KEY);
      if (stored) {
        const items = parseStoredPortfolio(stored);
        if (items.length > 0) {
          data = await importFromLocalStorage(items);
        }
      }
    }

    applyPortfolioResponse(
      data,
      setPortfolio,
      setFxRatesToHkd,
      setFxPartial,
      setMaxSlots,
    );

    return data.portfolio;
  }, []);

  useEffect(() => {
    if (initialLoadDone.current) return;
    initialLoadDone.current = true;

    loadPortfolio()
      .then((items) => {
        setIsHydrated(true);
        if (items.length === 0) return undefined;
        setIsRefreshing(true);
        return refreshOnServer("startup");
      })
      .then((data) => {
        if (data) {
          applyPortfolioResponse(
            data,
            setPortfolio,
            setFxRatesToHkd,
            setFxPartial,
            setMaxSlots,
          );
        }
      })
      .catch((err: unknown) => {
        setLoadError(
          err instanceof Error ? err.message : "Failed to load portfolio",
        );
        setIsHydrated(true);
      })
      .finally(() => {
        setIsRefreshing(false);
      });
  }, [loadPortfolio]);

  const handleAdd = async (
    ticker: string,
    sharesBought: number,
    avgCostPerShare: number,
  ) => {
    const res = await fetch("/api/portfolio/positions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ticker, sharesBought, avgCostPerShare }),
    });
    const data = (await res.json()) as PortfolioApiResponse;
    if (!res.ok) {
      throw new Error(data.error ?? "Failed to add position");
    }
    applyPortfolioResponse(
      data,
      setPortfolio,
      setFxRatesToHkd,
      setFxPartial,
      setMaxSlots,
    );
  };

  const deleteStock = async (ticker: string) => {
    const res = await fetch(
      `/api/portfolio/positions?ticker=${encodeURIComponent(ticker)}`,
      { method: "DELETE" },
    );
    const data = (await res.json()) as PortfolioApiResponse;
    if (!res.ok) {
      throw new Error(data.error ?? "Failed to delete position");
    }
    applyPortfolioResponse(
      data,
      setPortfolio,
      setFxRatesToHkd,
      setFxPartial,
      setMaxSlots,
    );
  };

  const handleRefresh = async () => {
    if (portfolio.length === 0) return;
    setIsRefreshing(true);
    try {
      const data = await refreshOnServer("manual");
      applyPortfolioResponse(
        data,
        setPortfolio,
        setFxRatesToHkd,
        setFxPartial,
        setMaxSlots,
      );
    } finally {
      setIsRefreshing(false);
    }
  };

  if (!isHydrated) {
    return (
      <div className="flex min-h-screen items-center justify-center text-zinc-500">
        Loading portfolio…
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex min-h-screen items-center justify-center px-4 text-red-600">
        {loadError}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-100">
      <div className="mx-auto max-w-7xl px-4 py-8">
        <Header onRefresh={handleRefresh} isRefreshing={isRefreshing} />
        <AddStockForm slotsUsed={portfolio.length} maxSlots={maxSlots} onAdd={handleAdd} />
        <PortfolioSummary
          portfolio={portfolio}
          fxRatesToHkd={fxRatesToHkd}
          fxLoading={false}
          fxPartial={fxPartial}
        />
        <WeightedMetricsGrid
          portfolio={portfolio}
          fxRatesToHkd={fxRatesToHkd}
        />
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide text-zinc-600">
          Holdings
        </h2>
        <HoldingsTable
          portfolio={portfolio}
          fxRatesToHkd={fxRatesToHkd}
          onDelete={deleteStock}
        />
      </div>
    </div>
  );
}
