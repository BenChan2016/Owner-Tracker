import { DIVIDEND_POLICY } from "@/config/dividend-policy";
import { applyFiscalDividendPolicy } from "@/lib/fiscal-dividend-policy";
import { fetchHkDividendAnnouncements } from "@/lib/hk-dividends";
import {
  fetchCalendarYearDividendCash,
  fetchChartDividendEvents,
} from "@/lib/yahoo-dividends";
import type { RatesToHkd } from "@/types/fx";
import type {
  DividendAnnouncement,
  DividendKind,
  FiscalDividendBreakdown,
} from "@/types/dividend";
import type { StockApiData } from "@/types/portfolio";

function isHkTicker(ticker: string): boolean {
  return ticker.toUpperCase().endsWith(".HK");
}

function chartEventsToAnnouncements(
  ticker: string,
  events: { date: Date; amount: number }[],
): DividendAnnouncement[] {
  const byYear = new Map<number, { date: Date; amount: number }[]>();
  for (const e of events) {
    const y = e.date.getFullYear();
    const list = byYear.get(y) ?? [];
    list.push(e);
    byYear.set(y, list);
  }

  const rows: DividendAnnouncement[] = [];
  for (const [year, list] of byYear) {
    const sorted = [...list].sort((a, b) => b.amount - a.amount);
    for (let i = 0; i < sorted.length; i++) {
      const e = sorted[i];
      const kind: DividendKind =
        i === 0 && sorted.length > 1 ? "final" : sorted.length === 1 ? "final" : "interim";
      rows.push({
        ticker: ticker.toUpperCase(),
        fiscalYearEnd: year,
        kind,
        exDate: e.date.toISOString().slice(0, 10),
        payableDate: null,
        amount: e.amount,
        amountCurrency: "USD",
        source: "yahoo_chart",
        announcedAt: null,
      });
    }
  }
  return rows;
}

async function fetchHkFiscalBreakdown(
  ticker: string,
  rates: RatesToHkd,
): Promise<FiscalDividendBreakdown | null> {
  try {
    const rows = await fetchHkDividendAnnouncements(ticker, rates);
    if (rows.length === 0) return null;
    return applyFiscalDividendPolicy(rows, { asOf: new Date() });
  } catch (err) {
    console.warn(`HK dividend etnet failed for ${ticker}:`, err);
    return fetchChartHeuristicBreakdown(ticker);
  }
}

async function fetchChartHeuristicBreakdown(
  ticker: string,
): Promise<FiscalDividendBreakdown | null> {
  const period2 = new Date();
  const period1 = new Date();
  period1.setFullYear(period1.getFullYear() - 3);
  try {
    const events = await fetchChartDividendEvents(ticker, period1, period2);
    if (events.length === 0) return null;
    const rows = chartEventsToAnnouncements(ticker, events);
    return applyFiscalDividendPolicy(rows, { asOf: new Date() });
  } catch {
    return null;
  }
}

async function fetchNonHkFiscalBreakdown(
  ticker: string,
): Promise<FiscalDividendBreakdown | null> {
  const year = new Date().getFullYear();
  const total = await fetchCalendarYearDividendCash(
    ticker,
    year,
    new Date(),
    DIVIDEND_POLICY.mode,
  );

  if (total <= 0) {
    const prev = await fetchCalendarYearDividendCash(
      ticker,
      year - 1,
      new Date(),
      DIVIDEND_POLICY.mode,
    );
    if (prev <= 0) return null;
    return {
      referenceFyEndYear: year - 1,
      final: null,
      interim: null,
      specials: [],
      totalPerShare: prev,
      mode: DIVIDEND_POLICY.mode,
    };
  }

  return {
    referenceFyEndYear: year,
    final: null,
    interim: null,
    specials: [],
    totalPerShare: total,
    mode: DIVIDEND_POLICY.mode,
  };
}

export type FiscalDividendFields = Pick<
  StockApiData,
  | "fiscalDividendCash"
  | "fiscalDividendFy"
  | "fiscalDividendMode"
  | "fiscalDividendBreakdown"
>;

export async function fetchFiscalDividend(
  ticker: string,
  rates: RatesToHkd,
): Promise<FiscalDividendFields> {
  const empty: FiscalDividendFields = {
    fiscalDividendCash: null,
    fiscalDividendFy: null,
    fiscalDividendMode: null,
    fiscalDividendBreakdown: null,
  };

  try {
    const breakdown = isHkTicker(ticker)
      ? await fetchHkFiscalBreakdown(ticker, rates)
      : await fetchNonHkFiscalBreakdown(ticker);

    if (!breakdown) return empty;

    return {
      fiscalDividendCash: breakdown.totalPerShare,
      fiscalDividendFy: breakdown.referenceFyEndYear,
      fiscalDividendMode: breakdown.mode,
      fiscalDividendBreakdown: breakdown,
    };
  } catch {
    return empty;
  }
}
