interface Account {
  code: string;
  name: string;
  type: "asset" | "liability" | "equity" | "revenue" | "expense";
  debit?: number;
  credit?: number;
  period_balance?: number;
  prior_balance?: number;
}

interface Input {
  accounts: Account[];
  period_label?: string;
  prior_period_label?: string;
}

interface Unusual {
  code: string; name: string; change_pct: number; abs_change: number;
  direction: "increase" | "decrease"; flag: "review" | "investigate"; reason: string;
}

const SIDES: Record<string, "debit" | "credit"> = { asset: "debit", expense: "debit", liability: "credit", equity: "credit", revenue: "credit" };

const WALLET = "0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const BASE = `https://x402.bankr.bot/${WALLET}`;
const DOCS = `Trial Balance Checker\nPrice: $0.003 | POST | Base USDC\n\nValidates debits=credits, flags >50% account movements, period-over-period comparison.\nInput: accounts[] (code, name, type, debit, credit, period_balance?, prior_balance?)\nAlso accepts CSV (Content-Type: text/csv)\n\nExample:\ncurl -X POST ${BASE}/trial-balance-checker -H "Content-Type: application/json" -d '{"accounts":[{"code":"1000","name":"Cash","type":"asset","debit":50000,"credit":0,"prior_balance":45000},{"code":"4000","name":"Revenue","type":"revenue","debit":0,"credit":100000,"prior_balance":80000}],"period_label":"May 2026"}'`;

export default async function handler(req: Request) {
  if (req.method === "GET") return new Response(DOCS, { headers: { "Content-Type": "text/plain" } });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });

  let input: Input;
  const ct = req.headers.get("content-type") || "";

  if (ct.includes("text/csv")) {
    const text = await req.text();
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length < 2) return Response.json({ error: "CSV must have header + data rows" }, { status: 400 });
    const h = lines[0].split(",").map(s => s.trim().toLowerCase());
    const ci = h.indexOf("code"), ni = h.indexOf("name"), ti = h.indexOf("type");
    const di = h.indexOf("debit"), cri = h.indexOf("credit");
    const pi = h.indexOf("period_balance"), pri = h.indexOf("prior_balance");
    if (ci === -1 || ni === -1 || di === -1 || cri === -1)
      return Response.json({ error: "CSV must have code, name, debit, credit columns" }, { status: 400 });
    input = {
      accounts: lines.slice(1).filter(l => l.trim()).map(l => {
        const c = l.split(",").map(s => s.trim());
        return {
          code: c[ci], name: c[ni], type: (c[ti] || "expense") as Account["type"],
          debit: parseFloat(c[di]) || 0, credit: parseFloat(c[cri]) || 0,
          period_balance: pi >= 0 && c[pi] ? parseFloat(c[pi]) : undefined,
          prior_balance: pri >= 0 && c[pri] ? parseFloat(c[pri]) : undefined,
        };
      }),
    };
  } else {
    try { input = await req.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
  }

  if (!input.accounts?.length) return Response.json({ error: "At least one account required" }, { status: 400 });

  const totalDebits = input.accounts.reduce((s, a) => s + (a.debit ?? 0), 0);
  const totalCredits = input.accounts.reduce((s, a) => s + (a.credit ?? 0), 0);
  const balanced = Math.abs(totalDebits - totalCredits) < 0.01;

  const unusual: Unusual[] = [];
  for (const a of input.accounts) {
    const nat = SIDES[a.type];
    if (nat && ((nat === "debit" && (a.credit ?? 0) > (a.debit ?? 0)) || (nat === "credit" && (a.debit ?? 0) > (a.credit ?? 0)))) {
      unusual.push({ code: a.code, name: a.name, change_pct: 0, abs_change: 0, direction: "increase", flag: "review", reason: `Natural side is ${nat} but opposite has higher balance` });
    }
    if (a.prior_balance != null && a.prior_balance !== 0) {
      const cur = a.period_balance ?? ((a.debit ?? 0) - (a.credit ?? 0));
      const chg = Math.abs(cur - a.prior_balance);
      const pct = Math.abs(chg / a.prior_balance * 100);
      if (pct > 50) unusual.push({ code: a.code, name: a.name, change_pct: +pct.toFixed(1), abs_change: +chg.toFixed(2), direction: cur >= a.prior_balance ? "increase" : "decrease", flag: pct > 200 ? "investigate" : "review", reason: pct > 200 ? `Changed ${pct.toFixed(1)}% — investigate` : `Changed ${pct.toFixed(1)}% — review required` });
    }
  }

  const byType = (t: string) => input.accounts.filter(a => a.type === t);
  const sumP = (accts: Account[]) => accts.reduce((s, a) => s + (a.period_balance ?? 0), 0);
  const sumPr = (accts: Account[]) => accts.reduce((s, a) => s + (a.prior_balance ?? 0), 0);

  const pc: Record<string, any> = {};
  if (input.accounts.some(a => a.period_balance != null)) {
    const mk = (t: string) => { const cur = sumP(byType(t)), pri = sumPr(byType(t)); return { current: cur, prior: pri, change_pct: pri ? +((cur - pri) / Math.abs(pri) * 100).toFixed(1) : 0 }; };
    pc.total_assets = mk("asset");
    pc.total_liabilities = mk("liability");
    pc.total_revenue = mk("revenue");
    const priNI = sumPr(byType("revenue")) - sumPr(byType("expense"));
    const curNI = sumP(byType("revenue")) - sumP(byType("expense"));
    pc.net_income = { current: curNI, prior: priNI, change_pct: priNI ? +((curNI - priNI) / Math.abs(priNI) * 100).toFixed(1) : 0 };
  }

  const result: Record<string, unknown> = {
    total_debits: totalDebits, total_credits: totalCredits,
    difference: +Math.abs(totalDebits - totalCredits).toFixed(2), balanced,
    account_count: input.accounts.length,
    summary: balanced
      ? `Balanced (diff: ${Math.abs(totalDebits - totalCredits).toFixed(2)}). ${unusual.length} flag(s).`
      : `Out of balance by ${Math.abs(totalDebits - totalCredits).toFixed(2)}. ${unusual.length} flag(s).`,
  };
  if (input.period_label) result.period = input.period_label;
  if (unusual.length) result.unusual_movements = unusual;
  if (Object.keys(pc).length) result.period_comparison = pc;
  return result;
}