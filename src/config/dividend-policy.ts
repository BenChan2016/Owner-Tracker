import type { DividendMode } from "@/types/dividend";

export const DIVIDEND_POLICY = {
  mode: "declared" as DividendMode,
  includeInterim: true,
  includeSpecial: true,
};
