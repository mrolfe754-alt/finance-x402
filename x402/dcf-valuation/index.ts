interface DCFInput {
  historicalRevenue?: number[];
  netDebt?: number;
  sharesOutstanding?: number;
  projectionYears?: number;
  revenueGrowthRates?: number[];
  fcfMargins?: number[];
  defaultRevenueGrowth?: number;
  defaultFcfMargin?: number;
  terminalGrowthRate?: number;
  exitEvEbitdaMultiple?: number;
  terminalEbitdaMargin?: number;
  riskFreeRate?: number;
  equityRiskPremium?: number;
  beta?: number;
  costOfDebt?: number;
  taxRate?: number;
  debtWeight?: number;
  equityWeight?: number;
}

const BASE = "https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const SAMPLE = `curl -X POST ${BASE}/dcf-valuation -H "Content-Type: application/json" -d '{"historicalRevenue":[1000000,1100000,1250000,1400000,1600000],"netDebt":200000,"sharesOutstanding":1000000,"riskFreeRate":0.045,"beta":1.2,"equityRiskPremium":0.055,"terminalGrowthRate":0.03}'`;

export default async function handler(req: Request) {
  if (req.method === "GET") {
    return new Response(`DCF Valuation Model
Price: $0.005 | POST | Base USDC

Input: historicalRevenue[], netDebt, sharesOutstanding, riskFreeRate, beta, equityRiskPremium, costOfDebt, taxRate, debtWeight, equityWeight, terminalGrowthRate, exitEvEbitdaMultiple, revenueGrowthRates[], fcfMargins[]

Output: WACC breakdown, 5-year revenue/FCF projections, terminal value (perpetuity + exit multiple), enterprise value, equity value, value per share, 5x5 sensitivity table

Example:
${SAMPLE}

x402 docs: https://docs.bankr.bot/x402-cloud/overview`, { headers: { "Content-Type": "text/plain" } });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  let input: DCFInput;
  try {
    input = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!input.historicalRevenue || input.historicalRevenue.length === 0) {
    return Response.json({ error: "historicalRevenue array required" }, { status: 400 });
  }

  const projectionYears = input.projectionYears ?? 5;
  const defaultGrowth = input.defaultRevenueGrowth ?? 0.05;
  const defaultMargin = input.defaultFcfMargin ?? 0.10;
  const rfr = input.riskFreeRate ?? 0.04;
  const erp = input.equityRiskPremium ?? 0.06;
  const beta = input.beta ?? 1.0;
  const cod = input.costOfDebt ?? 0.05;
  const tr = input.taxRate ?? 0.25;
  const dw = input.debtWeight ?? 0.30;
  const ew = input.equityWeight ?? 0.70;
  const tg = input.terminalGrowthRate ?? 0.025;
  const exitMult = input.exitEvEbitdaMultiple ?? 12.0;
  const ebitdaMargin = input.terminalEbitdaMargin ?? 0.20;
  const netDebt = input.netDebt ?? 0;
  const shares = input.sharesOutstanding ?? 0;

  const costOfEquity = rfr + beta * erp;
  const afterTaxCostOfDebt = cod * (1 - tr);
  const wacc = ew * costOfEquity + dw * afterTaxCostOfDebt;

  const growthRates = input.revenueGrowthRates ?? [];
  const margins = input.fcfMargins ?? [];
  const projectedRevenue: number[] = [];
  const projectedFcf: number[] = [];
  let currentRevenue = input.historicalRevenue[input.historicalRevenue.length - 1];

  for (let y = 0; y < projectionYears; y++) {
    const g = y < growthRates.length ? growthRates[y] : defaultGrowth;
    const m = y < margins.length ? margins[y] : defaultMargin;
    currentRevenue = currentRevenue * (1 + g);
    projectedRevenue.push(currentRevenue);
    projectedFcf.push(currentRevenue * m);
  }

  const terminalFcf = projectedFcf[projectedFcf.length - 1];
  const terminalValuePerpetuity = wacc > tg
    ? (terminalFcf * (1 + tg)) / (wacc - tg)
    : 0;

  const terminalRevenue = projectedRevenue[projectedRevenue.length - 1];
  const terminalEbitda = terminalRevenue * ebitdaMargin;
  const terminalValueExit = terminalEbitda * exitMult;

  let pvFcf = 0;
  for (let i = 0; i < projectedFcf.length; i++) {
    pvFcf += projectedFcf[i] / Math.pow(1 + wacc, i + 1);
  }

  const terminalDiscount = Math.pow(1 + wacc, projectionYears);
  const pvTvPerp = terminalValuePerpetuity / terminalDiscount;
  const pvTvExit = terminalValueExit / terminalDiscount;

  const evPerp = pvFcf + pvTvPerp;
  const evExit = pvFcf + pvTvExit;

  const eqPerp = evPerp - netDebt;
  const eqExit = evExit - netDebt;

  const vpsPerp = shares > 0 ? eqPerp / shares : 0;
  const vpsExit = shares > 0 ? eqExit / shares : 0;

  // Sensitivity analysis
  const baseWacc = wacc;
  const baseGrowth = tg;
  const waccRange = [baseWacc - 0.02, baseWacc - 0.01, baseWacc, baseWacc + 0.01, baseWacc + 0.02];
  const growthRange = [baseGrowth - 0.01, baseGrowth - 0.005, baseGrowth, baseGrowth + 0.005, baseGrowth + 0.01];

  const evTable: number[][] = [];
  const spTable: number[][] = [];

  for (const w of waccRange) {
    const evRow: number[] = [];
    const spRow: number[] = [];
    for (const g of growthRange) {
      if (w <= g) {
        evRow.push(0);
        spRow.push(0);
        continue;
      }
      let pv = 0;
      for (let k = 0; k < projectedFcf.length; k++) {
        pv += projectedFcf[k] / Math.pow(1 + w, k + 1);
      }
      const tv = (terminalFcf * (1 + g)) / (w - g);
      const pvTv = tv / Math.pow(1 + w, projectionYears);
      const ev = pv + pvTv;
      evRow.push(+(ev.toFixed(2)));
      const eq = ev - netDebt;
      spRow.push(shares > 0 ? +(eq / shares).toFixed(2) : 0);
    }
    evTable.push(evRow);
    spTable.push(spRow);
  }

  return {
    wacc: +(wacc * 100).toFixed(2),
    waccDetails: {
      costOfEquity: +(costOfEquity * 100).toFixed(2),
      afterTaxCostOfDebt: +(afterTaxCostOfDebt * 100).toFixed(2),
      equityWeight: ew,
      debtWeight: dw,
    },
    projectedRevenue: projectedRevenue.map(r => +(r.toFixed(2))),
    projectedFcf: projectedFcf.map(f => +(f.toFixed(2))),
    terminalValue: {
      perpetuityGrowth: +(terminalValuePerpetuity.toFixed(2)),
      exitMultiple: +(terminalValueExit.toFixed(2)),
    },
    enterpriseValue: {
      perpetuityGrowth: +(evPerp.toFixed(2)),
      exitMultiple: +(evExit.toFixed(2)),
    },
    equityValue: {
      perpetuityGrowth: +(eqPerp.toFixed(2)),
      exitMultiple: +(eqExit.toFixed(2)),
    },
    valuePerShare: {
      perpetuityGrowth: +(vpsPerp.toFixed(2)),
      exitMultiple: +(vpsExit.toFixed(2)),
    },
    sensitivityAnalysis: {
      waccValues: waccRange.map(w => +(w * 100).toFixed(1)),
      growthValues: growthRange.map(g => +(g * 100).toFixed(1)),
      enterpriseValueTable: evTable,
      sharePriceTable: spTable,
    },
  };
}
