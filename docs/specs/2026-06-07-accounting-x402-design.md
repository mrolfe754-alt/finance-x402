# Accounting x402 Endpoints — Phase 1 Design

## Overview

Four x402-paid API endpoints that transform raw accounting data into structured financial intelligence. Each endpoint feeds into the next, creating a pipeline from raw trial balance → validated data → financial statements → dashboard-ready JSON.

## Endpoints

### 1. Trial Balance Checker ($0.003)

**Purpose:** Validate a trial balance, check debits=credits, flag unusual account movements, and compute period-over-period changes.

**Input:**
```json
{
  "accounts": [
    {
      "code": "string",
      "name": "string",
      "type": "asset|liability|equity|revenue|expense",
      "debit": "number",
      "credit": "number",
      "period_balance": "number (optional)",
      "prior_balance": "number (optional)"
    }
  ],
  "period_label": "string (e.g. 'May 2026')",
  "prior_period_label": "string (optional)"
}
```

Also accepts CSV body with `Content-Type: text/csv`:
```
code,name,type,debit,credit,period_balance,prior_balance
1000,Cash,asset,50000,0,,45000
```

**Output:**
```json
{
  "total_debits": "number",
  "total_credits": "number",
  "difference": "number",
  "balanced": "boolean",
  "account_count": "number",
  "unusual_movements": [
    {
      "code": "string",
      "name": "string",
      "change_pct": "number",
      "abs_change": "number",
      "direction": "increase|decrease",
      "flag": "review|investigate",
      "reason": "string"
    }
  ],
  "period_comparison": {
    "total_assets": { "current": "number", "prior": "number", "change_pct": "number" },
    "total_liabilities": { "current": "number", "prior": "number", "change_pct": "number" },
    "total_revenue": { "current": "number", "prior": "number", "change_pct": "number" },
    "net_income": { "current": "number", "prior": "number", "change_pct": "number" }
  },
  "summary": "string"
}
```

**Unusual movement detection:**
- Flag >50% change from prior period as "review"
- Flag >200% change as "investigate"
- Flag any balance where type != debit/credit natural side

---

### 2. Financial Statement Generator ($0.005)

**Purpose:** Convert validated trial balance into structured income statement, balance sheet, and cash flow statement.

**Input:**
```json
{
  "accounts": [
    {
      "code": "string",
      "name": "string",
      "type": "asset|liability|equity|revenue|expense",
      "debit": "number",
      "credit": "number",
      "period_balance": "number",
      "prior_balance": "number (optional)"
    }
  ],
  "business_type": "service|product|both",
  "period_label": "string",
  "prior_period_label": "string (optional)"
}
```

**Output:**
```json
{
  "period": { "label": "string", "prior_label": "string" },
  "income_statement": {
    "total_revenue": "number",
    "revenue_detail": [{ "account": "string", "amount": "number", "pct_of_revenue": "number" }],
    "cogs": "number",
    "gross_profit": "number",
    "gross_margin": "number",
    "total_expenses": "number",
    "expense_detail": [{ "account": "string", "amount": "number", "pct_of_revenue": "number" }],
    "operating_income": "number",
    "interest_income_expense": "number",
    "net_income": "number",
    "comparison": { "revenue_change_pct": "number", "net_income_change_pct": "number" }
  },
  "balance_sheet": {
    "total_assets": "number",
    "current_assets": "number",
    "non_current_assets": "number",
    "asset_detail": [{ "account": "string", "amount": "number", "pct_of_assets": "number" }],
    "total_liabilities": "number",
    "current_liabilities": "number",
    "non_current_liabilities": "number",
    "liability_detail": [{ "account": "string", "amount": "number", "pct_of_liabilities": "number" }],
    "total_equity": "number",
    "equity_detail": [{ "account": "string", "amount": "number" }],
    "working_capital": "number",
    "current_ratio": "number"
  },
  "cash_flow": {
    "operating": "number",
    "investing": "number",
    "financing": "number",
    "net_change": "number",
    "beginning_cash": "number",
    "ending_cash": "number"
  }
}
```

**Account classification logic:**
- Revenue accounts (4000-4999): income statement revenue
- Cost of goods sold (5000-5999): COGS
- Expense accounts (6000-7999): operating expenses
- Asset accounts (1000-1999): balance sheet assets
- Liability accounts (2000-2999): balance sheet liabilities
- Equity accounts (3000-3999): balance sheet equity
- Falls back to type field if code range is ambiguous

---

### 3. QuickBooks CSV Normalizer ($0.003)

**Purpose:** Accept raw QuickBooks, Excel, or Google Sheets export and normalize to a standard format usable by the other endpoints.

**Input:** Raw CSV as body with `Content-Type: text/csv` OR JSON with raw rows + column mapping hints:

```json
{
  "rows": [
    { "col1": "1000", "col2": "Cash", "col3": "50000.00", "col4": "0.00", "col5": "Asset" }
  ],
  "column_hints": {
    "code_column": "col1",
    "name_column": "col2",
    "debit_column": "col3",
    "credit_column": "col4",
    "type_column": "col5"
  },
  "source": "quickbooks|excel|sheets|csv_export"
}
```

**Output:** Same format as Trial Balance Checker input schema — standardized accounts array.

**Normalization rules:**
- Remove header rows, summary rows, empty rows
- Parse numbers from various formats ($1,000.00 → 1000)
- Infer account type from code range when type column missing
- Map common QB column names automatically (Credit → credit, Debit → debit, etc.)
- Auto-detect delimiter (comma, tab, pipe)

---

### 4. Dashboard JSON Builder ($0.005)

**Purpose:** Transform structured financial data into a flat JSON structure ready for rendering by a dashboard UI.

**Input:** Output from Financial Statement Generator (or equivalent structure):

```json
{
  "income_statement": { ... },
  "balance_sheet": { ... },
  "cash_flow": { ... },
  "period": { "label": "string" },
  "meta": {
    "company_name": "string (optional)",
    "period_label": "string (optional)",
    "currency": "string (default: USD)",
    "style": "professional|modern|minimal (optional)"
  }
}
```

**Output:**
```json
{
  "meta": {
    "company_name": "string",
    "period": "string",
    "currency": "string",
    "generated_at": "ISO timestamp"
  },
  "kpis": [
    { "id": "revenue", "label": "Total Revenue", "value": "number", "format": "currency", "change_pct": "number" },
    { "id": "gross_profit", "label": "Gross Profit", "value": "number", "format": "currency", "change_pct": "number" },
    { "id": "net_income", "label": "Net Income", "value": "number", "format": "currency", "change_pct": "number" },
    { "id": "gross_margin", "label": "Gross Margin", "value": "number", "format": "percentage", "change_pct": "number" },
    { "id": "current_ratio", "label": "Current Ratio", "value": "number", "format": "ratio", "change_pct": "number" },
    { "id": "working_capital", "label": "Working Capital", "value": "number", "format": "currency" }
  ],
  "trends": {
    "revenue_12m": [{ "period": "string", "value": "number" }],
    "expense_12m": [{ "period": "string", "value": "number" }],
    "net_income_12m": [{ "period": "string", "value": "number" }],
    "gross_margin_12m": [{ "period": "string", "value": "number" }]
  },
  "variances": {
    "revenue_vs_prior": { "current": "number", "prior": "number", "change": "number", "change_pct": "number" },
    "net_income_vs_prior": { "current": "number", "prior": "number", "change": "number", "change_pct": "number" }
  },
  "ratios": {
    "profitability": [
      { "name": "Gross Margin", "value": "number", "benchmark": "string (optional)" },
      { "name": "Operating Margin", "value": "number" },
      { "name": "Net Profit Margin", "value": "number" },
      { "name": "EBITDA Margin", "value": "number" }
    ],
    "liquidity": [
      { "name": "Current Ratio", "value": "number" },
      { "name": "Quick Ratio", "value": "number" }
    ],
    "leverage": [
      { "name": "Debt-to-Equity", "value": "number" },
      { "name": "Debt-to-Assets", "value": "number" }
    ]
  },
  "account_breakdowns": {
    "top_revenue": [{ "account": "string", "amount": "number", "pct": "number" }],
    "top_expenses": [{ "account": "string", "amount": "number", "pct": "number" }],
    "asset_mix": [{ "category": "string", "amount": "number", "pct": "number" }]
  }
}
```

---

## Architecture

All four endpoints follow the same pattern as existing x402 endpoints:

```
GET  / -> plain-text documentation + sample curl command
POST / -> expects JSON/CSV body, returns 402 payment request
```

Each endpoint:
- Is a single `index.ts` file in `C:\Users\Conure\x402\{endpoint-name}\`
- Uses no external dependencies beyond stdlib
- Exports a `handler` function matching the x402 signature
- Returns 402 on unpaid POST, returns result on paid POST

**Request flow:**
1. User POSTs data to endpoint
2. x402 middleware checks payment (402 if unpaid)
3. Handler parses input, runs computation
4. Returns structured JSON response

## Pricing

| Endpoint | Price | Rationale |
|---|---|---|
| Trial Balance Checker | $0.003 | Simple math, no loops |
| Financial Statement Generator | $0.005 | More logic, account classification |
| QuickBooks CSV Normalizer | $0.003 | Parsing only, no computation |
| Dashboard JSON Builder | $0.005 | Aggregation + ratio calculation |

## Dependencies

None beyond TypeScript stdlib. All four are pure computation — no external APIs, no database, no AI models.

## Future (Phase 2+)

- HTML dashboard renderer endpoint
- Narrative report generator
- Bankr orchestration agent
- Google Sheets live integration
