# Scenario Modeling x402 Endpoint — Phase 3 Design

## Overview

One x402-paid API endpoint that projects financial statements under user-defined scenarios. Accepts baseline financials + a set of assumptions ("levers") and returns projected income statement, simplified balance sheet, side-by-side metrics comparison, and a narrative summary.

Status: **Approved** — ready for implementation.

## Endpoint

### Scenario Modeler ($0.005)

**Purpose:** Project financials under a custom what-if scenario. Accept one baseline + one set of assumptions, return pro-forma statements and comparison.

**Input:**

```json
{
  "baseline": {
    "income_statement": {
      "total_revenue": 1000000,
      "cogs": 400000,
      "gross_profit": 600000,
      "operating_expenses": 350000,
      "operating_income": 250000,
      "interest_income_expense": -10000,
      "net_income": 240000
    },
    "balance_sheet": {
      "cash": 200000,
      "accounts_receivable": 150000,
      "inventory": 100000,
      "ppe": 500000,
      "total_assets": 1000000,
      "accounts_payable": 80000,
      "short_term_debt": 50000,
      "long_term_debt": 200000,
      "total_liabilities": 350000,
      "equity": 650000,
      "total_equity": 650000
    }
  },
  "scenario": {
    "name": "Growth + Margin Improvement",
    "projection_years": 1,
    "assumptions": {
      "revenue_growth_pct": 15,
      "cogs_pct_of_revenue": 38,
      "opex_adjustments": [
        { "category": "sales_marketing", "amount": 50000, "type": "increase" }
      ],
      "headcount_additions": 3,
      "cost_per_head": 85000,
      "capex": 75000,
      "price_increase_pct": 5
    }
  },
  "meta": {
    "company_name": "Acme Corp",
    "period_label": "FY 2026",
    "currency": "USD"
  }
}
```

**Key design choice:** `assumptions` are all optional. The baseline projects forward as-is if no assumptions are provided (flat projection).

**Assumption levers supported:**

| Lever | Type | Effect |
|---|---|---|
| `revenue_growth_pct` | % | Applied to total_revenue (compound annual) |
| `price_increase_pct` | % | Boost to revenue (multiplicative with growth) |
| `cogs_pct_of_revenue` | % | Target COGS as % of revenue (overrides flat scaling) |
| `opex_adjustments[]` | [{category, amount, type}] | Add or remove specific opex amounts |
| `headcount_additions` | int + `cost_per_head` | Additional headcount cost added to opex |
| `capex` | number | Capital expenditure added to PP&E |
| `new_revenue_stream` | {name, amount} | Add entirely new revenue line |

**Output:**

```json
{
  "meta": {
    "company_name": "Acme Corp",
    "period_label": "FY 2026",
    "currency": "USD",
    "scenario_name": "Growth + Margin Improvement",
    "projection_years": 1,
    "generated_at": "2026-06-07T12:00:00.000Z"
  },
  "baseline": {
    "income_statement": { "total_revenue": 1000000, ... },
    "balance_sheet": { "total_assets": 1000000, ... },
    "metrics": {
      "revenue": 1000000,
      "gross_margin_pct": 60,
      "operating_margin_pct": 25,
      "net_margin_pct": 24,
      "current_ratio": 2.5,
      "debt_to_equity": 0.38
    }
  },
  "projected": {
    "income_statement": {
      "total_revenue": 1207500,
      "cogs": 458850,
      "gross_profit": 748650,
      "operating_expenses": 485000,
      "operating_income": 263650,
      "interest_income_expense": -10000,
      "net_income": 253650
    },
    "balance_sheet": {
      "cash": 453650,
      "accounts_receivable": 168000,
      "inventory": 115000,
      "ppe": 575000,
      "total_assets": 1411650,
      "accounts_payable": 90000,
      "short_term_debt": 50000,
      "long_term_debt": 200000,
      "total_liabilities": 340000,
      "equity": 903650
    },
    "metrics": {
      "revenue": 1207500,
      "gross_margin_pct": 62,
      "operating_margin_pct": 21.8,
      "net_margin_pct": 21,
      "current_ratio": 2.96,
      "debt_to_equity": 0.28
    }
  },
  "variance": {
    "revenue_delta": 207500,
    "revenue_delta_pct": 20.75,
    "net_income_delta": 13650,
    "net_income_delta_pct": 5.69,
    "gross_margin_delta_pct": 2,
    "operating_margin_delta_pct": -3.2
  },
  "comparison": [
    { "metric": "Revenue", "baseline": 1000000, "projected": 1207500, "change": 207500, "change_pct": 20.75 },
    { "metric": "Gross Margin", "baseline": "60.0%", "projected": "62.0%", "change": "", "change_pct": "2.0 pp" },
    { "metric": "Net Income", "baseline": 240000, "projected": 253650, "change": 13650, "change_pct": 5.69 },
    { "metric": "Current Ratio", "baseline": "2.50x", "projected": "2.96x", "change": "", "change_pct": "0.46x" },
    { "metric": "Debt-to-Equity", "baseline": "0.38x", "projected": "0.28x", "change": "", "change_pct": "-0.10x" }
  ],
  "drivers": [
    { "rank": 1, "driver": "Revenue growth (15%)", "impact": "+$150,000" },
    { "rank": 2, "driver": "COGS improvement (40% → 38%)", "impact": "+$24,150" },
    { "rank": 3, "driver": "New headcount costs (3 × $85k)", "impact": "-$255,000" }
  ],
  "summary": "Revenue grows 20.75% to $1.21M under the Growth + Margin Improvement scenario, with gross margin improving 2pp to 62%. Net income increases 5.69% to $253.7K driven by top-line growth and margin expansion, partially offset by additional headcount costs of $255K."
}
```

**Projection logic (in order):**

1. **Revenue:** Apply `revenue_growth_pct` (compounding) × `price_increase_pct` (multiplicative bonus). Add `new_revenue_stream.amount` if provided.
2. **COGS:** If `cogs_pct_of_revenue` provided, use that % of new revenue. Otherwise scale baseline COGS by revenue growth rate.
3. **Gross profit:** Revenue minus COGS.
4. **Opex:** Start with baseline operating_expenses. Apply each `opex_adjustment` (add or subtract). Add `headcount_additions × cost_per_head`.
5. **Operating income:** Gross profit minus adjusted opex.
6. **Net income:** Operating income minus interest (held constant).
7. **Balance sheet projections (simplified):**
   - Cash: baseline cash + net income (assumes all profit retained)
   - A/R: scales with revenue (same ratio as baseline)
   - Inventory: scales with COGS (same ratio as baseline)
   - PP&E: baseline PP&E + capex - depreciation (if provided)
   - Accounts payable: scales with COGS
   - Debt: held constant (unless specified)
   - Equity: baseline equity + net income (simplified)
8. **Metrics:** Computed from projected IS/BS.

**Projection years:** `projection_years` (default 1, max 5) — each year compounds the assumptions. Returns array of yearly results instead of single when >1.

## Architecture

Same pattern as existing endpoints:

```
GET  / -> plain-text documentation + sample curl
POST / -> expects JSON, returns payment-request 402 or result
```

Single `index.ts` in `C:\Users\Conure\x402\scenario-modeling\`, no external deps. Same x402 handler signature.

## Pricing

| Endpoint | Price | Rationale |
|---|---|---|
| Scenario Modeler | $0.005 | Computation: multi-line-item projections, compound growth, balance sheet scaling |

## Dependencies

None beyond TypeScript stdlib.
