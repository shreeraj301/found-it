import { extract, statementHeader } from "./pdf.js"
const quote = (r) =>
  r.map((x) => '"' + String(x ?? "").replaceAll('"', '""') + '"').join(",")
const num = (x) => Math.round(100 * Number(x.replace(/[,+() ]/g, "")))
function normalize(x, dayFirst = false) {
  if (/^\d{4}[-/]/.test(x)) return x.replaceAll("/", "-")
  let [d, m, y] = x.split(/[-/. ]/)
  if (x.includes("/") && !dayFirst && Number(d) <= 12) [d, m] = [m, d]
  if (/[A-Za-z]/.test(m))
    m = (
      "0" +
      ("JanFebMarAprMayJunJulAugSepOctNovDec".indexOf(m) / 3 + 1)
    ).slice(-2)
  return [y.length === 2 ? "20" + y : y, m, d].join("-")
}
const pattern =
  /^(?:\d{4}[-/]\d\d[-/]\d\d|\d\d[-/. ](?:\d\d|[A-Z][a-z]{2})[-/. ]\d{4})$/
function parsePage(a) {
  let info = a
    .join(" ")
    .match(
      /Page opening ([\d,.-]+)\s*\|\s*Page closing ([\d,.-]+)\s*\|\s*([A-Z]{3})/,
    )
  if (!info) return
  let prev = num(info[1]),
    first = a.indexOf("RUNNING BALANCE"),
    result = []
  if (first < 0) return
  let i = first + 1
  const dayFirst = a.some((text) => /^(?:1[3-9]|2\d|3[01])\/\d{2}\//.test(text))
  while (pattern.test(a[i])) {
    let j = i + 1
    while (
      j < a.length &&
      !pattern.test(a[j]) &&
      !/^[+-]?\(?[\d,]+\.\d{2}\)?$/.test(a[j])
    )
      j++
    if (!a[j + 1]) return
    let balance = num(a[j + 1]),
      cost = balance - prev
    if (Math.abs(cost) !== Math.abs(num(a[j]))) return
    let k = i + 2
    while (k < j && !/^[A-Z]\d+-\d+$/.test(a[k])) k++
    if (k >= j) return
    let [ref, rail = "", extra = ""] = a
      .slice(k, j)
      .join(" ")
      .split(/\s+\/\s+/)
    let [fx, v, , rate] = extra.split(" ")
    result.push(
      quote([
        normalize(a[i], dayFirst),
        a.slice(i + 1, k).join(" "),
        cost / 100,
        balance / 100,
        ref,
        info[3],
        rail,
        v,
        fx,
        rate,
      ]),
    )
    prev = balance
    i = j + 2
  }
  if (prev === num(info[2]) && result.length) return result
}
export function fromScan(raw, pg) {
  let arr = [],
    ccy = raw.match(/\b(INR|USD|GBP|EUR|CAD|AUD)\b/i)?.[1].toUpperCase() || ""
  let prev = raw.match(/Page opening\s*(-?[\d,. ]+)/i)?.[1],
    opening = prev ? num(prev) : NaN
  let closing = raw.match(/Page closing\s*(-?[\d,. ]+)/i)?.[1]
  if (!prev && /PART\s*1\s*\//i.test(raw)) {
    let first = raw.match(/(?:PRIOR|PREVIOUS) MONTH CLOSING\s+[A-Z]{3}\s+([\d,.]+)/i)
    if (first) opening = num(first[1])
  }
  const dayFirst = /^\s*(?:1[3-9]|2\d|3[01])\/\d{2}\//m.test(raw)
  let review = 0
  for (let line of raw.split("\n")) {
    let m = line
      .trim()
      .replace(/(\d),\s+(?=\d{3}[.,])/g, "$1,")
      .match(
        /^(\d{4}[-/]\d\d[-/]\d\d|\d\d[-/. ](?:\d\d|[A-Z][a-z]{2})[-/. ]\d{2,4})\s+(.+?)\s+(\S+)\s+(\S+)$/,
      )
    if (m) {
      let [, d, desc, amount, balance] = m
      let day = normalize(d, dayFirst)
      let fix = (x) =>
        x.replace(/[:;,](\d\d)$/, "••$1")
          .replace("••", ".")
          .replace(/[Oo]/g, "0")
      let v = num(fix(amount)),
        b = /\.\d\d$/.test(fix(balance)) ? num(fix(balance)) : NaN
      arr.push({ day, desc, amount, v, b })
    } else if (arr.length && /^[A-Z][\w.]+[-.]\d{4,}/i.test(line)) {
      let [ref, rail] = line.trim().split(/\s*\/\s*/)
      let item = arr.at(-1)
      item.ref = ref.replace(/_/g, "").replace(/^([A-Z])[Oo]/, "$10")
      item.rail = rail?.replace(/Card\s*[-+»=•]\s*/i, "Card • ")
    }
  }
  // Keep the dates and references as printed, including month boundaries and shared refund IDs.
  let rows = arr.map(({ day, desc, amount, v, b, ref, rail }, i) => {
    let p = arr[i - 1]?.b ?? opening,
      n = arr[i + 1],
      end = n ? n.b : closing ? num(closing) : NaN
    let candidates =
      Number.isFinite(p) && Number.isFinite(v)
        ? [p + Math.abs(v), p - Math.abs(v)].filter((t) =>
            n ? Math.abs(end - t) === Math.abs(n.v) : end === t,
          )
        : []
    if (!Number.isFinite(b) && candidates.length === 1) {
      b = candidates[0]
      arr[i].b = b
      review++
    }
    let signed = b - p
    if (!Number.isFinite(signed) && Number.isFinite(v) && /^[+(-]/.test(amount))
      signed = amount.startsWith("(") ? -v : v
    // A conflict must be resolved in review before the debit can affect a total.
    if (
      !Number.isFinite(v) ||
      Math.abs(signed) !== Math.abs(v) ||
      (signed > 0 && /^[-(]/.test(amount)) ||
      (signed < 0 && amount.startsWith("+"))
    ) {
      signed = NaN
      review++
    }
    if (!n && closing && b !== end) review++
    if (!Number.isFinite(b) || isNaN(Date.parse(day))) review++
    return quote([
      day,
      desc,
      Number.isFinite(signed) ? signed / 100 : "",
      Number.isFinite(b) ? b / 100 : "",
      ref,
      ccy,
      rail,
      "",
      "",
      "",
    ])
  })
  return { pg, rows, review, raw, opening: Number.isFinite(opening) ? opening / 100 : undefined }
}
export async function readDocument(
  bytes,
  password,
  progress,
  live,
  { pdfEngine, optical, canvas },
) {
  try {
    return { csv: await extract(bytes) }
  } catch {}
  const pdf = await pdfEngine(),
    task = pdf.getDocument({
      data: bytes,
      password,
      isEvalSupported: false,
      useWorkerFetch: false,
      disableFontFace: true,
    })
  let worker
  try {
    const doc = await task.promise,
      rows = [statementHeader],
      scans = []
    if (doc.numPages > 350)
      throw Error("Choose a document with at most 350 pages.")
    for (let i = 1; i <= doc.numPages; i++) {
      if (!live.current) throw Error("Stopped.")
      progress("Reading page " + i + " of " + doc.numPages)
      let page = await doc.getPage(i),
        a = (await page.getTextContent()).items
          .map((x) => x.str?.trim())
          .filter(Boolean)
      let list = parsePage(
        a.flatMap((v, j) =>
          /^\d\d$/.test(v) &&
          /^[A-Z][a-z]{2}$/.test(a[j + 1]) &&
          /^\d{2,4}$/.test(a[j + 2])
            ? [
                v +
                  " " +
                  a[j + 1] +
                  " " +
                  (a[j + 2].length === 2 ? "20" : "") +
                  a[j + 2],
              ]
            : (/^[A-Z][a-z]{2}$/.test(v) && /^\d\d$/.test(a[j - 1])) ||
                (/^\d{2,4}$/.test(v) && /^[A-Z][a-z]{2}$/.test(a[j - 1]))
              ? []
              : [v],
        ),
      )
      if (list) {
        rows.push(...list)
        page.cleanup()
        continue
      }
      const c = canvas(),
        v = page.getViewport({
          scale: Math.min(
            2.35,
            Math.sqrt(5300000 / (page.view[2] * page.view[3])),
          ),
        })
      if (v.width * v.height > 6500000) throw Error("Page is too large.")
      c.width = v.width
      c.height = v.height
      await page.render({ canvasContext: c.getContext("2d"), viewport: v })
        .promise
      if (!live.current) throw Error("Stopped.")
      progress("Recognising text on page " + i + " of " + doc.numPages)
      worker ??= await optical()
      const { data } = await worker.recognize(c)
      c.width = c.height = 0
      if (!live.current) throw Error("Stopped.")
      let scan = fromScan(data.text, i)
      scans.push(scan)
      rows.push(...scan.rows)
      page.cleanup()
    }
    if (rows.length === 1)
      throw Error(
        "No statement rows were recognised. Try a clearer scan or a CSV.",
      )
    return { csv: rows.join("\n"), scans }
  } finally {
    await worker?.terminate()
    await task.destroy()
  }
}
