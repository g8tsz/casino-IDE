// Files: folder tree, search, and the Monaco code editor with tabs. Ctrl+S saves.
import * as api from "./api.js"
import { h, clear, toast } from "./ui.js"
import { app } from "./main.js"

export const keep = true
let monaco = null, editor = null, treeEl, tabsEl, emptyEl, edEl, built = false
const open = new Map()      // path -> { model, saved, viewState }
let current = null

const LANG = { js: "javascript", mjs: "javascript", cjs: "javascript", ts: "typescript", tsx: "typescript", jsx: "javascript", json: "json", html: "html", css: "css", md: "markdown", py: "python", svelte: "html", yml: "yaml", yaml: "yaml", csv: "plaintext", ps1: "powershell" }

export function loadMonaco() {
  return new Promise(resolve => {
    if (monaco) return resolve(monaco)
    window.require.config({ paths: { vs: "/monaco/vs" } })
    window.require(["vs/editor/editor.main"], m => {
      monaco = m || window.monaco
      // Game folders have their own installs the editor cannot see, so only flag real syntax errors.
      const ts = monaco.languages?.typescript || monaco.typescript
      for (const d of [ts?.typescriptDefaults, ts?.javascriptDefaults]) d?.setDiagnosticsOptions?.({ noSemanticValidation: true, noSyntaxValidation: false })
      monaco.editor.defineTheme("studio", { base: "vs-dark", inherit: true, rules: [], colors: { "editor.background": "#121418", "editorLineNumber.foreground": "#4a4f5a", "editor.lineHighlightBackground": "#181b21" } })
      resolve(monaco)
    })
  })
}

async function drawDir(container, dir, depth) {
  const items = await api.get("/fs/list", { path: dir })
  for (const it of items) {
    const node = h("div.node." + (it.dir ? "dir" : "file"), { style: { paddingLeft: 8 + depth * 13 + "px" }, title: it.path, "data-path": it.path }, it.name)
    container.append(node)
    if (it.dir) {
      const kids = h("div", { hidden: true })
      container.append(kids)
      node.onclick = async () => {
        const opening = kids.hidden
        node.classList.toggle("open", opening); kids.hidden = !opening
        if (opening && !kids.childElementCount) await drawDir(kids, it.path, depth + 1).catch(e => toast(e.message))
      }
    } else node.onclick = () => openFile(it.path)
  }
}
async function drawTree() {
  clear(treeEl)
  const search = h("input", { type: "text", placeholder: "Search in " + (app.game || "this game") + " (Enter)", disabled: !app.game })
  const hits = h("div")
  search.onkeydown = async e => {
    if (e.key !== "Enter") return
    clear(hits)
    if (!search.value.trim()) return
    const found = await api.get("/fs/search", { q: search.value, path: app.game || "" })
    hits.append(h("div.hit.faint", found.length ? `${found.length} matches` : "No matches"))
    for (const f of found) hits.append(h("div.hit", { title: f.text, onclick: () => openFile(f.path, f.line) }, h("b", f.path.split("/").slice(-2).join("/") + ":" + f.line), " ", f.text.slice(0, 80)))
  }
  treeEl.append(h("div.searchbox", search), hits)
  const root = h("div")
  treeEl.append(root)
  // With no game picked there is nothing to browse: the games folder itself is not listed.
  if (app.game) await drawDir(root, app.game, 0)
  else root.append(h("div.hit.faint", "Open a project to see its files."))
}

function drawTabs() {
  clear(tabsEl)
  for (const [p, f] of open) {
    const dirty = f.model.getValue() !== f.saved
    tabsEl.append(h("div.tab" + (p === current ? ".on" : "") + (dirty ? ".dirty" : ""), { title: p, onclick: () => activate(p) },
      h("span.name", p.split("/").pop()), h("button.x", { onclick: e => { e.stopPropagation(); closeTab(p) } }, "×")))
  }
  emptyEl.hidden = open.size > 0; edEl.hidden = open.size === 0
  if (shownGame) try { localStorage.setItem("studio.tabs." + shownGame, JSON.stringify({ open: [...open.keys()], current })) } catch {}
}
function activate(p) {
  if (current && open.has(current)) open.get(current).viewState = editor.saveViewState()
  current = p
  const f = open.get(p)
  editor.setModel(f.model)
  if (f.viewState) editor.restoreViewState(f.viewState)
  editor.focus(); drawTabs()
}
function closeTab(p) {
  const f = open.get(p)
  if (f.model.getValue() !== f.saved && !confirm(`${p} has unsaved changes. Close it anyway?`)) return
  f.model.dispose(); open.delete(p)
  if (current === p) { current = null; const next = [...open.keys()].pop(); if (next) activate(next); else editor.setModel(null) }
  drawTabs()
}
export async function save() {
  if (!current) return
  const f = open.get(current), text = f.model.getValue()
  await api.post("/fs/write", { path: current, text })
  f.saved = text; drawTabs(); toast("Saved " + current.split("/").pop())
}
export async function openFile(path, line) {
  const { go } = await import("./main.js")
  if (app.view !== "files" && !restoring) go("files")
  await ready
  if (!open.has(path)) {
    const f = await api.get("/fs/read", { path })
    if (f.binary || f.tooLarge) { toast(f.binary ? "That is not a text file." : "That file is too large for the editor."); return }
    const ext = path.split(".").pop().toLowerCase()
    open.set(path, { model: monaco.editor.createModel(f.text, LANG[ext] || "plaintext"), saved: f.text })
    open.get(path).model.onDidChangeContent(() => drawTabs())
  }
  activate(path)
  if (line) { editor.revealLineInCenter(line); editor.setPosition({ lineNumber: line, column: 1 }) }
}
// After the AI writes a file, refresh the open copy (unless it has unsaved edits).
export async function reloadIfOpen(path) {
  const f = open.get(path)
  if (!f || f.model.getValue() !== f.saved) return
  const r = await api.get("/fs/read", { path }).catch(() => null)
  if (r?.text !== undefined) { f.saved = r.text; f.model.setValue(r.text); drawTabs() }
}
export const context = () => {
  if (!current || !editor) return {}
  const sel = editor.getModel()?.getValueInRange(editor.getSelection()) || ""
  return { file: current, selection: sel }
}

async function restoreTabs() {
  let saved = null; try { saved = JSON.parse(localStorage.getItem("studio.tabs." + shownGame) || "null") } catch {}
  restoring = true
  for (const p of saved?.open || []) if (!open.has(p)) await openFile(p).catch(() => {})
  restoring = false
  if (saved?.current && open.has(saved.current)) activate(saved.current); else drawTabs()
}
let restoring = false
let readyResolve
const ready = new Promise(r => { readyResolve = r })
let shownGame = null
export async function render(el, arg) {
  el.classList.add("flush")
  treeEl = h("div", { id: "tree" }); tabsEl = h("div", { id: "tabs" }); edEl = h("div", { id: "editor", hidden: true })
  emptyEl = h("div", { id: "edempty" }, "Open a file from the tree. Ctrl+S saves.")
  el.append(treeEl, h("div", { id: "edwrap" }, tabsEl, emptyEl, edEl))
  await loadMonaco()
  editor = monaco.editor.create(edEl, { theme: "studio", automaticLayout: true, fontSize: 13, fontFamily: "Cascadia Code, Consolas, monospace", minimap: { enabled: false }, model: null, scrollBeyondLastLine: false, unicodeHighlight: { ambiguousCharacters: false, invisibleCharacters: false } })
  // Closing the app or reloading with unsaved edits asks first.
  window.addEventListener("beforeunload", e => { if ([...open.values()].some(f => f.model.getValue() !== f.saved)) { e.preventDefault(); e.returnValue = "" } })
  editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => save().catch(e => toast(e.message)))
  built = true; readyResolve()
  shownGame = app.game
  await drawTree()
  await restoreTabs()
}
export async function show() {
  if (built && shownGame !== app.game) {
    // Another project: its own tabs come back. Tabs with unsaved edits stay open so nothing is lost.
    for (const [p, f] of [...open]) if (f.model.getValue() === f.saved) { f.model.dispose(); open.delete(p); if (current === p) current = null }
    shownGame = app.game
    if (!current) editor.setModel(null)
    await drawTree(); await restoreTabs()
  }
}
