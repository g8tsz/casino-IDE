// AI chat dock: Claude and ChatGPT in one thread, Auto model routing, tool approvals, and the cost of every reply.
import * as api from "./api.js"
import { h, clear, md, money, kTok, toast } from "./ui.js"
import { app, refreshSpend, refreshGame } from "./main.js"
import * as files from "./files.js"

let msgs, input, modelSel, modeSeg, chipsEl, sendBtn, busy = false
let mode = "agent"
const attached = new Set()
let last = null      // { text, kind } of the last question, for a second opinion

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
const scroll = () => { msgs.scrollTop = msgs.scrollHeight }

// Other views call this to hand the AI a ready-made job.
export function ask(text, opts = {}) {
  document.getElementById("chat").classList.remove("closed")
  for (const s of opts.skills || []) attached.add(s)
  drawChips()
  if (opts.send) return send(text, opts)
  input.value = text; input.focus()
}

async function send(text, opts = {}) {
  if (busy || !text.trim()) return
  busy = true; sendBtn.textContent = "Stop"
  last = { text, kind: opts.kind }
  msgs.append(h("div.msg.user", opts.label || text))
  const box = h("div.msg.ai"), who = h("div.who", "…"), bodyEl = h("div"), usageEl = h("div.usage")
  let think = null, textEl = null, raw = ""
  box.append(who, bodyEl, usageEl); msgs.append(box); scroll()
  const cards = new Map()
  const skillNames = [...attached]; attached.clear(); drawChips()
  const onEvent = ev => {
    if (ev.type === "route") who.textContent = `${ev.label} · ${ev.reason}`
    else if (ev.type === "thinking") { if (!think) { think = h("div.think"); bodyEl.append(think) } think.textContent += ev.text; think.scrollTop = think.scrollHeight }
    else if (ev.type === "text") {
      if (!textEl) { textEl = h("div"); raw = ""; bodyEl.append(textEl); think = null }
      raw += ev.text; textEl.innerHTML = md(raw)
    }
    else if (ev.type === "tool") { const c = h("div.toolcard", h("div.t", ev.summary)); cards.set(ev.id, c); bodyEl.append(c); textEl = null }
    else if (ev.type === "approval") {
      const c = cards.get(ev.id); c.classList.add("wait")
      const answer = ok => { api.post("/chat/approve", { id: ev.id, ok }); row.remove(); pre.remove(); c.classList.remove("wait") }
      const pre = h("pre", ev.preview)
      const row = h("div.row", { style: { marginTop: "6px" } }, h("button.btn.primary.small", { onclick: () => answer(true) }, "Allow"), h("button.btn.small", { onclick: () => answer(false) }, "Decline"))
      c.append(pre, row)
    }
    else if (ev.type === "tool_output") { const c = cards.get(ev.id); let p = c.querySelector("pre.out"); if (!p) { p = h("pre.out"); c.append(p) } p.textContent = (p.textContent + ev.text).slice(-4000); p.scrollTop = p.scrollHeight }
    else if (ev.type === "tool_done") { const c = cards.get(ev.id); if (ev.error) { c.classList.add("err"); c.append(h("div.bad", ev.text)) } }
    else if (ev.type === "image") cards.get(ev.id)?.append(h("img.checker", { src: api.rawUrl(ev.path), title: ev.path, style: { maxWidth: "160px", display: "block", marginTop: "6px" } }))
    else if (ev.type === "file_changed") files.reloadIfOpen(ev.path)
    else if (ev.type === "note") bodyEl.append(h("div.note", ev.text))
    else if (ev.type === "usage") {
      const cached = ev.cacheRead + ev.in + ev.cacheWrite > 0 ? Math.round(100 * ev.cacheRead / (ev.cacheRead + ev.in + ev.cacheWrite)) : 0
      usageEl.textContent = `${ev.priced ? money(ev.usd) : "no price set"} · ${kTok(ev.in + ev.cacheRead + ev.cacheWrite)} in (${cached}% cached) · ${kTok(ev.out)} out · ${ev.requests} request${ev.requests > 1 ? "s" : ""}`
    }
    else if (ev.type === "error") bodyEl.append(h("div.bad", ev.text))
    else if (ev.type === "done" && !opts.compare) {
      const other = app.state.settings.models.find(m => app.state.providers[m.provider] && m.provider !== app.state.settings.models.find(x => x.id === ev.model)?.provider)
      if (other) usageEl.append("  ", h("button.link", { onclick: () => send(last.text, { ...last, compare: true, model: other.id, label: `Second opinion from ${other.label}` }) }, `Second opinion from ${other.label}`))
    }
    scroll()
  }
  try {
    await api.stream("/chat", { chatId: "main", text, model: opts.model || modelSel.value, kind: opts.kind, game: app.game, mode: opts.mode || mode, skillNames, context: files.context(), compare: !!opts.compare }, onEvent)
  } catch (e) { bodyEl.append(h("div.bad", e.message)) }
  busy = false; sendBtn.textContent = "Send"
  refreshSpend(); refreshGame()
}

export function mount(el) {
  modelSel = h("select", { title: "Which AI answers" })
  modeSeg = h("div.seg", h("button.on", { title: "Can read, write files and run commands (you approve each)", onclick: e => setMode("agent", e.target) }, "Agent"), h("button", { title: "Read-only: answers and reads, never changes anything", onclick: e => setMode("ask", e.target) }, "Ask"))
  const setMode = (m, btn) => { mode = m; for (const b of modeSeg.children) b.classList.toggle("on", b === btn) }
  msgs = h("div", { id: "msgs" }, h("div.muted", "Ask for anything on the way from idea to upload: design a mechanic, write the math, fix an audit failure, write the rules page. Auto picks Claude or ChatGPT for the job; every reply shows what it cost."))
  input = h("textarea", { placeholder: "Message the AI  (Enter sends, Shift+Enter for a new line)" })
  chipsEl = h("div.chips")
  sendBtn = h("button.btn.primary", { onclick: () => busy ? api.post("/chat/stop", { chatId: "main" }) : go() }, "Send")
  const go = () => { const t = input.value; input.value = ""; send(t) }
  input.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!busy) go() } }
  el.append(h("div.chathead", modelSel, modeSeg, h("div.grow"), h("button.link", { title: "Start a new conversation", onclick: async () => { await api.post("/chat/reset", { chatId: "main" }); clear(msgs) } }, "New")),
    msgs, h("div.chatfoot", chipsEl, input, h("div.row", h("span.faint", { style: { fontSize: "11px" } }, "Skills load themselves; attach one from Skills to force it."), h("div.grow"), sendBtn)))
  modelOptions()
}
export const refreshModels = () => modelOptions()
