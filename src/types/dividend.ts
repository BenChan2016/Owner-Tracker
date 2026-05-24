export type DividendKind = "final" | "interim" | "special" | "other";

export type DividendMode = "paid" | "declared";

export interface DividendAnnouncement {
  ticker: string;
  fiscalYearEnd: number;
  kind: DividendKind;
  exDate: string;
  payableDate: string | null;
  amount: number;
  amountCurrency: string;
  source: "hkex" | "etnet" | "yahoo_chart";
  announcedAt: string | null;
}

export interface FiscalDividendBreakdown {
  referenceFyEndYear: number;
  final: DividendAnnouncement | null;
  interim: DividendAnnouncement | null;
  specials: DividendAnnouncement[];
  totalPerShare: number;
  mode: DividendMode;
}
