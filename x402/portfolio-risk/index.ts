interface Holding {
  symbol: string;
  name?: string;
  value: number;
  assetClass?: string;
}

export default async function handler(req: Request) {
  if (req.method !== "POST") {
    return Response.json({ error: "POST required" }, { status: 405 });
  }

  let body: { holdings: Holding[]; totalValue?: number };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!body.holdings || !Array.isArray(body.holdings) || body.holdings.length === 0) {
    return Response.json({ error: "holdings array required" }, { status: 400 });
  }

  const totalValue = body.totalValue ?? body.holdings.reduce((s: number, h: Holding) => s + Math.abs(h.value), 0);
  if (totalValue <= 0) {
    return Response.json({ error: "Total value must be positive" }, { status: 400 });
  }

  const enriched = body.holdings.map((h: Holding) => ({
    symbol: h.symbol,
    value: Math.abs(h.value),
    pct: Math.abs(h.value) / totalValue,
  })).sort((a, b) => b.pct - a.pct);

  const weights = enriched.map((h) => h.pct);
  const hhi = weights.reduce((s: number, w: number) => s + w * w, 0);
  const n = weights.length;
  const normHHI = n > 1 ? (hhi - 1 / n) / (1 - 1 / n) : 1;
  const effectiveN = hhi > 0 ? +(1 / hhi).toFixed(1) : 0;

  const divScore = normHHI <= 0.15 ? 95
    : normHHI <= 0.3 ? 80
    : normHHI <= 0.5 ? 60
    : normHHI <= 0.7 ? 40
    : Math.max(5, 30 - (normHHI - 0.7) / 0.3 * 25);

  const topPct = +(enriched[0].pct * 100).toFixed(1);
  const top3Pct = +(enriched.slice(0, 3).reduce((s: number, h) => s + h.pct, 0) * 100).toFixed(1);
  const riskScore = Math.round((1 - divScore / 100) * 70 + 15);
  const level = riskScore >= 75 ? "Very High" : riskScore >= 55 ? "High" : riskScore >= 35 ? "Moderate" : riskScore >= 15 ? "Low" : "Very Low";

  return {
    overallRiskScore: riskScore,
    riskLevel: level,
    diversificationScore: Math.round(divScore),
    concentrationRisk: {
      topHolding: enriched[0].symbol,
      topPercentage: topPct,
      top3Concentration: top3Pct,
    },
    metrics: {
      holdings: enriched.length,
      effectiveAssetCount: effectiveN,
      herfindahlIndex: +hhi.toFixed(3),
    },
    recommendations: normHHI > 0.3 ? ["Consider diversifying across more uncorrelated assets"]
      : riskScore > 50 ? ["Consider reducing risk with stablecoins or bonds"]
      : ["Portfolio appears well-balanced"],
  };
}
