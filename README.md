# Finance x402 — Paid API Endpoints for Financial Analysis

Ten math-only API endpoints for financial analysis, accounting automation, and what-if modeling. No AI overhead. No subscriptions. Pay per call in USDC on Base.

Built on [Bankr x402 Cloud](https://docs.bankr.bot/x402-cloud/overview) — AI agents discover and call these autonomously.

## Pipeline: Trial Balance → Financial Statements → Dashboard

Four endpoints that chain together for an automated accounting workflow:

### Trial Balance Checker — $0.003

Validate a trial balance, flag unusual account movements (>50% change), and compute period-over-period financial comparison. Accepts CSV or JSON.

```
curl -X POST https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb/trial-balance-checker \
  -H "Content-Type: application/json" \
  -d '{
    "accounts": [
      {"code": "1000", "name": "Cash", "type": "asset", "debit": 50000, "credit": 0, "prior_balance": 45000},
      {"code": "4000", "name": "Revenue", "type": "revenue", "debit": 0, "credit": 100000, "prior_balance": 80000}
    ],
    "period_label": "May 2026"
  }'
```

**Input:** accounts[] (code, name, type, debit, credit, period_balance?, prior_balance?), period_label?, prior_period_label?

**Output:** total_debits, total_credits, balanced, unusual_movements[] (50%+ flagged), period_comparison, summary

### Financial Statement Generator — $0.005

Convert a trial balance into structured income statement, balance sheet, and cash flow statement. Auto-classifies accounts by code range (1000-1999: assets, 2000-2999: liabilities, etc.).

**Input:** accounts[] (same format as Trial Balance Checker), business_type? (service|product|both)

**Output:** income_statement (revenue detail, COGS, gross profit, expenses, net income), balance_sheet (assets, liabilities, equity with detail), cash_flow (operating, investing, financing)

### QuickBooks CSV Normalizer — $0.003

Accept raw QuickBooks, Excel, or Google Sheets exports and normalize to a standard financial data model. Auto-detects delimiter (comma/tab/pipe), maps column names via aliases, and infers account types from name or code range.

**Input:** JSON {rows[], column_hints?, source?} or raw CSV with Content-Type: text/csv

**Output:** standardized accounts[] (code, name, type, debit, credit, period_balance, prior_balance)

### Dashboard JSON Builder — $0.005

Transform structured financial statements into dashboard-ready JSON with KPI cards, ratio groups, variance analysis, and account breakdowns.

**Input:** income_statement, balance_sheet, cash_flow?, meta? (company_name, period_label, currency)

**Output:** meta, kpis[] (revenue, gross_profit, net_income, margins, ratios, working capital), ratios (profitability/liquidity/leverage), variances, account_breakdowns

### HTML Dashboard — $0.01

Render KPI cards, ratio tables, variance charts, and account breakdowns as a self-contained HTML page. Takes financial statement data and returns a styled dashboard.

**Input:** income_statement, balance_sheet, cash_flow?, meta? (company_name, period_label, currency, style)

**Output:** HTML page with KPI grid, ratio tables, variance indicators, account breakdowns

### Financial Report — $0.01

Generate a narrative MD&A report in HTML. Professional document with revenue/expense breakdowns, margin analysis, liquidity assessment, cash flow review, key ratios, and outlook.

**Input:** income_statement (with optional revenue_detail[], expense_detail[], comparison), balance_sheet, cash_flow?, meta?

**Output:** HTML page with executive summary, revenue analysis, expense breakdown, margin analysis, liquidity table, cash flow review, ratio table, outlook

---

## Standalone Endpoints

### SaaS Metrics Calculator — $0.003

Calculate ARR, LTV, NRR, GRR, Quick Ratio, CAC Payback, Magic Number, and Rule of 40 from your core metrics.

```
curl -X POST https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb/saas-metrics \
  -H "Content-Type: application/json" \
  -d '{
    "mrr": 50000,
    "monthlyChurnRate": 0.05,
    "cac": 500,
    "arpu": 100,
    "startingMRR": 50000,
    "newMRR": 5000,
    "expansionMRR": 2000,
    "churnedMRR": 2500
  }'
```

**Input:** mrr, arpu, totalCustomers, monthlyChurnRate, annualChurnRate, cac, cogsPerCustomer, startingMRR, newMRR, expansionMRR, contractionMRR, churnedMRR, salesMarketingCost, priorQuarterNewARR, revenueGrowthRate, profitMargin

**Output:** ARR, LTV, LTV/CAC, CAC payback months, NRR, GRR, gross/net MRR churn rates, Quick Ratio, Magic Number, Rule of 40

---

### DCF Valuation Model — $0.005

Full discounted cash flow valuation with WACC calculation, revenue/FCF projections, terminal value, and sensitivity analysis.

```
curl -X POST https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb/dcf-valuation \
  -H "Content-Type: application/json" \
  -d '{
    "historicalRevenue": [1000000, 1100000, 1250000, 1400000, 1600000],
    "netDebt": 200000,
    "sharesOutstanding": 1000000,
    "riskFreeRate": 0.045,
    "beta": 1.2,
    "equityRiskPremium": 0.055,
    "terminalGrowthRate": 0.03
  }'
```

**Input:** historicalRevenue[], netDebt, sharesOutstanding, projectionYears, revenueGrowthRates[], fcfMargins[], defaultRevenueGrowth, defaultFcfMargin, terminalGrowthRate, exitEvEbitdaMultiple, terminalEbitdaMargin, riskFreeRate, equityRiskPremium, beta, costOfDebt, taxRate, debtWeight, equityWeight

**Output:** WACC breakdown (cost of equity, after-tax cost of debt), 5-year revenue/FCF projections, terminal value (perpetuity growth + exit multiple), enterprise value, equity value, value per share, 5×5 sensitivity table

---

### Financial Ratio Analyzer — $0.003

20+ financial ratios across 5 categories with plain-English benchmark interpretation.

```
curl -X POST https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb/ratio-analyzer \
  -H "Content-Type: application/json" \
  -d '{
    "incomeStatement": {
      "revenue": 50000000,
      "costOfGoodsSold": 20000000,
      "netIncome": 8000000
    },
    "balanceSheet": {
      "totalAssets": 80000000,
      "totalEquity": 40000000,
      "currentAssets": 25000000,
      "currentLiabilities": 15000000
    }
  }'
```

**Input:** incomeStatement (revenue, costOfGoodsSold, operatingIncome, netIncome, interestExpense, ebitda), balanceSheet (totalAssets, totalEquity, currentAssets, currentLiabilities, inventory, cashAndEquivalents, totalDebt, accountsReceivable), cashFlow (operatingCashFlow, totalDebtService), marketData (marketCap, sharePrice, sharesOutstanding, earningsGrowthRate)

**Output:** Profitability (ROE, ROA, gross/operating/net margin), Liquidity (current/quick/cash ratio), Leverage (D/E, interest coverage, DSCR), Efficiency (asset/inventory/receivables turnover, DSO), Valuation (P/E, P/B, P/S, EV/EBITDA, PEG) — each with interpretation

### Scenario Modeler — $0.005

Project financial statements under custom what-if scenarios. Accepts baseline + assumptions, returns projected IS/BS, metrics, top drivers, and narrative summary.

```
curl -X POST https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb/scenario-modeling \
  -H "Content-Type: application/json" \
  -d '{
    "baseline": {
      "income_statement": {"total_revenue": 1000000, "cogs": 400000, "operating_expenses": 350000},
      "balance_sheet": {"cash": 200000, "accounts_receivable": 150000, "ppe": 500000, "accounts_payable": 80000, "total_assets": 1000000, "total_liabilities": 350000, "total_equity": 650000}
    },
    "scenario": {"name": "Growth + Margin", "assumptions": {"revenue_growth_pct": 15, "cogs_pct_of_revenue": 38}}
  }'
```

**Input:** baseline (IS + BS), scenario {name, projection_years?, assumptions: {revenue_growth_pct?, price_increase_pct?, cogs_pct_of_revenue?, opex_adjustments[]?, headcount_additions?, cost_per_head?, capex?, new_revenue_stream?}}, meta?

**Levers:** revenue_growth_pct, price_increase_pct, cogs_pct_of_revenue, opex_adjustments[] (category, amount, type), headcount_additions + cost_per_head, capex, new_revenue_stream (name, amount)

**Output:** baseline + projected (IS, BS, metrics), variance (deltas), drivers[] (ranked), summary

**Multi-year:** projection_years (1-5) compounds assumptions — returns array of yearly results.

---

## How It Works

These endpoints use the [x402 payment protocol](https://x402.org). Every request requires payment in USDC on Base.

```
# Step 1: Call the endpoint (no payment yet)
curl -X POST https://x402.bankr.bot/.../saas-metrics -H "Content-Type: application/json" -d '{"mrr":50000}'

# Step 2: Get a 402 response with the price
# {
#   "x402Version": 2,
#   "error": "Payment Required",
#   "accepts": [{
#     "scheme": "exact",
#     "amount": "3000",
#     "asset": "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
#     "payTo": "0x8AEE621035D93Deb3C0C1177fac252dC2dd501a0"
#   }]
# }

# Step 3: Authorize payment and get the data (using bankr CLI or x402-fetch)
bankr x402 call <url> -X POST -d '{"mrr":50000}' -y
```

### Calling from an AI Agent

AI agents (Bankr agents, Claude Code custom tools, etc.) can discover these endpoints on the x402 marketplace and call them automatically. The agent reads the input schema, authorizes USDC payment, and uses the JSON response.

### Calling from Code (TypeScript)

```typescript
import { createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { base } from "viem/chains";
import { wrapFetchWithPayment } from "x402-fetch";

const account = privateKeyToAccount("0xYOUR_PRIVATE_KEY");
const wallet = createWalletClient({ account, chain: base, transport: http() });
const paidFetch = wrapFetchWithPayment(fetch, wallet, BigInt(1_000_000));

const res = await paidFetch("https://x402.bankr.bot/0x6097.../saas-metrics", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ mrr: 50000, monthlyChurnRate: 0.05 }),
});
const data = await res.json();
console.log(data);
```

## Pricing

| Endpoint | Price | First 1k/mo | Platform Fee |
|----------|-------|-------------|--------------|
| SaaS Metrics Calculator | $0.003 | Free | 0% (free) / 5% (pro) |
| DCF Valuation Model | $0.005 | Free | 0% (free) / 5% (pro) |
| Ratio Analyzer | $0.003 | Free | 0% (free) / 5% (pro) |
| Trial Balance Checker | $0.003 | Free | 0% (free) / 5% (pro) |
| Financial Statement Generator | $0.005 | Free | 0% (free) / 5% (pro) |
| QuickBooks CSV Normalizer | $0.003 | Free | 0% (free) / 5% (pro) |
| Dashboard JSON Builder | $0.005 | Free | 0% (free) / 5% (pro) |
| HTML Dashboard | $0.01 | Free | 0% (free) / 5% (pro) |
| Financial Report | $0.01 | Free | 0% (free) / 5% (pro) |
| Scenario Modeler | $0.005 | Free | 0% (free) / 5% (pro) |

## Payment Info

- **Network:** Base
- **Currency:** USDC
- **Contract:** `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`
- **Recipient:** `0x8AEE621035D93Deb3C0C1177fac252dC2dd501a0`

## Source

Handler source code is in the `x402/` directory of this repo.
