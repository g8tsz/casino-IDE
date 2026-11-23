// Keyboard shortcuts: Ctrl+P opens a file by name, Ctrl+K runs a command, Ctrl+Shift+F searches the project.
import * as api from "./api.js"
import { h, clear, modal, closeModal, toast } from "./ui.js"
import { app, go, newGameDialog } from "./main.js"
import * as files from "./files.js"
import * as preview from "./preview.js"

// The project's files, fetched once per project and refreshed every half minute.
const index = { game: null, at: 0, list: [] }
export async function projectFiles() {
  if (!app.game) return []
  if (index.game !== app.game || Date.now() - index.at > 30_000) {
    index.list = await api.get("/fs/files", { path: app.game }).catch(() => [])
    index.game = app.game; index.at = Date.now()
  }
  return index.list
}
// Letters of the query in order; a match in the file name beats one in the folder path, earlier beats later.
export function rank(query, items, text = x => x) {
  const q = query.toLowerCase().replace(/\s+/g, "")
  if (!q) return items.slice(0, 60)
  const out = []
  for (const it of items) {
    const full = text(it).toLowerCase(), base = full.slice(full.lastIndexOf("/") + 1)
    let score = -1
    const at = base.indexOf(q)
    if (at >= 0) score = 1000 - at - base.length / 100
    else if (full.includes(q)) score = 500 - full.indexOf(q) / 10
    else { let i = 0; for (const ch of full) if (ch === q[i]) i++; if (i === q.length) score = 100 - full.length / 100 }
    if (score >= 0) out.push([score, it])
  }
  return out.sort((a, b) => b[0] - a[0]).slice(0, 60).map(x => x[1])
}

function picker({ title, placeholder, items, text, sub, onPick }) {
  const input = h("input", { type: "text", placeholder, style: { width: "100%" }, autocomplete: "off", spellcheck: false })
  const list = h("div.plist")
  let shown = [], sel = 0
  const draw = () => {
    shown = rank(input.value, items, text); sel = Math.min(sel, Math.max(0, shown.length - 1))
    clear(list)
    shown.forEach((it, i) => list.append(h("div.pitem" + (i === sel ? ".on" : ""), { onclick: () => pick(i) }, h("span", text(it).split("/").pop()), sub && h("span.faint", sub(it)))))
    if (!shown.length) list.append(h("div.pitem.faint", "Nothing matches."))
    list.querySelector(".on")?.scrollIntoView({ block: "nearest" })
  }
  const pick = i => { const it = shown[i]; if (!it) return; closeModal(); onPick(it) }
  input.oninput = () => { sel = 0; draw() }
  input.onkeydown = e => {
    if (e.key === "ArrowDown") { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault() }
    else if (e.key === "ArrowUp") { sel = Math.max(0, sel - 1); draw(); e.preventDefault() }
    else if (e.key === "Enter") pick(sel)
  }
  modal([h("div.muted", { style: { marginBottom: "6px", fontSize: "12px" } }, title), input, list])
  document.querySelector("#modal .dialog").classList.add("palette")
  draw(); input.focus()
}

export async function openFiles() {
  if (!app.game) return toast("Open a project first.")
  const items = await projectFiles()
  picker({ title: `Open a file in ${app.game}`, placeholder: "Type part of a file name", items, text: p => p, sub: p => p.split("/").slice(1, -1).join("/"), onPick: p => files.openFile(p) })
}
export function openCommands() {
  const cmds = [
    ...[["home", "Overview"], ["files", "Files"], ["maths", "Maths"], ["art", "Art"], ["sound", "Sounds"], ["audit", "Audit"], ["wiki", "Wiki"], ["skills", "Skills"], ["spend", "AI spend"], ["settings", "Settings"]].map(([v, l]) => ({ label: "Go to " + l, run: () => go(v) })),
    { label: "Open a file…", hint: "Ctrl+P", run: openFiles },
    { label: "Search in this project", hint: "Ctrl+Shift+F", run: focusSearch },
    { label: "Open the preview", run: () => preview.open() },
    { label: "New game", run: newGameDialog },
    { label: "Add an existing game", run: () => document.getElementById("addgame").click() },
    { label: "Open a terminal", run: () => document.getElementById("termopen").click() },
    { label: "Show or hide the AI chat", run: () => document.getElementById("chattoggle").click() },
    { label: "Show or hide the output", run: () => document.getElementById("outtoggle").click() },
    { label: "Open the project notes", run: async () => { if (!app.game) return toast("Open a project first."); const r = await api.post("/chat/notes", { game: app.game }); files.openFile(r.path) } },
    { label: "Open the audit driver notes", run: async () => { if (!app.game) return toast("Open a project first."); const r = await api.post("/audit/notes", { game: app.game }); files.openFile(r.path) } },
    { label: "Save the open file", hint: "Ctrl+S", run: () => files.save().catch(e => toast(e.message)) },
  ]
  picker({ title: "Run a command", placeholder: "Type what you want to do", items: cmds, text: c => c.label, sub: c => c.hint || "", onPick: c => c.run() })
}
export function focusSearch() {
  const box = document.getElementById("sidesearch")
  if (box.hidden) document.getElementById("searchbtn").click(); else document.getElementById("searchin").focus()
}
export function bind() {
  window.addEventListener("keydown", e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return
    const k = e.key.toLowerCase()
    if (k === "p" && !e.shiftKey) { e.preventDefault(); openFiles() }
    else if (k === "k" && !e.shiftKey) { e.preventDefault(); openCommands() }
    else if (k === "f" && e.shiftKey) { e.preventDefault(); focusSearch() }
  }, true)
}
