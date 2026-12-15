export type Txn = { ref?:string; channel?:string; currency?:string; balance?:number; original?:number; fx?:string; date: string; description: string; amount: number }
export type Cadence = "weekly" | "monthly" | "quarterly" | "yearly"
export type Sub = {
  id: string
  name: string
  cadence: Cadence
  amount: number
  previousAmount?: number
  changedOn?: string
  monthly: number
  charges: Txn[]
  nextDate: string
  priceIncrease: boolean
  likelyUnused: boolean
  confidence: number
}

// --- CSV parsing ---------------------------------------------------------
export function splitRow(line: string, delimiter = ","): string[] {
  const out: string[] = []
  let cur = "",
    q = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (q) {
      if (c === '"' && line[i + 1] === '"') {
        cur += '"'
        i++
      } else if (c === '"') q = false
      else cur += c
    } else if (c === '"') q = true
    else if (c === delimiter) {
      out.push(cur.trim())
      cur = ""
    } else cur += c
  }
  out.push(cur.trim())
  return out
}
const num = (s: string) => {
  const v = parseFloat(
    s.replace(/[^0-9.\-()]/g, "").replace(/^\((.*)\)$/, "-$1"),
  )
  return isNaN(v) ? 0 : v
}
function toISO(s: string): string | null {
  s = s.trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
  if (m) {
    const y = m[3].length === 2 ? "20" + m[3] : m[3]
    return `${y}-${m[1].padStart(2, "0")}-${m[2].padStart(2, "0")}`
  }
  const d = new Date(s)
  return isNaN(+d) ? null : d.toISOString().slice(0, 10)
}

export function parseCSV(text: string): Txn[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim())
  if (lines.length < 2) throw new Error("That file looks empty.")
  const head = splitRow(lines[0]).map((h) => h.toLowerCase())
  const find = (...k: string[]) =>
    head.findIndex((h) => k.some((x) => h.includes(x)))
  const di = find("date"),
    de = find("description", "merchant", "payee", "name", "memo", "details")
  const ai = find("amount"),
    dbi = find("debit", "withdrawal"),
    cri = find("credit", "deposit")
  if (di < 0 || de < 0 || (ai < 0 && dbi < 0))
    throw new Error("Couldn’t find Date, Description and Amount columns.")
  const rows: Txn[] = []
  for (const l of lines.slice(1)) {
    const r = splitRow(l)
    const date = toISO(r[di] ?? "")
    if (!date) continue
    const amt =
      ai >= 0
        ? num(r[ai] ?? "")
        : -Math.abs(num(r[dbi] ?? "")) + Math.abs(num(r[cri] ?? ""))
    rows.push({ date, description: r[de] ?? "", amount: amt })
  }
  // Normalise so charges are positive regardless of bank sign convention.
  const neg = rows.filter((r) => r.amount < 0).length
  return rows
    .map((r) => ({
      ...r,
      amount: neg >= rows.length / 2 ? -r.amount : r.amount,
    }))
    .filter((r) => r.amount > 0)
}

// --- Detection -----------------------------------------------------------
export function merchantKey(d: string) {
  return d.replace(/^UPI\s*\/\s*/i,'UPI/').replace(/^(NACH|ECS) DR\s*\/\s*\d+\s*\/\s*/i,'').replace(/^(?:UPI|NACH|ECS|AUTOPAY|MANDATE|SI)[\s/:-]+(?:DR[/-])?(?:\d+[/-])?/i,'').replace(/@.*$/,'')
    .toUpperCase()
    .replace(
      /\b(POS|ACH|DEBIT|PURCHASE|RECURRING|PAYMENT|CARD|ONLINE|WWW|COM|INC|LLC)\b/g,
      " ",
    )
    .replace(/[*#].*$/, "")
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 2)
    .join(" ")
}
const title = (s: string) =>
  ({'SPOTIFY USA':'Spotify','ICLOUD STORAGE':'iCloud Storage'} as Record<string,string>)[s] || s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 864e5
const addDays = (s: string, n: number) =>
  new Date(Date.parse(s) + n * 864e5).toISOString().slice(0, 10)
const CAD: [Cadence, number, number, number][] = [
  // name, period, tolerance, per-month factor
  ["weekly", 7, 2, 52 / 12],
  ["monthly", 30.4, 5, 1],
  ["quarterly", 91, 10, 1 / 3],
  ["yearly", 365, 20, 1 / 12],
]

// A subscription charges the same price again and again; the price only moves in clear steps.
// Groceries, fuel and rides change every time, so they never form a price "level" and are left out.
type Level = { amount: number; charges: Txn[]; first: string; last: string }
function levels(all: Txn[]): Level[] {
  const out: Level[] = []
  for (const t of all) {
    const l = out.find(
      (x) => Math.abs(x.amount - t.amount) <= Math.max(0.01, x.amount * 0.01),
    ) // within 1% is the same price
    if (l) l.charges.push(t)
    else
      out.push({ amount: t.amount, charges: [t], first: t.date, last: t.date })
  }
  for (const l of out) {
    l.charges.sort((a, b) => a.date.localeCompare(b.date))
    l.first = l.charges[0].date
    l.last = l.charges[l.charges.length - 1].date
  }
  return out.filter((l) => l.charges.length >= 2)
}

export function detect(txns: Txn[]): Sub[] {
  const groups = new Map<string, Txn[]>()
  for (const t of txns) {
    const k = merchantKey(t.description)
    if (k) { if(!groups.has(k)) groups.set(k,[]); groups.get(k)!.push(t) }
  }
  const latest = txns.reduce((m, t) => (t.date > m ? t.date : m), "0000")
  const subs: Sub[] = []
  for (const [k, all] of groups) {
    all.sort((a, b) => a.date.localeCompare(b.date))
    const lv = levels(all)
    if (!lv.length) continue
    // Start from the price charged most often, then join earlier or later prices that don't overlap it in time:
    // that is a price change. Prices that overlap are something else bought at the same merchant.
    lv.sort((a, b) => b.charges.length - a.charges.length)
    const chain = [lv[0]]
    for (const l of lv.slice(1)) {
      const lo = chain.reduce(
        (m, c) => (c.first < m ? c.first : m),
        chain[0].first,
      )
      const hi = chain.reduce(
        (m, c) => (c.last > m ? c.last : m),
        chain[0].last,
      )
      if (l.last < lo || l.first > hi) chain.push(l)
    }
    chain.sort((a, b) => a.first.localeCompare(b.first))
    const recurring = chain
      .flatMap((l) => l.charges)
      .sort((a, b) => a.date.localeCompare(b.date))
    const extras = all.length - recurring.length
    if (recurring.length < 2 || extras >= recurring.length) continue // a shop with a few repeat prices, not a subscription
    const gaps = recurring
      .slice(1)
      .map((t, i) => days(recurring[i].date, t.date))
    const g = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]
    const cad = CAD.find(([, p, tol]) => Math.abs(g - p) <= tol)
    if (!cad) continue
    const hits =
      gaps.filter((x) => Math.abs(x - cad[1]) <= cad[2]).length / gaps.length
    if (hits < 0.6) continue
    const last = recurring[recurring.length - 1]
    if (days(last.date, latest) > cad[1] * 2 + cad[2]) continue // already stopped
    // A price rise anywhere in the history counts, not only between the last two charges.
    const now = chain[chain.length - 1],
      before = chain.length > 1 ? chain[chain.length - 2] : undefined
    const priceIncrease = !!before && now.amount > before.amount + 0.009
    const runningDays = days(recurring[0].date, latest)
    subs.push({
      id: k,
      name: title(k),
      cadence: cad[0],
      amount: last.amount,
      previousAmount: priceIncrease ? before!.amount : undefined,
      changedOn: priceIncrease ? now.first : undefined,
      monthly: last.amount * cad[3],
      charges: recurring,
      nextDate: addDays(last.date, Math.round(cad[1])),
      priceIncrease,
      likelyUnused:
        extras === 0 &&
        runningDays >= 90 &&
        cad[0] !== "yearly" &&
        last.amount < 25,
      confidence: Math.min(1, hits * (0.5 + recurring.length / 8)),
    })
  }
  return subs.sort((a, b) => b.monthly - a.monthly)
}

export function next(date:string,c:string,n=1){
 const d=new Date(date+'T00:00Z')
 if(['weekly','four-weekly','fortnightly'].includes(c))d.setUTCDate(d.getUTCDate()+({weekly:7,'four-weekly':28,fortnightly:14}[c]||7)*n)
 else {const day=d.getUTCDate();d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+n*({monthly:1,quarterly:3,yearly:12,'half-yearly':6}[c]||1))
 const last=new Date(d);last.setUTCMonth(last.getUTCMonth()+1);last.setUTCDate(0);d.setUTCDate(Math.min(day,last.getUTCDate()))}
 return d.toISOString().slice(0,10)
}
