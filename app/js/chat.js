// AI chat dock: one saved conversation per project, Claude and ChatGPT in one thread, Auto model routing,
// and a look at every change before it happens: why, a before/after diff, then accept, edit or send it back.
import * as api from "./api.js"
import { h, clear, md, money, kTok, toast, modal, closeModal } from "./ui.js"
import { app, refreshSpend, refreshGame } from "./main.js"
import * as files from "./files.js"
import { projectFiles, rank } from "./palette.js"
import { hints, MIN_LENGTH, BYPASS } from "./prompthints.js"

let msgs, input, modelSel, modeSeg, chipsEl, sendBtn, title, busy = false
let mode = "agent"
const attached = new Set()
let last = null      // { text, kind } of the last question, for a second opinion
let busyChat = "main"
// One conversation per project: its messages here, its history (saved to disk) on the backend.
const threads = new Map()
const chatKey = () => app.game || "main"
const scroll = () => { msgs.scrollTop = msgs.scrollHeight }

// ---------- diff ----------
// Line diff (longest common subsequence). Returns [{ t: " " | "+" | "-", s }]. Very large files fall back to a summary.
export function lineDiff(before, after) {
  const a = before.split("\n"), b = after.split("\n")
  let start = 0; while (start < a.length && start < b.length && a[start] === b[start]) start++
  let endA = a.length, endB = b.length; while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB-- }
  const x = a.slice(start, endA), y = b.slice(start, endB)
  const out = a.slice(0, start).map(s => ({ t: " ", s }))
  if (x.length * y.length > 4_000_000) { for (const s of x) out.push({ t: "-", s }); for (const s of y) out.push({ t: "+", s }) }
  else {
    const n = x.length, m = y.length, w = m + 1, L = new Uint32Array((n + 1) * w)
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i * w + j] = x[i] === y[j] ? L[(i + 1) * w + j + 1] + 1 : Math.max(L[(i + 1) * w + j], L[i * w + j + 1])
    let i = 0, j = 0
    while (i < n && j < m) { if (x[i] === y[j]) { out.push({ t: " ", s: x[i] }); i++; j++ } else if (L[(i + 1) * w + j] >= L[i * w + j + 1]) out.push({ t: "-", s: x[i++] }); else out.push({ t: "+", s: y[j++] }) }
    while (i < n) out.push({ t: "-", s: x[i++] }); while (j < m) out.push({ t: "+", s: y[j++] })
  }
  for (const s of a.slice(endA)) out.push({ t: " ", s })
  return out
}
// Changed lines with two lines of context around them.
function diffView(change) {
  const d = lineDiff(change.before, change.after)
  const added = d.filter(l => l.t === "+").length, removed = d.filter(l => l.t === "-").length
  const keep = new Uint8Array(d.length)
  d.forEach((l, i) => { if (l.t !== " ") for (let k = Math.max(0, i - 2); k <= Math.min(d.length - 1, i + 2); k++) keep[k] = 1 })
  const box = h("div.diff"); let shown = 0, skipped = 0
  for (let i = 0; i < d.length; i++) {
    if (!keep[i]) { skipped++; continue }
    if (skipped) { box.append(h("div.gap", `⋯ ${skipped} unchanged line${skipped > 1 ? "s" : ""}`)); skipped = 0 }
    if (++shown > 400) { box.append(h("div.gap", "⋯ more changes: open the full diff")); break }
    box.append(h("div" + (d[i].t === "+" ? ".add" : d[i].t === "-" ? ".del" : ""), d[i].t + " " + d[i].s))
  }
  if (!added && !removed) box.append(h("div.gap", "No difference: the file already holds this."))
  const stat = h("div.diffstat", h("b", change.path), change.isNew ? "  new file  " : "  ", h("span.ok", "+" + added), " ", h("span.bad", "−" + removed))
  return [stat, box]
}
// Full side-by-side diff in the editor. The right side can be edited; "Accept my version" sends that text.
async function openFullDiff(change, onAccept) {
  const host = h("div", { id: "diffhost" })
  let editor = null
  const done = () => { editor?.dispose(); closeModal() }
  modal([h("h2", (change.isNew ? "New file: " : "Change to ") + change.path), h("p.muted", "Left is the file now, right is what the AI proposes. You can edit the right side before accepting."), host,
    h("div.row", { style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button.btn", { onclick: done }, "Close"),
      onAccept && h("button.btn.primary", { onclick: () => { const text = editor.getModifiedEditor().getValue(); done(); onAccept(text) } }, "Accept this version"))])
  document.querySelector("#modal .dialog").classList.add("wide")
  const monaco = await files.loadMonaco()
  editor = monaco.editor.createDiffEditor(host, { theme: "studio", automaticLayout: true, fontSize: 12, readOnly: !onAccept, originalEditable: false, renderSideBySide: true, minimap: { enabled: false } })
  const ext = change.path.split(".").pop().toLowerCase(), lang = { js: "javascript", mjs: "javascript", ts: "typescript", json: "json", html: "html", css: "css", md: "markdown", py: "python" }[ext] || "plaintext"
  editor.setModel({ original: monaco.editor.createModel(change.before, lang), modified: monaco.editor.createModel(change.after, lang) })
}

// ---------- status strip (HUD) ----------
// Two lines under the conversation, like a terminal status line: which model and project, how full the context is and
// what has been spent, then what the AI is doing right now and what it has done this turn.
const hud = { model: "", tools: new Map(), running: "", git: {}, gitAt: 0, month: null }
let hudEl
const bar = (frac, cls) => h("span.hbar", h("i." + cls, { style: { width: Math.max(0, Math.min(100, Math.round(frac * 100))) + "%" } }))
async function refreshHudData() {
  if (Date.now() - hud.gitAt > 20_000) { hud.gitAt = Date.now(); hud.git = await api.get("/git", { game: app.game || "" }).catch(() => ({})) }
  hud.month = await api.get("/spend").then(s => s.month.usd).catch(() => hud.month)
  drawHud()
}
function drawHud() {
  if (!hudEl) return
  const s = app.state.settings, sel = modelSel?.value
  const model = hud.model || (sel && sel !== "auto" ? s.models.find(m => m.id === sel)?.label : "Auto")
  const info = s.models.find(m => m.label === hud.model) || {}
  const window_ = info.window || (info.provider === "openai" ? 400000 : 1000000)
  const used = contextSize.get(chatKey()) || 0, frac = used / window_
  const line1 = h("div.hline", h("b", `[${model}]`), h("span.sep", "│"), h("span", app.game || "no project"), hud.git.branch ? h("span.git", ` git:(${hud.git.branch}${hud.git.dirty ? "*" : ""})`) : null)
  const line2 = h("div.hline", h("span", { title: `${used.toLocaleString("en-US")} of about ${window_.toLocaleString("en-US")} tokens are sent with your next message` }, "Context "), bar(frac, frac < 0.5 ? "g" : frac < 0.8 ? "y" : "r"), h("span", ` ${Math.round(frac * 100)}%`),
    used > 20_000 ? h("button.link", { style: { marginLeft: "6px" }, title: "Have the AI write a short summary, then drop the old messages. One cheap request; every message after it is smaller.", onclick: () => send("Write a summary of this conversation for carrying on later, under 300 words: what the game is, decisions made, files changed and how, what was checked, and what is still open. No preamble.", { compact: true, label: "Compact this conversation" }) }, "Compact") : null,
    h("span.sep", "│"), s.monthlyBudget > 0 ? [h("span", "Month "), bar((hud.month || 0) / s.monthlyBudget, (hud.month || 0) < s.monthlyBudget * 0.8 ? "g" : (hud.month || 0) < s.monthlyBudget ? "y" : "r"), h("span", ` ${money(hud.month || 0)} of ${money(s.monthlyBudget)}`)] : h("span", `Month ${money(hud.month || 0)}`))
  const done = [...hud.tools.entries()].map(([name, n]) => `✓ ${name}${n > 1 ? " ×" + n : ""}`)
  const line3 = hud.running || done.length ? h("div.hline.tools", hud.running ? h("span.run", "◐ " + hud.running) : null, hud.running && done.length ? h("span.sep", "|") : null, done.join(" | ")) : null
  clear(hudEl).append(...[line1, line2, line3].filter(Boolean))
}
const contextSize = new Map()
let meter
function drawMeter() {
  drawHud()
  if (!meter) return
  const n = 0
  clear(meter)
  if (!n) return
  meter.append(h("span" + (n > 120_000 ? ".warn" : ".faint"), { title: "Tokens sent with your next message: the system prompt, the tools and everything said so far. Most of it is read from cache at a tenth of the price, but it still grows with every turn." }, `${kTok(n)} carried`),
    n > 20_000 ? h("button.link", { title: "Have the AI write a short summary, then drop the old messages. Costs one cheap request; every message after it is smaller.", onclick: () => send("Write a summary of this conversation for carrying on later, under 300 words: what the game is, decisions made, files changed and how, what was checked, and what is still open. No preamble.", { compact: true, label: "Compact this conversation" }) }, "Compact") : null)
}

// ---------- threads ----------
const usageLine = u => `${u.priced ? money(u.usd) : "no price set"} · ${kTok(u.in)} in (${u.in ? Math.round(100 * u.cacheRead / u.in) : 0}% cached) · ${kTok(u.out)} out · ${u.requests} request${u.requests > 1 ? "s" : ""}`
function renderSaved(thread, view) {
  for (const m of view) {
    if (m.role === "user") { thread.append(h("div.msg.user", m.text)); continue }
    const body = h("div")
    for (const t of m.tools || []) body.append(h("div.toolcard" + (t.error ? ".err" : ""), h("div.t", t.summary), t.reason && h("div.reason", t.reason), t.result && h("div" + (t.error ? ".bad" : ".faint"), t.result),
      t.image && h("img.checker", { src: api.rawUrl(t.image), style: { maxWidth: "160px", display: "block", marginTop: "6px" } })))
    if (m.text) { const el = h("div"); el.innerHTML = md(m.text); body.append(el) }
    for (const n of m.notes || []) body.append(h("div.note", n))
    thread.append(h("div.msg.ai", h("div.who", m.who || "AI"), body, m.usage && h("div.usage", usageLine(m.usage))))
  }
}
function currentThread() {
  const key = chatKey()
  if (!threads.has(key)) {
    const t = h("div.thread", h("div.muted", app.game ? `This chat belongs to ${app.game} and is saved with it. Ask for anything on the way from idea to upload. Before the AI changes anything it says why and shows you the difference.` : "Open a project to get a chat for it. This one is for general questions."))
    threads.set(key, t); msgs.append(t)
    api.get("/chat/history", { chatId: key }).then(view => { if (view.length && threads.get(key) === t && t.childElementCount <= 1) { renderSaved(t, view); t.append(h("div.faint", { style: { fontSize: "11px", textAlign: "center" } }, "— earlier conversation, saved —")); scroll() } }).catch(() => {})
  }
  return threads.get(key)
}
export function switchProject() {
  if (!msgs) return
  const cur = currentThread()
  for (const t of threads.values()) t.hidden = t !== cur
  if (title) title.textContent = app.game || "General"
  hud.gitAt = 0; refreshHudData()
  scroll()
}

function modelOptions() {
  clear(modelSel).append(h("option", { value: "auto" }, "Auto (best for the job)"))
  const s = app.state
  for (const m of s.settings.models) {
    const has = s.providers[m.provider]
    modelSel.append(h("option", { value: m.id, disabled: !has }, m.label + (has ? "" : " (no key)")))
  }
}
function drawChips() {
  clear(chipsEl)
  for (const name of attached) chipsEl.append(h("button.chipx", { title: "Remove this skill from the next message", onclick: () => { attached.delete(name); drawChips() } }, name + " ×"))
}
export function attachSkill(name) { attached.add(name); drawChips(); document.getElementById("chat").classList.remove("closed"); toast(`"${name}" will go with your next message.`) }

// Other views call this to hand the AI a ready-made job.
export function ask(text, opts = {}) {
  document.getElementById("chat").classList.remove("closed")
  for (const s of opts.skills || []) attached.add(s)
  drawChips()
  if (opts.send) return send(text, opts)
  input.value = text; input.focus()
}

// A change the AI wants to make, waiting for the user: why, the diff, then accept / open the full diff / send back.
function proposal(card, ev) {
  card.classList.add("wait")
  const parts = []
  const answer = body => { api.post("/chat/approve", { id: ev.id, ...body }); for (const p of parts) p.remove(); card.classList.remove("wait"); if (body.ok && ev.change) card.append(h("div.faint", body.contents != null && body.contents !== ev.change.after ? "Accepted with your edits" : "Accepted")) }
  if (ev.change) parts.push(...diffView(ev.change)); else if (ev.preview) parts.push(h("pre", ev.preview))
  const note = h("input", { type: "text", placeholder: "Or say what to do instead, then Send back" })
  const sendBack = () => answer({ ok: false, note: note.value.trim() })
  note.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); sendBack() } }
  parts.push(h("div.row", { style: { marginTop: "6px", gap: "6px" } },
    h("button.btn.primary.small", { onclick: () => answer({ ok: true }) }, ev.change ? "Accept" : "Allow"),
    ev.change && h("button.btn.small", { title: "See it side by side, and edit it before accepting", onclick: () => openFullDiff(ev.change, text => answer({ ok: true, contents: text })) }, "Open diff / edit"),
    h("button.btn.small", { onclick: () => answer({ ok: false }) }, "Decline")),
    h("div.sendback", note, h("button.btn.small", { onclick: sendBack }, "Send back")))
  card.append(...parts)
}

async function send(text, opts = {}) {
  if (busy || !text.trim()) return
  // Nothing connected: keep what was typed and say how to fix it, instead of sending into an error.
  if (!app.state.providers.claude && !app.state.providers.openai) {
    input.value = input.value || text
    const t = currentThread(); t.querySelector(".nokey")?.remove()
    t.append(h("div.banner.warn.nokey", h("div", h("b", "No AI is connected yet"), "Add a Claude or ChatGPT key and your message will send."), h("div.grow"), h("button.btn.primary.small", { onclick: async () => (await import("./main.js")).go("settings") }, "Open Settings")))
    return scroll()
  }
  busy = true; sendBtn.textContent = "Stop"
  hud.tools.clear(); hud.running = ""
  last = { text, kind: opts.kind }
  const thread = currentThread(), chatId = chatKey(), game = app.game
  busyChat = chatId
  thread.append(h("div.msg.user", opts.label || text))
  const box = h("div.msg.ai"), who = h("div.who", "…"), bodyEl = h("div"), usageEl = h("div.usage")
  let think = null, textEl = null, raw = ""
  box.append(who, bodyEl, usageEl); thread.append(box); scroll()
  const cards = new Map()
  const skillNames = [...attached]; attached.clear(); drawChips()
  const onEvent = ev => {
    if (ev.type === "route") { who.textContent = `${ev.label} · ${ev.reason}`; hud.model = ev.label; drawHud() }
    else if (ev.type === "thinking") { if (!think) { think = h("div.think"); bodyEl.append(think) } think.textContent += ev.text; think.scrollTop = think.scrollHeight }
    else if (ev.type === "text") {
      if (!textEl) { textEl = h("div"); raw = ""; bodyEl.append(textEl); think = null }
      raw += ev.text; textEl.innerHTML = md(raw)
    }
    else if (ev.type === "tool") { const c = h("div.toolcard", h("div.t", ev.summary), ev.reason && h("div.reason", ev.reason)); cards.set(ev.id, c); bodyEl.append(c); textEl = null; c.dataset.tool = ev.name; hud.running = ev.summary.slice(0, 60); drawHud() }
    else if (ev.type === "frames") { const c = cards.get(ev.id); c?.append(h("div.faint", `${ev.count} frame${ev.count === 1 ? "" : "s"} sent to the AI`), ev.thumb && h("img", { src: ev.thumb, style: { maxWidth: "200px", display: "block", marginTop: "6px", borderRadius: "4px" } })) }
    else if (ev.type === "approval") proposal(cards.get(ev.id), ev)
    else if (ev.type === "change") { const c = cards.get(ev.id); if (ev.change) { c.append(...diffView(ev.change), h("button.link", { onclick: () => openFullDiff(ev.change) }, "Open full diff")) } }   // auto-approved: shown, not waited on
    else if (ev.type === "tool_output") { const c = cards.get(ev.id); let p = c.querySelector("pre.out"); if (!p) { p = h("pre.out"); c.append(p) } p.textContent = (p.textContent + ev.text).slice(-4000); p.scrollTop = p.scrollHeight }
    else if (ev.type === "tool_done") { const c = cards.get(ev.id); if (ev.error) { c.classList.add("err"); c.append(h("div.bad", ev.text)) } else if (c?.dataset.tool) hud.tools.set(c.dataset.tool, (hud.tools.get(c.dataset.tool) || 0) + 1); hud.running = ""; drawHud() }
    else if (ev.type === "image") cards.get(ev.id)?.append(h("img.checker", { src: api.rawUrl(ev.path), title: ev.path, style: { maxWidth: "160px", display: "block", marginTop: "6px" } }))
    else if (ev.type === "file_changed") files.reloadIfOpen(ev.path)
    else if (ev.type === "note") bodyEl.append(h("div.note", ev.text))
    else if (ev.type === "usage") { usageEl.textContent = usageLine({ ...ev, in: ev.in + ev.cacheRead + ev.cacheWrite }); contextSize.set(chatId, ev.context); drawMeter() }
    else if (ev.type === "error") { if (who.textContent === "…") who.textContent = "Not sent"; bodyEl.append(h("div.bad", ev.text)) }
    else if (ev.type === "done" && !opts.compare && !opts.compact) {
      const other = app.state.settings.models.find(m => app.state.providers[m.provider] && m.provider !== app.state.settings.models.find(x => x.id === ev.model)?.provider)
      if (other) usageEl.append("  ", h("button.link", { onclick: () => send(last.text, { ...last, compare: true, model: other.id, label: `Second opinion from ${other.label}` }) }, `Second opinion from ${other.label}`))
    }
    scroll()
  }
  // @name in the message attaches that file: an exact path, or the best match by file name in this project.
  const attachedFiles = []
  const mentions = [...text.matchAll(/(^|\s)@([\w./-]+)/g)].map(m => m[2])
  if (mentions.length && game) {
    const all = await projectFiles()
    for (const name of mentions) { const hit = all.find(p => p === name || p === game + "/" + name) || rank(name, all)[0]; if (hit && !attachedFiles.includes(hit)) attachedFiles.push(hit) }
    if (attachedFiles.length) bodyEl.append(h("div.faint", { style: { fontSize: "11px" } }, "Attached: " + attachedFiles.map(p => p.split("/").slice(1).join("/")).join(", ")))
  }
  try {
    await api.stream("/chat", { chatId, text, files: attachedFiles, label: opts.label, model: opts.model || modelSel.value, kind: opts.kind, game, mode: opts.mode || mode, skillNames, context: files.context(), compare: !!opts.compare, compact: !!opts.compact }, onEvent)
  } catch (e) { bodyEl.append(h("div.bad", e.message)) }
  busy = false; sendBtn.textContent = "Send"
  hud.running = ""; refreshHudData()
  refreshSpend(); refreshGame()
}

export function mount(el) {
  modelSel = h("select", { title: "Which AI answers" })
  modeSeg = h("div.seg", h("button.on", { title: "Can change files, run commands and make images. It says why and shows the difference first; you accept, edit or send back each one.", onclick: e => setMode("agent", e.target) }, "Agent"), h("button", { title: "Read-only: answers and reads, never changes anything", onclick: e => setMode("ask", e.target) }, "Ask"))
  const setMode = (m, btn) => { mode = m; for (const b of modeSeg.children) b.classList.toggle("on", b === btn) }
  msgs = h("div", { id: "msgs" })
  title = h("span.chatname")
  input = h("textarea", { placeholder: "Message the AI  (Enter sends, Shift+Enter for a new line)" })
  chipsEl = h("div.chips")
  sendBtn = h("button.btn.primary", { onclick: () => busy ? api.post("/chat/stop", { chatId: busyChat }) : go() }, "Send")
  // Prompt optimizer. "*" at the start sends as typed; in "ask" mode every other message is rewritten first.
  const optMode = () => app.state.settings?.promptOptimizer?.mode || "button"
  const go = () => {
    let t = input.value
    if (!t.trim()) return
    if (t.trimStart().startsWith(BYPASS)) { input.value = ""; drawHints(); return send(t.trimStart().slice(1).trimStart()) }
    if (optMode() === "ask" && t.trim().length >= MIN_LENGTH && !t.trimStart().startsWith("/") && (app.state.providers.claude || app.state.providers.openai)) return improve(t)
    input.value = ""; drawHints(); send(t)
  }
  const hintsEl = h("div.prompthints", { hidden: true })
  const drawHints = () => {
    const list = optMode() === "off" ? [] : hints(input.value)
    clear(hintsEl); hintsEl.hidden = !list.length
    for (const s of list) hintsEl.append(h("div", "• " + s))
  }
  let hintTimer = 0
  const improveBtn = h("button.btn", { title: "Rewrite this message with the small model so it is clearer and shorter. You see both before anything is sent. Start a message with * to skip this.", onclick: () => { if (!busy && input.value.trim()) improve(input.value) } }, "Improve")
  async function improve(text) {
    if (!app.state.providers.claude && !app.state.providers.openai) return send(text)
    const thread = currentThread()
    const card = h("div.msg.ai.optcard", h("div.who", "Prompt optimizer · rewriting…"))
    thread.append(card); scroll()
    improveBtn.disabled = true
    let r
    try { r = await api.post("/prompt/optimize", { text, game: app.game }) }
    catch (e) { card.append(h("div.bad", e.message), h("div.row", h("button.btn.small", { onclick: () => { card.remove(); input.value = ""; drawHints(); send(text) } }, "Send mine as typed"))); improveBtn.disabled = false; return scroll() }
    improveBtn.disabled = false
    clear(card)
    if (r.skipped) { card.remove(); toast(r.reason); return }
    const diff = r.after - r.before
    const sizeNote = r.same ? "already clear: no change" : diff < 0 ? `${r.before} → ${r.after} tokens (${diff}, ${Math.round(-diff / Math.max(1, r.before) * 100)}% shorter)` : diff > 0 ? `${r.before} → ${r.after} tokens (+${diff}, clearer)` : `${r.before} → ${r.after} tokens`
    const edited = h("textarea", { style: { width: "100%", minHeight: "70px" } }); edited.value = r.optimized
    const finish = t => { card.remove(); input.value = ""; drawHints(); send(t) }
    card.append(h("div.who", `Prompt optimizer · ${r.model} · ${sizeNote}` + (r.usd != null ? ` · ${money(r.usd)}` : "")),
      h("div.faint", { style: { fontSize: "11px", marginTop: "6px" } }, "Yours"), h("div.optold", r.original),
      h("div.faint", { style: { fontSize: "11px", marginTop: "6px" } }, r.same ? "Unchanged" : "Rewritten (edit it here if you like)"), edited,
      h("div.row", { style: { marginTop: "8px" } },
        h("button.btn.primary.small", { onclick: () => finish(edited.value) }, "Send this"),
        h("button.btn.small", { onclick: () => finish(r.original) }, "Send mine"),
        h("button.btn.small", { onclick: () => { card.remove(); input.value = edited.value; drawHints(); input.focus() } }, "Back to the box"),
        h("div.grow"), h("button.link", { onclick: () => card.remove() }, "Cancel")))
    input.value = ""; drawHints(); scroll(); edited.focus()
  }
  // Typing @ suggests files of the project; Tab or a click completes the name.
  const suggest = h("div.suggest", { hidden: true })
  let options = []
  const word = () => { const upto = input.value.slice(0, input.selectionStart); const m = /(^|\s)@([\w./-]*)$/.exec(upto); return m ? { q: m[2], start: upto.length - m[2].length } : null }
  const complete = p => { const w = word(); if (!w) return; const rel = p.split("/").slice(1).join("/"); input.value = input.value.slice(0, w.start) + rel + " " + input.value.slice(input.selectionStart); suggest.hidden = true; input.focus() }
  input.oninput = async () => {
    clearTimeout(hintTimer); hintTimer = setTimeout(drawHints, 400)
    const w = word(); if (!w || !app.game) { suggest.hidden = true; return }
    options = rank(w.q, await projectFiles()).slice(0, 7)
    clear(suggest); suggest.hidden = !options.length
    for (const p of options) suggest.append(h("div.pitem", { onmousedown: e => { e.preventDefault(); complete(p) } }, h("span", p.split("/").pop()), h("span.faint", p.split("/").slice(1, -1).join("/"))))
  }
  input.onkeydown = e => {
    if (e.key === "Tab" && !suggest.hidden && options[0]) { e.preventDefault(); return complete(options[0]) }
    if (e.key === "Escape") suggest.hidden = true
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); suggest.hidden = true; if (!busy) go() }
  }
  el.append(h("div.chathead", title, h("div.grow"),
    h("button.link", { title: "Notes the AI reads with every message in this project: theme, mechanics, decisions. Edit them any time.", onclick: async () => {
      if (!app.game) return toast("Open a project first.")
      const r = await api.post("/chat/notes", { game: app.game }); files.openFile(r.path)
    } }, "Notes"),
    h("button.link", { title: "Delete this project's saved conversation and start again", onclick: async () => {
      if (!confirm("Delete this project's saved conversation and start a new one?")) return
      await api.post("/chat/reset", { chatId: chatKey() }); threads.get(chatKey())?.remove(); threads.delete(chatKey()); switchProject()
    } }, "New chat")),
    h("div.chathead", modelSel, modeSeg, h("div.grow"), (meter = h("span.row", { style: { gap: "8px", fontSize: "11px" } }))),
    msgs, (hudEl = h("div.hud")), h("div.chatfoot", chipsEl, suggest, input, hintsEl, h("div.row", { style: { flexWrap: "nowrap" } }, h("span.faint", { title: "Type @ to attach a file. Start a message with * to send it exactly as typed.", style: { fontSize: "11px", flex: "1", minWidth: "0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, "@ attaches a file · * sends as typed"), improveBtn, sendBtn)))
  // Hide the Improve button when the optimizer is off; Settings calls refreshModels after a save.
  syncOptimizer = () => { improveBtn.hidden = optMode() === "off"; drawHints() }
  syncOptimizer()
  modelOptions()
  modelSel.onchange = () => { hud.model = ""; drawHud() }
  refreshHudData()
}
let syncOptimizer = () => {}
export const refreshModels = () => { modelOptions(); syncOptimizer() }
// Used by the test hook below and by nothing else.
export const _proposalForTest = proposal
