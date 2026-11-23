// Reads a math publish folder (index.json + lookUpTable_*.csv) and works out the numbers, Stake checks and fun rules.
// Lookup rows are: id, weight, payout x100 (1150 = 11.5x the base bet).
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"

export const BUCKETS = [
  { key: "0", label: "Nothing", lo: 0, hi: 0 },
  { key: "<1", label: "Under 1x", lo: 0.000001, hi: 1 },
  { key: "1-2", label: "1x to 2x", lo: 1, hi: 2 },
  { key: "2-5", label: "2x to 5x", lo: 2, hi: 5 },
  { key: "5-10", label: "5x to 10x", lo: 5, hi: 10 },
  { key: "10-20", label: "10x to 20x", lo: 10, hi: 20 },
  { key: "20-50", label: "20x to 50x", lo: 20, hi: 50 },
  { key: "50-100", label: "50x to 100x", lo: 50, hi: 100 },
  { key: "100-500", label: "100x to 500x", lo: 100, hi: 500 },
  { key: "500-1000", label: "500x to 1,000x", lo: 500, hi: 1000 },
  { key: "1000-5000", label: "1,000x to 5,000x", lo: 1000, hi: 5000 },
  { key: "5000+", label: "5,000x and up", lo: 5000, hi: Infinity },
]
export const DEFAULT_FUN = {
  hitMin: 0.18, hitMax: 0.45,        // spins: share of rounds that pay anything
  evenOneIn: 8,                      // spins: a win of the bet or more at least 1 in N
  tenOneIn: 250,                     // spins: 10x or more at least 1 in N
  hundredOneIn: 6000,                // spins: 100x or more at least 1 in N
  maxSpinOneIn: 25_000_000,          // spins: max win no rarer than 1 in N
  maxBuyOneIn: 2_500_000,            // buys: max win no rarer than 1 in N
  topHeavyMax: 0.25,                 // share of RTP from wins of 1,000x and up
  crumbsMax: 0.20,                   // spins: share of RTP from wins under 1x
  buyZeroMax: 0.05,                  // buys: share of rounds that pay nothing
  buyBackMin: 0.25,                  // buys: share of rounds that pay the cost back or more
  stdMin: 3, stdMax: 80,             // spins: swing (standard deviation, in bets)
}

const cache = new Map()
const PLAIN = /^\d+$/
// The payout column of a lookup table as one fingerprint, to compare two tables without holding them in memory.
async function payoutPrint(file) {
  let h = 2166136261, n = 0
  for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!line) continue
    const v = line.slice(line.lastIndexOf(",") + 1).trim()
    for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 16777619) }
    h ^= 44; h = Math.imul(h, 16777619); n++
  }
  return n + ":" + (h >>> 0)
}
// lookUpTableSegmented_<mode>.csv from the Slot Engine build: id, criteria, base game win, free game win.
async function readSegments(file) {
  const rows = []
  for await (const line of readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })) {
    if (!line) continue
    const p = line.split(",")
    rows[Number(p[0])] = { bonus: Number(p[3]) > 0 || /free|bonus/i.test(p[1]), base: Number(p[2]) || 0, free: Number(p[3]) || 0 }
  }
  return rows
}
async function readTable(file, cost, segFile) {
  const st = fs.statSync(file)
  const seg = segFile && fs.existsSync(segFile) ? await readSegments(segFile) : null
  let bonusW = 0, freePay = 0, segPay = 0
  const key = file + "|" + st.mtimeMs + "|" + st.size + "|" + cost + "|" + (seg ? fs.statSync(segFile).mtimeMs : "")
  if (cache.has(key)) return cache.get(key)
  let rows = 0, W = 0, sum = 0, sumSq = 0, max = 0, maxW = 0, hitW = 0, backW = 0, evenW = 0, tenW = 0, hundredW = 0
  let idsOk = true, firstId = null, stepOk = true, weightsOk = true, badLines = 0, paysSomething = false
  const bucketW = BUCKETS.map(() => 0), bucketPay = BUCKETS.map(() => 0)
  const rl = readline.createInterface({ input: fs.createReadStream(file), crlfDelay: Infinity })
  for await (const line of rl) {
    if (!line) continue
    const parts = line.split(",")
    const id = Number(parts[0]), w = Number(parts[1]), raw = Number(parts[2])
    // Engine wants three plain base-10 unsigned integers per row: no spaces, signs or decimal points.
    if (parts.length !== 3 || !PLAIN.test(parts[0]) || !PLAIN.test(parts[1]) || !PLAIN.test(parts[2])) { badLines++; if (!Number.isFinite(id) || !Number.isFinite(w) || !Number.isFinite(raw)) continue }
    if (firstId === null) firstId = id
    if (id !== firstId + rows) idsOk = false
    if (!Number.isInteger(w) || w < 0) weightsOk = false
    if (w > 0 && raw > 0) paysSomething = true
    if (raw % 10 !== 0) stepOk = false
    const sg = seg?.[id]
    if (sg) { if (sg.bonus) bonusW += w; freePay += w * sg.free; segPay += w * (sg.base + sg.free) }
    rows++
    const x = raw / 100
    W += w; sum += w * x; sumSq += w * x * x
    if (x > max) { max = x; maxW = w } else if (x === max) maxW += w
    if (x > 0) hitW += w
    if (x >= cost) backW += w
    if (x >= 1) evenW += w
    if (x >= 10) tenW += w
    if (x >= 100) hundredW += w
    const b = x === 0 ? 0 : BUCKETS.findIndex((k, i) => i > 0 && x >= k.lo && x < k.hi)
    bucketW[b] += w; bucketPay[b] += w * x
  }
  const mean = W ? sum / W : 0
  const variance = W ? sumSq / W - mean * mean : 0
  const out = {
    rows, totalWeight: W, rtp: W ? mean / cost : 0, maxWin: max, maxProb: W ? maxW / W : 0,
    hitRate: W ? hitW / W : 0, backRate: W ? backW / W : 0, evenRate: W ? evenW / W : 0, tenRate: W ? tenW / W : 0, hundredRate: W ? hundredW / W : 0,
    std: Math.sqrt(Math.max(variance, 0)) / cost,
    buckets: BUCKETS.map((b, i) => ({ key: b.key, label: b.label, prob: W ? bucketW[i] / W : 0, rtpShare: sum ? bucketPay[i] / sum : 0 })),
    idsOk: idsOk && firstId === 0, firstId, stepOk, weightsOk, badLines, paysSomething,
    bonusRate: seg && W ? bonusW / W : null, bonusShare: seg && segPay ? freePay / segPay : null,
  }
  cache.set(key, out)
  return out
}

const pct = (v, d = 3) => (v * 100).toFixed(d) + "%"
const oneIn = p => p > 0 ? "1 in " + (1 / p >= 100 ? Math.round(1 / p).toLocaleString("en-US") : (1 / p).toFixed(1)) : "never"

export async function analyze(publishDir, funOverrides, buildDirs = []) {
  const fun = { ...DEFAULT_FUN, ...(funOverrides || {}) }
  const result = { dir: publishDir, modes: [], stake: [], fun: [], ok: false, error: null, fun_thresholds: fun }
  const check = (list, id, label, pass, detail, mode) => list.push({ id, label, pass: !!pass, detail: detail || "", mode: mode || "" })
  let index
  try { index = JSON.parse(fs.readFileSync(path.join(publishDir, "index.json"), "utf8")) }
  catch (e) { result.error = "index.json could not be read: " + e.message; return result }
  const modes = Array.isArray(index.modes) ? index.modes : []
  check(result.stake, "index", "index.json lists the modes", modes.length > 0, modes.length + " modes")
  check(result.stake, "mode-count", "20 modes or fewer", modes.length <= 20, modes.length + " modes (more needs an exception from Engine Support)")
  const names = modes.map(m => m.name)
  check(result.stake, "mode-names", "Mode names are unique, ignoring case", new Set(names.map(n => String(n).toLowerCase())).size === names.length, names.join(", "))
  const badNames = names.filter(n => typeof n !== "string" || !/^[A-Za-z0-9_-]{1,32}$/.test(n))
  check(result.stake, "mode-name-format", "Mode names use letters, digits, - and _, 32 characters at most", !badNames.length, badNames.length ? "not allowed: " + badNames.join(", ") : "")
  const badEnd = modes.filter(m => m.endRound !== undefined && !["no_change", "never", "always"].includes(m.endRound))
  if (modes.some(m => m.endRound !== undefined)) check(result.stake, "end-round", "endRound is no_change, never or always", !badEnd.length, modes.filter(m => m.endRound !== undefined).map(m => `${m.name}: ${m.endRound}`).join(", "))
  check(result.stake, "base-mode", "There is a 1x mode", modes.some(m => Number(m.cost) === 1), "costs: " + modes.map(m => m.cost + "x").join(", "))

  for (const m of modes) {
    const cost = Number(m.cost) || 1
    const tableFile = path.join(publishDir, m.weights || "")
    const booksFile = path.join(publishDir, m.events || "")
    const mode = { name: m.name, cost, kind: cost > 2 ? "buy" : "spin", weights: m.weights, events: m.events, missing: [] }
    if (!m.weights || !fs.existsSync(tableFile)) mode.missing.push(m.weights || "weights file")
    if (!m.events || !fs.existsSync(booksFile)) mode.missing.push(m.events || "books file")
    else {
      mode.booksBytes = fs.statSync(booksFile).size
      if (!mode.booksBytes) mode.missing.push(m.events + " is empty")
      if (mode.booksBytes >= 2 ** 32 - 1) mode.missing.push(m.events + " is 4 GiB or larger (the limit for one game-logic file)")
      if (!/\.(jsonl\.zst|jsonl\.zstd|zst|zstd|jsonl)$/i.test(m.events)) mode.missing.push(m.events + " must be .jsonl.zst (or .jsonl)")
    }
    const segFile = [...buildDirs, publishDir, path.dirname(publishDir)].map(d => path.join(d, `lookUpTableSegmented_${m.name}.csv`)).find(f => fs.existsSync(f))
    if (m.weights && fs.existsSync(tableFile)) Object.assign(mode, await readTable(tableFile, cost, segFile))
    // Math SDK trap: publish_files/lookUpTable_<mode>_0.csv is not rewritten when simulations are re-run, so it can
    // describe the previous books. The freshly simulated table sits in ../lookup_tables.
    const fresh = [path.join(publishDir, "..", "lookup_tables", `lookUpTable_${m.name}.csv`), ...buildDirs.map(d => path.join(d, "lookup_tables", `lookUpTable_${m.name}.csv`))].find(f => fs.existsSync(f))
    if (fresh && mode.rows) { try { mode.stale = (await payoutPrint(fresh)) !== (await payoutPrint(tableFile)) } catch {} }
    result.modes.push(mode)
  }
  const withTable = result.modes.filter(m => m.rows)
  check(result.stake, "files", "Every mode has its lookup table and books", result.modes.every(m => !m.missing.length),
    result.modes.filter(m => m.missing.length).map(m => m.name + ": " + m.missing.join(", ")).join("; ") || "all present")
  for (const m of withTable) {
    check(result.stake, "rtp-band", "RTP between 90% and 98%", m.rtp >= 0.9 && m.rtp <= 0.98, pct(m.rtp), m.name)
    check(result.stake, "ids", "Book ids start at 0 with no gaps (Math SDK format check)", m.idsOk, m.idsOk ? m.rows.toLocaleString("en-US") + " rows" : "first id " + m.firstId, m.name)
    check(result.stake, "step", "Payouts are in steps of 0.1x", m.stepOk, m.stepOk ? "" : "a payout is not a multiple of 10", m.name)
    check(result.stake, "weights", "Rows are three plain whole numbers; weights are 0 or more", m.weightsOk && !m.badLines, m.badLines ? m.badLines + " rows with spaces, decimals or missing values" : "", m.name)
    check(result.stake, "pays", "At least one round that can be dealt pays something", m.paysSomething && m.totalWeight > 0, m.totalWeight > 0 ? (m.paysSomething ? "" : "every round with a weight pays 0: Engine rejects the mode") : "all weights are 0", m.name)
    check(result.stake, "cost", "Cost is 1 or more", m.cost >= 1, m.cost + "x", m.name)
    if (m.stale !== undefined) check(result.stake, "stale", "Optimized table matches the latest simulation", !m.stale, m.stale ? "the published table's payouts differ from lookup_tables/: re-run the optimization (or delete the old _0.csv), or publishing fails" : "", m.name)
  }
  if (withTable.length > 1) {
    const rtps = withTable.map(m => m.rtp), spread = Math.max(...rtps) - Math.min(...rtps)
    check(result.stake, "spread", "Modes are within 0.5% of each other", spread <= 0.005 + 1e-9, "spread " + pct(spread))
  }

  for (const m of withTable) {
    const add = (id, label, pass, detail) => check(result.fun, id, label, pass, detail, m.name)
    if (m.kind === "spin") {
      add("hit", `Pays something ${pct(fun.hitMin, 0)} to ${pct(fun.hitMax, 0)} of the time`, m.hitRate >= fun.hitMin && m.hitRate <= fun.hitMax, pct(m.hitRate, 1))
      add("even", `Wins the bet back or more at least 1 in ${fun.evenOneIn}`, m.evenRate >= 1 / fun.evenOneIn, oneIn(m.evenRate))
      add("ten", `A 10x win at least 1 in ${fun.tenOneIn}`, m.tenRate >= 1 / fun.tenOneIn, oneIn(m.tenRate))
      add("hundred", `A 100x win at least 1 in ${fun.hundredOneIn.toLocaleString("en-US")}`, m.hundredRate >= 1 / fun.hundredOneIn, oneIn(m.hundredRate))
      add("max", `Max win no rarer than 1 in ${fun.maxSpinOneIn.toLocaleString("en-US")}`, m.maxProb >= 1 / fun.maxSpinOneIn, oneIn(m.maxProb))
      add("crumbs", `No more than ${pct(fun.crumbsMax, 0)} of the return from wins under 1x`, m.buckets[1].rtpShare <= fun.crumbsMax, pct(m.buckets[1].rtpShare, 1))
      add("swing", `Swing between ${fun.stdMin} and ${fun.stdMax} bets`, m.std >= fun.stdMin && m.std <= fun.stdMax, m.std.toFixed(1) + " bets")
    } else {
      add("buy-zero", `Pays nothing no more than ${pct(fun.buyZeroMax, 0)} of the time`, 1 - m.hitRate <= fun.buyZeroMax, pct(1 - m.hitRate, 1))
      add("buy-back", `Pays the cost back at least ${pct(fun.buyBackMin, 0)} of the time`, m.backRate >= fun.buyBackMin, pct(m.backRate, 1))
      add("max", `Max win no rarer than 1 in ${fun.maxBuyOneIn.toLocaleString("en-US")}`, m.maxProb >= 1 / fun.maxBuyOneIn, oneIn(m.maxProb))
    }
    if (m.kind === "spin") {
      const top = m.buckets.slice(10).reduce((a, b) => a + b.rtpShare, 0)
      add("top", `No more than ${pct(fun.topHeavyMax, 0)} of the return from wins of 1,000x and up`, top <= fun.topHeavyMax, pct(top, 1))
    }
  }
  for (const m of result.modes) {
    m.stakePass = result.stake.filter(c => c.mode === m.name).every(c => c.pass) && !m.missing.length
    m.funFailed = result.fun.filter(c => c.mode === m.name && !c.pass).length
  }
  result.stakePassed = result.stake.filter(c => c.pass).length
  result.funPassed = result.fun.filter(c => c.pass).length
  result.ok = withTable.length > 0
  result.ready = result.ok && result.stakePassed === result.stake.length && result.funPassed === result.fun.length
  result.mtime = Math.max(0, ...result.modes.map(m => { try { return fs.statSync(path.join(publishDir, m.weights)).mtimeMs } catch { return 0 } }))
  return result
}
