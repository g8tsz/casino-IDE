// Workspace: file access confined to the workspace root, game discovery, and build-step status per game.
import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as settings from "./settings.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const APP_DIR = path.resolve(HERE, "..")
const SKIP = new Set(["node_modules", ".git", "__pycache__", ".cache", "__build__", "dist", ".venv"])

// The games folder: the one chosen in Settings, else CASINO_STUDIO_WORKSPACE, else the folder this app sits in.
export function root() {
  const s = settings.load()
  for (const dir of [s.workspace, process.env.CASINO_STUDIO_WORKSPACE]) if (dir && fs.existsSync(dir)) return path.resolve(dir)
  return path.resolve(APP_DIR, "..")
}
// True when the workspace has the studio's game kit, i.e. it really is a games folder.
export const looksLikeGames = () => fs.existsSync(path.join(root(), "_game-kit"))
export function repoRoot() { return path.resolve(root(), "..") }

// Resolve a workspace-relative path; anything that escapes the root is refused.
export function resolve(rel) {
  const r = root()
  const target = path.resolve(r, String(rel || "").replace(/^[\\/]+/, ""))
  const back = path.relative(r, target)
  if (back.startsWith("..") || path.isAbsolute(back)) throw new Error("Path is outside the workspace: " + rel)
  return target
}
export const rel = abs => path.relative(root(), abs).split(path.sep).join("/")

export async function list(relDir) {
  const dir = resolve(relDir)
  const items = await fsp.readdir(dir, { withFileTypes: true })
  return items
    .filter(d => !SKIP.has(d.name))
    .map(d => ({ name: d.name, dir: d.isDirectory(), path: rel(path.join(dir, d.name)) }))
    .sort((a, b) => (b.dir - a.dir) || a.name.localeCompare(b.name))
}
const TEXT_LIMIT = 2 * 1024 * 1024
export async function read(relFile) {
  const file = resolve(relFile)
  const st = await fsp.stat(file)
  if (st.size > TEXT_LIMIT) return { path: relFile, tooLarge: true, size: st.size }
  const buf = await fsp.readFile(file)
  if (buf.subarray(0, 8000).includes(0)) return { path: relFile, binary: true, size: st.size }
  return { path: relFile, text: buf.toString("utf8"), size: st.size, mtime: st.mtimeMs }
}
export async function write(relFile, text) {
  const file = resolve(relFile)
  await fsp.mkdir(path.dirname(file), { recursive: true })
  await fsp.writeFile(file, text)
  return { path: relFile, size: Buffer.byteLength(text) }
}
export async function writeBinary(relFile, buf) {
  const file = resolve(relFile)
  await fsp.mkdir(path.dirname(file), { recursive: true })
  await fsp.writeFile(file, buf)
  return { path: relFile, size: buf.length }
}
export async function rename(from, to) { await fsp.rename(resolve(from), resolve(to)); return { path: to } }
export async function mkdir(relDir) { await fsp.mkdir(resolve(relDir), { recursive: true }); return { path: relDir } }

// Walk files under a folder (skips build folders). Yields absolute paths.
export async function* walk(absDir, { maxFiles = 6000, exts = null } = {}) {
  const stack = [absDir]; let n = 0
  while (stack.length) {
    const dir = stack.pop()
    let items
    try { items = await fsp.readdir(dir, { withFileTypes: true }) } catch { continue }
    for (const d of items) {
      if (SKIP.has(d.name)) continue
      const p = path.join(dir, d.name)
      if (d.isDirectory()) stack.push(p)
      else if (!exts || exts.has(path.extname(d.name).toLowerCase())) { yield p; if (++n >= maxFiles) return }
    }
  }
}
const CODE_EXT = new Set([".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".svelte", ".html", ".css", ".json", ".py", ".md", ".txt", ".yaml", ".yml", ".toml", ".csv"])
export async function search(query, relDir = "", { max = 200, regex = false } = {}) {
  const base = resolve(relDir)
  const re = regex ? new RegExp(query, "i") : null
  const q = query.toLowerCase()
  const hits = []
  for await (const file of walk(base, { exts: CODE_EXT })) {
    let st; try { st = await fsp.stat(file) } catch { continue }
    if (st.size > 1024 * 1024) continue
    const lines = (await fsp.readFile(file, "utf8")).split("\n")
    for (let i = 0; i < lines.length; i++) {
      if (re ? re.test(lines[i]) : lines[i].toLowerCase().includes(q)) {
        hits.push({ path: rel(file), line: i + 1, text: lines[i].trim().slice(0, 240) })
        if (hits.length >= max) return hits
      }
    }
  }
  return hits
}

// Copies the bundled kit and Slot Engine tools into a games folder that does not have them yet. Never overwrites.
export async function installKit() {
  const done = []
  for (const name of ["_game-kit", "_slot-engine"]) {
    const from = path.join(APP_DIR, "kit", name), to = path.join(root(), name)
    if (!has(from)) throw new Error("The bundled kit is missing from this install.")
    if (has(to)) continue
    await fsp.cp(from, to, { recursive: true })
    done.push(name)
  }
  return done
}
export function buildDirs(gameAbs) {
  return ["math/__build__", "math-slot-engine/__build__", "math-sdk/library"].map(d => path.join(gameAbs, d)).filter(has)
}

// Every file of a folder as workspace-relative paths (for quick open and @file), newest projects first is not needed.
export async function files(relDir, max = 5000) {
  const out = []
  for await (const abs of walk(resolve(relDir), { maxFiles: max })) { if (!/\.(zst|zstd|png|jpe?g|webp|gif|ogg|wav|mp3|mp4|woff2?|ttf|ico|lock)$/i.test(abs)) out.push(rel(abs)) }
  return out
}

// ---------- games ----------
const MATH_SPOTS = ["upload/Math", "Math", "math/upload/Math", "math/stake_upload", "math/__build__/publish_files",
  "math-slot-engine/__build__/publish_files", "math/library/publish_files", "math-sdk/library/publish_files", "math"]
const has = p => fs.existsSync(p)

export function findPublish(gameAbs) {
  for (const spot of MATH_SPOTS) {
    const p = path.join(gameAbs, spot)
    if (has(path.join(p, "index.json"))) return p
  }
  return null
}
export function mathSource(gameAbs) {
  for (const d of ["math", "math-slot-engine", "math-sdk"]) {
    const p = path.join(gameAbs, d)
    if (!has(p)) continue
    const pkgFile = path.join(p, "package.json")
    if (has(pkgFile)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgFile, "utf8"))
        const deps = { ...pkg.dependencies, ...pkg.devDependencies }
        if (deps["@slot-engine/core"]) return { dir: p, family: "slot-engine", scripts: pkg.scripts || {}, core: deps["@slot-engine/core"], installed: has(path.join(p, "node_modules")) }
      } catch {}
    }
    if (has(path.join(p, "run.py"))) return { dir: p, family: has(path.join(p, "game_config.json")) ? "burst" : "python", scripts: {}, verify: has(path.join(p, "verify_math.py")), docs: has(path.join(p, "gen_docs.py")) }
  }
  return null
}
function dirSize(abs, cap = 60e6) {
  let total = 0
  const stack = [abs]
  while (stack.length && total < cap) {
    const d = stack.pop()
    let items; try { items = fs.readdirSync(d, { withFileTypes: true }) } catch { continue }
    for (const it of items) {
      const p = path.join(d, it.name)
      if (it.isDirectory()) stack.push(p); else { try { total += fs.statSync(p).size } catch {} }
    }
  }
  return total
}
export function gameInfo(folder) {
  const abs = resolve(folder)
  const frontend = has(path.join(abs, "frontend", "index.html")) ? path.join(abs, "frontend") : null
  const src = mathSource(abs)
  const publish = findPublish(abs)
  const sfx = frontend && ["assets/sfx", "assets/audio", "assets/sounds", "sfx", "audio", "sounds"].map(d => path.join(frontend, d)).find(has)
  const art = has(path.join(abs, "art"))
  const frontendBytes = frontend ? dirSize(frontend) : 0
  let audit = null
  try { audit = JSON.parse(fs.readFileSync(path.join(settings.DATA_DIR, "audits", folder + ".json"), "utf8")).counts } catch {}
  return {
    id: folder, family: src?.family || (publish ? "published-only" : "unknown"),
    math: src ? { dir: rel(src.dir), family: src.family, scripts: Object.keys(src.scripts), core: src.core, installed: src.installed, verify: src.verify, docs: src.docs } : null,
    publish: publish ? rel(publish) : null, frontend: frontend ? rel(frontend) : null, frontendBytes,
    sfxDir: sfx ? rel(sfx) : null, art,
    steps: {
      created: true, math: !!src, published: !!publish, frontend: !!frontend,
      sounds: !!sfx, size: !frontend || frontendBytes < 15 * 1024 * 1024, audit,
    },
  }
}
// Only the games added to the app are listed: the games folder can hold many others that are none of its business.
export async function games() {
  const mine = new Set(settings.load().myGames || [])
  const items = await fsp.readdir(root(), { withFileTypes: true })
  const out = []
  for (const d of items) {
    if (!mine.has(d.name)) continue
    if (!d.isDirectory() || d.name.startsWith("_") || d.name.startsWith(".") || SKIP.has(d.name)) continue
    const abs = path.join(root(), d.name)
    if (!has(path.join(abs, "frontend")) && !has(path.join(abs, "math")) && !has(path.join(abs, "upload"))) continue
    let mtime = 0; try { mtime = fs.statSync(abs).mtimeMs } catch {}
    // One word for the sidebar dot: fail (audit failures), part (a step missing), done, or none (not audited).
    let status = "none", tip = "Not audited yet"
    try {
      const s = gameInfo(d.name).steps
      if (s.audit?.FAIL) { status = "fail"; tip = `${s.audit.FAIL} audit failure${s.audit.FAIL > 1 ? "s" : ""}` }
      else if (!s.published || !s.frontend || !s.size) { status = "part"; tip = !s.math ? "No math yet" : !s.published ? "Math not published" : !s.frontend ? "No frontend yet" : "Frontend over 15 MB" }
      else if (s.audit) { status = "done"; tip = "Math published, frontend in place, audit has no failures" }
    } catch {}
    out.push({ id: d.name, mtime, status, tip })
  }
  return out.sort((a, b) => a.id.localeCompare(b.id))
}
