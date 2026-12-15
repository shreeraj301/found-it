import { createRequire } from "node:module"
import { readFile } from "node:fs/promises"
import { dirname } from "node:path"
import { createWorker } from "tesseract.js"
import { readDocument, fromScan } from "../src/lib/statement.js"
import assert from "node:assert/strict"
const require = createRequire(import.meta.url)
const { createCanvas } = createRequire(require.resolve("pdfjs-dist"))(
  "@napi-rs/canvas",
)
const platform = {
  pdfEngine: () => import("pdfjs-dist/legacy/build/pdf.mjs"),
  canvas: () => createCanvas(1, 1),
  async optical() {
    const w = await createWorker("eng", 1, {
      cacheMethod: "none",
      langPath: dirname(
        require.resolve(
          "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
        ),
      ),
      corePath: require.resolve(
        "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
      ),
    })
    return {
      recognize: (c) => w.recognize(c.toBuffer("image/png")),
      terminate: () => w.terminate(),
    }
  },
}
async function scan(file, password = "") {
  const bytes = new Uint8Array(await readFile(file))
  return readDocument(bytes, password, () => {}, { current: true }, platform)
}
const fixture = (name) =>
  new URL("./fixtures/" + name + ".pdf", import.meta.url)
const expectedUSD = [
  ["2026-01-03", "NETFLIX", -15.49, 1484.51, "USD"],
  ["2026-01-07", "SPOTIFY", -11.99, 1472.52, "USD"],
  ["2026-01-09", "CITY MARKET", -12.5, 1460.02, "USD"],
  ["2026-01-20", "CITY MARKET REFUND", 10, 1470.02, "USD"],
]
const expectedINR = [
  ["2026-02-03", "NETFLIX", -499, 25101, "INR"],
  ["2026-02-07", "SPOTIFY", -119, 24982, "INR"],
  ["2026-02-14", "UPI CAFE", -251, 24731, "INR"],
]
const values = (page) =>
  page.rows.map((line) => {
    const [date, name, amount, balance, , currency] = JSON.parse(
      "[" + line + "]",
    )
    return [date, name, Number(amount), Number(balance), currency]
  })
const monthEnd = fromScan(
  [
    "Page opening 500.00 | Page closing 450.00 | USD",
    ...[
      "2026-01-31",
      "2026-02-01",
      "2026-02-02",
      "2026-02-03",
      "2026-02-04",
    ].map((d, i) => d + " TEST -10.00 " + (490 - 10 * i) + ".00"),
  ].join("\n"),
  1,
)
assert.equal(values(monthEnd)[0][0], "2026-01-31")
assert.equal(
  values(fromScan("24/03/26 TEST -10.00 990.00", 1))[0][0],
  "2026-03-24",
)
const conflict = fromScan(
  "Page opening 100.00 | Page closing 80.00 | USD\n2026-01-04 CAFE -10.00 80.00",
  1,
)
assert.equal(JSON.parse("[" + conflict.rows[0] + "]")[2], "")
assert.ok(conflict.review)
const shared = fromScan(
  "Page opening 100.00 | Page closing 100.00 | USD\n2026-01-04 STORE -10.00 90.00\nA123-4567 / Card\n2026-01-06 REFUND +10.00 100.00\nA123-4567 / Card",
  1,
)
assert.deepEqual(shared.rows.map(row => JSON.parse("[" + row + "]")[4]), ["A123-4567", "A123-4567"])
assert.deepEqual(values(shared).map(row => row[2]), [-10, 10])
console.log("PASS date boundaries, shared references and conflicting totals")
for (const password of ["", "wrong"])
  await assert.rejects(scan(fixture("locked"), password), {
    name: "PasswordException",
  })
console.log("PASS password prompts")
for (const [name, expected] of [
  ["usd", expectedUSD],
  ["inr", expectedINR],
  ["locked", expectedUSD],
  ["multi", expectedUSD],
]) {
  const result = await scan(fixture(name), name === "locked" ? "demo-pass" : "")
  assert.match(result.csv, /^Date,Description,Signed amount,/i)
  assert.equal(result.scans.length, name === "multi" ? 2 : 1)
  assert.equal(result.scans[0].opening, name === "inr" ? 25600 : 1500)
  assert.deepEqual(values(result.scans[0]), expected)
  if (name === "multi")
    assert.deepEqual(
      values(result.scans[1]),
      expectedUSD.map(([date, merchant, amount, balance, currency]) => [
        date.replace("01-", "02-"),
        merchant,
        amount,
        Number((balance - 29.98).toFixed(2)),
        currency,
      ]),
    )
  assert.equal(
    result.csv.split("\n").length,
    expected.length * result.scans.length + 1,
  )
  console.log("PASS", name, result.scans.length, "scanned pages")
}
await assert.rejects(scan(fixture("empty")), /No statement rows/)
console.log("PASS unreadable statement")
