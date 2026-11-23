// Reads published books and force records: which event types a mode's books contain, and named outcomes
// (max win, big wins, recorded keys such as "5 scatters") with the book ids that produce them.
import fs from "node:fs"
import path from "node:path"
import zlib from "node:zlib"
import readline from "node:readline"

// Event types in the first `max` books of a .jsonl.zst (or .jsonl) file, with how many books carry each.
export function eventTypes(file, max = 4000) {
  return new Promise(resolve => {
    const types = new Map(); let buf = "", n = 0, done = false
    const zst = /\.zstd?$/i.test(file)
    if (zst && !zlib.createZstdDecompress) return resolve({ error: "This Node version cannot read .zst books." })
    const src = fs.createReadStream(file), out = zst ? zlib.createZstdDecompress() : null
    const take = line => { try { const b = JSON.parse(line); const seen = new Set(); for (const e of b.events || []) if (e && typeof e.type === "string" && !seen.has(e.type)) { seen.add(e.type); types.set(e.type, (types.get(e.type) || 0) + 1) } n++ } catch {} }
    const finish = err => {
      if (done) return; done = true
      if (!err && n < max && buf.trim()) take(buf)          // a last line with no newline after it
      src.destroy(); out?.destroy()
      resolve(n ? { types: [...types.entries()].map(([type, books]) => ({ type, books })), books: n } : { error: err ? String(err.message || err) : "No books could be read." })
    }
    const feed = chunk => {
      buf += chunk.toString("utf8")
      let i
      while ((i = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!line.trim()) continue
        take(line)
        if (n >= max) return finish()
      }
    }
    const stream = out ? src.pipe(out) : src
    stream.on("data", feed); stream.on("end", () => finish()); stream.on("error", finish); src.on("error", finish)
  })
}

// Named outcomes for one mode: from the lookup table (by payout) and from force_record_<mode>.json (recorded keys).
export async function outcomes(publishDir, mode, buildDirs = []) {
  const list = []
  let index; try { index = JSON.parse(fs.readFileSync(path.join(publishDir, "index.json"), "utf8")) } catch { return list }
  const m = (index.modes || []).find(x => x.name === mode); if (!m) return list
  const table = path.join(publishDir, m.weights)
  if (fs.existsSync(table)) {
    let row = 0, max = 0
    const pick = { max: [], big1000: [], big100: [], big10: [], small: [], zero: [] }
    const keep = (arr, id, cap = 200) => { if (arr.length < cap) arr.push(id) }
    for await (const line of readline.createInterface({ input: fs.createReadStream(table), crlfDelay: Infinity })) {
      if (!line) continue
      const p = line.split(","), w = Number(p[1]), x = Number(p[2]) / 100, id = row++       // books are matched by position
      if (!(w > 0)) continue
      if (x > max) { max = x; pick.max = [id] } else if (x === max) keep(pick.max, id)
      if (x === 0) keep(pick.zero, id, 60); else if (x >= 1000) keep(pick.big1000, id); else if (x >= 100) keep(pick.big100, id); else if (x >= 10) keep(pick.big10, id); else keep(pick.small, id, 60)
    }
    const add = (label, ids) => { if (ids.length) list.push({ label, source: "payout", count: ids.length, bookIds: ids }) }
    add(`Max win (${max.toLocaleString("en-US")}x)`, pick.max)
    add("1,000x or more", pick.big1000); add("100x to 1,000x", pick.big100); add("10x to 100x", pick.big10); add("A small win (under 10x)", pick.small); add("No win", pick.zero)
  }
  // Recorded keys: Math SDK force files ({search:[{name,value}], timesTriggered, bookIds}).
  const dirs = [publishDir, ...buildDirs, path.join(publishDir, "..", "forces"), path.join(publishDir, "..")]
  const file = dirs.map(d => path.join(d, `force_record_${mode}.json`)).find(f => fs.existsSync(f))
  if (file && fs.statSync(file).size < 80 * 1024 * 1024) {
    try {
      const data = JSON.parse(fs.readFileSync(file, "utf8"))
      const rows = (Array.isArray(data) ? data : []).filter(r => Array.isArray(r.search) && Array.isArray(r.bookIds) && r.bookIds.length)
      rows.sort((a, b) => (b.timesTriggered || b.bookIds.length) - (a.timesTriggered || a.bookIds.length))
      for (const r of rows.slice(0, 80)) list.push({ label: r.search.map(s => `${s.name} ${s.value}`).join(", "), source: "recorded", count: r.timesTriggered || r.bookIds.length, bookIds: r.bookIds.slice(0, 200) })
    } catch {}
  }
  return list
}
