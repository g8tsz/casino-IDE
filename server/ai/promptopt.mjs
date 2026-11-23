// Prompt optimizer: rewrites a chat message before it is sent, so the main model gets a clearer ask in fewer turns.
// Follows the open-source claude-prompt-optimizer plugin (Hocine-Bourouih, MIT): one call to a small model with a
// fixed set of rewrite rules plus a little project context, then Use / Edit / Skip. This is our own code.
// hints() is free: plain checks on the text, no model call.
import fs from "node:fs"
import Anthropic from "@anthropic-ai/sdk"
import OpenAI from "openai"
import * as settings from "../settings.mjs"
import * as ledger from "../ledger.mjs"
import * as ws from "../workspace.mjs"

import { MIN_LENGTH, BYPASS, estimate } from "../../app/js/prompthints.js"
export { hints } from "../../app/js/prompthints.js"

const RULES = `You rewrite a message a game developer is about to send to an AI coding assistant inside Casino Studio, an IDE for Stake Engine slot and burst games. Make the message clearer and shorter so the assistant gets it right first time.

Rules:
1. Remove pleasantries and filler ("please", "thank you", "could you", "I was wondering").
2. Remove repetition.
3. Lead with the goal in one sentence.
4. Replace vague words ("fix it", "make it better", "the thing", "stuff") with the precise technical term when the message or the project context makes it clear. Never invent file names, numbers or facts that are not given.
5. Keep every file path, number, name, code snippet and @mention exactly as written.
6. If the message implies how to tell the job is done (a test passing, an RTP target, a size limit), state it as "Done when: ...". Do not make one up.
7. Use short sections (Goal, Context, Constraints, Done when) only for long or multi-part messages; a short message stays one or two sentences.
8. Keep the user's language and tone. Do not add a role line, greetings or explanations.
9. If the message is already clear and short, return it unchanged.

Reply with the rewritten message only: no preamble, no quotes, no notes.`

// Which model does the rewriting: the setting if its provider has a key, else the cheapest model that does.
export function pickModel() {
  const s = settings.load()
  const has = m => m && !!settings.getKey(m.provider)
  const wanted = settings.modelInfo(s.promptOptimizer?.model)
  if (has(wanted)) return wanted
  return s.models.filter(has).sort((a, b) => (a.in + a.out) - (b.in + b.out))[0] || null
}

function projectContext(game) {
  if (!game) return ""
  let notes = ""
  try { notes = fs.readFileSync(ws.resolve(`${game}/STUDIO_NOTES.md`), "utf8").replace(/^#.*\n/, "").replace(/\n{2,}/g, "\n").trim() } catch {}
  return `Project: ${game}` + (notes ? `\nProject notes (excerpt):\n${notes.slice(0, 600)}` : "")
}

// { text, game } -> { skipped, reason } or { original, optimized, before, after, model, usd }
export async function optimize({ text, game, signal }) {
  const original = String(text || "")
  const t = original.trim()
  if (t.length < MIN_LENGTH) return { skipped: true, reason: "Too short to improve." }
  if (t.startsWith(BYPASS) || t.startsWith("/")) return { skipped: true, reason: "Starts with * so it is sent as typed." }
  const m = pickModel()
  if (!m) return { skipped: true, reason: "No API key yet. Add one in Settings." }
  const ctx = projectContext(game)
  const user = (ctx ? ctx + "\n\n" : "") + "Message to rewrite:\n" + t.slice(0, 10_000)
  let optimized = "", usage = { in: 0, out: 0, cacheRead: 0, cacheWrite: 0 }, servedBy = m.id
  if (m.provider === "claude") {
    const c = new Anthropic({ apiKey: settings.getKey("claude") })
    // The rules are the same on every request, so they carry the cache breakpoint; the message goes last.
    const r = await c.messages.create({ model: m.id, max_tokens: 1500, system: [{ type: "text", text: RULES, cache_control: { type: "ephemeral" } }], messages: [{ role: "user", content: user }] }, { signal })
    optimized = r.content.filter(b => b.type === "text").map(b => b.text).join("").trim()
    const u = r.usage || {}
    usage = { in: u.input_tokens || 0, out: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheWrite: u.cache_creation_input_tokens || 0 }
    servedBy = r.model || m.id
  } else {
    const c = new OpenAI({ apiKey: settings.getKey("openai") })
    const r = await c.chat.completions.create({ model: m.id, messages: [{ role: "system", content: RULES }, { role: "user", content: user }] }, { signal })
    optimized = (r.choices?.[0]?.message?.content || "").trim()
    const cached = r.usage?.prompt_tokens_details?.cached_tokens || 0
    usage = { in: (r.usage?.prompt_tokens || 0) - cached, out: r.usage?.completion_tokens || 0, cacheRead: cached, cacheWrite: 0 }
    servedBy = r.model || m.id
  }
  const row = ledger.record({ provider: m.provider, model: m.id, servedBy: settings.modelInfo(servedBy) ? servedBy : m.id, usage, kind: "prompt optimizer", game })
  optimized = optimized.replace(/^["'`]+|["'`]+$/g, "").trim()
  const same = !optimized || optimized === t
  return { original: t, optimized: same ? t : optimized, same, before: estimate(t), after: estimate(same ? t : optimized), model: m.label, usd: row.usd }
}
