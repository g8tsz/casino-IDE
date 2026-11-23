// Skills library: every SKILL.md found under the skill roots, plus the kit guides.
import fs from "node:fs"
import fsp from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import * as ws from "./workspace.mjs"
import * as settings from "./settings.mjs"

// Words that mark a skill as casino work; everything else is listed under "Other".
const CASINO = /slot|stake|casino|math|rtp|engine|game|audit|reel|spin|sprite|vfx|audio|sound|book|bonus|rgs|qa|ux|ui-|pixi|svelte|animation|balanc|mechanic|review|autoplay|turbo|nexus/i

function roots() {
  const repo = ws.repoRoot(), home = os.homedir()
  const list = [
    { dir: path.join(repo, ".cursor", "skills"), source: "Project skills" },
    { dir: path.join(repo, "stake-engine-skills"), source: "Stake Engine skills" },
    { dir: path.join(home, "Desktop", "stake engine skills", "stake-engine-marketplace", "stake-engine-skills", "skills"), source: "Stake Engine plugin" },
    { dir: path.join(home, ".claude", "skills"), source: "Claude skills" },
    ...settings.load().skillRoots.map(dir => ({ dir, source: "Added folder" })),
  ]
  return list.filter(r => fs.existsSync(r.dir))
}

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const meta = {}
  if (m) for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line)
    if (kv) meta[kv[1]] = kv[2].replace(/^["']|["']$/g, "")
  }
  return meta
}
async function findSkillFiles(dir, depth = 0, out = []) {
  if (depth > 5) return out
  let items; try { items = await fsp.readdir(dir, { withFileTypes: true }) } catch { return out }
  for (const d of items) {
    if (d.name === "node_modules" || d.name === ".git" || d.name === "gstack") continue
    const p = path.join(dir, d.name)
    if (d.isDirectory()) await findSkillFiles(p, depth + 1, out)
    else if (d.name === "SKILL.md") out.push(p)
  }
  return out
}

let cached = null, cachedAt = 0
export async function all(force) {
  if (cached && !force && Date.now() - cachedAt < 60_000) return cached
  const byName = new Map()
  for (const r of roots()) {
    for (const file of await findSkillFiles(r.dir)) {
      let text; try { text = await fsp.readFile(file, "utf8") } catch { continue }
      const meta = frontmatter(text)
      const name = meta.name || path.basename(path.dirname(file))
      if (byName.has(name)) continue
      const description = (meta.description || text.replace(/^---[\s\S]*?---/, "").trim().split("\n").find(l => l && !l.startsWith("#")) || "").slice(0, 400)
      const refs = []
      for (const sub of ["references", "scripts"]) {
        const d = path.join(path.dirname(file), sub)
        try { for (const f of await fsp.readdir(d)) refs.push(sub + "/" + f) } catch {}
      }
      byName.set(name, { name, description, source: r.source, file, refs, casino: CASINO.test(name + " " + description), chars: text.length })
    }
  }
  // Kit guides behave like skills too.
  const kit = path.join(ws.root(), "_game-kit")
  for (const [name, relFile, description] of [
    ["kit-overview", "README.md", "Game kit: start a new burst, slot or Slot Engine game and the rules that always apply."],
    ["kit-checklist", "CHECKLIST.md", "Delivery checklist for every game made from the kit."],
    ["kit-slot-engine", "slot-engine/README.md", "Slot Engine 0.4 family: template files, book events, rules that save time."],
    ["kit-burst-engine", "burst/ENGINE.md", "Burst engine: the names each art module must provide."],
    ["kit-burst-theme", "burst/THEME_GUIDE.md", "Burst theme guide: every piece of text, rules page, music and sounds."],
    ["kit-stake-compliance", "shared/README.md", "Shared Stake compliance modules (stake-kit.js): currency, Space, resume, replay, social wording."],
    ["slot-engine-tools", "../_slot-engine/README.md", "Shared Slot Engine tools: local game server, verify_publish.py, shared mechanics."],
  ]) {
    const file = path.join(kit, relFile)
    if (fs.existsSync(file) && !byName.has(name)) byName.set(name, { name, description, source: "Game kit", file, refs: [], casino: true, chars: fs.statSync(file).size })
  }
  cached = [...byName.values()].sort((a, b) => (b.casino - a.casino) || a.name.localeCompare(b.name))
  cachedAt = Date.now()
  return cached
}
export async function get(name) {
  const s = (await all()).find(x => x.name === name)
  if (!s) return null
  return { ...s, text: await fsp.readFile(s.file, "utf8") }
}
export async function getRef(name, ref) {
  const s = (await all()).find(x => x.name === name)
  if (!s || !s.refs.includes(ref)) return null
  return await fsp.readFile(path.join(path.dirname(s.file), ref), "utf8")
}
// Short index that goes in the AI system prompt (stable order, so the prompt cache holds).
export async function index() {
  return (await all()).filter(s => s.casino).map(s => `- ${s.name}: ${s.description.replace(/\s+/g, " ").slice(0, 180)}`).join("\n")
}
