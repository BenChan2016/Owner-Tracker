import YahooFinance from "yahoo-finance2";
import { NextRequest, NextResponse } from "next/server";
import type { TickerSuggestion } from "@/types/search";

const yahooFinance = new YahooFinance();

const US_EXCHANGES = new Set([
  "NMS",
  "NYQ",
  "NGM",
  "NCM",
  "ASE",
  "PCX",
  "BTS",
  "PNK",
]);

const HK_EXCHANGES = new Set(["HKG", "HKEX"]);

const MAX_SUGGESTIONS = 8;

interface SearchQuote {
  symbol?: string;
  exchange?: string;
  shortname?: string;
  longname?: string;
  quoteType?: string;
  isYahooFinance?: boolean;
}

interface SearchResult {
  quotes?: SearchQuote[];
}

function isHongKongQuote(quote: SearchQuote): boolean {
  const symbol = (quote.symbol ?? "").toUpperCase();
  const exchange = (quote.exchange ?? "").toUpperCase();
  return symbol.endsWith(".HK") || HK_EXCHANGES.has(exchange);
}

function isUsQuote(quote: SearchQuote): boolean {
  const symbol = (quote.symbol ?? "").toUpperCase();
  if (symbol.endsWith(".HK") || symbol.includes(".")) return false;
  const exchange = quote.exchange ?? "";
  if (US_EXCHANGES.has(exchange)) return true;
  return !symbol.includes(".") && Boolean(exchange);
}

function isAllowedEquity(quote: SearchQuote): boolean {
  if (quote.isYahooFinance === false) return false;
  if (quote.quoteType && quote.quoteType !== "EQUITY") return false;
  return isHongKongQuote(quote) || isUsQuote(quote);
}

function mapQuote(quote: SearchQuote): TickerSuggestion {
  return {
    symbol: (quote.symbol ?? "").toUpperCase(),
    shortName: quote.shortname ?? quote.longname ?? null,
    exchange: quote.exchange ?? null,
  };
}

function dedupeSuggestions(items: TickerSuggestion[]): TickerSuggestion[] {
  const seen = new Set<string>();
  const result: TickerSuggestion[] = [];
  for (const item of items) {
    const key = item.symbol.toUpperCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(item);
    if (result.length >= MAX_SUGGESTIONS) break;
  }
  return result;
}

function buildHkPaddedSymbol(query: string): string | null {
  if (!/^\d{1,4}$/.test(query)) return null;
  return `${query.padStart(4, "0")}.HK`;
}

async function fetchSuggestions(query: string): Promise<TickerSuggestion[]> {
  const result = (await yahooFinance.search(query, {
    quotesCount: 12,
  })) as SearchResult;

  return (result.quotes ?? []).filter(isAllowedEquity).map(mapQuote);
}

export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams.get("q")?.trim() ?? "";

  if (q.length < 1) {
    return NextResponse.json(
      { error: "Missing or empty q query parameter" },
      { status: 400 },
    );
  }

  try {
    const collected: TickerSuggestion[] = [];

    const hkPadded = buildHkPaddedSymbol(q);
    if (hkPadded) {
      collected.push({ symbol: hkPadded, shortName: null, exchange: "HKG" });
    }

    const primary = await fetchSuggestions(q);
    collected.push(...primary);

    if (hkPadded) {
      const paddedDigits = q.padStart(4, "0");
      const hkHits = collected.filter((s) => s.symbol.endsWith(".HK")).length;
      if (hkHits < 2) {
        const secondary = await fetchSuggestions(paddedDigits);
        collected.push(...secondary);
      }
    }

    return NextResponse.json({ suggestions: dedupeSuggestions(collected) });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to search tickers";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
