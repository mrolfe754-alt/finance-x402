interface Account {
  code: string; name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
  debit?: number; credit?: number; period_balance?: number; prior_balance?: number;
}

const WALLET = "0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const BASE = `https://x402.bankr.bot/${WALLET}`;
const DOCS = `Financial Statement Generator\nPrice: $0.005 | POST | Base USDC\n\nConverts trial balance into income statement, balance sheet, cash flow.\nInput: accounts[] (code, name, type, period_balance?, prior_balance?), business_type?\n\nExample:\ncurl -X POST ${BASE}/financial-statement-generator -H "Content-Type: application/json" -d '{"accounts":[{"code":"1000","name":"Cash","type":"asset","period_balance":50000,"prior_balance":45000},{"code":"4000","name":"Revenue","type":"revenue","period_balance":100000,"prior_balance":80000}],"business_type":"service"}'`;

function net(a: Account) { return a.period_balance ?? ((a.debit ?? 0) - (a.credit ?? 0)); }
function pri(a: Account) { return a.prior_balance ?? net(a); }
function sd(a: number, b: number) { return b !== 0 ? a / b : 0; }

export default async function handler(req: Request) {
  if (req.method === "GET") return new Response(DOCS, { headers: { "Content-Type": "text/plain" } });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });

  let input: any;
  try { input = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!input.accounts?.length) return Response.json({ error: "At least one account required" }, { status: 400 });

  const byType = (t: string) => input.accounts.filter((a: Account) => a.type === t);
  const sumBal = (accts: Account[]) => accts.reduce((s, a) => s + net(a), 0);
  const sumPrior = (accts: Account[]) => accts.reduce((s, a) => s + pri(a), 0);

  const rev = byType("revenue"), exp = byType("expense");
  const as = byType("asset"), li = byType("liability"), eq = byType("equity");
  const totalRev = sumBal(rev), totalExp = sumBal(exp);
  const totalAssets = sumBal(as), totalLiab = sumBal(li), totalEquity = sumBal(eq);

  const isProduct = input.business_type === "product" || input.business_type === "both";
  const cogsAccts = input.accounts.filter((a: Account) => a.type === "expense" && a.code >= "5000" && a.code < "6000");
  const cogs = isProduct ? sumBal(cogsAccts) : 0;
  const opExpAccts = input.accounts.filter((a: Account) => a.type === "expense" && !(a.code >= "5000" && a.code < "6000"));
  const opExp = sumBal(isProduct ? opExpAccts : exp);

  const grossProfit = totalRev - cogs;
  const operatingIncome = grossProfit - opExp;
  const netIncome = totalRev - totalExp;

  const pct = (a: Account) => totalRev ? +sd(net(a), totalRev).toFixed(4) * 100 : 0;
  const detail = (accts: Account[]) => accts.map(a => ({ account: a.name, amount: net(a), pct_of_revenue: pct(a) }));

  const income: Record<string, any> = { total_revenue: totalRev, revenue_detail: detail(rev) };
  if (isProduct) { income.cogs = cogs; income.gross_profit = +grossProfit.toFixed(2); income.gross_margin = +sd(grossProfit, totalRev).toFixed(4); }
  income.total_expenses = totalExp; income.expense_detail = detail(exp);
  income.operating_income = +operatingIncome.toFixed(2); income.net_income = +netIncome.toFixed(2);

  if (input.accounts.some((a: Account) => a.prior_balance != null)) {
    const pRev = sumPrior(rev), pExp = sumPrior(exp);
    const pNI = pRev - pExp;
    income.comparison = {
      revenue_change_pct: pRev ? +((totalRev - pRev) / Math.abs(pRev) * 100).toFixed(1) : 0,
      net_income_change_pct: pNI ? +((netIncome - pNI) / Math.abs(pNI) * 100).toFixed(1) : 0,
    };
  }

  const curAs = as.filter((a: Account) => parseInt(a.code) < 1500 || a.name.toLowerCase().match(/cash|receivable|inventory/));
  const nonCurAs = as.filter((a: Account) => !curAs.includes(a));
  const curLi = li.filter((a: Account) => parseInt(a.code) < 2500 || a.name.toLowerCase().match(/payable|accrued/));
  const nonCurLi = li.filter((a: Account) => !curLi.includes(a));

  const tCA = sumBal(curAs), tNCA = sumBal(nonCurAs);
  const tCL = sumBal(curLi), tNCL = sumBal(nonCurLi);
  const pctA = (amt: number) => totalAssets ? +sd(amt, totalAssets).toFixed(4) * 100 : 0;

  const balanceSheet = {
    total_assets: totalAssets, current_assets: tCA, non_current_assets: tNCA,
    asset_detail: as.map((a: Account) => ({ account: a.name, amount: net(a), pct_of_assets: pctA(net(a)) })),
    total_liabilities: totalLiab, current_liabilities: tCL, non_current_liabilities: tNCL,
    liability_detail: li.map((a: Account) => ({ account: a.name, amount: net(a), pct_of_liabilities: totalLiab ? +sd(net(a), totalLiab).toFixed(4) * 100 : 0 })),
    total_equity: totalEquity, equity_detail: eq.map((a: Account) => ({ account: a.name, amount: net(a) })),
    working_capital: +(tCA - tCL).toFixed(2), current_ratio: +sd(tCA, tCL).toFixed(2),
  };

  const cash = as.find((a: Account) => a.name.toLowerCase().includes("cash") || a.code === "1000");
  const curCash = cash ? net(cash) : 0, priCash = cash ? pri(cash) : 0;
  const depr = sumBal(input.accounts.filter((a: Account) => a.name.toLowerCase().match(/depreciation|amortization/)));
  const arCh = sumBal(input.accounts.filter((a: Account) => a.name.toLowerCase().includes("receivable"))) - sumPrior(input.accounts.filter((a: Account) => a.name.toLowerCase().includes("receivable")));
  const apCh = sumBal(input.accounts.filter((a: Account) => a.name.toLowerCase().includes("payable"))) - sumPrior(input.accounts.filter((a: Account) => a.name.toLowerCase().includes("payable")));
  const debt = li.find((a: Account) => a.name.toLowerCase().match(/loan|debt/));
  const debtCh = debt ? pri(debt) - net(debt) : 0;
  const opCF = netIncome + depr - arCh + apCh;
  const invCF = -sumBal(as.filter((a: Account) => a.name.toLowerCase().match(/equipment|property|ppe/)));
  const finCF = input.accounts.some((a: Account) => a.name.toLowerCase().match(/loan|debt/)) ? -debtCh : 0;

  const result: Record<string, any> = {};
  if (input.period_label) result.period = { label: input.period_label, prior_label: input.prior_period_label || undefined };
  result.income_statement = income;
  result.balance_sheet = balanceSheet;
  result.cash_flow = { operating: +opCF.toFixed(2), investing: +invCF.toFixed(2), financing: +finCF.toFixed(2), net_change: +(opCF + invCF + finCF).toFixed(2), beginning_cash: +priCash.toFixed(2), ending_cash: +curCash.toFixed(2) };
  return result;
}