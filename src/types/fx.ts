export type RatesToHkd = Record<string, number>;

export interface FxRatesResponse {
  base: "HKD";
  rates: RatesToHkd;
  fetchedAt: string;
  partial: boolean;
  failed: string[];
}
