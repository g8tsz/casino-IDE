// Chat sessions: picks the model (Auto routes by the kind of job), runs the provider turn, gates writes and commands
// behind approval, and records every request in the spend ledger.
import fs from "node:fs"
import path from "node:path"
import * as settings from "../settings.mjs"
import * as ledger from "../ledger.mjs"
import * as skills from "../skills.mjs"
import * as ws from "../workspace.mjs"
import * as claude from "./claude.mjs"
import * as openai from "./openai.mjs"
import { TOOLS, execute, describe, touchedPath } from "./tools.mjs"

const chats = new Map()
const approvals = new Map()
let seq = 0

function chat(id) {
  if (!chats.has(id)) chats.set(id, { id, claude: [], openai: [], abort: null })
  return chats.get(id)
}
export function reset(id) { chats.delete(id) }
export function stop(id) { chats.get(id)?.abort?.abort() }
export function approve(id, ok) { const r = approvals.get(id); if (r) { approvals.delete(id); r(!!ok) } }

// The system prompt is built once and stays byte-identical between requests, so the prompt cache holds.
let systemCache = null
export async function systemPrompt() {
  if (systemCache) return systemCache
  let agents = ""
  try { agents = fs.readFileSync(path.join(ws.repoRoot(), "AGENTS.md"), "utf8") } catch {}
  systemCache = `You are the assistant inside Casino Studio, a desktop IDE for building Stake Engine casino games (slot games and burst games) from idea to a finished upload: math, frontend, sounds, rules text, audit.

How to work:
- The workspace is the studio's games folder. Each game has its own folder with frontend/, math/ and art/. All tool paths are relative to the workspace root.
- Read before you change. Keep edits inside the game the user is working on. Never edit another game's folder or the kit bases.
- New slot math uses Slot Engine 0.4 (TypeScript). New games start from the kit: python _game-kit/new_game.py <folder> "<Name>" --family slot-engine|burst|slot.
- Math must pass Stake's limits: RTP per mode 90% to 98%, modes within 0.5% of each other, 20 modes at most, payouts in steps of 0.1x, book ids from 0.
- Frontends are static files with no outside fetches, under 15 MB, and read rgs_url and sessionID from the URL.
- For art, use generate_image: one call per image, the same style words in every prompt of a set, saved under the game's art/generated folder unless told otherwise. Symbols: transparent background, single centred object, no text.
- Use math_stats and run_audit to check your work with real numbers instead of estimating.
- Load a skill with load_skill before specialist work. Skills hold the studio's rules for that kind of job.
- Say plainly what you did, what you checked and what is still open. Short answers; no filler.

Studio skills (load by name):
${await skills.index()}

Repository guide (AGENTS.md):
${agents}`
  return systemCache
}
export function invalidateSystem() { systemCache = null }

const KIND_WORDS = [
  ["math", /\brtp\b|math|reel|payout|paytable|optimi[sz]|book|lookup|volatil|simulat|hit rate|max win|weights?/i],
  ["audit", /audit|review|guideline|compliance|social wording|approval|submission/i],
  ["text", /rules text|rewrite|wording|description|translate|copy for|game info|tagline/i],
]
export function route(model, kind, text) {
  const s = settings.load()
  const has = id => { const m = settings.modelInfo(id); return m && (m.provider === "claude" ? claude.available() : openai.available()) }
  if (model && model !== "auto") return { model, reason: "chosen by you" }
  let k = kind && s.routes[kind] ? kind : null
  if (!k) k = KIND_WORDS.find(([, re]) => re.test(text))?.[0]
  if (!k) k = text.length < 160 && !/```|\bfile\b|\bcode\b|implement|build|fix|write|create|change/i.test(text) ? "quick" : "code"
  let id = s.routes[k]
  let reason = `Auto: ${k} job`
  if (!has(id)) {
    const other = s.models.find(m => has(m.id))
    if (other) { reason += ` (no key for ${id}, using ${other.id})`; id = other.id }
  }
  return { model: id, reason, kind: k }
}

export async function send({ chatId, text, model, kind, game, mode, skillNames, context, compare }, emit) {
  const c = chat(chatId || "main")
  const r = route(model, kind, text)
  const info = settings.modelInfo(r.model)
  if (!info) throw new Error("Unknown model: " + r.model + ". Add it in Settings.")
  const provider = info.provider
  if (!(provider === "claude" ? claude.available() : openai.available()))
    throw new Error(`No ${provider === "claude" ? "Claude" : "OpenAI"} API key yet. Add one in Settings.`)
  emit({ type: "route", model: r.model, label: info.label, provider, reason: r.reason })

  const s = settings.load()
  const sum = ledger.summary()
  if (s.monthlyBudget > 0 && sum.month.usd >= s.monthlyBudget)
    emit({ type: "note", text: `This month's AI spend ($${sum.month.usd.toFixed(2)}) is over your budget of $${s.monthlyBudget.toFixed(2)}.` })

  // Changing content goes last, in the user message, after the cached prefix.
  let userText = text
  const extra = []
  if (game) extra.push(`Current game folder: ${game}`)
  if (context?.file) extra.push(`Open file: ${context.file}`)
  if (context?.selection) extra.push("Selected text:\n```\n" + context.selection.slice(0, 8000) + "\n```")
  for (const name of skillNames || []) {
    const sk = await skills.get(name)
    if (sk) extra.push(`Skill "${name}" (attached by the user):\n${sk.text.slice(0, 60_000)}`)
  }
  if (extra.length) userText = extra.join("\n\n") + "\n\n" + text

  const allowWrite = mode !== "ask" && !compare
  const system = await systemPrompt()
  const ctrl = new AbortController()
  c.abort = ctrl
  const touched = new Set()

  const runTool = async (name, input) => {
    const tool = TOOLS.find(t => t.name === name)
    const id = "t" + (++seq)
    emit({ type: "tool", id, name, summary: describe(name, input), input: name === "write_file" ? { path: input.path } : input })
    if (tool.write) {
      // Images cost money each, so they always ask.
      const auto = name === "generate_image" ? false : name === "run_command" ? s.autoApproveCommands : s.autoApproveWrites
      if (!auto) {
        emit({ type: "approval", id, name, summary: describe(name, input), preview: name === "generate_image" ? input.prompt : name === "write_file" ? input.contents.slice(0, 4000) : name === "edit_file" ? `- ${input.old_text.slice(0, 1500)}\n+ ${input.new_text.slice(0, 1500)}` : input.command })
        const ok = await new Promise(resolve => { approvals.set(id, resolve); ctrl.signal.addEventListener("abort", () => resolve(false), { once: true }) })
        if (!ok) { emit({ type: "tool_done", id, error: true, text: "Declined" }); return { text: "The user declined this action.", error: true } }
      }
    }
    try {
      const out = await execute(name, input, { game, onOutput: chunk => emit({ type: "tool_output", id, text: chunk }), onImage: p => emit({ type: "image", id, path: p }) })
      const p = touchedPath(name, input); if (p) { touched.add(p); emit({ type: "file_changed", path: p }) }
      emit({ type: "tool_done", id, text: out.slice(0, 1500) })
      return { text: out }
    } catch (e) {
      emit({ type: "tool_done", id, error: true, text: e.message })
      return { text: e.message, error: true }
    }
  }
  const totals = { in: 0, out: 0, cacheRead: 0, cacheWrite: 0, usd: 0, requests: 0 }
  const onUsage = (usage, servedBy) => {
    const row = ledger.record({ provider, model: r.model, servedBy: settings.modelInfo(servedBy) ? servedBy : r.model, usage, kind: compare ? "second opinion" : (kind || r.kind || "chat"), game, chatId: c.id })
    for (const k of ["in", "out", "cacheRead", "cacheWrite"]) totals[k] += usage[k]
    totals.usd += row.usd || 0; totals.requests++
    emit({ type: "usage", ...totals, priced: row.usd != null })
  }

  // A second opinion reads the conversation as plain text and does not join the main history.
  const own = provider === "claude" ? c.claude : c.openai
  const history = compare ? [...own.filter(m => typeof m.content === "string")] : own
  const mark = history.length
  history.push({ role: "user", content: userText })
  const other = provider === "claude" ? c.openai : c.claude
  let answer = ""
  try {
    const args = { model: r.model, system, history, allowWrite, useTools: !compare, effort: s.effort, signal: ctrl.signal, emit, runTool, onUsage }
    answer = provider === "claude" ? await claude.turn(args) : await openai.turn(args)
    // Keep the other provider's history in step (text only), so switching models mid-chat keeps the thread.
    if (!compare) { other.push({ role: "user", content: userText }); other.push({ role: "assistant", content: answer || "(no text reply)" }) }
  } catch (e) {
    // A stopped or failed turn can end on a tool call with no result, which the next request would be refused for:
    // drop the unfinished turn from the history.
    history.length = mark
    if (ctrl.signal.aborted) emit({ type: "note", text: "Stopped. That unfinished turn was not kept in the conversation." })
    else throw e
  } finally {
    c.abort = null
  }
  emit({ type: "done", model: r.model, totals, touched: [...touched] })
}
