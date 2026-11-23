/**
 * One local game server (Slot Engine LGS) for every game in games/.
 *
 *   npm run lgs                 -> RGS on http://localhost:7771, frontends on http://localhost:7772
 *   npm run lgs -- --list       -> list the games it found, then exit
 *   npm run lgs -- lantern-tide -> load only these games
 *
 * Every game is loaded from its published math (index.json + lookUpTable_<mode>_0.csv + books_<mode>.jsonl.zst),
 * so Slot Engine games and Python Math SDK games play the same way: outcomes are drawn by the lookup-table weights,
 * exactly like Stake's RGS. Open http://localhost:7772/ for a list of games with one-click launch links
 * (each link makes a fresh LGS session and opens the game's frontend with sessionID + rgs_url).
 */
import fs from "node:fs"
import fsp from "node:fs/promises"
import http from "node:http"
import path from "node:path"
import zlib from "node:zlib"
import { pipeline } from "node:stream/promises"
import { Transform } from "node:stream"
import { fileURLToPath } from "node:url"
import { EngineLgs, InMemoryStorage, PublishedMath, type BookSource, type LgsGame, type LgsMode } from "@slot-engine/lgs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const GAMES_DIR = path.resolve(HERE, "..")
const CACHE = path.join(HERE, ".cache")
const RGS_PORT = Number(process.env.LGS_PORT || 7771)
const WEB_PORT = Number(process.env.LGS_WEB_PORT || 7772)

/** Where a game's published math can live, in priority order. */
const MATH_DIRS = [
  "math/stake_upload",
  "math/__build__/publish_files",
  "math-slot-engine/__build__/publish_files",
  "math/library/publish_files",
  "math",
]

type Found = { id: string; folder: string; name: string; mathDir: string; frontend: string | null; modes: Record<string, LgsMode>; index: any }

function readJson(p: string): any { try { return JSON.parse(fs.readFileSync(p, "utf8")) } catch { return null } }

function discover(only: string[]): Found[] {
  const out: Found[] = []
  for (const folder of fs.readdirSync(GAMES_DIR).sort()) {
    if (folder.startsWith("_") || folder.startsWith(".")) continue
    if (only.length && !only.includes(folder)) continue
    const root = path.join(GAMES_DIR, folder)
    if (!fs.statSync(root).isDirectory()) continue
    for (const rel of MATH_DIRS) {
      const dir = path.join(root, rel)
      const index = readJson(path.join(dir, "index.json"))
      if (!index || !Array.isArray(index.modes) || !index.modes.length) continue
      const missing = index.modes.some((m: any) => !fs.existsSync(path.join(dir, m.weights)) || !fs.existsSync(path.join(dir, m.events)))
      if (missing) continue
      const cfg = readJson(path.join(dir, "config.json")) || {}
      const shelf: any[] = cfg.bookShelfConfig || []
      const modes: Record<string, LgsMode> = {}
      for (const m of index.modes) {
        const s = shelf.find((x) => x.name === m.name) || {}
        const rtp = Number(s.rtp ?? cfg.rtp ?? 96) / (Number(s.rtp ?? cfg.rtp ?? 96) > 1 ? 100 : 1)
        modes[m.name] = { name: m.name, cost: Number(m.cost), rtp, isBonusBuy: Boolean(s.buyBonus ?? Number(m.cost) > 1), isFeature: Boolean(s.feature ?? true) }
      }
      const fe = path.join(root, "frontend", "index.html")
      out.push({ id: folder, folder, name: cfg.workingName || folder.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
        mathDir: dir, frontend: fs.existsSync(fe) ? path.join(root, "frontend") : null, modes, index })
      break
    }
  }
  return out
}

/**
 * Books from a .jsonl.zst file: each mode is unpacked once to .cache/<game>/<mode>.jsonl (refreshed when the
 * source file changes) with a byte-offset index, so a book is one small read however big the file is.
 */
class ZstBooks implements BookSource {
  private idx = new Map<string, Promise<{ file: string; offsets: Map<number, [number, number]> }>>()
  constructor(private game: Found) {}
  private build(mode: string) {
    const m = this.game.index.modes.find((x: any) => x.name === mode)
    if (!m) throw new Error("unknown mode " + mode)
    const src = path.join(this.game.mathDir, m.events)
    const st = fs.statSync(src)
    const dir = path.join(CACHE, this.game.id)
    const file = path.join(dir, `${mode}.jsonl`), stamp = path.join(dir, `${mode}.stamp`)
    return (async () => {
      await fsp.mkdir(dir, { recursive: true })
      const want = `${src}|${st.size}|${st.mtimeMs}`
      if (!fs.existsSync(file) || (await fsp.readFile(stamp, "utf8").catch(() => "")) !== want) {
        console.log(`   unpacking ${this.game.id}/${m.events} ...`)
        await pipeline(fs.createReadStream(src), zlib.createZstdDecompress(), fs.createWriteStream(file))
        await fsp.writeFile(stamp, want)
      }
      // index: book id -> [offset, length]
      const offsets = new Map<number, [number, number]>()
      let pos = 0, lineStart = 0, carry = Buffer.alloc(0)
      await pipeline(fs.createReadStream(file, { highWaterMark: 1 << 22 }), new Transform({
        transform(chunk: Buffer, _e, done) {
          let buf = carry.length ? Buffer.concat([carry, chunk]) : chunk
          let base = pos - carry.length, i = 0, nl
          while ((nl = buf.indexOf(10, i)) !== -1) {
            const head = buf.subarray(i, Math.min(nl, i + 40)).toString("latin1")
            const mm = /"id"\s*:\s*(\d+)/.exec(head)
            if (mm) offsets.set(Number(mm[1]), [base + i, nl - i])
            i = nl + 1
          }
          carry = Buffer.from(buf.subarray(i)); pos += chunk.length; lineStart = pos - carry.length
          done()
        },
      }))
      return { file, offsets }
    })()
  }
  async read(mode: string, bookId: number) {
    if (!this.idx.has(mode)) this.idx.set(mode, this.build(mode))
    const { file, offsets } = await this.idx.get(mode)!
    const at = offsets.get(bookId)
    if (!at) return undefined
    const fh = await fsp.open(file, "r")
    try {
      const buf = Buffer.alloc(at[1])
      await fh.read(buf, 0, at[1], at[0])
      const book = JSON.parse(buf.toString("utf8"))
      return { events: book.events ?? book.state ?? [] }
    } finally { await fh.close() }
  }
}

function toLgsGame(g: Found): LgsGame {
  const weights = Object.fromEntries(g.index.modes.map((m: any) => [m.name, path.join(g.mathDir, m.weights)]))
  return { id: g.id, name: g.name, modes: g.modes,
    math: new PublishedMath({ lookupTablePath: (mode) => weights[mode], books: new ZstBooks(g), random: Math.random }) }
}

/* ---------- static frontends + launcher page on WEB_PORT ---------- */
const MIME: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".m4a": "audio/mp4", ".mp4": "video/mp4", ".webm": "video/webm", ".woff2": "font/woff2",
  ".woff": "font/woff", ".ttf": "font/ttf", ".wasm": "application/wasm", ".glb": "model/gltf-binary", ".atlas": "text/plain", ".txt": "text/plain" }

function launcherHtml(games: Found[]) {
  const rows = games.map((g) => `<tr><td><b>${g.name}</b><br><small>${g.id}</small></td>
    <td>${Object.values(g.modes).map((m) => `${m.name} <small>(${m.cost}×)</small>`).join("<br>")}</td>
    <td><small>${path.relative(GAMES_DIR, g.mathDir).replace(/\\/g, "/")}</small></td>
    <td>${g.frontend ? `<a class="b" href="/launch/${g.id}">PLAY</a> <a class="b alt" href="/launch/${g.id}?social=true">SOCIAL</a>` : "<small>no frontend/index.html</small>"}</td></tr>`).join("")
  return `<!doctype html><meta charset="utf-8"><title>Local games</title><style>
  body{font:15px system-ui;background:#0d1626;color:#eafffb;margin:0;padding:24px}h1{margin:0 0 4px}p{color:#9fd8d0}
  table{border-collapse:collapse;width:100%;margin-top:16px}td{border-bottom:1px solid #223;padding:10px;vertical-align:top}
  small{color:#8aa}.b{display:inline-block;background:#5ff0e0;color:#062026;padding:6px 12px;border-radius:8px;text-decoration:none;font-weight:700}
  .b.alt{background:#ff4fa3;color:#fff}</style><h1>Local games (${games.length})</h1>
  <p>Slot Engine LGS on <code>http://localhost:${RGS_PORT}</code> draws every round from the game's published lookup table and books, like Stake's RGS.
  PLAY opens a fresh session with 10,000.00 USD. Force a book: <code>PUT /lgs/sessions/&lt;sessionID&gt;/force {"force":{"bookId":123}}</code> on the LGS.</p>
  <table>${rows}</table>`
}

async function main() {
  const args = process.argv.slice(2)
  const only = args.filter((a) => !a.startsWith("--"))
  const games = discover(only)
  if (args.includes("--list")) {
    for (const g of games) console.log(`${g.id.padEnd(26)} ${Object.keys(g.modes).join(",").padEnd(40)} ${path.relative(GAMES_DIR, g.mathDir)}${g.frontend ? "" : "  (no frontend)"}`)
    console.log(`${games.length} games`)
    return
  }
  const lgs = new EngineLgs({ storage: new InMemoryStorage(), port: RGS_PORT, balance: { starting: 10000 } })
  for (const g of games) {
    try { lgs.registerGame(toLgsGame(g)) } catch (e) { console.warn(`   skipped ${g.id}: ${(e as Error).message}`) }
  }
  await lgs.start()
  const byId = new Map(games.map((g) => [g.id, g]))
  http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://localhost:${WEB_PORT}`)
      const parts = url.pathname.split("/").filter(Boolean)
      if (!parts.length) { res.writeHead(200, { "content-type": MIME[".html"] }); return res.end(launcherHtml(games)) }
      if (parts[0] === "launch" && byId.has(parts[1])) {
        const social = url.searchParams.get("social") === "true"
        const r = await fetch(`http://localhost:${RGS_PORT}/lgs/sessions`, { method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ gameId: parts[1], social }) })
        const s: any = await r.json()
        if (!r.ok) { res.writeHead(500); return res.end(JSON.stringify(s)) }
        const q = new URLSearchParams(s.launchQuery)
        q.set("rgs_url", `http://localhost:${RGS_PORT}`)          // our frontends accept plain http for localhost only
        res.writeHead(302, { location: `/play/${parts[1]}/index.html?${q}` }); return res.end()
      }
      if (parts[0] === "play" && byId.get(parts[1])?.frontend) {
        const base = byId.get(parts[1])!.frontend!
        const f = path.resolve(base, ...parts.slice(2).map(decodeURIComponent))
        if (!f.startsWith(base) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("not found") }
        res.writeHead(200, { "content-type": MIME[path.extname(f).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" })
        return fs.createReadStream(f).pipe(res)
      }
      res.writeHead(404); res.end("not found")
    } catch (e) { res.writeHead(500); res.end(String(e)) }
  }).listen(WEB_PORT, () => {
    console.log(`:: ${games.length} games loaded`)
    console.log(`⚡ Frontends + launcher on http://localhost:${WEB_PORT}`)
  })
}
main().catch((e) => { console.error(e); process.exit(1) })
