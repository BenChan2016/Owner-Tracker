import { NextRequest, NextResponse } from "next/server";
import { fetchFxRatesFromYahoo } from "@/lib/yahoo-fx";
import type { FxRatesResponse } from "@/types/fx";

function parseCurrencies(param: string | null): string[] {
  if (!param?.trim()) return [];
  return [
    ...new Set(
      param
        .split(",")
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c.length > 0 && c !== "HKD"),
    ),
  ];
}

export async function GET(request: NextRequest) {
  const currencies = parseCurrencies(
    request.nextUrl.searchParams.get("currencies"),
  );

  if (currencies.length === 0) {
    const empty: FxRatesResponse = {
      base: "HKD",
      rates: {},
      fetchedAt: new Date().toISOString(),
      partial: false,
      failed: [],
    };
    return NextResponse.json(empty);
  }

  try {
    const { rates, partial, failed } = await fetchFxRatesFromYahoo(currencies);

    const response: FxRatesResponse = {
      base: "HKD",
      rates: Object.fromEntries(
        Object.entries(rates).filter(([k]) => k !== "HKD"),
      ),
      fetchedAt: new Date().toISOString(),
      partial,
      failed,
    };

    return NextResponse.json(response);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch FX rates";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
