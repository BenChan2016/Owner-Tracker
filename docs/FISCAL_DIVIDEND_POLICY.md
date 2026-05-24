# Fiscal-Year Dividend Policy

## Goal

Per holding, dividend yield and “received” totals use **one reference fiscal year**, with **at most one Final** dividend, plus Interim and Special lines for that same FY.

This avoids double-counting two year-end finals that can appear in a rolling 12-month TTM window (e.g. a HK listing: Jul 2025 FY2024 final + Jul 2026 FY2025 final).

## Default mode: declared

Includes announced dividends even if ex-date is in the future. Config: `src/config/dividend-policy.ts`.

## Data sources

| Ticker | Source |
|--------|--------|
| `*.HK` | [etnet](https://etnet.com.hk) dividend table (Fin / Int / Sp Div) |
| Other | Yahoo chart — sum all payments in current calendar year |

## Policy engine

`applyFiscalDividendPolicy()` in `src/lib/fiscal-dividend-policy.ts`:

1. `referenceFyEndYear` = max FY among eligible rows
2. Filter rows to that FY only
3. Include latest Final (one), latest Interim, all Specials
4. `totalPerShare` = sum of included amounts (HKD for `.HK` when etnet provides HKD or RMB×FX)

## Stored fields

- `fiscalDividendCash` — per share total
- `fiscalDividendFy` — reference FY end year
- `fiscalDividendMode` — `declared` | `paid`
- `fiscalDividendBreakdown` — JSON breakdown for UI

Legacy `ttmDividendCash` is kept for DB compatibility; refresh no longer populates it.

## Derived metrics (all use `fiscalDividendCash`)

| Metric | Function | Formula |
|--------|----------|---------|
| Per-share FY cash | `getDividendCashPerShare` | `fiscalDividendCash` (fallback: legacy `ttmDividendCash`) |
| Position FY total | `getFiscalDividendReceived` | cash/sh × `sharesBought` |
| FY dividend yield | `getCurrentDividendYield` | cash/sh ÷ `currentPrice` |
| FY yield on cost | `getYieldOnCost` | cash/sh ÷ `avgCostPerShare` |
| Portfolio FY total (HKD) | `getAggregateDividendFiscalHkd` | sum of position totals, FX-converted |
| Weighted FY dividend yield | `getWeightedFiscalDividendYield` | value-weighted FY yield |
| Weighted FY YoC | `getWeightedYieldOnCost` | value-weighted YoC |

Yahoo `summaryDetail.dividendYield` is **not** used for display.

## Tests

```bash
npm run test:fiscal-dividend
```
