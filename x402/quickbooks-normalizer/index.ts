const WALLET = "0x609730c92616ca2d9c903f6a87d23a1e49a7ecfb";
const BASE = `https://x402.bankr.bot/${WALLET}`;
const DOCS = `QuickBooks CSV Normalizer\nPrice: $0.003 | POST | Base USDC\n\nNormalizes raw QB/Excel/Sheets exports to standard financial data model.\nInput: JSON {rows[], column_hints?, source?} or CSV (Content-Type: text/csv)\nAuto-detects delimiter, maps column names, infers account types.\n\nExample:\ncurl -X POST ${BASE}/quickbooks-normalizer -H "Content-Type: application/json" -d '{"rows":[{"col1":"1000","col2":"Cash","col3":"50000","col4":"0","col5":"Asset"}],"column_hints":{"code_column":"col1","name_column":"col2","debit_column":"col3","credit_column":"col4","type_column":"col5"}}'`;

const QB_ALIAS: Record<string, string> = {
  "num":"code","number":"code","acct":"code","account":"code","acct no":"code","account no":"code","account number":"code","accountnum":"code",
  "name":"name","account name":"name","acct name":"name","description":"name","account description":"name",
  "type":"type","acct type":"type","account type":"type",
  "debit":"debit","debits":"debit","amount":"debit",
  "credit":"credit","credits":"credit",
  "balance":"balance","ending balance":"balance","current balance":"balance","total":"balance",
  "prior balance":"prior","prior period":"prior","last year":"prior","prev balance":"prior","previous":"prior",
};

function parseNum(v: string): number {
  if (!v?.trim()) return 0;
  return parseFloat(v.replace(/[$,€£¥\s]/g,"").replace(/^\((.+)\)$/,"-$1").replace(/,/g,"")) || 0;
}

function detectDelim(l: string): string {
  const p = (l.match(/\|/g)||[]).length, t = (l.match(/\t/g)||[]).length, c = (l.match(/,/g)||[]).length;
  return p > c && p > t ? "|" : t > c && t > p ? "\t" : ",";
}

function mapHeaders(headers: string[]): Record<string, string> {
  const h: Record<string, string> = {};
  for (let i = 0; i < headers.length; i++) {
    const m = QB_ALIAS[headers[i]];
    if (m === "code") h.code_column = i.toString();
    else if (m === "name") h.name_column = i.toString();
    else if (m === "debit") h.debit_column = i.toString();
    else if (m === "credit") h.credit_column = i.toString();
    else if (m === "type") h.type_column = i.toString();
    else if (m === "balance") h.balance_column = i.toString();
    else if (m === "prior") h.prior_column = i.toString();
  }
  return h;
}

function inferType(code: string, name: string): string {
  const n = parseInt(code);
  if (n >= 1000 && n < 2000) return "asset";
  if (n >= 2000 && n < 3000) return "liability";
  if (n >= 3000 && n < 4000) return "equity";
  if (n >= 4000 && n < 5000) return "revenue";
  if (n >= 5000) return "expense";
  const nl = name.toLowerCase();
  if (nl.includes("revenue")||nl.includes("sales")||nl.includes("income")||nl.includes("fees")) return "revenue";
  if (nl.includes("cash")||nl.includes("bank")||nl.includes("receivable")||nl.includes("inventory")||nl.includes("prepaid")||nl.includes("equipment")||nl.includes("property")||nl.includes("asset")) return "asset";
  if (nl.includes("payable")||nl.includes("loan")||nl.includes("debt")||nl.includes("accrued")||nl.includes("liability")||nl.includes("mortgage")) return "liability";
  if (nl.includes("equity")||nl.includes("capital")||nl.includes("retained")||nl.includes("draw")||nl.includes("stock")||nl.includes("owner")||nl.includes("contribution")) return "equity";
  return "expense";
}

function mapType(s: string): string {
  const t = s.toLowerCase();
  if (["asset","assets"].includes(t)) return "asset";
  if (["liability","liabilities"].includes(t)) return "liability";
  if (t === "equity") return "equity";
  if (["revenue","income"].includes(t)) return "revenue";
  if (["expense","expenses","cost of goods sold","cogs"].includes(t)) return "expense";
  return inferType("", s);
}

export default async function handler(req: Request) {
  if (req.method === "GET") return new Response(DOCS, { headers: { "Content-Type": "text/plain" } });
  if (req.method !== "POST") return Response.json({ error: "POST required" }, { status: 405 });

  let rows: Record<string, string>[] = [];
  let hints: Record<string, string> = {};
  const ct = req.headers.get("content-type") || "";

  if (ct.includes("text/csv")) {
    const text = await req.text();
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length < 2) return Response.json({ error: "CSV needs header + data" }, { status: 400 });
    const delim = detectDelim(lines[0]);
    const hs = lines[0].split(delim).map(h => h.trim().toLowerCase());
    hints = mapHeaders(hs);
    rows = lines.slice(1).filter(l => !l.toLowerCase().match(/total|report|page/) && l.trim()).map(l => {
      const cols = l.split(delim).map(c => c.trim());
      const obj: Record<string, string> = {};
      hs.forEach((h, i) => { obj[h] = cols[i] || ""; });
      return obj;
    });
  } else {
    try { const b = await req.json(); rows = b.rows || []; if (b.column_hints) hints = b.column_hints; } catch { return Response.json({ error: "Send JSON rows[] or CSV" }, { status: 400 }); }
  }

  if (!rows.length) return Response.json({ error: "No data rows" }, { status: 400 });

  const accounts = rows.map(r => {
    const code = r[hints.code_column ?? ""] || r.code || r.num || r.number || r.account || "";
    const name = r[hints.name_column ?? ""] || r.name || r["account name"] || "";
    const typeStr = r[hints.type_column ?? ""] || r.type || "";
    const debit = parseNum(r[hints.debit_column ?? ""] || r.debit || "");
    const credit = parseNum(r[hints.credit_column ?? ""] || r.credit || "");
    const balance = parseNum(r[hints.balance_column ?? ""] || r.balance || "");
    const prior = parseNum(r[hints.prior_column ?? ""] || r["prior balance"] || "");
    const type = typeStr ? mapType(typeStr) : inferType(code, name);
    return { code: code.trim(), name: name.trim(), type, debit, credit, ...(balance ? { period_balance: balance } : {}), ...(prior ? { prior_balance: prior } : {}) };
  });

  return { meta: { total_accounts: accounts.length, normalized_at: new Date().toISOString() }, accounts };
}