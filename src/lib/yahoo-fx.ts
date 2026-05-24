import YahooFinance from "yahoo-finance2";
import type { RatesToHkd } from "@/types/fx";

const yahooFinance = new YahooFinance();

interface QuoteResult {
  symbol?: string;
  regularMarketPrice?: number;
}

function normalizeQuotes(
  result: QuoteResult | QuoteResult[],
): QuoteResult[] {
  return Array.isArray(result) ? result : [result];
}

export async function fetchFxRatesFromYahoo(
  currencies: string[],
): Promise<{ rates: RatesToHkd; partial: boolean; failed: string[] }> {
  const unique = [
    ...new Set(
      currencies.map((c) => c.toUpperCase()).filter((c) => c && c !== "HKD"),
    ),
  ];

  if (unique.length === 0) {
    return { rates: { HKD: 1 }, partial: false, failed: [] };
  }

  const symbols = unique.map((c) => `${c}HKD=X`);
  const raw = await yahooFinance.quote(symbols, {
    fields: ["symbol", "regularMarketPrice"],
  });
  const quotes = normalizeQuotes(raw as QuoteResult | QuoteResult[]);

  const rates: RatesToHkd = { HKD: 1 };
  const failed: string[] = [];

  for (const currency of unique) {
    const symbol = `${currency}HKD=X`;
    const quote = quotes.find(
      (q) => (q.symbol ?? "").toUpperCase() === symbol.toUpperCase(),
    );
    const price = quote?.regularMarketPrice;
    if (
      typeof price === "number" &&
      Number.isFinite(price) &&
      price > 0
    ) {
      rates[currency] = price;
    } else {
      failed.push(currency);
    }
  }

  if (Object.keys(rates).length <= 1 && failed.length > 0) {
    throw new Error("Failed to fetch any FX rates");
  }

  return {
    rates,
    partial: failed.length > 0,
    failed,
  };
}
