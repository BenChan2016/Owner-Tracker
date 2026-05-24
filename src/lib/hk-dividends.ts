import type { RatesToHkd } from "@/types/fx";
import type { DividendAnnouncement, DividendKind } from "@/types/dividend";

const ETNET_BASE =
  "https://etnet.com.hk/www/eng/stocks/realtime/quote_dividend.php";

export function tickerToEtnetCode(ticker: string): string | null {
  const m = ticker.toUpperCase().match(/^(\d+)\.HK$/);
  if (!m) return null;
  return m[1].padStart(5, "0");
}

function parseDdMmYyyy(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return null;
  const day = m[1].padStart(2, "0");
  const month = m[2].padStart(2, "0");
  return `${m[3]}-${month}-${day}`;
}

function parseFiscalYearEnd(fy: string): number | null {
  const m = fy.trim().match(/(\d{4})\s*\/\s*\d{1,2}/);
  if (!m) return null;
  const y = Number(m[1]);
  return Number.isFinite(y) ? y : null;
}

function parseKind(particular: string): DividendKind | null {
  const p = particular.trim();
  if (/no\s+int\s+div/i.test(p)) return null;
  if (/fin\s+div/i.test(p)) return "final";
  if (/int\s+div/i.test(p)) return "interim";
  if (/sp\s+div/i.test(p)) return "special";
  return "other";
}

function parseAmountHkd(
  particular: string,
  rates: RatesToHkd,
): { amount: number; currency: string } | null {
  const hkd = particular.match(/HKD\s*([\d.]+)/i);
  if (hkd) {
    const amount = Number(hkd[1]);
    return Number.isFinite(amount) ? { amount, currency: "HKD" } : null;
  }
  const rmb = particular.match(/RMB\s*([\d.]+)/i);
  if (rmb) {
    const amount = Number(rmb[1]);
    const cnyRate = rates.CNY;
    if (!Number.isFinite(amount) || !Number.isFinite(cnyRate)) return null;
    return { amount: amount * cnyRate, currency: "HKD" };
  }
  return null;
}

/** Parse etnet dividend table HTML into announcements. */
export function parseEtnetDividendHtml(
  html: string,
  ticker: string,
  rates: RatesToHkd,
): DividendAnnouncement[] {
  const rows: DividendAnnouncement[] = [];
  const trRe = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  let trMatch: RegExpExecArray | null;

  while ((trMatch = trRe.exec(html)) !== null) {
    const trHtml = trMatch[1];
    if (!/Fin Div|Int Div|Sp Div|No Int Div/i.test(trHtml)) continue;

    const cells: string[] = [];
    const tdRe = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let tdMatch: RegExpExecArray | null;
    while ((tdMatch = tdRe.exec(trHtml)) !== null) {
      cells.push(
        tdMatch[1]
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim(),
      );
    }

    if (cells.length < 7) continue;

    const announcedAt = parseDdMmYyyy(cells[0]);
    const fiscalYearEnd = parseFiscalYearEnd(cells[1]);
    const particular = cells[2];
    const exDateRaw = cells[3];

    if (!fiscalYearEnd || !particular || exDateRaw === "--") continue;

    const kind = parseKind(particular);
    if (!kind) continue;

    const exDate = parseDdMmYyyy(exDateRaw);
    if (!exDate) continue;

    const parsed = parseAmountHkd(particular, rates);
    if (!parsed) continue;

    const payableDate = parseDdMmYyyy(cells[6]);

    rows.push({
      ticker: ticker.toUpperCase(),
      fiscalYearEnd,
      kind,
      exDate,
      payableDate,
      amount: parsed.amount,
      amountCurrency: parsed.currency,
      source: "etnet",
      announcedAt,
    });
  }

  return rows;
}

export async function fetchHkDividendAnnouncements(
  ticker: string,
  rates: RatesToHkd,
): Promise<DividendAnnouncement[]> {
  const code = tickerToEtnetCode(ticker);
  if (!code) return [];

  const url = `${ETNET_BASE}?code=${code}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; PortfolioTracker/1.0)",
      Accept: "text/html",
    },
    next: { revalidate: 0 },
  });

  if (!res.ok) {
    throw new Error(`etnet dividend fetch failed: ${res.status}`);
  }

  const html = await res.text();
  return parseEtnetDividendHtml(html, ticker, rates);
}
