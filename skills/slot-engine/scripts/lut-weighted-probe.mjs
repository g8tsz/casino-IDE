#!/usr/bin/env node
/**
 * LUT-weighted stats for a Stake/Slot Engine publish_files directory.
 * Measure AFTER optimize+sync. Do not use raw simulation logs for hit rates.
 *
 *   node lut-weighted-probe.mjs <dir>
 *
 * 100k books: iterate + slim (id / payout / event types). Do not keep full
 * event graphs in RAM. Zstd frames use books_io iterateBooksZst (false-split merge).
 */
import fs from "node:fs"
import path from "node:path"
import { flattenEvent, iterateBooksZst, readLut } from "./books_io.mjs"

function slimBook(book) {
  return {
    id: Number(book.id),
    payoutMultiplier: Number(book.payoutMultiplier) || 0,
    criteria: book.criteria,
    events: (book.events || []).map((e) => ({ type: flattenEvent(e).type })),
  }
}

function loadBooks(bookPath) {
  const byId = new Map()
  if (bookPath.endsWith(".zst")) {
    for (const book of iterateBooksZst(bookPath)) {
      byId.set(Number(book.id), slimBook(book))
    }
    return byId
  }
  for (const line of fs.readFileSync(bookPath, "utf8").split("\n")) {
    if (!line.trim()) continue
    const book = slimBook(JSON.parse(line))
    byId.set(book.id, book)
  }
  return byId
}

const QUIET = new Set([
  "reveal",
  "finalWin",
  "setWin",
  "setTotalWin",
  "roundResult",
])

function eventTypes(book) {
  return (book.events || []).map((e) => flattenEvent(e).type).filter(Boolean)
}

function hasVisible(book) {
  return eventTypes(book).some((t) => !QUIET.has(t))
}

function criteriaOf(book) {
  const c = book.criteria
  if (c == null || c === "") return "(none)"
  return String(c)
}

function main() {
  const dir = path.resolve(process.argv[2] || ".")
  if (!fs.existsSync(dir)) {
    console.error("dir not found:", dir)
    process.exit(1)
  }
  const luts = fs.readdirSync(dir).filter((f) => /^lookUpTable_.+_0\.csv$/.test(f))
  if (!luts.length) {
    console.error("no lookUpTable_*_0.csv in", dir)
    process.exit(1)
  }

  let failed = 0
  for (const lutName of luts.sort()) {
    const mode = lutName.replace(/^lookUpTable_/, "").replace(/_0\.csv$/, "")
    const lutPath = path.join(dir, lutName)
    const bookPathZst = path.join(dir, `books_${mode}.jsonl.zst`)
    const bookPathJsonl = path.join(dir, `books_${mode}.jsonl`)
    const bookPath = fs.existsSync(bookPathZst)
      ? bookPathZst
      : fs.existsSync(bookPathJsonl)
        ? bookPathJsonl
        : null
    if (!bookPath) {
      console.error(`[${mode}] missing books`)
      failed++
      continue
    }

    const byId = loadBooks(bookPath)
    const lut = readLut(lutPath)

    let wSum = 0n
    let wPay = 0n
    let wZero = 0n
    let wNothing = 0n
    let mismatch = 0
    const crit = new Map()
    const types = new Map()

    for (const row of lut) {
      const book = byId.get(row.id)
      if (!book) {
        mismatch++
        continue
      }
      const pay = Number(book.payoutMultiplier) || 0
      if (pay !== row.payout) mismatch++
      const w = row.weight
      wSum += w
      wPay += w * BigInt(pay)
      if (pay === 0) wZero += w
      const visible = hasVisible(book)
      if (pay === 0 && !visible) wNothing += w
      const ck = criteriaOf(book)
      crit.set(ck, (crit.get(ck) || 0n) + w)
      for (const t of new Set(eventTypes(book))) {
        types.set(t, (types.get(t) || 0n) + w)
      }
    }

    if (wSum === 0n) {
      console.error(`[${mode}] zero LUT weight`)
      failed++
      continue
    }

    const rtp = Number(wPay) / Number(wSum) / 100
    const hit = 1 - Number(wZero) / Number(wSum)
    const dead = Number(wNothing) / Number(wSum)
    console.log(`\n[${mode}] books=${byId.size} lut=${lut.length} mismatch=${mismatch}`)
    console.log(`  RTP (LUT-weighted)     ${(rtp * 100).toFixed(4)}%`)
    console.log(`  any-pay hit rate       ${(hit * 100).toFixed(3)}%   (1 in ${(1 / hit).toFixed(2)})`)
    console.log(`  nothing happened       ${(dead * 100).toFixed(3)}%   (zero pay + no extra events)`)
    console.log("  criteria (weighted share):")
    const critRows = [...crit.entries()].sort((a, b) => (a[1] < b[1] ? 1 : -1))
    for (const [k, w] of critRows) {
      const p = Number(w) / Number(wSum)
      const hr = p > 0 ? (1 / p).toFixed(1) : "inf"
      console.log(`    ${k.padEnd(16)} ${(p * 100).toFixed(3)}%   1 in ${hr}`)
    }
    console.log("  event types present (weighted share of rounds):")
    const typeRows = [...types.entries()].sort((a, b) => (a[1] < b[1] ? 1 : -1))
    for (const [k, w] of typeRows.slice(0, 20)) {
      const p = Number(w) / Number(wSum)
      console.log(`    ${k.padEnd(24)} ${(p * 100).toFixed(3)}%`)
    }
    if (mismatch) {
      console.error(`  FAIL: ${mismatch} missing ids or payout mismatches — regenerate, do not edit files`)
      failed++
    }
  }

  console.log("")
  if (failed) process.exit(1)
}

main()
