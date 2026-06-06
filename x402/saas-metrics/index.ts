interface SaaSInput {
  mrr?: number;
  arpu?: number;
  totalCustomers?: number;
  monthlyChurnRate?: number;
  annualChurnRate?: number;
  cac?: number;
  cogsPerCustomer?: number;
  newMRR?: number;
  expansionMRR?: number;
  contractionMRR?: number;
  churnedMRR?: number;
  startingMRR?: number;
  salesMarketingCost?: number;
  priorQuarterNewARR?: number;
  revenueGrowthRate?: number;
  profitMargin?: number;
  grossMargin?: number;
}

const BASE = "https://x402.bankr.bot/0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const SAMPLE = `curl -X POST ${BASE}/saas-metrics -H "Content-Type: application/json" -d '{"mrr":50000,"monthlyChurnRate":0.05,"cac":500,"arpu":100,"startingMRR":50000,"newMRR":5000,"expansionMRR":2000,"churnedMRR":2500}'`;

export default async function handler(req: Request) {
  if (req.method === "GET") {
    return new Response(`SaaS Metrics Calculator
Price: $0.003 | POST | Base USDC

Input: mrr, arpu, totalCustomers, monthlyChurnRate, cac, cogsPerCustomer, startingMRR, newMRR, expansionMRR, contractionMRR, churnedMRR, salesMarketingCost, priorQuarterNewARR, revenueGrowthRate, profitMargin

Output: ARR, LTV, LTV/CAC, CAC payback months, NRR, GRR, gross/net MRR churn, Quick Ratio, Magic Number, Rule of 40

Example:
${SAMPLE}

x402 docs: https://docs.bankr.bot/x402-cloud/overview`, { headers: { "Content-Type": "text/plain" } });
  }

  if (req.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  let body: SaaSInput;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const result: Record<string, unknown> = {};

  if (body.mrr != null && body.mrr > 0) {
    result.arr = body.mrr * 12;
  }
  if (body.arpu != null && body.totalCustomers != null && body.totalCustomers > 0) {
    result.calculatedMRR = body.arpu * body.totalCustomers;
    if (result.arr == null) {
      result.arr = result.calculatedMRR * 12;
    }
  }

  if (body.arpu != null && body.arpu > 0) {
    result.arpu = body.arpu;
    if (body.monthlyChurnRate != null && body.monthlyChurnRate > 0) {
      result.ltv = +(body.arpu / body.monthlyChurnRate).toFixed(2);
      result.ltvCacRatio = body.cac != null && body.cac > 0
        ? +((body.arpu / body.monthlyChurnRate) / body.cac).toFixed(2)
        : undefined;
    }
    if (body.annualChurnRate != null && body.annualChurnRate > 0) {
      result.ltvAnnual = +(body.arpu / body.annualChurnRate).toFixed(2);
    }
  }

  if (body.cac != null && body.cac > 0) {
    result.cac = body.cac;
    if (body.arpu != null && body.arpu > 0) {
      const grossProfitPerCustomer = body.arpu - (body.cogsPerCustomer ?? 0);
      result.cacPaybackMonths = grossProfitPerCustomer > 0
        ? +(body.cac / grossProfitPerCustomer).toFixed(1)
        : undefined;
    }
  }

  if (body.startingMRR != null && body.startingMRR > 0) {
    const s = body.startingMRR;
    const newM = body.newMRR ?? 0;
    const expM = body.expansionMRR ?? 0;
    const conM = body.contractionMRR ?? 0;
    const chuM = body.churnedMRR ?? 0;

    result.grossMRRChurnRate = +((chuM + conM) / s * 100).toFixed(2);
    result.netMRRChurnRate = +((chuM + conM - expM) / s * 100).toFixed(2);
    result.nrr = +((s + expM - conM - chuM) / s * 100).toFixed(2);
    result.grr = +((s - chuM - conM) / s * 100).toFixed(2);

    const grossChurn = chuM + conM;
    const grossAdd = newM + expM;
    result.quickRatio = grossChurn > 0 ? +(grossAdd / grossChurn).toFixed(2) : undefined;
  }

  if (body.salesMarketingCost != null && body.salesMarketingCost > 0 && body.priorQuarterNewARR != null && body.priorQuarterNewARR > 0) {
    result.magicNumber = +(body.priorQuarterNewARR / body.salesMarketingCost).toFixed(2);
  }

  if (body.revenueGrowthRate != null && body.profitMargin != null) {
    result.ruleOf40 = body.revenueGrowthRate + body.profitMargin;
  }

  if (body.totalCustomers != null && body.totalCustomers >= 0) {
    result.totalCustomers = body.totalCustomers;
  }

  return result;
}
