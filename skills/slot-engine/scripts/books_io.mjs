/** Shared zstd JSONL helpers for Slot Engine → Stake publish tooling. */
import fs from "node:fs"
import zlib from "node:zlib"

const MAGIC = Buffer.from([0x28, 0xb5, 0x2f, 0xfd])

function frameOffsets(buf) {
  const pos = []
  let i = 0
  while (i < buf.length - 3) {
    const at = buf.indexOf(MAGIC, i)
    if (at < 0) break
    pos.push(at)
    i = at + 4
  }
  pos.push(buf.length)
  return pos
}

/**
 * Concatenated zstd frames. Magic `28 b5 2f fd` also appears *inside* compressed
 * payload — do not treat every hit as a frame boundary. Merge candidate slices
 * until decompress succeeds and every JSONL line parses.
 */
export function* iterateBooksZst(file) {
  const buf = fs.readFileSync(file)
  const offs = frameOffsets(buf)
  let startIdx = 0
  let yielded = 0
  while (startIdx < offs.length - 1) {
    let parsed = null
    let usedEnd = startIdx + 1
    for (let endIdx = startIdx + 1; endIdx < offs.length; endIdx++) {
      try {
        const raw = zlib.zstdDecompressSync(buf.subarray(offs[startIdx], offs[endIdx])).toString("utf8")
        const books = []
        let truncated = false
        const lines = raw.split(/\r?\n/)
        for (let li = 0; li < lines.length; li++) {
          const line = lines[li]
          if (!line.trim()) continue
          try {
            books.push(JSON.parse(line))
          } catch (err) {
            if (li === lines.length - 1) truncated = true
            else throw err
          }
        }
        if (truncated) continue
        if (books.length) {
          parsed = books
          usedEnd = endIdx
          break
        }
      } catch {
        continue
      }
    }
    if (!parsed) {
      if (yielded > 0) break
      throw new Error(`zstd: no valid JSONL frame at offset ${offs[startIdx]} in ${file}`)
    }
    for (const book of parsed) {
      yielded += 1
      yield book
    }
    startIdx = usedEnd
  }
}

/** Load-all helper. Prefer iterateBooksZst + a slim record for 100k publishes. */
export function readBooksZst(file) {
  const books = []
  for (const book of iterateBooksZst(file)) books.push(book)
  return books
}

export function writeBooksZst(file, books) {
  books.sort((a, b) => a.id - b.id)
  const jsonl = books.map((b) => JSON.stringify(b)).join("\n") + "\n"
  fs.writeFileSync(file, zlib.zstdCompressSync(Buffer.from(jsonl)))
}

export function readLut(file) {
  const rows = []
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    if (!line.trim()) continue
    const [id, weight, payout] = line.split(",")
    rows.push({ id: Number(id), weight: BigInt(weight), payout: Number(payout) })
  }
  return rows
}

/** Slot Engine book events are `{ index, type, data }` — flatten to Stake-style `{ index, type, ...data }`. */
export function flattenEvent(e) {
  const data = e?.data && typeof e.data === "object" ? e.data : {}
  const { data: _d, ...rest } = e || {}
  return { ...rest, ...data }
}

export function flattenBook(book) {
  return {
    id: Number(book.id),
    payoutMultiplier: Math.round(Number(book.payoutMultiplier) || 0),
    criteria: book.criteria,
    events: (book.events || []).map((e, i) => ({ ...flattenEvent(e), index: i })),
  }
}

export function loadAllowlist(file) {
  if (!fs.existsSync(file)) return null
  return new Set(
    fs
      .readFileSync(file, "utf8")
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#")),
  )
}
