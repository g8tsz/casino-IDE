// App shell: the project sidebar, navigation, the build-step chips, and the output drawer with its terminal.
import * as api from "./api.js"
import { h, clear, toast, modal, closeModal, money } from "./ui.js"
import * as home from "./home.js"
import * as files from "./files.js"
import * as maths from "./maths.js"
import * as art from "./art.js"
import * as build from "./build.js"
import * as design from "./design.js"
import * as sound from "./sound.js"
import * as preview from "./preview.js"
import * as audit from "./audit.js"
import * as skills from "./skills.js"
import * as wiki from "./wiki.js"
import * as spend from "./spend.js"
import * as settingsView from "./settings.js"
import * as chat from "./chat.js"
import * as palette from "./palette.js"

export const app = { state: null, game: "", info: null, view: "home" }
const VIEWS = [
  ["home", "Overview", home], ["files", "Files", files], ["maths", "Maths", maths], ["design", "Design", design], ["build", "Build", build], ["art", "Art", art], ["sound", "Sounds", sound],
  ["audit", "Audit", audit], null, ["wiki", "Wiki", wiki], ["skills", "Skills", skills], ["spend", "AI spend", spend], ["settings", "Settings", settingsView],
]
const main = document.getElementById("main")

export function go(view, arg) {
  app.view = view
  try { localStorage.setItem("studio.view", view) } catch {}
  for (const b of document.querySelectorAll("#rail button")) b.classList.toggle("on", b.dataset.view === view)
  const mod = VIEWS.find(v => v && v[0] === view)[2]
  // Files keeps its editor alive between visits; other views are rebuilt.
  for (const el of main.children) el.hidden = true
  let el = main.querySelector(`[data-view="${view}"]`)
  if (!el || !mod.keep) { el?.remove(); el = h("div.view", { "data-view": view }); main.append(el); mod.render(el, arg) }
  else { el.hidden = false; mod.show?.(arg) }
  el.hidden = false
}

// ---------- projects sidebar ----------
function drawProjects() {
  const box = clear(document.getElementById("projects"))
  const q = (document.getElementById("searchin")?.value || "").trim().toLowerCase()
  const list = app.state.games.filter(g => !q || g.id.toLowerCase().includes(q))
  document.getElementById("projcount").textContent = app.state.games.length || ""
  if (app.state.games.length && !list.length) box.append(h("div.empty", "No project name matches. Press Enter to search inside the open project."))
  if (!app.state.games.length) box.append(h("div.empty", "No projects yet. Start one with New, or Add a game folder you already have."))
  // The one you are working on first, then the rest by name.
  for (const g of [...list].sort((a, b) => (b.id === app.game) - (a.id === app.game) || a.id.localeCompare(b.id))) {
    box.append(h("div.proj" + (g.id === app.game ? ".on" : ""), { title: g.id, role: "button", tabIndex: 0, "aria-current": g.id === app.game ? "true" : null, onclick: () => setGame(g.id), onkeydown: e => { if ((e.key === "Enter" || e.key === " ") && e.target === e.currentTarget) { e.preventDefault(); setGame(g.id) } } }, h("i." + (g.status || "none"), { title: g.tip || "" }), h("span.nm", g.id),
      h("button.x", { title: "Take off the list (the folder is not touched)", "aria-label": "Remove " + g.id + " from the list", onclick: async e => { e.stopPropagation(); await api.post("/games/remove", { id: g.id }); if (app.game === g.id) { await reloadGames(); await setGame("") } else await reloadGames() } }, "×")))
  }
  document.getElementById("projname").textContent = app.game || "No project open"
}
export async function refreshGame() {
  app.info = app.game ? await api.get("/game", { id: app.game }).catch(() => null) : null
  const s = app.info?.steps, box = clear(document.getElementById("steps"))
  if (!s) return
  const chip = (label, state, view, tip) => box.append(h("button.step." + state, { title: tip, onclick: () => go(view) }, h("i"), label))
  chip("Math", s.math ? "done" : "", "maths", s.math ? "Math sources found" : "No math folder yet")
  chip("Published", s.published ? "done" : "", "maths", s.published ? app.info.publish : "No index.json published yet")
  chip("Frontend", !s.frontend ? "" : s.size ? "done" : "fail", "files", !s.frontend ? "No frontend/index.html yet" : s.size ? "Under 15 MB" : "Over 15 MB")
  chip("Sounds", s.sounds ? "done" : "", "sound", s.sounds ? app.info.sfxDir : "No sound folder in the frontend yet")
  const a = s.audit
  chip(a ? `Audit ${a.FAIL} fail` : "Audit", !a ? "" : a.FAIL ? "fail" : a["AT RISK"] ? "part" : "done", "audit", a ? `${a.PASS} pass, ${a.FAIL} fail, ${a["AT RISK"]} at risk` : "Not audited yet")
}
export async function setGame(id) {
  app.game = id
  try { localStorage.setItem("studio.game", id) } catch {}
  drawProjects()
  chat.switchProject()
  preview.close()
  await refreshGame()
  go(app.view)
}
export async function reloadGames(select) {
  app.state = await api.get("/state")
  if (select !== undefined && select !== null) return setGame(select)
  drawProjects()
}
export async function refreshSpend() {
  const s = await api.get("/spend").catch(() => null)
  if (!s) return
  const budget = app.state.settings.monthlyBudget
  const pill = document.getElementById("spendpill")
  pill.textContent = `AI today ${money(s.today.usd)} · month ${money(s.month.usd)}` + (budget > 0 ? ` of ${money(budget)}` : "")
  pill.style.color = budget > 0 && s.month.usd >= budget ? "var(--bad)" : ""
}

// ---------- output drawer + terminal ----------
const jobs = new Map()
let shown = null
const outEl = document.getElementById("output"), logEl = document.getElementById("outlog"), termIn = document.getElementById("terminput")
// Simulators draw a full-screen progress box with terminal codes: keep the words, drop the drawing.
const tidy = text => text.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "\n").replace(/^[\s│┌┐└┘─█-]*$/gm, "").replace(/[│┌┐└┘]/g, "").replace(/\n{2,}/g, "\n")
function drawJobs() {
  const tabs = clear(document.getElementById("jobtabs"))
  for (const j of [...jobs.values()].slice(-6)) tabs.append(h("button.jobtab." + (j.code == null ? "run" : j.code === 0 || j.terminal ? "done" : "fail") + (shown === j.id ? ".on" : ""), { onclick: () => showJob(j.id) }, j.title))
  const cur = jobs.get(shown)
  document.getElementById("jobkill").hidden = !cur || cur.code != null
  termIn.hidden = !(cur && cur.terminal && cur.code == null)
}
function paint(job) { logEl.textContent = tidy(job.log.slice(-200000)); logEl.scrollTop = logEl.scrollHeight }
function showJob(id) {
  shown = id; outEl.classList.remove("closed")
  const job = jobs.get(id); if (job) paint(job)
  drawJobs()
  if (job?.terminal) termIn.focus()
}
// Follow a started job; resolves with its exit code. onData gets each new piece of output.
export function watchJob(id, title, onData, extra = {}) {
  const job = { id, title, log: "", code: null, ...extra }
  jobs.set(id, job); showJob(id)
  return new Promise(resolve => {
    api.follow(id, ev => {
      if (ev.type === "data") { job.log += ev.text; onData?.(ev.text, job.log); if (shown === id) paint(job) }
      else if (ev.type === "end") { job.code = ev.code; drawJobs(); resolve(ev.code) }
    }).catch(() => { job.code = -1; drawJobs(); resolve(-1) })
  })
}
export async function runCommand(command, cwd, title) {
  const { id } = await api.post("/run", { command, cwd, title })
  return watchJob(id, title || command)
}
async function openTerminal() {
  const live = [...jobs.values()].find(j => j.terminal && j.code == null)
  if (live) return showJob(live.id)
  const { id } = await api.post("/term/open", { cwd: app.game || "" })
  watchJob(id, "Terminal" + (app.game ? ": " + app.game : ""), null, { terminal: true })
}
const history = []; let hist = 0
termIn.onkeydown = async e => {
  if (e.key === "Enter" && termIn.value.trim()) {
    const text = termIn.value; termIn.value = ""; history.push(text); hist = history.length
    await api.post("/term/send", { id: shown, text }).catch(err => toast(err.message))
  } else if (e.key === "ArrowUp" && hist > 0) { termIn.value = history[--hist]; e.preventDefault() }
  else if (e.key === "ArrowDown") { termIn.value = history[++hist] || ""; hist = Math.min(hist, history.length) }
}

// ---------- dialogs ----------
function addGameDialog() {
  const name = h("input", { type: "text", placeholder: "folder name, for example moon-miner", style: { width: "100%" } }), err = h("div.bad")
  const add = async () => { if (!name.value.trim()) { err.textContent = "Type the folder name first."; return } try { await api.post("/games/add", { id: name.value.trim() }); closeModal(); await reloadGames(name.value.trim()) } catch (e) { err.textContent = e.message } }
  name.onkeydown = e => { if (e.key === "Enter") add() }
  modal([h("h2", "Add an existing game"), h("p.muted", `Type the name of a game folder inside ${app.state.workspace}. Only games you add or create show up as projects.`), name, err,
    h("div.row", { style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button.btn", { onclick: closeModal }, "Close"), h("button.btn.primary", { onclick: add }, "Add"))])
  name.focus()
}
export function newGameDialog() {
  const f = { folder: h("input", { type: "text", placeholder: "moon-miner" }), name: h("input", { type: "text", placeholder: "Moon Miner" }),
    family: h("select", h("option", { value: "slot-engine" }, "Slot game: Slot Engine 0.4 math (default)"), h("option", { value: "burst" }, "Burst game: a character does one action per bet"), h("option", { value: "slot" }, "Slot game: 7x5 cluster tumble with frontend base")),
    unit: h("input", { type: "text", placeholder: "grab" }), buys: h("input", { type: "text", placeholder: "four names, cheapest first, comma separated" }), organic: h("input", { type: "text", placeholder: "bonus name a normal bet can find" }) }
  const burstRows = [h("label", "One bet buys a"), f.unit, h("label", "Bonus buys"), f.buys, h("label", "Organic bonus"), f.organic]
  const sync = () => burstRows.forEach(el => { el.hidden = f.family.value !== "burst" })
  f.family.onchange = sync
  const err = h("div.bad")
  modal([h("h2", "New game"),
    h("div.form", h("label", "Folder"), f.folder, h("div.hint", "Lower-case letters, numbers and dashes."), h("label", "Game name"), f.name, h("label", "Kind"), f.family, ...burstRows),
    h("p.muted", "Runs the kit's new_game.py, so the game builds and runs on day one. Nothing outside the new folder is touched."), err,
    h("div.row", { style: { justifyContent: "flex-end" } }, h("button.btn", { onclick: closeModal }, "Cancel"),
      h("button.btn.primary", { onclick: async () => {
        try {
          const body = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()]))
          if (!body.folder) { err.textContent = "Give the game a folder name, for example moon-miner."; return }
          const { id } = await api.post("/newgame", body)
          closeModal()
          const code = await watchJob(id, "New game: " + body.folder)
          if (code === 0) { await api.post("/games/add", { id: body.folder }); await reloadGames(body.folder); toast("Game created. Next: Maths."); go("home") } else toast("The kit reported a problem: see Output.")
        } catch (e) { err.textContent = e.message }
      } }, "Create"))])
  sync()
}

async function boot() {
  const rail = document.getElementById("rail")
  for (const v of VIEWS) rail.append(v ? h("button", { "data-view": v[0], onclick: () => go(v[0]) }, v[1]) : h("div.sep"))
  app.state = await api.get("/state")
  document.getElementById("newgame").onclick = newGameDialog
  document.getElementById("addgame").onclick = addGameDialog
  // Sidebar top: New, Search, Projects.
  const sideSearch = document.getElementById("sidesearch"), searchIn = document.getElementById("searchin"), hits = document.getElementById("searchhits")
  document.getElementById("searchbtn").onclick = () => { sideSearch.hidden = !sideSearch.hidden; if (sideSearch.hidden) { searchIn.value = ""; clear(hits); drawProjects() } else searchIn.focus() }
  document.getElementById("projbtn").onclick = () => { const p = document.getElementById("projects"); p.hidden = !p.hidden; document.getElementById("addgame").hidden = p.hidden }
  searchIn.oninput = () => { clear(hits); drawProjects() }
  searchIn.onkeydown = async e => {
    if (e.key === "Escape") return document.getElementById("searchbtn").click()
    if (e.key !== "Enter" || !searchIn.value.trim()) return
    // One matching project: open it. Otherwise look for the text inside the open project's files.
    const q = searchIn.value.trim().toLowerCase(), named = app.state.games.filter(g => g.id.toLowerCase().includes(q))
    if (named.length === 1 && named[0].id !== app.game) { searchIn.value = ""; sideSearch.hidden = true; return setGame(named[0].id) }
    if (!app.game) return toast("Open a project to search inside its files.")
    clear(hits).append(h("div.hit.faint", "Searching " + app.game + "…"))
    const found = await api.get("/fs/search", { q: searchIn.value.trim(), path: app.game }).catch(() => [])
    clear(hits).append(h("div.hit.faint", found.length ? `${found.length} matches in ${app.game}` : `Nothing in ${app.game}`))
    for (const f of found.slice(0, 80)) hits.append(h("div.hit", { title: f.text, onclick: () => files.openFile(f.path, f.line) }, h("b", f.path.split("/").slice(-2).join("/") + ":" + f.line), " ", f.text.slice(0, 60)))
  }
  document.getElementById("playbtn").onclick = () => preview.open()
  document.getElementById("spendpill").onclick = () => go("spend")
  document.getElementById("outtoggle").onclick = () => outEl.classList.toggle("closed")
  document.getElementById("termopen").onclick = () => openTerminal().catch(e => toast(e.message))
  document.getElementById("jobkill").onclick = () => shown && api.post("/run/kill", { id: shown })
  document.getElementById("chattoggle").onclick = () => document.getElementById("chat").classList.toggle("closed")
  chat.mount(document.getElementById("chat"))
  palette.bind()
  // Panels are resized by dragging their edges; sizes are remembered.
  let sizes = {}; try { sizes = JSON.parse(localStorage.getItem("studio.sizes") || "{}") } catch {}
  const side = document.getElementById("side"), chatEl = document.getElementById("chat")
  const apply = () => { if (sizes.side) side.style.width = sizes.side + "px"; if (sizes.chat) chatEl.style.width = sizes.chat + "px"; if (sizes.output) outEl.style.setProperty("--out-h", sizes.output + "px") }
  apply()
  const drag = (handle, onMove) => handle.addEventListener("pointerdown", e => {
    e.preventDefault(); handle.setPointerCapture(e.pointerId); document.body.classList.add("dragging")
    const move = m => { onMove(m); apply() }
    const up = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", up); document.body.classList.remove("dragging"); try { localStorage.setItem("studio.sizes", JSON.stringify(sizes)) } catch {} }
    handle.addEventListener("pointermove", move); handle.addEventListener("pointerup", up)
  })
  drag(document.querySelector('.vsplit[data-for="side"]'), m => { sizes.side = Math.max(150, Math.min(420, m.clientX)) })
  drag(document.querySelector('.vsplit[data-for="chat"]'), m => { sizes.chat = Math.max(280, Math.min(Math.round(innerWidth * 0.6), innerWidth - m.clientX)) })
  drag(document.querySelector("#output .hsplit"), m => { outEl.classList.remove("closed"); sizes.output = Math.max(90, Math.min(Math.round(innerHeight * 0.7), innerHeight - m.clientY)) })
  let saved = ""; try { saved = localStorage.getItem("studio.game") || "" } catch {}
  app.game = app.state.games.some(g => g.id === saved) ? saved : ""
  drawProjects(); chat.switchProject()
  await refreshGame()
  let view = "home"; try { view = localStorage.getItem("studio.view") || "home" } catch {}
  go(VIEWS.some(v => v && v[0] === view) ? view : "home")
  refreshSpend()
}
boot().catch(e => { main.append(h("div.view", h("div.banner.bad", h("div", h("b", "Casino Studio could not start"), e.message)))) })
