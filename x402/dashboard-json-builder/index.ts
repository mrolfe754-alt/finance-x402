const WALLET = "0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const BASE = `https://x402.bankr.bot/${WALLET}`;
const DOCS = `Dashboard JSON Builder\nPrice: $0.005 | POST | Base USDC\n\nTransforms financial statements into dashboard-ready JSON with KPIs, ratios, trends, variances.\nInput: income_statement, balance_sheet, cash_flow?, meta?\n\nExample:\ncurl -X POST ${BASE}/dashboard-json-builder -H "Content-Type: application/json" -d '{"income_statement":{"total_revenue":500000,"total_expenses":350000,"net_income":150000},"balance_sheet":{"total_assets":1000000,"current_assets":300000,"non_current_assets":700000,"total_liabilities":400000,"current_liabilities":150000,"total_equity":600000,"working_capital":150000,"current_ratio":2,"asset_detail":[],"liability_detail":[],"equity_detail":[]},"meta":{"company_name":"Acme Corp","period_label":"Q1 2026"}}'`;

function sd(a: number, b: number) { return b !== 0 ? a / b : 0; }

export default async function handler(req: Request) {
  if (req.method === "GET") return new Response(DOCS, { headers: { "Content-Type": "text/plain" } });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });

  let input: any;
  try { input = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!input.income_statement || !input.balance_sheet) return Response.json({ error: "income_statement and balance_sheet required" }, { status: 400 });

  const is = input.income_statement, bs = input.balance_sheet, cf = input.cash_flow, m = input.meta || {};
  const rev = is.total_revenue || 0, netInc = is.net_income || 0;
  const tAssets = bs.total_assets || 0, tEquity = bs.total_equity || 0;
  const cAssets = bs.current_assets || 0, cLiab = bs.current_liabilities || 0;
  const gp = is.gross_profit ?? (rev - (is.cogs ?? 0));
  const gm = is.gross_margin ?? sd(gp, rev);
  const om = sd(is.operating_income || 0, rev);
  const nm = sd(netInc, rev);
  const cr = bs.current_ratio || sd(cAssets, cLiab);
  const qr = sd(cAssets, cLiab);
  const dte = sd(bs.total_liabilities || 0, tEquity);
  const roe = sd(netInc, tEquity);

  const chg = is.comparison?.revenue_change_pct;
  const niChg = is.comparison?.net_income_change_pct;

  const kpis = [
    { id: "revenue", label: "Total Revenue", value: rev, format: "currency", change_pct: chg },
    { id: "gross_profit", label: "Gross Profit", value: gp, format: "currency" },
    { id: "net_income", label: "Net Income", value: netInc, format: "currency", change_pct: niChg },
    { id: "gross_margin", label: "Gross Margin", value: +gm.toFixed(4), format: "percentage" },
    { id: "operating_margin", label: "Operating Margin", value: +om.toFixed(4), format: "percentage" },
    { id: "current_ratio", label: "Current Ratio", value: +cr.toFixed(2), format: "ratio" },
    { id: "working_capital", label: "Working Capital", value: bs.working_capital || 0, format: "currency" },
    { id: "total_assets", label: "Total Assets", value: tAssets, format: "currency" },
    { id: "total_equity", label: "Total Equity", value: tEquity, format: "currency" },
  ];
  if (cf) { kpis.push({ id: "operating_cash_flow", label: "Operating Cash Flow", value: cf.operating, format: "currency" }); kpis.push({ id: "free_cash_flow", label: "Free Cash Flow", value: +(cf.operating + (cf.investing || 0)).toFixed(2), format: "currency" }); }

  const variances: Record<string, any> = {};
  if (chg != null) variances.revenue_vs_prior = { current: rev, change_pct: chg };
  if (niChg != null) variances.net_income_vs_prior = { current: netInc, change_pct: niChg };

  const ratios = {
    profitability: [
      { name: "Gross Margin", value: +gm.toFixed(4), format: "percentage" },
      { name: "Operating Margin", value: +om.toFixed(4), format: "percentage" },
      { name: "Net Profit Margin", value: +nm.toFixed(4), format: "percentage" },
      { name: "Return on Equity", value: +roe.toFixed(4), format: "percentage" },
    ],
    liquidity: [
      { name: "Current Ratio", value: +cr.toFixed(2), format: "ratio" },
      { name: "Quick Ratio", value: +qr.toFixed(2), format: "ratio" },
    ],
    leverage: [{ name: "Debt-to-Equity", value: +dte.toFixed(2), format: "ratio" }],
  };

  const topRev = [...(is.revenue_detail || [])].sort((a: any, b: any) => b.amount - a.amount).slice(0, 5);
  const topExp = [...(is.expense_detail || [])].sort((a: any, b: any) => b.amount - a.amount).slice(0, 5);
  const assetMix = (bs.asset_detail || []).filter((a: any) => a.pct_of_assets != null && tAssets > 0).map((a: any) => ({ category: a.account, amount: a.amount, pct: a.pct_of_assets }));

  const acctBreakdown: Record<string, any> = {};
  if (topRev.length) acctBreakdown.top_revenue = topRev;
  if (topExp.length) acctBreakdown.top_expenses = topExp;
  if (assetMix.length) acctBreakdown.asset_mix = assetMix;

  return {
    meta: { company_name: m.company_name || "Financial Dashboard", period: m.period_label || "", currency: m.currency || "USD", generated_at: new Date().toISOString() },
    kpis, variances, ratios, ...(Object.keys(acctBreakdown).length ? { account_breakdowns: acctBreakdown } : {}),
  };
}