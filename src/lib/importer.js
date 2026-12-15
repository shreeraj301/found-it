import { createWorker } from "tesseract.js"
import { readDocument } from "./statement.js"
export { fromScan } from "./statement.js"
const blob = (...parts) =>
  URL.createObjectURL(new Blob(parts, { type: "text/javascript" }))
import pdfURL from "pdfjs-dist/build/pdf.min.mjs?url"
import readerURL from "pdfjs-dist/build/pdf.worker.min.mjs?url"
import coreURL from "tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url"
import workerURL from "tesseract.js/dist/worker.min.js?url"
import modelURL from "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url"

let engine
async function pdfEngine() {
  if (!engine) {
    const base = pdfURL
    engine = await import(/* @vite-ignore */ base)
    engine.GlobalWorkerOptions.workerSrc = readerURL
  }
  return engine
}
async function optical() {
  const absolute = (path) => JSON.stringify(new URL(path, location.origin).href)
  const url = blob(
    'const nativeFetch=self.fetch.bind(self);self.fetch=(resource,opts)=>nativeFetch(String(resource).endsWith("/eng.traineddata.gz")?' +
      absolute(modelURL) +
      ":resource,opts);importScripts(" +
      absolute(coreURL) +
      "," +
      absolute(workerURL) +
      ");",
  )
  try {
    return await createWorker("eng", 1, {
      workerPath: url,
      workerBlobURL: false,
      cacheMethod: "none",
      errorHandler: () => {},
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}
export function processFile(bytes, password, progress, live) {
  return readDocument(bytes, password, progress, live, {
    pdfEngine,
    optical,
    canvas: () => document.createElement("canvas"),
  })
}
