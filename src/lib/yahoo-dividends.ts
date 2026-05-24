import YahooFinance from "yahoo-finance2";
import { DIVIDEND_POLICY } from "@/config/dividend-policy";
import type { DividendMode } from "@/types/dividend";

const yahooFinance = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

function toNumber(value: unknown): number | null {
  if (value == null || typeof value === "boolean") return null;
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

export interface ChartDividendEvent {
  date: Date;
  amount: number;
}

interface ChartDividendRaw {
  amount?: number;
  date?: Date | string | number;
}

export async function fetchChartDividendEvents(
  ticker: string,
  period1: Date,
  period2: Date,
): Promise<ChartDividendEvent[]> {
  const chart = await yahooFinance.chart(ticker, {
    period1,
    period2,
    events: "dividends",
  });

  const raw = chart.events?.dividends;
  if (raw == null) return [];

  const list: ChartDividendRaw[] = Array.isArray(raw)
    ? raw
    : Object.values(raw as Record<string, ChartDividendRaw>);

  const events: ChartDividendEvent[] = [];
  for (const event of list) {
    const amount = toNumber(event.amount);
    if (amount == null || amount < 0) continue;
    const date = event.date ? new Date(event.date) : null;
    if (!date || Number.isNaN(date.getTime())) continue;
    events.push({ date, amount });
  }
  return events;
}

function eventEligible(
  date: Date,
  asOf: Date,
  mode: DividendMode,
): boolean {
  const ex = new Date(date);
  ex.setHours(0, 0, 0, 0);
  const today = new Date(asOf);
  today.setHours(0, 0, 0, 0);
  if (mode === "paid") return ex.getTime() <= today.getTime();
  return true;
}

/** Sum chart dividends in a calendar year (non-HK tickers). */
export async function fetchCalendarYearDividendCash(
  ticker: string,
  year: number,
  asOf: Date = new Date(),
  mode: DividendMode = DIVIDEND_POLICY.mode,
): Promise<number> {
  const period2 = new Date(year, 11, 31);
  const period1 = new Date(year - 2, 0, 1);

  try {
    const events = await fetchChartDividendEvents(ticker, period1, period2);
    let sum = 0;
    for (const e of events) {
      if (e.date.getFullYear() !== year) continue;
      if (!eventEligible(e.date, asOf, mode)) continue;
      sum += e.amount;
    }
    return sum;
  } catch {
    return 0;
  }
}

/** @deprecated Use fetchFiscalDividend instead. */
export async function fetchTtmDividendCash(ticker: string): Promise<number | null> {
  const period2 = new Date();
  const period1 = new Date();
  period1.setFullYear(period1.getFullYear() - 1);

  try {
    const events = await fetchChartDividendEvents(ticker, period1, period2);
    if (events.length === 0) return 0;
    return events.reduce((s, e) => s + e.amount, 0);
  } catch {
    return null;
  }
}
