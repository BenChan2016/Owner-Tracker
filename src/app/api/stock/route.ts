import { NextRequest, NextResponse } from "next/server";
import { fetchStockDataFromYahoo } from "@/lib/yahoo-stock";

export async function GET(request: NextRequest) {
  const ticker = request.nextUrl.searchParams.get("ticker")?.trim();

  if (!ticker) {
    return NextResponse.json(
      { error: "Missing ticker query parameter" },
      { status: 400 },
    );
  }

  try {
    const data = await fetchStockDataFromYahoo(ticker);
    return NextResponse.json(data);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to fetch stock data";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
