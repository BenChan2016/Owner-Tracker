# Portfolio Tracker — Master Recreation Spec for Google Gemini

## How to export to Gemini

1. Open this file (`GEMINI_RECREATE.md`) in your editor.
2. Select all (Cmd+A) and copy.
3. Paste into a new Google Gemini chat.
4. Add this line at the top or bottom of your message:

   > Read this spec fully. Do not implement yet. Summarize architecture, risks, and suggested build order. Wait for my go-ahead before writing code.

5. When ready to build, say: **"start building phase 1"** (see [Suggested build order](#suggested-build-order-when-gemini-is-allowed-to-implement)).

---

## Product summary

Single-user **portfolio tracker** for up to **10 holdings** (US + Hong Kong equities). User enters ticker, shares bought, and average cost. App fetches fundamentals from **Yahoo Finance**, computes ownership-weighted metrics and portfolio aggregates, and persists everything in **local SQLite** (not browser localStorage).

**Primary user flows:**

- Add / delete holdings
- Refresh all quotes (manual button + startup refresh)
- Mixed-currency portfolios convert summary totals to **HKD** via live FX (`USDHKD=X`, etc.)
- One-time migration from legacy `localStorage` key `portfolio-tracker-v1`

---

## Tech stack

| Layer | Choice |
|-------|--------|
| Framework | Next.js **16** App Router, React **19**, TypeScript |
| Styling | Tailwind CSS **v4** (`@import "tailwindcss"` in globals) |
| Icons | `lucide-react` |
| Market data | `yahoo-finance2` v3 |
| Database | **SQLite** file at `data/tracker.db` (gitignored) |
| ORM | **Drizzle ORM** + `better-sqlite3` native driver |
| Config | `next.config.ts`: `serverExternalPackages: ["better-sqlite3"]` (required for Turbopack) |

**Scripts:** `npm run dev`, `build`, `db:push` (drizzle-kit), `db:import` (tsx migration script)

**Scaffold command:**

```bash
npx create-next-app@latest tracker --typescript --tailwind --eslint --app --src-dir
cd tracker && npm install yahoo-finance2 lucide-react better-sqlite3 drizzle-orm
npm install -D drizzle-kit tsx @types/better-sqlite3
```

---

## Architecture

```mermaid
flowchart TB
  subgraph client [Browser Client]
    PortfolioApp[PortfolioApp.tsx]
    AddForm[AddStockForm]
    Summary[PortfolioSummary]
    Table[HoldingsTable]
  end

  subgraph api [Next.js API Routes]
    GET_portfolio["GET /api/portfolio"]
    POST_positions["POST /api/portfolio/positions"]
    DELETE_positions["DELETE /api/portfolio/positions"]
    POST_refresh["POST /api/portfolio/refresh"]
    POST_import["POST /api/portfolio/import"]
    GET_stock["GET /api/stock"]
    GET_fx["GET /api/fx"]
    GET_search["GET /api/search"]
  end

  subgraph service [Server Layer]
    PortfolioService[portfolio-service.ts]
    YahooStock[yahoo-stock.ts]
    YahooFx[yahoo-fx.ts]
    Calculations[calculations.ts]
  end

  subgraph db [SQLite]
    TrackerDb[data/tracker.db]
  end

  PortfolioApp --> GET_portfolio
  PortfolioApp --> POST_positions
  PortfolioApp --> POST_refresh
  PortfolioApp --> POST_import
  GET_portfolio --> PortfolioService
  POST_positions --> PortfolioService
  POST_refresh --> PortfolioService
  PortfolioService --> YahooStock
  PortfolioService --> YahooFx
  PortfolioService --> Calculations
  PortfolioService --> TrackerDb
  GET_stock --> YahooStock
  GET_fx --> YahooFx
  GET_search --> YahooFinance
```

**Design principles:**

1. User input → `positions` + `position_events` (audit)
2. Yahoo data → append-only `instrument_quotes` (never overwrite history)
3. Calculated metrics → `portfolio_snapshots` + `position_snapshots` per refresh session
4. Live UI recomputes from `positions` + latest quote via `src/utils/calculations.ts` (same formulas as snapshots)

---

## Directory layout (target)

```
data/tracker.db                 # gitignored
drizzle.config.ts
scripts/import-localstorage.ts
src/
  app/
    page.tsx                    # renders PortfolioApp
    layout.tsx
    globals.css                 # force light color-scheme for inputs
    api/
      stock/route.ts
      fx/route.ts
      search/route.ts
      portfolio/route.ts
      portfolio/positions/route.ts
      portfolio/refresh/route.ts
      portfolio/import/route.ts
  components/
    PortfolioApp.tsx
    Header.tsx
    AddStockForm.tsx
    TickerAutocomplete.tsx
    PortfolioSummary.tsx
    WeightedMetricsGrid.tsx
    HoldingsTable.tsx
    formStyles.ts
  db/
    schema.ts
    client.ts                   # better-sqlite3 + inline CREATE TABLE
    mappers.ts
    portfolio-service.ts
  lib/
    yahoo-stock.ts
    yahoo-fx.ts
  types/
    portfolio.ts
    fx.ts
    search.ts
  utils/
    calculations.ts
```

---

## Data model (SQLite + Drizzle)

**Singleton portfolio** (`id = 1`, `max_slots = 10`).

| Table | Purpose |
|-------|---------|
| `portfolio` | Config row |
| `positions` | Current holdings; `is_active=0` soft delete; `latest_quote_id` FK |
| `position_events` | `ADD` / `UPDATE` / `DELETE` with `payload_json` |
| `refresh_sessions` | One per refresh; `trigger`: `manual` \| `startup` \| `add_position`; `status`: `ok` \| `partial` \| `failed` |
| `instrument_quotes` | Append-only Yahoo snapshot per ticker per session |
| `fx_rates` | `from_currency` → `HKD` rate per session |
| `portfolio_snapshots` | 1:1 with session; weighted ROE/ROA/margins/YoC, HKD totals when mixed |
| `position_snapshots` | Per holding per session; weight, ownership, YoC, optional `current_value_hkd` |

**Unique index:** `(portfolio_id, ticker) WHERE is_active = 1`

Full Drizzle definitions: `src/db/schema.ts`. Runtime migrations in `src/db/client.ts`.

---

## Yahoo Finance integration

### Stock quote (`src/lib/yahoo-stock.ts`)

`quoteSummary(ticker, { modules: ["price", "financialData", "defaultKeyStatistics", "summaryDetail"] })`

Map to `StockApiData`:

- `shortName`, `currency`, `currentPrice`
- `returnOnEquity`, `returnOnAssets`, `grossMargins`, `profitMargins`
- `freeCashflow`, `totalRevenue`, `sharesOutstanding`
- `payoutRatio`, `dividendYield`

### FX (`src/lib/yahoo-fx.ts`)

For each non-HKD currency: symbol `${currency}HKD=X`, use `regularMarketPrice` as HKD per 1 unit.

### Search (`src/app/api/search/route.ts`)

- Filter **EQUITY** only; allow US exchanges (NMS, NYQ, …) and HK (`.HK` or HKG/HKEX)
- Numeric query `823` → pad to `0823.HK` via `buildHkPaddedSymbol`
- Dedupe to max 8 suggestions

---

## Calculation rules (`src/utils/calculations.ts`)

| Metric | Formula |
|--------|---------|
| Total cost | `sharesBought * avgCostPerShare` |
| Current value | `sharesBought * currentPrice` |
| Ownership % | `sharesBought / sharesOutstanding` |
| Fractional owner revenue | `(sharesBought / outstanding) * totalRevenue` |
| Fractional owner earnings | `(sharesBought / outstanding) * freeCashflow` |
| Yield on cost | `(currentPrice * dividendYield) / avgCostPerShare` |
| Weighted metric (ROE, ROA, margins) | Value-weighted by `currentValue / totalPortfolioValue` |
| Dividend yield normalize | If `> 1`, treat as percent and divide by 100 |
| Display payout ratio | Show N/A if payout ≤ 0 **or** no valid dividend yield (fixes BRK-B showing 0%) |

**Mixed currency:** If more than one `apiData.currency`, summary cards use **HK$** after FX conversion. Per-row holdings table still shows native currency.

**HKD conversion:** `amount * rates[currency]` where rates include `HKD: 1`.

---

## Refresh pipeline (`src/db/portfolio-service.ts`)

On `refreshPortfolio(trigger)`:

1. Insert `refresh_sessions` row
2. For each active position: fetch Yahoo → insert `instrument_quotes` → update `positions.latest_quote_id`; on failure use last quote (`status` → partial)
3. If mixed currencies: fetch FX → insert `fx_rates`
4. Run `calculations.ts` → insert `portfolio_snapshots` + `position_snapshots`
5. Return `{ portfolio, fxRatesToHkd, fxPartial }`

`addPosition` inserts position + `ADD` event, then calls `refreshPortfolio("add_position")`.

---

## API contract

| Method | Path | Body / query | Response |
|--------|------|--------------|----------|
| GET | `/api/portfolio` | — | `{ portfolio, fxRatesToHkd, fxPartial, maxSlots }` |
| POST | `/api/portfolio/positions` | `{ ticker, sharesBought, avgCostPerShare }` | same + refreshed quotes |
| DELETE | `/api/portfolio/positions?ticker=` | — | updated portfolio |
| POST | `/api/portfolio/refresh` | `{ trigger?: "manual" \| "startup" }` | refresh result |
| POST | `/api/portfolio/import` | `{ items: PortfolioItem[] }` | `{ imported, portfolio, ... }` (409 if DB non-empty) |
| GET | `/api/stock?ticker=` | — | `StockApiData` |
| GET | `/api/fx?currencies=USD,CNY` | — | `{ base, rates, partial, failed }` |
| GET | `/api/search?q=` | — | `{ suggestions: TickerSuggestion[] }` |

---

## UI specification

### Layout (`src/components/PortfolioApp.tsx`)

- Light gray page (`bg-zinc-100`), max-width 7xl
- On mount: `GET /api/portfolio` → if empty, try `localStorage` import → if holdings exist, `POST /api/portfolio/refresh` with `startup`
- No ongoing `localStorage` writes after migration

### Header

- Title + **Refresh Data** button (disabled while refreshing)

### Add form

- Ticker autocomplete (debounced search)
- Shares, avg cost; max 10 slots
- Submit → `POST /api/portfolio/positions`

### Summary cards (8) — `PortfolioSummary.tsx`

Total Cost, Portfolio Value, Owner Revenue, Owner Earnings, Weighted ROE, Overall YoC, Weighted Gross Margin, Weighted Profit Margin

### Weighted metrics strip

- Weighted ROA only (`WeightedMetricsGrid.tsx`)

### Holdings table columns

Ticker, Name, Position (shares + cost), Current Value, Fundamentals (ROE/ROA/margins), Ownership (outstanding compact + %), Dividends (yield, payout via `getDisplayPayoutRatio`, YoC), Delete

### Styling gotchas

- `src/app/globals.css`: `color-scheme: light` on `html`, `body`, inputs (prevents invisible text on macOS dark mode)
- `src/components/formStyles.ts`: `!text-zinc-900`, `[color-scheme:light]`

---

## Types (`src/types/portfolio.ts`)

```typescript
interface StockApiData {
  shortName: string | null;
  currency: string | null;
  currentPrice: number | null;
  returnOnEquity: number | null;
  returnOnAssets: number | null;
  grossMargins: number | null;
  profitMargins: number | null;
  freeCashflow: number | null;
  totalRevenue: number | null;
  sharesOutstanding: number | null;
  payoutRatio: number | null;
  dividendYield: number | null;
}

interface PortfolioItem {
  ticker: string;
  sharesBought: number;
  avgCostPerShare: number;
  apiData?: StockApiData;
}

const MAX_PORTFOLIO_SLOTS = 10;
const PORTFOLIO_STORAGE_KEY = "portfolio-tracker-v1";
```

---

## Edge cases and test tickers

Validate end-to-end with:

- **BRK-B**, **BRK-A** (US, hyphen symbols; BRK-B payout should be N/A not 0%)
- **08888.HK**, **00002.HK** (fictional HK examples; HK padding; mixed USD+HKD → HK$ summary)

**Known pitfalls:**

- `better-sqlite3` must be in `serverExternalPackages` and `npm install` run locally
- Yahoo may fail intermittently → partial refresh + fallback quotes
- `addPosition` triggers full portfolio refresh (slow but consistent snapshots)
- Import script: `npm run db:import -- portfolio.json` when DB empty

---

## Suggested build order (when Gemini is allowed to implement)

1. Next.js scaffold + Tailwind light theme + types
2. `calculations.ts` + unit-testable pure functions
3. Yahoo libs + `/api/stock`, `/api/fx`, `/api/search`
4. SQLite schema + client + Drizzle
5. `portfolio-service.ts` refresh pipeline
6. Portfolio API routes
7. UI components bottom-up (form → table → summary → PortfolioApp)
8. localStorage import path + `scripts/import-localstorage.ts`

---

## Out of scope (do not build unless asked)

- Multi-user auth
- Cloud DB / Turso / Litestream
- Historical price charts
- Position edit (only add/delete today)
- Deploy to Vercel (native SQLite incompatible with serverless without redesign)

---

## Gemini instruction block (paste after spec)

```
You have read the Portfolio Tracker recreation spec above.

Your task NOW is only to:
1. Confirm you understand the architecture and data flow.
2. List the 5 highest-risk implementation areas.
3. Propose a phased build plan (8 steps max).

Do NOT generate code, file trees, or commands until I explicitly say "start building phase 1".
```
