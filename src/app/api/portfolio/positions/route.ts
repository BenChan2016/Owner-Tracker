import { NextRequest, NextResponse } from "next/server";
import {
  addPosition,
  deletePosition,
  getLatestFxForClient,
} from "@/db/portfolio-service";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      ticker?: string;
      sharesBought?: number;
      avgCostPerShare?: number;
    };

    const ticker = body.ticker?.trim();
    const sharesBought = body.sharesBought;
    const avgCostPerShare = body.avgCostPerShare;

    if (!ticker) {
      return NextResponse.json({ error: "Ticker is required" }, { status: 400 });
    }
    if (
      typeof sharesBought !== "number" ||
      !Number.isFinite(sharesBought) ||
      sharesBought <= 0
    ) {
      return NextResponse.json(
        { error: "Valid shares bought is required" },
        { status: 400 },
      );
    }
    if (
      typeof avgCostPerShare !== "number" ||
      !Number.isFinite(avgCostPerShare) ||
      avgCostPerShare < 0
    ) {
      return NextResponse.json(
        { error: "Valid average cost is required" },
        { status: 400 },
      );
    }

    const portfolio = await addPosition(ticker, sharesBought, avgCostPerShare);
    const { fxRatesToHkd, fxPartial } = await getLatestFxForClient();

    return NextResponse.json({ portfolio, fxRatesToHkd, fxPartial });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to add position";
    const status = message.includes("limit") || message.includes("already")
      ? 400
      : 502;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: NextRequest) {
  const ticker = request.nextUrl.searchParams.get("ticker")?.trim();

  if (!ticker) {
    return NextResponse.json({ error: "Ticker is required" }, { status: 400 });
  }

  try {
    const portfolio = deletePosition(ticker);
    const { fxRatesToHkd, fxPartial } = await getLatestFxForClient();

    return NextResponse.json({ portfolio, fxRatesToHkd, fxPartial });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to delete position";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
