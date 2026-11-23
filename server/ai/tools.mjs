// Tools the AI can call. Same list for Claude and ChatGPT; each provider file turns it into its own format.
// Every path the model gives is untrusted: workspace.resolve() refuses anything outside the workspace.
import path from "node:path"
import * as ws from "../workspace.mjs"
import * as proc from "../proc.mjs"
import * as skills from "../skills.mjs"
import * as settings from "../settings.mjs"
import { analyze } from "../mathstats.mjs"
import { audit } from "../audit.mjs"
import * as images from "./images.mjs"
import * as wiki from "../wiki.mjs"
import * as video from "../video.mjs"

const str = { type: "string" }
// Kept in a fixed order: the tool list is part of the cached prompt prefix.
export const TOOLS = [
  { name: "list_dir", write: false, description: "List a folder in the workspace (the games folder). Paths are relative to the workspace root, e.g. \"my-game/math\".",
    schema: { type: "object", properties: { path: str }, required: ["path"], additionalProperties: false } },
  { name: "read_file", write: false, description: "Read a text file from the workspace. Use start_line/end_line for a part of a long file.",
    schema: { type: "object", properties: { path: str, start_line: { type: "integer" }, end_line: { type: "integer" } }, required: ["path"], additionalProperties: false } },
  { name: "search_files", write: false, description: "Search file contents under a workspace folder (case-insensitive text, or a regular expression when regex is true). Returns file, line and the matching line.",
    schema: { type: "object", properties: { query: str, path: str, regex: { type: "boolean" } }, required: ["query"], additionalProperties: false } },
  { name: "load_skill", write: false, description: "Load one of the studio's skills (its full instructions) by name. Load the matching skill before doing specialist work: math, audit, sound, mechanics, rules text. Pass ref to read one of the skill's reference files.",
    schema: { type: "object", properties: { name: str, ref: str }, required: ["name"], additionalProperties: false } },
  { name: "math_stats", write: false, description: "Numbers for a game's published math: per-mode RTP, max win, hit rate, win-size spread, Stake checks and fun rules. Reads index.json and the lookup tables.",
    schema: { type: "object", properties: { game: str }, required: ["game"], additionalProperties: false } },
  { name: "run_audit", write: false, description: "Run the pre-submission audit (Engine approval checklist as code checks) on a game folder and return each guideline's verdict and evidence.",
    schema: { type: "object", properties: { game: str }, required: ["game"], additionalProperties: false } },
  { name: "write_file", write: true, description: "Create or overwrite a text file in the workspace with the full contents. The user sees the reason and a before/after diff, and can accept it, edit it or send it back.",
    schema: { type: "object", properties: { path: str, contents: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["path", "contents", "reason"], additionalProperties: false } },
  { name: "edit_file", write: true, description: "Replace one exact piece of text in a file. old_text must appear exactly once. Prefer this over write_file for small changes.",
    schema: { type: "object", properties: { path: str, old_text: str, new_text: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["path", "old_text", "new_text", "reason"], additionalProperties: false } },
  { name: "run_command", write: true, description: "Run a shell command on the user's PC (Windows; cwd is relative to the workspace). Use it for simulations, builds, tests and checks. The user approves each command. Output is returned when it ends (10 minute limit).",
    schema: { type: "object", properties: { command: str, cwd: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["command", "reason"], additionalProperties: false } },
  { name: "generate_image", write: true, description: "Generate one image with OpenAI's image model and save it in the workspace (symbols, backgrounds, logos, UI art). One call per image: for a set of symbols call it once per symbol and repeat the same style description in every prompt so the set matches. Describe subject, style, lighting and framing; for symbols say single centred object, no text, and set transparent. Pass reference (a workspace image path) to match an existing image. Costs money per image; the user approves each one. Returns the saved path.",
    schema: { type: "object", properties: { prompt: str, name: str, dir: str, size: str, transparent: { type: "boolean" }, reference: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["prompt", "name", "dir", "reason"], additionalProperties: false } },
  { name: "wiki_search", write: false, description: "Search the studio wiki (what the studio has learned and decided across all games: mechanics, Stake feedback, rules, people, tools). Returns the best pages with a snippet; read one in full with read_file on its path. Check here before answering questions about how the studio does things.",
    schema: { type: "object", properties: { query: str }, required: ["query"], additionalProperties: false } },
  { name: "wiki_save", write: true, description: "Save or update one page of the studio wiki. Use it for lasting knowledge that will matter on other games: a rule learned from a rejection, a mechanic and how it was balanced, a decision and its reason, a summary of an ingested source. type is concept (an idea or rule), entity (a game, person, tool, operator), source (one ingested document) or question (asked and answered). Write the full page body in Markdown, link related pages as [[Page Name]], cite where a claim came from, and keep contradictions visible with both sources rather than picking one. If the page exists, pass its complete updated body. summary is one line for the index.",
    schema: { type: "object", properties: { title: str, type: str, body: str, summary: str, tags: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["title", "type", "body", "summary", "reason"], additionalProperties: false } },
  { name: "watch_video", write: true, description: "Watch a video: returns frames sampled across it with timestamps, plus captions when the video has them. source is a video file in the workspace or a web address. Use start/end (m:ss) to watch part of a long video, and detail: efficient (fewer frames), balanced, detailed, or transcript (captions only, no frames). Use it to understand how a reference game plays (pacing, feature flow, UI) or to review a recording of our own game. Frames cost tokens, so prefer a short range. Never copy another game's name, characters, art or sounds from what you see.",
    schema: { type: "object", properties: { source: str, start: str, end: str, detail: str, reason: { type: "string", description: "One plain sentence the user reads before this happens: what it changes and why." } }, required: ["source", "reason"], additionalProperties: false } },
]

// For a file change: what the file holds now and what it would hold after, so the user can see the diff first.
// Throws when an edit cannot apply (so nothing is proposed that would fail).
export async function prepareChange(name, input) {
  if (name === "wiki_save") { const p = await wiki.plan(input); return { path: p.path, before: p.before, after: p.after, isNew: p.isNew, wiki: p } }
  if (name !== "write_file" && name !== "edit_file") return null
  let before = "", isNew = false
  try {
    const f = await ws.read(input.path)
    if (f.text === undefined) throw new Error(`${input.path} is not a text file the editor can change.`)
    before = f.text
  } catch (e) { if (e.code === "ENOENT") isNew = true; else throw e }
  if (name === "write_file") return { path: input.path, before, after: input.contents, isNew }
  if (isNew) throw new Error(`${input.path} does not exist, so there is nothing to edit. Use write_file to create it.`)
  const count = before.split(input.old_text).length - 1
  if (count !== 1) throw new Error(`old_text appears ${count} times in ${input.path}; it must appear exactly once.`)
  return { path: input.path, before, after: before.replace(input.old_text, () => input.new_text), isNew: false }
}

export function validate(tool, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "input is not an object"
  for (const key of tool.schema.required) if (input[key] === undefined || input[key] === null) return "missing " + key
  for (const [key, v] of Object.entries(input)) {
    const spec = tool.schema.properties[key]
    if (!spec) return "unknown field " + key
    if (spec.type === "string" && typeof v !== "string") return key + " must be text"
    if (spec.type === "integer" && !Number.isInteger(v)) return key + " must be a whole number"
    if (spec.type === "boolean" && typeof v !== "boolean") return key + " must be true or false"
  }
  return null
}
export function describe(name, input) {
  if (name === "write_file") return `Write ${input.path} (${(input.contents || "").length.toLocaleString("en-US")} characters)`
  if (name === "edit_file") return `Edit ${input.path}`
  if (name === "run_command") return `Run: ${input.command}${input.cwd ? "   (in " + input.cwd + ")" : ""}`
  if (name === "wiki_save") return `Save wiki page "${input.title}" (${input.type})`
  if (name === "watch_video") return `Watch ${input.source}${input.start || input.end ? ` (${input.start || "0:00"} to ${input.end || "end"})` : ""}`
  if (name === "generate_image") return `Generate image ${input.dir}/${input.name}${input.transparent ? " (transparent)" : ""}`
  return name + " " + (input.path || input.query || input.name || input.game || "")
}
const clip = (text, n = 60_000) => text.length > n ? text.slice(0, n) + `\n… (${(text.length - n).toLocaleString("en-US")} more characters not shown; read a narrower range)` : text

export async function execute(name, input, { onOutput, onImage, game } = {}) {
  switch (name) {
    case "list_dir": {
      const items = await ws.list(input.path)
      return items.map(i => (i.dir ? "[dir]  " : "       ") + i.name).join("\n") || "(empty)"
    }
    case "read_file": {
      const f = await ws.read(input.path)
      if (f.binary) return "Binary file, " + f.size + " bytes."
      if (f.tooLarge) return "File is too large to read whole (" + f.size + " bytes). Use search_files."
      let lines = f.text.split("\n")
      const from = Math.max(1, input.start_line || 1), to = Math.min(lines.length, input.end_line || lines.length)
      // With no range asked for, a long file is cut at 400 lines: the model asks for the part it needs.
      const whole = !input.start_line && !input.end_line, total = lines.length
      lines = lines.slice(from - 1, whole ? Math.min(to, 400) : to)
      const more = whole && total > 400 ? `\n… ${total - 400} more lines (file has ${total}). Ask for start_line/end_line, or use search_files.` : ""
      return clip(lines.map((l, i) => `${from + i}\t${l}`).join("\n"), 40_000) + more
    }
    case "search_files": {
      const hits = await ws.search(input.query, input.path || "", { regex: !!input.regex, max: 60 })
      return (hits.map(h => `${h.path}:${h.line}: ${h.text.slice(0, 160)}`).join("\n") || "No matches.") + (hits.length >= 60 ? "\n… more matches not shown: narrow the query or the path." : "")
    }
    case "load_skill": {
      if (input.ref) return clip((await skills.getRef(input.name, input.ref)) ?? "No such reference file.")
      const s = await skills.get(input.name)
      if (!s) return "No skill named " + input.name
      return clip(s.text + (s.refs.length ? "\n\nReference files (load with ref): " + s.refs.join(", ") : ""), 40_000)
    }
    case "math_stats": {
      const info = ws.gameInfo(input.game)
      if (!info.publish) return "No published math found for " + input.game + " (no index.json)."
      const r = await analyze(ws.resolve(info.publish), settings.load().funRules, ws.buildDirs(ws.resolve(input.game)))
      // Compact: rounded numbers, only the win sizes that occur, and only the checks that failed.
      const n = v => typeof v === "number" ? Number(v.toPrecision(5)) : v
      const failed = list => list.filter(c => !c.pass).map(c => ({ check: c.label, mode: c.mode || undefined, found: c.detail || undefined }))
      return JSON.stringify({ folder: info.publish,
        modes: r.modes.map(m => ({ name: m.name, cost: m.cost, rtp: n(m.rtp), maxWin: m.maxWin, maxWinChance: n(m.maxProb), hitRate: n(m.hitRate), swing: n(m.std), books: m.rows, bonusChance: m.bonusRate == null ? undefined : n(m.bonusRate),
          winSizes: Object.fromEntries((m.buckets || []).filter(b => b.prob > 0).map(b => [b.key, [n(b.prob), n(b.rtpShare)]])) })),
        winSizesAre: "[chance, share of the return] per win size in x the base bet",
        stakeChecks: { passed: r.stakePassed, of: r.stake.length, failed: failed(r.stake) },
        operatorRisk: r.risk ? { failedClasses: r.risk.classes.filter(c => c.fail).map(c => ({ class: c.label, limit: c.limit, worst: c.value, modes: c.modes })), exposureCap: r.risk.exposure, betCostCap: r.risk.betCap, largestMaxBet: r.risk.largestTemplate } : undefined,
        funRules: { passed: r.funPassed, of: r.fun.length, failed: failed(r.fun) } })
    }
    case "run_audit": {
      const r = await audit(input.game)
      // Compact: what needs work in full, what passed as a list of ids.
      const open = r.items.filter(i => !["PASS", "N/A"].includes(i.verdict))
      return JSON.stringify({ counts: r.counts, ranTheGame: !!r.ran,
        open: open.map(i => ({ id: i.id, title: i.title, verdict: i.verdict, found: i.found, fix: i.fix || undefined, at: i.evidence?.length ? i.evidence.slice(0, 4).map(e => `${e.file}:${e.line}`) : undefined })),
        passed: r.items.filter(i => i.verdict === "PASS").map(i => i.id), notApplicable: r.items.filter(i => i.verdict === "N/A").map(i => i.id) })
    }
    case "write_file": {
      const r = await ws.write(input.path, input.contents)
      return `Wrote ${r.path} (${r.size} bytes).`
    }
    case "edit_file": {
      const f = await ws.read(input.path)
      if (f.text === undefined) return "Cannot edit: not a text file."
      const count = f.text.split(input.old_text).length - 1
      if (count !== 1) throw new Error(`old_text appears ${count} times in ${input.path}; it must appear exactly once.`)
      await ws.write(input.path, f.text.replace(input.old_text, () => input.new_text))
      return `Edited ${input.path}.`
    }
    case "run_command": {
      const cwd = ws.resolve(input.cwd || "")
      const r = await proc.run({ command: input.command, cwd, onData: onOutput })
      // Progress bars and colour codes are noise to a model: keep the words and the tail of the output.
      const out = r.output.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "\n").replace(/^[\s│┌┐└┘─█-]*$/gm, "").replace(/\n{2,}/g, "\n")
      return `exit code ${r.code}\n` + (out.length > 12_000 ? "… (earlier output dropped)\n" + out.slice(-12_000) : out)
    }
    case "wiki_search": {
      const hits = await wiki.search(input.query)
      return hits.length ? hits.map(h => `${h.title} (${h.type}) — ${h.path}\n  ${h.snippet}`).join("\n") : "Nothing in the studio wiki matches."
    }
    case "watch_video": return await video.watch(input)        // { text, images }
    case "generate_image": {
      const r = await images.generate({ ...input, game: game || "" })
      onImage?.(r.path)
      return `Saved ${r.path} (${Math.round(r.bytes / 1024)} KB, model ${r.model}${r.usd != null ? ", $" + r.usd.toFixed(4) : ""}).`
    }
  }
  throw new Error("Unknown tool " + name)
}
export const touchedPath = (name, input) => (name === "write_file" || name === "edit_file") ? input.path : null
export const relDisplay = p => p.split(path.sep).join("/")
