// Build panel backend: a game's look kept as layers in <game>/frontend/layers/. layers.json holds the settings,
// each layer's files sit in their own folder, and layers.js (the runtime with the settings in front of it) is what the
// game loads. Uploads are checked by type and size so the frontend stays static and under Stake's limits.
import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import * as ws from "./workspace.mjs"
import { complete, STEPS } from "../app/js/layers-def.js"

const RUNTIME = path.join(ws.APP_DIR, "app", "js", "layers-runtime.js")
const dir = game => `${game}/frontend/layers`
const TYPES = {
  image: [".png", ".webp", ".jpg", ".jpeg", ".gif", ".svg"], video: [".mp4", ".webm"],
  font: [".woff2", ".woff", ".ttf", ".otf"], audio: [".ogg", ".mp3", ".m4a", ".wav", ".webm"],
}
const KIND = { background: "image", board: "image", symbols: "image", wins: "image", fonts: "font", music: "audio", sounds: "audio" }
const LIMIT = 15 * 1024 * 1024
const TAG = '<script src="layers/layers.js"></script>'

async function folderBytes(abs) {
  let n = 0
  try { for await (const f of ws.walk(abs, {})) { try { n += (await fsp.stat(f)).size } catch {} } } catch {}
  return n
}

export async function read(game) {
  if (!game) throw new Error("Open a project first.")
  let saved = null
  try { saved = JSON.parse(await fsp.readFile(ws.resolve(`${dir(game)}/layers.json`), "utf8")) } catch {}
  const manifest = complete(saved)
  const index = ws.resolve(`${game}/frontend/index.html`)
  const html = fs.existsSync(index) ? await fsp.readFile(index, "utf8") : null
  return {
    manifest, saved: !!saved, steps: STEPS,
    hasFrontend: html != null, connected: !!html && html.includes("layers/layers.js"),
    frontendBytes: await folderBytes(ws.resolve(`${game}/frontend`)), limit: LIMIT,
    base: `${dir(game)}/`, detected: saved ? null : await detect(game),
  }
}

// Symbols, reels and rows from the game's own files, for a first manifest.
export async function detect(game) {
  const out = {}
  const tryRead = async rel => { try { return await fsp.readFile(ws.resolve(rel), "utf8") } catch { return "" } }
  const ts = await tryRead(`${game}/math/index.ts`)
  const cfg = await tryRead(`${game}/frontend/config.js`)
  const list = []
  for (const m of cfg.matchAll(/^\s*(\w+):\s*\{\s*text:[^\n]*?name:\s*['"]([^'"]+)['"]([^\n]*)/gm)) list.push({ id: m[1], name: m[2], tier: /wild|scatter/i.test(m[3] + m[2]) ? "special" : /^H/i.test(m[1]) ? "high" : "low" })
  if (!list.length) for (const m of ts.matchAll(/new GameSymbol\(\{\s*id:\s*["'](\w+)["']([^)]*)\)/g)) list.push({ id: m[1], name: m[1], tier: /isWild|isScatter/.test(m[2]) ? "special" : /^H/i.test(m[1]) ? "high" : "low" })
  if (list.length) out.symbols = list
  const reels = /\bREELS\s*=\s*(\d+)/.exec(ts), rows = /\bROWS\s*=\s*(\d+)/.exec(ts)
  if (reels) out.reels = Number(reels[1]); if (rows) out.rows = Number(rows[1])
  return out
}

export async function save(game, manifest) {
  const m = complete(manifest)
  await ws.write(`${dir(game)}/layers.json`, JSON.stringify(m, null, 2) + "\n")
  const runtime = await fsp.readFile(RUNTIME, "utf8")
  await ws.write(`${dir(game)}/layers.js`, "window.STUDIO_LAYERS = " + JSON.stringify(m) + ";\n" + runtime)
  return read(game)
}

// { game, layer, slot, name, data (base64) } -> { file, bytes, frontendBytes }
export async function upload({ game, layer, slot, name, data }) {
  if (!STEPS.some(s => s.id === layer)) throw new Error("Unknown layer: " + layer)
  const ext = path.extname(String(name || "")).toLowerCase()
  const kind = layer === "background" && TYPES.video.includes(ext) ? "video" : KIND[layer]
  if (!kind || !TYPES[kind].includes(ext)) throw new Error(`${layer} takes ${TYPES[KIND[layer]].join(", ")}${layer === "background" ? " or " + TYPES.video.join(", ") : ""} files, not ${ext || "this file"}.`)
  const buf = Buffer.from(String(data || ""), "base64")
  if (!buf.length) throw new Error("The file is empty.")
  if (buf.length > 8 * 1024 * 1024) throw new Error(`That file is ${(buf.length / 1048576).toFixed(1)} MB. Keep layer files small (the whole frontend must stay under 15 MB): compress it first.`)
  const safe = String(slot || "file").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 40)
  // One file per slot: a new upload replaces the old one, whatever its type was.
  try { for (const f of await fsp.readdir(ws.resolve(`${dir(game)}/${layer}`))) if (path.basename(f, path.extname(f)) === safe) await fsp.rm(ws.resolve(`${dir(game)}/${layer}/${f}`)) } catch {}
  const file = `${layer}/${safe}${ext}`
  await ws.writeBinary(`${dir(game)}/${file}`, buf)
  const frontendBytes = await folderBytes(ws.resolve(`${game}/frontend`))
  return { file, bytes: buf.length, frontendBytes, over: frontendBytes > LIMIT }
}

// The game's index.html with the layers script added just before </head>: shown to the user before it is written.
export async function connectPlan(game) {
  const rel = `${game}/frontend/index.html`
  const before = await fsp.readFile(ws.resolve(rel), "utf8")
  if (before.includes("layers/layers.js")) return { path: rel, before, after: before, already: true }
  const after = /<\/head>/i.test(before) ? before.replace(/<\/head>/i, `  ${TAG}\n</head>`) : TAG + "\n" + before
  return { path: rel, before, after, line: TAG }
}
export async function connect(game) {
  const p = await connectPlan(game)
  if (!p.already) await ws.write(p.path, p.after)
  return { ok: true, already: !!p.already }
}
