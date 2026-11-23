/**
 * Copy into the math root as verify_books.mjs and fill replayBook().
 *
 * MUST import this game's frontend pay/rules module — do not duplicate LINE_PAY.
 * MUST load book-events.txt allowlist.
 *
 *   node ./verify_books.mjs [publish_files_dir]
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { flattenBook, loadAllowlist, readBooksZst, readLut } from "./books_io.mjs"
// import { replayRound } from "../frontend/js/rules.js"  // REQUIRED: this game's pays

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/** Mode names must match index.json / FE. Replace. */
export const PUBLISH_MODES = ["base"]

/**
 * Replay one flattened book with THE FRONTEND RULES.
 * Return string[] errors. Must compute the same purse as payoutMultiplier.
 */
export function replayBook(book, _mode) {
  const errors = []
  const events = book.events || []
  if (!events.length) errors.push("no events")
  const types = events.map((e) => e.type)
  if (types[0] && types[0] !== "reveal" && types[0] !== "raceStart") {
    // allow mechanic-first events; still require a board somewhere
  }
  const last = events[events.length - 1]
  if (!last || last.type !== "finalWin") errors.push("last event must be finalWin")
  else if (last.amount !== book.payoutMultiplier) {
    errors.push(`finalWin ${last.amount} != payoutMultiplier ${book.payoutMultiplier}`)
  }
  const after = events.findIndex((e) => e.type === "finalWin")
  if (after >= 0 && after !== events.length - 1) errors.push("events after finalWin")
  for (let i = 0; i < events.length; i++) {
    if (events[i].index != null && events[i].index !== i) errors.push(`index ${events[i].index} != ${i}`)
  }
  // TODO: call FE evaluate on boards / lines / tumble and compare purse to book.payoutMultiplier
  return errors
}

export function verifyPublishDir(dir, { sampleLimit = 24, allowlistPath } = {}) {
  const allow = loadAllowlist(allowlistPath || path.join(__dirname, "book-events.txt"))
  let bad = 0
  const samples = []
  for (const mode of PUBLISH_MODES) {
    const bookPath = path.join(dir, `books_${mode}.jsonl.zst`)
    const lutPath = path.join(dir, `lookUpTable_${mode}_0.csv`)
    if (!fs.existsSync(bookPath) || !fs.existsSync(lutPath)) {
      bad++
      samples.push(`[${mode}] missing books or LUT`)
      continue
    }
    const books = readBooksZst(bookPath).map(flattenBook)
    const lut = readLut(lutPath)
    const byId = new Map(books.map((b) => [b.id, b]))
    if (lut.length !== books.length) samples.push(`[${mode}] LUT ${lut.length} != books ${books.length}`)
    for (const row of lut) {
      const book = byId.get(row.id)
      if (!book) {
        bad++
        if (samples.length < sampleLimit) samples.push(`[${mode}] LUT id ${row.id} has no book`)
        continue
      }
      if (row.payout !== book.payoutMultiplier) {
        bad++
        if (samples.length < sampleLimit) {
          samples.push(`[${mode}] book ${row.id} LUT ${row.payout} != ${book.payoutMultiplier}`)
        }
      }
      for (const e of book.events || []) {
        if (allow && e.type && !allow.has(e.type)) {
          bad++
          if (samples.length < sampleLimit) samples.push(`[${mode}] book ${book.id} unknown event ${e.type}`)
        }
      }
      const errs = replayBook(book, mode)
      if (errs.length) {
        bad += errs.length
        for (const err of errs) {
          if (samples.length < sampleLimit) samples.push(`[${mode}] book ${book.id}: ${err}`)
        }
      }
    }
  }
  if (bad) {
    console.error(`FAIL — ${bad} issue(s)`)
    for (const s of samples) console.error("  " + s)
    process.exit(1)
  }
  console.log("OK — LUT/book payouts match; allowlist; finalWin; replay")
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] || path.join(__dirname, "library", "publish_files")
  verifyPublishDir(dir)
}
