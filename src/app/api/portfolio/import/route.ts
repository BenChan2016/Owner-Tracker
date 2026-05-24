import { NextRequest, NextResponse } from "next/server";
import {
  getLatestFxForClient,
  importFromLocalStorageItems,
} from "@/db/portfolio-service";
import type { PortfolioItem } from "@/types/portfolio";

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

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { items?: unknown };
    if (!Array.isArray(body.items)) {
      return NextResponse.json(
        { error: "items array is required" },
        { status: 400 },
      );
    }

    const items = body.items.filter(isPortfolioItem);
    const { imported, portfolio } = importFromLocalStorageItems(items);
    const { fxRatesToHkd, fxPartial } = await getLatestFxForClient();

    return NextResponse.json({
      imported,
      portfolio,
      fxRatesToHkd,
      fxPartial,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to import portfolio";
    const status = message.includes("already has data") ? 409 : 500;
    return NextResponse.json({ error: message }, { status });
  }
}
