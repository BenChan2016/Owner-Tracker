# Currency Conversion Guide

Canonical rules for mixed-currency portfolios (e.g. a USD listing + HKD `.HK` names). See also [FISCAL_DIVIDEND_POLICY.md](./FISCAL_DIVIDEND_POLICY.md) for dividend-specific logic.

## Core rule

**Never add, subtract, or divide amounts across tickers unless they are in the same currency — or converted with `convertToHkd(amount, correctCurrencyRole, rates)`.**

Known failure modes this prevents:

| Bug | Cause |
|-----|--------|
| Total Cost **N/A** | USD position cost without `rates.USD` |
| Weight **~1–4%** for a USD holding | `getTotalPortfolioValue()` summed USD + HKD as raw numbers |

## Three currency roles

| Role | Field / helper | Used for |
|------|----------------|----------|
| **Quote / position** | `apiData.currency`, `getPositionCurrency()` | Price, market value, cost basis, holdings “Position” column |
| **Fiscal** | `apiData.financialCurrency`, `getFiscalCurrency()` | Owner revenue, owner earnings (Yahoo revenue / FCF × ownership) |
| **Dividend** | `getDividendCurrency()` | FY cash/sh, FY received, dividend aggregates |

Special cases:

- **`.HK` with CNY fiscal:** Revenue/earnings in **CNY**; dividends in **HKD** (not fiscal CNY).
- **US listings:** Quote **USD**; fiscal may be **CNY**; dividends use quote currency unless `.HK`.

## When reporting uses HKD

`needsHkdSummary(portfolio)` is true when any holding has non-HKD quote or fiscal currency.

When true:

- Summary money cards → HKD (`*Hkd` helpers + `fxRatesToHkd`)
- **Weights** and **value-weighted metrics** → HKD via `getCurrentValueForWeight` / `getTotalPortfolioValueForWeight`
- Holdings table rows still show **native** quote/fiscal labels per column

When false (all HKD): native sums are fine; `rates = { HKD: 1 }` suffices.

## FX rates: what to fetch

Before any HKD aggregate or weight:

```
required codes =
  unique non-HKD quote currencies (from positions / latest quotes)
+ unique non-HKD fiscal currencies (if used in aggregates)
+ CNY (HK dividend RMB → HKD on etnet)
+ USD (US listings)
```

Implementation ([`portfolio-service.ts`](../src/db/portfolio-service.ts)):

1. `collectFxCurrencyCodes(activeRows)` — from **cached quotes**, not stub items without `apiData`
2. `mergeMissingFxRates` — after refresh, fill any code still missing (e.g. USD)
3. `getLatestFxForClient` — on page load, fetch missing codes for current holdings

**Never** build the FX currency list only from `getNonHkdCurrencies(stubItems)` when stubs have no `apiData`.

## Calculation matrix

| Metric | Per-holding currency | Portfolio aggregate | Helper / notes |
|--------|----------------------|---------------------|----------------|
| Total cost (summary) | Quote | HKD | `getTotalPortfolioCostHkd` |
| Portfolio value (summary) | Quote | HKD | `getTotalPortfolioValueHkd` |
| Owner revenue (summary) | Fiscal | HKD | `getAggregateOwnerRevenueHkd` |
| Owner earnings (summary) | Fiscal | HKD | `getAggregateOwnerEarningsHkd` |
| FY dividend total (summary) | Dividend | HKD | `getAggregateDividendFiscalHkd` |
| Weight % | Quote → HKD for weight only | HKD ratio | `getPositionMetrics(item, portfolio, rates)` |
| Weighted ROE / GPM / PM | Ratio | Value-weighted | `getWeightedMetric(..., rates)` |
| Weighted FY YoC / div yield | Ratio | Value-weighted | `getWeightedYieldOnCost`, `getWeightedFiscalDividendYield` + `rates` |
| Current value, cost (holdings) | Quote | — | Display only |
| FY cash/sh, YoC, div yield (holdings) | Dividend + quote | — | Same-currency ratio; no FX |
| Owner rev/earnings (holdings) | Fiscal | — | Display only |

## Decision flow (new features)

```mermaid
flowchart TD
  amount[Per_ticker_amount]
  combine{Combining_multiple_tickers?}
  ratio{Same_ticker_ratio?}
  display[Show_native_in_table]
  hkd[convertToHkd_correct_role]
  sum[Sum_via_Hkd_helpers]
  native[Use_ratio_same_currency]

  amount --> combine
  amount --> ratio
  amount --> display
  combine -->|yes| hkd --> sum
  ratio -->|yes| native
  combine -->|no| display
```

## Safe patterns

```ts
convertToHkd(amount, getPositionCurrency(item), rates)   // position
convertToHkd(amount, getFiscalCurrency(item), rates)    // fiscal
convertToHkd(amount, getDividendCurrency(item), rates)   // dividend

getTotalPortfolioValueHkd(portfolio, rates)
getTotalPortfolioCostHkd(portfolio, rates)
getCurrentValueForWeight(item, portfolio, rates)
getTotalPortfolioValueForWeight(portfolio, rates)
```

## Dangerous patterns (grep on every change)

```text
getTotalPortfolioValue(          // in weight or cross-ticker ratio
getTotalPortfolioCost(            // in HKD summary without *Hkd
sum of getCurrentValue(           // without per-line convertToHkd
getNonHkdCurrencies(stubItems)    // stubs without apiData
rates = { HKD: 1 } only          // when portfolio has USD
financialCurrency for position cost or market value
quote currency for owner revenue/earnings
fiscal CNY for .HK dividend received
```

## Per-holding ratios (no FX)

Numerator and denominator must share **listing / dividend currency**:

- FY dividend yield = `fiscalDividendCash / currentPrice`
- FY yield on cost = `fiscalDividendCash / avgCostPerShare`

Do not convert for these; only aggregates across tickers need HKD.

## Value-weighted averages

```text
weight_i = getCurrentValueForWeight(i) / getTotalPortfolioValueForWeight(portfolio)
result   = Σ (metric_i × weight_i) / Σ weight_i
```

Pass `rates` into all `getWeighted*` functions when `needsHkdSummary(portfolio)`.

## Rerun audit procedure

### A — Code inventory

1. Grep: `getTotalPortfolioValue(`, `getTotalPortfolioCost(`, `.reduce`, `sum +=`
2. For each cross-ticker sum, confirm HKD path + `rates`.

### B — FX coverage

1. List quote currency per ticker.
2. Confirm `fxRatesToHkd` includes every non-HKD code (especially **USD**).
3. Load page without refresh; totals should still work.

### C — Spot checks (mixed portfolio)

| Check | Expected |
|-------|----------|
| Total Cost | HKD value, not N/A |
| USD listing weight | ~USD value × USDHKD / total HKD (e.g. ~8–10%, not ~1–4% raw-mixed) |
| USD listing value column | Still **USD** |
| Portfolio Value | Consistent with converted holdings |

### D — Automated tests

```bash
npm run test:currency
npm run test:fx
npm run test:fiscal-dividend
npm run build
```

## Files to update when adding a money metric

| Layer | File |
|-------|------|
| Math | [`src/utils/calculations.ts`](../src/utils/calculations.ts) |
| Summary UI | [`src/components/PortfolioSummary.tsx`](../src/components/PortfolioSummary.tsx) |
| Holdings UI | [`src/components/HoldingsTable.tsx`](../src/components/HoldingsTable.tsx) |
| Refresh / FX | [`src/db/portfolio-service.ts`](../src/db/portfolio-service.ts) |
| Tests | [`scripts/test-currency-audit.ts`](../scripts/test-currency-audit.ts) |

## One-sentence rule

**Native currency for display and same-ticker ratios; HKD + `convertToHkd` for any cross-holding sum, weight, or weighted average when `needsHkdSummary()` is true.**
