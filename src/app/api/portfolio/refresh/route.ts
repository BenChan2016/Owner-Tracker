import { NextRequest, NextResponse } from "next/server";
import {
  getActivePortfolioItems,
  refreshPortfolio,
  type RefreshTrigger,
} from "@/db/portfolio-service";

const TRIGGERS = new Set<RefreshTrigger>(["manual", "startup", "add_position"]);

export async function POST(request: NextRequest) {
  try {
    let trigger: RefreshTrigger = "manual";
    try {
      const body = (await request.json()) as { trigger?: string };
      if (body.trigger && TRIGGERS.has(body.trigger as RefreshTrigger)) {
        trigger = body.trigger as RefreshTrigger;
      }
    } catch {
      // empty body is fine
    }

    const items = getActivePortfolioItems();
    if (items.length === 0) {
      return NextResponse.json({
        portfolio: [],
        fxRatesToHkd: null,
        fxPartial: false,
      });
    }

    const result = await refreshPortfolio(trigger);
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to refresh portfolio";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
