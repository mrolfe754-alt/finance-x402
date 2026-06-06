interface FinancialData {
  incomeStatement: {
    revenue?: number;
    costOfGoodsSold?: number;
    grossProfit?: number;
    operatingIncome?: number;
    netIncome?: number;
    interestExpense?: number;
    ebitda?: number;
  };
  balanceSheet: {
    totalAssets?: number;
    totalEquity?: number;
    currentAssets?: number;
    currentLiabilities?: number;
    inventory?: number;
    cashAndEquivalents?: number;
    totalDebt?: number;
    accountsReceivable?: number;
  };
  cashFlow?: {
    operatingCashFlow?: number;
    totalDebtService?: number;
  };
  marketData?: {
    marketCap?: number;
    sharePrice?: number;
    sharesOutstanding?: number;
    earningsGrowthRate?: number;
  };
}

const BENCHMARKS: Record<string, [number, number, number]> = {
  roe: [0.08, 0.15, 0.25],
  roa: [0.03, 0.06, 0.12],
  grossMargin: [0.25, 0.40, 0.60],
  operatingMargin: [0.05, 0.15, 0.25],
  netMargin: [0.03, 0.10, 0.20],
  currentRatio: [1.0, 1.5, 3.0],
  quickRatio: [0.8, 1.0, 2.0],
  cashRatio: [0.2, 0.5, 1.0],
  debtToEquity: [0.3, 0.8, 2.0],
  interestCoverage: [2.0, 5.0, 10.0],
  dscr: [1.0, 1.5, 2.5],
  assetTurnover: [0.5, 1.0, 2.0],
  inventoryTurnover: [4.0, 8.0, 12.0],
  receivablesTurnover: [6.0, 10.0, 15.0],
  dso: [30.0, 45.0, 60.0],
  peRatio: [10.0, 20.0, 35.0],
  pbRatio: [1.0, 2.5, 5.0],
  psRatio: [1.0, 3.0, 8.0],
  evEbitda: [6.0, 12.0, 20.0],
  pegRatio: [0.5, 1.0, 2.0],
};

function safeDiv(a: number, b: number): number {
  return b !== 0 ? a / b : 0;
}

function interpret(key: string, value: number): string {
  if (value === 0) return "Insufficient data";
  const b = BENCHMARKS[key];
  if (!b) return "No benchmark available";
  const [low, typical, high] = b;

  if (key === "dso") {
    if (value <= low) return "Excellent - collections well above average";
    if (value <= typical) return "Good - collections within normal range";
    if (value <= high) return "Acceptable - monitor collection trends";
    return "Concern - collections significantly slower than peers";
  }
  if (key === "debtToEquity") {
    if (value <= low) return "Conservative leverage - strong equity position";
    if (value <= typical) return "Moderate leverage - well balanced";
    if (value <= high) return "Elevated leverage - monitor debt levels";
    return "High leverage - potential financial risk";
  }

  if (value < low) return "Below average - needs improvement";
  if (value <= typical) return "Acceptable - within normal range";
  if (value <= high) return "Good - above average performance";
  return "Excellent - significantly above peers";
}

export default async function handler(req: Request) {
  if (req.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  let input: FinancialData;
  try {
    input = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const inc = input.incomeStatement || {};
  const bal = input.balanceSheet || {};
  const cf = input.cashFlow || {};
  const mkt = input.marketData || {};

  const revenue = inc.revenue ?? 0;
  const cogs = inc.costOfGoodsSold ?? 0;
  const grossProfit = inc.grossProfit ?? (revenue - cogs);
  const opIncome = inc.operatingIncome ?? 0;
  const netIncome = inc.netIncome ?? 0;
  const interestExp = inc.interestExpense ?? 0;
  const ebitda = inc.ebitda ?? 0;

  const totalAssets = bal.totalAssets ?? 0;
  const totalEquity = bal.totalEquity ?? 0;
  const currentAssets = bal.currentAssets ?? 0;
  const currentLiab = bal.currentLiabilities ?? 0;
  const inventory = bal.inventory ?? 0;
  const cash = bal.cashAndEquivalents ?? 0;
  const totalDebt = bal.totalDebt ?? 0;
  const ar = bal.accountsReceivable ?? 0;

  const ocf = cf.operatingCashFlow ?? 0;
  const debtService = cf.totalDebtService ?? interestExp;

  const marketCap = mkt.marketCap ?? (mkt.sharePrice ?? 0) * (mkt.sharesOutstanding ?? 0);
  const sharePrice = mkt.sharePrice ?? 0;
  const sharesOut = mkt.sharesOutstanding ?? 0;
  const epsGrowth = mkt.earningsGrowthRate ?? 0;

  const roe = safeDiv(netIncome, totalEquity);
  const roa = safeDiv(netIncome, totalAssets);
  const grossMargin = safeDiv(grossProfit, revenue);
  const opMargin = safeDiv(opIncome, revenue);
  const netMargin = safeDiv(netIncome, revenue);
  const currentRatio = safeDiv(currentAssets, currentLiab);
  const quickRatio = safeDiv(currentAssets - inventory, currentLiab);
  const cashRatio = safeDiv(cash, currentLiab);
  const dte = safeDiv(totalDebt, totalEquity);
  const intCov = safeDiv(opIncome, interestExp);
  const dscr = safeDiv(ocf, debtService);
  const assetTurn = safeDiv(revenue, totalAssets);
  const invTurn = safeDiv(cogs, inventory);
  const recTurn = safeDiv(revenue, ar);
  const dso = recTurn > 0 ? safeDiv(365, recTurn) : 0;
  const pe = safeDiv(sharePrice, safeDiv(netIncome, sharesOut));
  const pb = safeDiv(sharePrice, safeDiv(totalEquity, sharesOut));
  const ps = safeDiv(marketCap, revenue);
  const ev = marketCap + totalDebt - bal.cashAndEquivalents ?? 0;
  const evEbitda = safeDiv(ev, ebitda);
  const peg = epsGrowth > 0 ? safeDiv(pe, epsGrowth * 100) : 0;

  return {
    profitability: {
      roe: { value: +(roe * 100).toFixed(1), unit: "%", interpretation: interpret("roe", roe) },
      roa: { value: +(roa * 100).toFixed(1), unit: "%", interpretation: interpret("roa", roa) },
      grossMargin: { value: +(grossMargin * 100).toFixed(1), unit: "%", interpretation: interpret("grossMargin", grossMargin) },
      operatingMargin: { value: +(opMargin * 100).toFixed(1), unit: "%", interpretation: interpret("operatingMargin", opMargin) },
      netMargin: { value: +(netMargin * 100).toFixed(1), unit: "%", interpretation: interpret("netMargin", netMargin) },
    },
    liquidity: {
      currentRatio: { value: +currentRatio.toFixed(2), unit: "x", interpretation: interpret("currentRatio", currentRatio) },
      quickRatio: { value: +quickRatio.toFixed(2), unit: "x", interpretation: interpret("quickRatio", quickRatio) },
      cashRatio: { value: +cashRatio.toFixed(2), unit: "x", interpretation: interpret("cashRatio", cashRatio) },
    },
    leverage: {
      debtToEquity: { value: +dte.toFixed(2), unit: "x", interpretation: interpret("debtToEquity", dte) },
      interestCoverage: { value: +intCov.toFixed(2), unit: "x", interpretation: interpret("interestCoverage", intCov) },
      dscr: { value: +dscr.toFixed(2), unit: "x", interpretation: interpret("dscr", dscr) },
    },
    efficiency: {
      assetTurnover: { value: +assetTurn.toFixed(2), unit: "x", interpretation: interpret("assetTurnover", assetTurn) },
      inventoryTurnover: { value: +invTurn.toFixed(2), unit: "x", interpretation: interpret("inventoryTurnover", invTurn) },
      receivablesTurnover: { value: +recTurn.toFixed(2), unit: "x", interpretation: interpret("receivablesTurnover", recTurn) },
      dso: { value: +dso.toFixed(1), unit: "days", interpretation: interpret("dso", dso) },
    },
    valuation: {
      peRatio: { value: +pe.toFixed(2), unit: "x", interpretation: interpret("peRatio", pe) },
      pbRatio: { value: +pb.toFixed(2), unit: "x", interpretation: interpret("pbRatio", pb) },
      psRatio: { value: +ps.toFixed(2), unit: "x", interpretation: interpret("psRatio", ps) },
      evEbitda: { value: +evEbitda.toFixed(2), unit: "x", interpretation: interpret("evEbitda", evEbitda) },
      pegRatio: { value: +peg.toFixed(2), unit: "x", interpretation: interpret("pegRatio", peg) },
    },
  };
}
