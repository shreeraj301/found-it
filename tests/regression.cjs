const path = require("path"),
  fs = require("fs"),
  z = require("zlib")
const root = path.resolve(__dirname, ".."),
  ts = require(root + "/node_modules/typescript"),
  sim = fs.mkdtempSync(require("os").tmpdir() + "/found-test-")
for (const f of ["ledger.js", "flow.ts", "detect.ts", "sample.ts", "vault.ts"])
  fs.writeFileSync(
    sim + "/" + f.split(".")[0] + ".js",
    ts.transpileModule(fs.readFileSync(root + "/src/lib/" + f, "utf8"), {
      fileName: f,
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
      },
    }).outputText,
  )
const { merge, read, convert, items, next, findBalanceMismatch } = require(sim + "/flow"),
  { inspect } = require(sim + "/ledger"),
  { parseCSV } = require(sim + "/detect")
const parse = (s) => {
    const f = read(s)
    return convert(f.rows, f.map, f.dayFirst, f.positive, f.h)
  },
  decode = (x) => parse(z.gunzipSync(Buffer.from(x, "base64")).toString()),
  blank = { txns: [], status: {} },
  sum = (a) => +a.reduce((x, y) => x + y, 0).toFixed(2)
let base = {
  ...merge(blank, parseCSV(require(sim + "/sample").SAMPLE_CSV), "USD"),
  sample: true,
}
let out = {
  sample: {
    rows: base.txns.length,
    dates: items(base).map((s) => [
      s.name,
      s.nextDate,
      next(s.last.date, s.cadence),
    ]),
    gap: [...inspect(base).covered.values()][0].gaps,
    monthly: sum(items(base).map((s) => s.monthly)),
    annual: sum(items(base).map((s) => s.monthly * 12)),
    july: sum(
      items(base).flatMap((s) =>
        s.charges
          .filter((t) => t.date.startsWith("2025-07"))
          .map((t) => t.amount),
      ),
    ),
  },
  scenarios: [],
}
for (let [i, f] of require(root + "/src/scenarios.json").entries()) {
  const rows = decode(f.csv),
    d = { ...merge(blank, rows, f.currency), sample: true, scenario: i },
    r = inspect(d),
    active = items(d, r).filter((x) => !x.archived)
  let res = {
    id: i + 1,
    name: f.title,
    unit: f.currency,
    count: f.count,
    parsed: rows.length,
    merged: d.txns.length,
    start: rows[0].date,
    end: d.asof,
    active: active.length,
    total: sum(active.map((x) => x.monthly)),
    findings: r.findings.map((x) => x.type),
    names: active.map((s) => s.name),
    gaps: [...r.covered.values()][0].gaps,
    unbalanced: rows
      .filter(
        (r, i) =>
          i && Math.abs(rows[i - 1].balance - r.amount - r.balance) > 0.005,
      )
      .map((r) => r.date)
      .slice(0, 5),
    payroll: rows
      .filter((t) => /PAYROLL|SALARY/.test(t.description))
      .map((t) => t.description + " " + -t.amount)
      .slice(0, 3),
    trial: rows.filter((t) => /TRIAL|VERIFICATION/i.test(t.description)).length,
  }
  if (f.A) {
    let a = {
      ...merge(blank, decode(f.A), f.currency),
      sample: true,
      scenario: i,
    }
    let id = items(a).find((s) => s.name === "Headspace").id
    let b = merge(
      { ...a, cancelledAt: { [id]: a.asof }, status: { [id]: "cancelled" } },
      decode(f.B),
      f.currency,
    )
    res.split = [a.asof, b.txns.length, b.changes, Object.values(b.flags)]
  }
  out.scenarios.push(res)
}
out.imports = {}
for (let [key, s] of Object.entries({
  comma: 'Date;Description;Amount\n2026-01-02;Video;"12,99"',
  commaBare: "Date;Description;Amount\n2026-01-02;Video;12,99",
  multiline:
    'Date,Description,Amount\r\n2026-01-02,"Video\r\nPLUS",15.00\r\n2026-01-03,Music,4.99',
  ambiguous: "Date,Description,Amount\n04/05/2026,Video,15.00",
  ref: "Date,Description,Amount,Reference\n2026-01-02,Video,-15.00,R-1\n2026-01-03,Video REFUND,15.00,R-1",
  mixed:
    "Date,Description,Amount,Currency\n2026-01-02,Video,-15.00,USD\n2026-01-03,Music,-10.00,INR",
})) {
  let r = parse(s)
  try {
    let d = merge(blank, r, "USD")
    out.imports[key] = [
      r.length,
      d.txns.map((t) => [t.date, t.description, t.amount]),
      d.imports[0].skipped,
    ]
  } catch (e) {
    out.imports[key] = e.message
  }
}
function test(label, name, amounts, day = "03", cancel = false) {
  let data = merge(
    blank,
    amounts.map((amount, i) => ({
      amount,
      date: "2026-0" + (i + 1) + "-" + day,
      description: name,
    })),
    "USD",
  )
  if (cancel) {
    data.cancelledAt = { [items(data)[0].id]: "2026-03-30" }
  }
  let r = inspect(data)
  out[label] = {
    services: r.services.map((s) => [
      s.name,
      s.charges.length,
      s.amount,
      s.last.date,
      s.confidence,
    ]),
    findings: r.findings.map((t) => t.type),
  }
}
test("change", "NETFLIX", [10, 10, 10, 14], "03", true)
test("change2", "NETFLIX", [10, 10, 10, 14, 14], "03", true)
test("cafe", "LUNA CAFE", [8, 8])
test("prefix", "POS NETFLIX", [10, 10, 10])
test("plain", "NETFLIX", [10, 10, 10])
const src = fs.readFileSync(root + "/src/App.tsx", "utf8")
const decl = (start, end) =>
  src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)))
let defs =
  src
    .split("\n")
    .filter((x) => /^const (addDays|sum|money)=/.test(x))
    .join("\n") +
  "\n" +
  decl("function verification(", "function Verification(") +
  decl("function renewals(", "function Renewals(")
const helpers = new Function(
    "next",
    "iso",
    "unit",
    "download",
    "pay",
    "long",
    ts.transpileModule(defs, {
      compilerOptions: { target: ts.ScriptTarget.ES2022 },
    }).outputText + ";return {verification,renewals,exportICS}",
  ),
  cal = []
const { verification, renewals, exportICS } = helpers(
  next,
  require(sim + "/flow").iso,
  "USD",
  (txt) => cal.push(txt),
  require(sim + "/ledger").pay,
  (s) => s,
)
const series = [1, 2, 3, 4].map((i) => ({
  date: "2026-0" + i + "-03",
  amount: i < 4 ? 10 : 14,
  description: "NETFLIX",
}))
let canceled = merge(
    blank,
    series.concat(
      [1, 8, 9].map((i) => ({
        date: "2026-04-0" + i,
        amount: 3 + i,
        description: "POS SNACKS",
      })),
    ),
    "USD",
  ),
  svc = items(canceled)[0]
canceled.cancelledAt = { [svc.id]: "2026-03-30" }
canceled.status = { [svc.id]: "cancelled" }
let check = verification(svc, canceled)
out.verification = {
  state: check.state,
  detail: check.detail,
  amountSaved: check.amountSaved,
  actualPayment: series[3],
}
let same = renewals(items(base), base.asof, "2025-08-01", "2025-09-01")
exportICS(same)
exportICS(same)
let ids = cal.map((t) => t.split("\r\n").filter((x) => x.startsWith("UID:")))
out.calendar = {
  events: same.length,
  matchedIdentifiers: ids[0].filter((x) => ids[1].includes(x)).length,
}
let fifth = require(root + "/src/scenarios.json")[4],
  paired = {
    ...merge(blank, decode(fifth.csv), "USD"),
    sample: true,
    scenario: 4,
  }
let dup = inspect(paired).findings.filter(
  (f) => f.type === "Possible duplicate",
)
out.duplicates = {
  before: sum(items(paired).map((t) => t.monthly)),
  payments: dup.map((d) => [
    d.name,
    d.duos.length,
    d.duos.at(-1).map((t) => [t.date, t.amount, t.channel]),
  ]),
}
paired.decisions = Object.fromEntries(dup.map((d) => [d.key, "Separate plans"]))
out.duplicates.after = sum(
  items(paired)
    .filter((s) => !s.archived)
    .map((t) => t.monthly),
)
let fxRows = [10, 10, 14, 14].map((a, i) => ({
    date: "2026-0" + (i + 1) + "-03",
    description: "NETFLIX",
    amount: a * 85,
    original: a,
    fx: "USD",
  })),
  fxd = merge(blank, fxRows, "INR")
out.fx = {
  steps: items(fxd)[0].steps.map((s) => s.v),
  reportedDelta: inspect(fxd).findings[0].delta,
  settledDelta: fxRows[3].amount - fxRows[0].amount,
}
async function vaultCheck() {
  global.location = { protocol: "https:" }
  global.indexedDB = new (require("fake-indexeddb").IDBFactory)()
  const { Session } = require(sim + "/vault"),
    pass = crypto.randomUUID()
  const first = await Session.create(pass)
  await first.save({ entries: ["original"] })
  const a = await Session.unlock(pass),
    b = await Session.unlock(pass)
  await a.session.save({ entries: [...a.data.entries, "A"] })
  await require("assert").rejects(
    b.session.save({ entries: [...b.data.entries, "B"] }),
    require(sim + "/vault").Conflict,
  )
  out.afterTwoSaves = (await Session.unlock(pass)).data.entries
  const assert = require("node:assert/strict")
  assert.deepEqual(out.afterTwoSaves, ["original", "A"])
  const rotated = await Session.create(crypto.randomUUID())
  await rotated.save(a.data, a.session)
  await assert.rejects(a.session.save({}), require(sim + "/vault").Conflict)
  await rotated.erase()
  await assert.rejects(rotated.save({}), require(sim + "/vault").Conflict)
  assert.equal(out.scenarios.length, 12)
  for (const [i, x] of out.scenarios.entries()) {
    assert.equal(x.count, x.parsed)
    assert.equal(x.count, x.merged)
    assert.equal(x.active, [6, 10, 7, 5, 3, 2, 2, 3, 6, 6, 4, 11][i])
    assert.deepEqual(x.unbalanced, i === 10 ? ["2026-01-01"] : [])
    if (x.split) {
      assert.equal(x.split[1], x.count)
      assert.equal(x.split[3].length, 1)
    }
  }
  // The signed amount column produced by PDF import has a fixed sign convention.
  assert.equal(parse("Date,Description,Signed amount\n2026-01-09,Refund,10.00")[0].amount, -10)
  assert.equal(parse("Date,Description,Debit\n2026-01-09,Coffee,10.00")[0].amount, 10)
  const checked = parse("Date,Description,Signed amount,Balance\n2026-01-01,Fee,-10,90\n2026-01-02,Refund,10,100")
  assert.equal(findBalanceMismatch(checked, 100), undefined)
  assert.equal(findBalanceMismatch(checked, 101), checked[0])
  checked[1].balance = 110
  assert.equal(findBalanceMismatch(checked, 100), checked[1])
  assert.equal(out.sample.monthly, 168.53)
  assert.equal(out.sample.annual, 2022.4)
  assert.equal(out.sample.july, 156.95)
  assert.equal(out.sample.gap.length, 0)
  assert.equal(
    out.sample.dates.find((x) => x[0] === "Netflix")[1],
    "2025-08-03",
  )
  assert.equal(next("2024-01-31", "monthly"), "2024-02-29")
  assert.equal(next("2024-01-31", "monthly", 2), "2024-03-31")
  assert.equal(out.calendar.matchedIdentifiers, 6)
  assert.equal(out.verification.amountSaved, 0)
  assert.equal(out.verification.state, "Charged again")
  assert.equal(out.change.services[0][1], 4)
  assert(out.change.findings.includes("After cancellation"))
  assert.equal(out.fx.reportedDelta, 340)
  assert.equal(out.duplicates.after, 62.97)
  assert.equal(out.cafe.services.length, 0)
  assert.equal(out.prefix.services.length, 1)
  assert.equal(out.imports.comma[1][0][2], 12.99)
  assert.equal(out.imports.commaBare[1][0][2], 12.99)
  assert.equal(out.imports.multiline[0], 2)
  assert.equal(out.imports.ref[1].length, 2)
  assert.equal(sum(out.imports.ref[1].map((x) => x[2])), 0)
  assert.match(out.imports.mixed, /currency/)
  assert.throws(() => merge(base, base.txns, "USD"), /Already imported/)
  assert.equal(
    read("Date,Description,Amount\n04/05/2025,Video,15").ambiguous,
    true,
  )
  assert.equal(
    parse('Date,Description,Amount\n2025-01-01,Example,"1,23,456.78"')[0]
      .amount,
    123456.78,
  )
  console.log(
    "PASS: full scenarios, staged imports, money, schedules, refunds, FX, splits, cancellation checks, calendar exports and conflicting vault writes",
  )
}
vaultCheck().finally(() => fs.rmSync(sim, { recursive: true, force: true }))
