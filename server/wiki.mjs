// The studio wiki: one folder of plain Markdown notes that the AI and the team build up over time, laid out so it
// opens as an Obsidian vault. It follows the layout of the open-source claude-obsidian plugin (MIT): an inbox for
// sources, pages by type under wiki/, an index, a log, and a short "hot" note of recent context. This is our own code.
import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import * as ws from "./workspace.mjs"

export const VAULT = "_studio-wiki"
const FOLDERS = { source: "sources", entity: "entities", concept: "concepts", question: "questions" }
export const TYPES = Object.keys(FOLDERS)
const today = () => new Date().toISOString().slice(0, 10)
export const slug = t => String(t || "").trim().replace(/[\\/:*?"<>|#^[\]]+/g, " ").replace(/\s+/g, " ").slice(0, 80).trim() || "Untitled"
const vault = (...p) => ws.resolve([VAULT, ...p].join("/"))

export async function init() {
  if (fs.existsSync(vault("wiki", "index.md"))) return false
  for (const d of ["inbox", ".raw", "wiki/sources", "wiki/entities", "wiki/concepts", "wiki/questions"]) await fsp.mkdir(vault(d), { recursive: true })
  const fm = (type, title) => `---\ntype: ${type}\ntitle: ${title}\nstatus: active\ncreated: ${today()}\nupdated: ${today()}\ntags: [studio]\n---\n\n`
  await fsp.writeFile(vault("wiki", "index.md"), fm("meta", "Index") + "# Index\n\nEvery page in the wiki, by kind. Updated whenever a page is saved.\n\n## Concepts\n\n## Entities\n\n## Sources\n\n## Questions\n")
  await fsp.writeFile(vault("wiki", "log.md"), fm("meta", "Log") + "# Log\n\nWhat was added or changed, newest first.\n\n")
  await fsp.writeFile(vault("wiki", "hot.md"), fm("meta", "Hot") + "# Recent context\n\nThe last things the studio learned or decided. The AI reads this when a conversation starts.\n\n")
  await fsp.writeFile(vault("wiki", "overview.md"), fm("overview", "Overview") + "# Overview\n\nWhat this studio builds and how. Edit this by hand; it changes rarely.\n")
  await fsp.writeFile(vault("README.md"), "# Studio wiki\n\nOpen this folder in Obsidian as a vault, or use the Wiki panel in Casino Studio.\n\n- `inbox/`: drop sources here (docs, notes, Stake feedback, transcripts). Nothing is deleted from it.\n- `.raw/`: untouched copies of ingested sources.\n- `wiki/`: the pages. `concepts/` (ideas and rules), `entities/` (games, people, tools, operators), `sources/` (one page per ingested source), `questions/` (answered or open questions).\n- `wiki/index.md` lists every page, `wiki/log.md` records changes, `wiki/hot.md` holds recent context.\n")
  return true
}

function parse(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text)
  const meta = {}
  if (m) for (const line of m[1].split(/\r?\n/)) { const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line); if (kv) meta[kv[1]] = kv[2].trim() }
  const tags = /^\[(.*)\]$/.exec(meta.tags || "") ? meta.tags.slice(1, -1).split(",").map(t => t.trim()).filter(Boolean) : []
  return { meta, tags, body: m ? text.slice(m[0].length) : text }
}
const linksIn = body => [...body.replace(/```[\s\S]*?```/g, "").matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim())

export async function pages() {
  if (!fs.existsSync(vault("wiki"))) return []
  const out = []
  for await (const abs of ws.walk(vault("wiki"), { exts: new Set([".md"]) })) {
    const text = await fsp.readFile(abs, "utf8"), p = parse(text)
    out.push({ path: ws.rel(abs), name: path.basename(abs, ".md"), title: p.meta.title || path.basename(abs, ".md"), type: p.meta.type || "page", status: p.meta.status || "", updated: p.meta.updated || "", tags: p.tags, links: linksIn(p.body), text, body: p.body })
  }
  return out
}
export async function list() {
  const all = await pages()
  const back = new Map()
  for (const p of all) if (p.type !== "meta") for (const l of p.links) back.set(l.toLowerCase(), (back.get(l.toLowerCase()) || 0) + 1)
  return all.map(({ text, body, ...p }) => ({ ...p, backlinks: back.get(p.name.toLowerCase()) || 0, words: body.split(/\s+/).length })).sort((a, b) => a.title.localeCompare(b.title))
}
export async function read(name) {
  const all = await pages(), p = all.find(x => x.name.toLowerCase() === String(name).toLowerCase() || x.path === name)
  if (!p) return null
  return { path: p.path, name: p.name, title: p.title, type: p.type, status: p.status, updated: p.updated, tags: p.tags, body: p.body,
    // The index, log and hot notes link to everything, so they do not count as backlinks.
    backlinks: all.filter(x => x.type !== "meta" && x.links.some(l => l.toLowerCase() === p.name.toLowerCase())).map(x => ({ name: x.name, title: x.title })),
    missing: p.links.filter(l => !all.some(x => x.name.toLowerCase() === l.toLowerCase())) }
}
// Word-overlap search with a bonus for title hits: enough for a few hundred pages, no index to maintain.
export async function search(query, max = 6) {
  const terms = String(query).toLowerCase().split(/[^a-z0-9]+/).filter(t => t.length > 2)
  if (!terms.length) return []
  const hits = []
  for (const p of await pages()) {
    if (["Index", "Log"].includes(p.title)) continue
    const hay = p.body.toLowerCase(), title = p.title.toLowerCase()
    let score = 0
    for (const t of terms) { const n = hay.split(t).length - 1; if (n) score += 1 + Math.log(n); if (title.includes(t)) score += 3 }
    if (!score) continue
    const at = Math.max(0, hay.indexOf(terms.find(t => hay.includes(t)) || "") - 120)
    hits.push({ name: p.name, title: p.title, type: p.type, path: p.path, score, snippet: p.body.slice(at, at + 420).replace(/\s+/g, " ").trim() })
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, max)
}

// The page a save would write: where it goes, what is there now, and the new text. Nothing is written here.
export async function plan({ title, type, body, tags, status }) {
  await init()
  const kind = TYPES.includes(type) ? type : "concept"
  const name = slug(title), rel = `${VAULT}/wiki/${FOLDERS[kind]}/${name}.md`
  let before = "", created = today(), isNew = true
  const existing = (await pages()).find(p => p.name.toLowerCase() === name.toLowerCase())
  const target = existing ? existing.path : rel
  if (existing) { before = existing.text; isNew = false; created = parse(existing.text).meta.created || created }
  const tagList = [...new Set((Array.isArray(tags) ? tags : String(tags || "").split(",")).map(t => String(t).trim().replace(/^#/, "")).filter(Boolean))]
  const after = `---\ntype: ${kind}\ntitle: ${String(title).replace(/\n/g, " ")}\nstatus: ${status || (isNew ? "developing" : parse(before).meta.status || "developing")}\ncreated: ${created}\nupdated: ${today()}\ntags: [${tagList.join(", ")}]\n---\n\n${String(body || "").trim()}\n`
  return { path: target, before, after, isNew, name, kind, title: String(title) }
}
// After the page is written: keep the index, the log and the hot note in step. Deterministic, so it needs no approval.
export async function afterSave({ name, kind, title, isNew }, summary) {
  const line = `- [[${name}]]` + (summary ? `: ${String(summary).replace(/\s+/g, " ").slice(0, 160)}` : "")
  const idx = vault("wiki", "index.md")
  let index = await fsp.readFile(idx, "utf8")
  if (!index.includes(`[[${name}]]`)) {
    const head = { concept: "## Concepts", entity: "## Entities", source: "## Sources", question: "## Questions" }[kind]
    index = index.includes(head) ? index.replace(head, head + "\n" + line) : index + `\n${head}\n${line}\n`
    await fsp.writeFile(idx, index.replace(/^updated: .*$/m, "updated: " + today()))
  }
  const prepend = async (file, heading, entry, keep) => {
    const f = vault("wiki", file); let text = await fsp.readFile(f, "utf8")
    const at = text.indexOf("\n", text.indexOf(heading)) + 1
    let rest = text.slice(at).replace(/^\s*\n/, "").split("\n").filter(l => l.trim())
    const intro = rest.filter(l => !l.startsWith("- ")), items = rest.filter(l => l.startsWith("- "))
    await fsp.writeFile(f, text.slice(0, at) + "\n" + [...intro, ""].join("\n") + "\n" + [entry, ...items].slice(0, keep).join("\n") + "\n")
  }
  await prepend("log.md", "# Log", `- ${today()} ${isNew ? "added" : "updated"} [[${name}]] (${kind})`, 400)
  await prepend("hot.md", "# Recent context", `- ${today()} [[${name}]]` + (summary ? `: ${String(summary).replace(/\s+/g, " ").slice(0, 200)}` : ""), 25)
}
// Recent context for the AI: the hot note without its front matter, kept short.
export async function hot() {
  try { return parse(await fsp.readFile(vault("wiki", "hot.md"), "utf8")).body.split("\n").filter(l => l.startsWith("- ")).slice(0, 15).join("\n") } catch { return "" }
}
// Health check: links to pages that do not exist, pages nothing links to, pages missing their header fields.
export async function lint() {
  const all = await pages(), names = new Set(all.map(p => p.name.toLowerCase()))
  const linked = new Set(all.filter(p => p.type !== "meta").flatMap(p => p.links.map(l => l.toLowerCase())))
  const dead = [], orphans = [], incomplete = [], empty = []
  for (const p of all) {
    for (const l of p.links) if (!names.has(l.toLowerCase())) dead.push({ page: p.name, link: l })
    if (["meta", "overview"].includes(p.type)) continue
    if (!linked.has(p.name.toLowerCase())) orphans.push(p.name)
    const meta = parse(p.text).meta, lacking = ["type", "title", "status", "created", "updated"].filter(k => !meta[k])
    if (lacking.length) incomplete.push({ page: p.name, missing: lacking })
    if (p.body.trim().length < 40) empty.push(p.name)
  }
  let inbox = []; try { inbox = (await fsp.readdir(vault("inbox"))).filter(f => !f.startsWith(".")) } catch {}
  return { pages: all.length, dead, orphans, incomplete, empty, inbox }
}
