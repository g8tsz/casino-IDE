#!/usr/bin/env node
/**
 * Detect stack + game-info gaps for Slot Engine / mathgen.
 *
 *   node detect-game.mjs <gameRoot>
 *
 * gameRoot = games/<title> (folder that contains frontend/ and/or math-slot-engine/).
 */
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const INFO_NAMES = [
  "game-info.json",
  "info.json",
  "rules.json",
  "win-table.json",
  "paytable.json",
  "gameMeta.js",
  "gameMeta.ts",
  "rules.js",
  "rules.ts",
  "payouts.js",
  "paytable.ts",
]

function walkFiles(dir, acc = [], depth = 0) {
  if (!dir || !fs.existsSync(dir) || depth > 6) return acc
  let ents
  try {
    ents = fs.readdirSync(dir, { withFileTypes: true })
  } catch {
    return acc
  }
  for (const e of ents) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      if (["node_modules", "dist", "__build__", ".git", "graphify-out"].includes(e.name)) continue
      walkFiles(p, acc, depth + 1)
    } else if (/\.(js|ts|mjs|cjs|json|md)$/i.test(e.name)) {
      acc.push(p)
    }
  }
  return acc
}

function readPkg(dir) {
  const p = path.join(dir, "package.json")
  if (!fs.existsSync(p)) return null
  try {
    return JSON.parse(fs.readFileSync(p, "utf8"))
  } catch {
    return null
  }
}

function stackOf(mathDir) {
  if (!mathDir || !fs.existsSync(mathDir)) return null
  const pkg = readPkg(mathDir)
  const deps = { ...(pkg?.dependencies || {}), ...(pkg?.devDependencies || {}) }
  const hasCore = Boolean(deps["@slot-engine/core"])
  const hasRunPy = fs.existsSync(path.join(mathDir, "run.py"))
  if (hasCore && hasRunPy) return "mixed"
  if (hasCore) return "slot-engine"
  if (hasRunPy) return "python-math-sdk"
  return "unknown"
}

function findMathDirs(root) {
  const names = ["math-slot-engine", "math"]
  return names.map((n) => path.join(root, n)).filter((p) => fs.existsSync(p))
}

function collectInfoFiles(files) {
  const hits = []
  for (const f of files) {
    const base = path.basename(f)
    if (INFO_NAMES.includes(base) || /paytable|game-info|gameMeta|win-table/i.test(base)) hits.push(f)
  }
  return hits
}

function sniffEvents(files) {
  const types = new Set()
  const reType = /["']type["']\s*:\s*["']([A-Za-z][A-Za-z0-9]*)["']/g
  const reCase = /case\s+["']([A-Za-z][A-Za-z0-9]*)["']/g
  const reAdd = /addBookEvent\(\s*\{\s*type:\s*["']([A-Za-z][A-Za-z0-9]*)["']/g
  for (const f of files) {
    if (!/\.(js|ts|mjs)$/i.test(f)) continue
    if (/node_modules|graphify-out/.test(f)) continue
    let text
    try {
      text = fs.readFileSync(f, "utf8")
    } catch {
      continue
    }
    if (text.length > 1_500_000) continue
    for (const re of [reType, reCase, reAdd]) {
      re.lastIndex = 0
      let m
      while ((m = re.exec(text))) {
        const t = m[1]
        if (t.length >= 3) types.add(t)
      }
    }
  }
  return [...types].sort()
}

function sniffModes(files) {
  const modes = []
  const re = /name:\s*["']([a-z0-9_]+)["'][^}]{0,200}cost:\s*([0-9.]+)/gis
  for (const f of files) {
    let text
    try {
      text = fs.readFileSync(f, "utf8")
    } catch {
      continue
    }
    let m
    while ((m = re.exec(text))) modes.push({ name: m[1], cost: Number(m[2]), file: f })
  }
  return modes
}

function sniffRtpMax(files) {
  const out = { rtp: [], maxWin: [] }
  for (const f of files) {
    let text
    try {
      text = fs.readFileSync(f, "utf8")
    } catch {
      continue
    }
    for (const m of text.matchAll(/rtp["']?\s*[:=]\s*([0-9.]+)/gi)) out.rtp.push({ value: Number(m[1]), file: f })
    for (const m of text.matchAll(/maxWin(?:X)?["']?\s*[:=]\s*([0-9_,]+)/gi)) {
      const value = Number(String(m[1]).replace(/,/g, ""))
      if (Number.isFinite(value)) out.maxWin.push({ value, file: f })
    }
    for (const m of text.matchAll(/MAX_WIN_(?:X|CENTS)\s*=\s*([0-9_,]+)/g)) {
      const value = Number(String(m[1]).replace(/,/g, ""))
      if (Number.isFinite(value)) out.maxWin.push({ value, file: f })
    }
  }
  return out
}

function coreVersion(mathDir) {
  const pkg = readPkg(mathDir)
  return pkg?.dependencies?.["@slot-engine/core"] || pkg?.devDependencies?.["@slot-engine/core"] || null
}

function main() {
  const root = path.resolve(process.argv[2] || ".")
  if (!fs.existsSync(root)) {
    console.error("game root not found:", root)
    process.exit(1)
  }
  const mathDirs = findMathDirs(root)
  const frontend = ["frontend", "src"].map((n) => path.join(root, n)).filter((p) => fs.existsSync(p))
  const files = []
  walkFiles(root, files)
  const stacks = mathDirs.map((d) => ({ dir: d, stack: stackOf(d), core: coreVersion(d) }))
  const mixed = stacks.some((s) => s.stack === "mixed") || new Set(stacks.map((s) => s.stack).filter((s) => s && s !== "unknown")).size > 1
  const events = sniffEvents(files)
  const infoFiles = collectInfoFiles(files)
  const modes = sniffModes(files)
  const rtpMax = sniffRtpMax(files.filter((f) => /gameMeta|game-info|rules|modeConfig|paytable|index\.json/i.test(f)))
  const payModule = files.filter((f) => /(?:^|[/\\])(rules|paytable|payouts)\.(js|ts|mjs)$/i.test(f))
  const gaps = []
  if (!events.length) gaps.push("eventTypes")
  if (!modes.length) gaps.push("modes")
  if (!rtpMax.rtp.length) gaps.push("rtp")
  if (!rtpMax.maxWin.length) gaps.push("maxWin")
  if (!payModule.length) gaps.push("payModule")
  if (!infoFiles.length) gaps.push("infoFiles")
  if (mixed) gaps.push("mixedStack")

  const report = {
    gameRoot: root,
    stacks,
    mixed,
    frontend,
    infoFiles,
    payModule,
    modes,
    rtp: rtpMax.rtp.slice(0, 12),
    maxWin: rtpMax.maxWin.slice(0, 12),
    eventTypes: events,
    gaps,
    ask: gaps.filter((g) => ["rtp", "maxWin", "modes", "eventTypes", "payModule"].includes(g)),
  }
  console.log(JSON.stringify(report, null, 2))
  if (mixed) process.exit(2)
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) main()
