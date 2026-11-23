// App shell: navigation, current game, the build-step chips, and the output drawer.
import * as api from "./api.js"
import { h, clear, toast, modal, closeModal, money } from "./ui.js"
import * as home from "./home.js"
import * as files from "./files.js"
import * as maths from "./maths.js"
import * as sound from "./sound.js"
import * as art from "./art.js"
import * as play from "./play.js"
import * as audit from "./audit.js"
import * as skills from "./skills.js"
import * as spend from "./spend.js"
import * as settingsView from "./settings.js"
import * as chat from "./chat.js"

export const app = { state: null, game: "", info: null, view: "home" }
const VIEWS = [
  ["home", "Overview", home], ["files", "Files", files], ["maths", "Maths", maths], ["art", "Art", art], ["sound", "Sounds", sound],
  ["play", "Play", play], ["audit", "Audit", audit], null, ["skills", "Skills", skills], ["spend", "AI spend", spend], ["settings", "Settings", settingsView],
]
const main = document.getElementById("main")

export function go(view, arg) {
  app.view = view
  for (const b of document.querySelectorAll("#rail button")) b.classList.toggle("on", b.dataset.view === view)
  const mod = VIEWS.find(v => v && v[0] === view)[2]
  // Files keeps its editor alive between visits; other views are rebuilt.
  for (const el of main.children) el.hidden = true
  let el = main.querySelector(`[data-view="${view}"]`)
  if (!el || !mod.keep) { el?.remove(); el = h("div.view", { "data-view": view }); main.append(el); mod.render(el, arg) }
  else { el.hidden = false; mod.show?.(arg) }
  el.hidden = false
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
  document.getElementById("game").value = id
  await refreshGame()
  go(app.view)
}
export async function reloadGames(select) {
  app.state = await api.get("/state")
  const sel = clear(document.getElementById("game"))
  sel.append(h("option", { value: "" }, "(no game)"))
  for (const g of app.state.games) sel.append(h("option", { value: g.id }, g.id))
  sel.append(h("option", { value: "+add" }, "Add an existing game…"))
  if (select) await setGame(select)
}
export async function refreshSpend() {
  const s = await api.get("/spend").catch(() => null)
  if (!s) return
  const budget = app.state.settings.monthlyBudget
  const pill = document.getElementById("spendpill")
  pill.textContent = `AI today ${money(s.today.usd)} · month ${money(s.month.usd)}` + (budget > 0 ? ` of ${money(budget)}` : "")
  pill.style.color = budget > 0 && s.month.usd >= budget ? "var(--bad)" : ""
}

// ---------- output drawer ----------
const jobs = new Map()
let shown = null
const outEl = document.getElementById("output"), logEl = document.getElementById("outlog")
function drawJobs() {
  const tabs = clear(document.getElementById("jobtabs"))
  for (const j of [...jobs.values()].slice(-6)) {
    tabs.append(h("button.jobtab." + (j.code == null ? "run" : j.code === 0 ? "done" : "fail") + (shown === j.id ? ".on" : ""), { onclick: () => showJob(j.id) }, j.title))
  }
  const cur = jobs.get(shown)
  document.getElementById("jobkill").hidden = !cur || cur.code != null
}
function showJob(id) {
  shown = id; outEl.classList.remove("closed")
  logEl.textContent = jobs.get(id)?.log || ""
  logEl.scrollTop = logEl.scrollHeight
  drawJobs()
}
// Follow a started job; resolves with its exit code. onData gets each new piece of output.
export function watchJob(id, title, onData) {
  const job = { id, title, log: "", code: null }
  jobs.set(id, job); showJob(id)
  return new Promise(resolve => {
    api.follow(id, ev => {
      if (ev.type === "data") {
        job.log += ev.text; onData?.(ev.text, job.log)
        if (shown === id) { const stick = logEl.scrollTop + logEl.clientHeight >= logEl.scrollHeight - 30; logEl.textContent = job.log.slice(-200000); if (stick) logEl.scrollTop = logEl.scrollHeight }
      } else if (ev.type === "end") { job.code = ev.code; drawJobs(); resolve(ev.code) }
    }).catch(() => { job.code = -1; drawJobs(); resolve(-1) })
  })
}
export async function runCommand(command, cwd, title) {
  const { id } = await api.post("/run", { command, cwd, title })
  return watchJob(id, title || command)
}

// Games are listed only once added here (or created with New game). Removing one from the list never deletes its folder.
function addGameDialog() {
  document.getElementById("game").value = app.game
  const name = h("input", { type: "text", placeholder: "folder name, for example spore-kingdom", style: { width: "100%" } }), err = h("div.bad")
  const add = async () => { try { await api.post("/games/add", { id: name.value.trim() }); closeModal(); await reloadGames(name.value.trim()) } catch (e) { err.textContent = e.message } }
  name.onkeydown = e => { if (e.key === "Enter") add() }
  const mine = h("div.stack", { style: { gap: "4px", margin: "12px 0" } })
  for (const g of app.state.games) mine.append(h("div.row", h("span", g.id), h("div.grow"), h("button.link", { title: "Takes it off the list. The folder is not touched.", onclick: async () => { await api.post("/games/remove", { id: g.id }); if (app.game === g.id) app.game = ""; closeModal(); await reloadGames(app.game) } }, "Remove from list")))
  modal([h("h2", "Add an existing game"), h("p.muted", `Type the name of a game folder inside ${app.state.workspace}. Only games you add or create show up in the app.`), name, err,
    app.state.games.length ? h("div", h("h3", { style: { marginTop: "14px" } }, "In the app now"), mine) : null,
    h("div.row", { style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button.btn", { onclick: closeModal }, "Close"), h("button.btn.primary", { onclick: add }, "Add"))])
  name.focus()
}

function newGameDialog() {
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
  await reloadGames()
  document.getElementById("game").onchange = e => e.target.value === "+add" ? addGameDialog() : setGame(e.target.value)
  document.getElementById("newgame").onclick = newGameDialog
  document.getElementById("playbtn").onclick = () => go("play")
  document.getElementById("spendpill").onclick = () => go("spend")
  document.getElementById("outtoggle").onclick = () => outEl.classList.toggle("closed")
  document.getElementById("jobkill").onclick = () => shown && api.post("/run/kill", { id: shown })
  document.getElementById("chattoggle").onclick = () => document.getElementById("chat").classList.toggle("closed")
  chat.mount(document.getElementById("chat"))
  let saved = ""; try { saved = localStorage.getItem("studio.game") || "" } catch {}
  app.game = app.state.games.some(g => g.id === saved) ? saved : ""
  document.getElementById("game").value = app.game
  await refreshGame()
  go("home")
  refreshSpend()
}
export { newGameDialog }
boot().catch(e => { main.append(h("div.view", h("div.banner.bad", h("div", h("b", "Casino Studio could not start"), e.message)))) })
