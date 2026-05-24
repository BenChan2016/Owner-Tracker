import { NextResponse } from "next/server";
import {
  getActivePortfolioItems,
  getLatestFxForClient,
  getPortfolioMeta,
} from "@/db/portfolio-service";

export async function GET() {
  try {
    const portfolio = getActivePortfolioItems();
    const { fxRatesToHkd, fxPartial } = await getLatestFxForClient();
    const meta = getPortfolioMeta();

    return NextResponse.json({
      portfolio,
      fxRatesToHkd,
      fxPartial,
      maxSlots: meta.maxSlots,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to load portfolio";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
