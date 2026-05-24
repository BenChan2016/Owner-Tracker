import { DIVIDEND_POLICY } from "@/config/dividend-policy";
import type {
  DividendAnnouncement,
  DividendMode,
  FiscalDividendBreakdown,
} from "@/types/dividend";

export interface FiscalPolicyOptions {
  asOf: Date;
  mode?: DividendMode;
  includeInterim?: boolean;
  includeSpecial?: boolean;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

function parseExDate(iso: string): Date {
  const d = new Date(iso);
  d.setHours(0, 0, 0, 0);
  return d;
}

function compareDescExDate(a: DividendAnnouncement, b: DividendAnnouncement): number {
  return parseExDate(b.exDate).getTime() - parseExDate(a.exDate).getTime();
}

function isEligible(
  row: DividendAnnouncement,
  asOf: Date,
  mode: DividendMode,
): boolean {
  const ex = parseExDate(row.exDate);
  if (mode === "paid") return ex.getTime() <= asOf.getTime();
  if (row.announcedAt) {
    return parseExDate(row.announcedAt).getTime() <= asOf.getTime();
  }
  return true;
}

export function applyFiscalDividendPolicy(
  rows: DividendAnnouncement[],
  opts: FiscalPolicyOptions,
): FiscalDividendBreakdown | null {
  const asOf = startOfDay(opts.asOf);
  const mode = opts.mode ?? DIVIDEND_POLICY.mode;
  const includeInterim = opts.includeInterim ?? DIVIDEND_POLICY.includeInterim;
  const includeSpecial = opts.includeSpecial ?? DIVIDEND_POLICY.includeSpecial;

  const eligible = rows.filter((r) => isEligible(r, asOf, mode));
  if (eligible.length === 0) return null;

  const referenceFyEndYear = Math.max(...eligible.map((r) => r.fiscalYearEnd));
  const forFy = eligible.filter((r) => r.fiscalYearEnd === referenceFyEndYear);

  const finals = forFy.filter((r) => r.kind === "final");
  const chosenFinal =
    finals.length === 0
      ? null
      : [...finals].sort(compareDescExDate)[0] ?? null;

  const interims = forFy.filter((r) => r.kind === "interim");
  const chosenInterim =
    !includeInterim || interims.length === 0
      ? null
      : [...interims].sort(compareDescExDate)[0] ?? null;

  const specials = includeSpecial
    ? forFy.filter((r) => r.kind === "special")
    : [];

  let totalPerShare = 0;
  if (chosenFinal) totalPerShare += chosenFinal.amount;
  if (chosenInterim) totalPerShare += chosenInterim.amount;
  for (const s of specials) totalPerShare += s.amount;

  return {
    referenceFyEndYear,
    final: chosenFinal,
    interim: chosenInterim,
    specials,
    totalPerShare,
    mode,
  };
}
