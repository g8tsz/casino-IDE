// Preview: the game running inside the app on the local game server (real books, like Stake's RGS), in a floating
// window with a menu bar: Versions, Settings, Local Testing, Screen, Replay. Drag it by the grip, dock it to
// the side, minimise, maximise or close it. Opened with the Preview button at the top right.
import * as api from "./api.js"
import { h, clear, toast, num, mb, ago } from "./ui.js"
import { app, watchJob } from "./main.js"
import { CURRENCIES, LANGUAGES, example } from "./currencies.js"
import { DEVICES } from "./devices.js"

const SIZES = [["Desktop", 1200, 675, "desktop"], ["Laptop", 1024, 576, "desktop"], ["Popout S", 400, 225, "desktop"], ["Popout L", 800, 450, "desktop"],
  ["Mobile L", 425, 812, "mobile"], ["Mobile M", 375, 667, "mobile"], ["Mobile S", 320, 568, "mobile"],
  // Popular phones and tablets (the audit plays at all of them).
  ...DEVICES.filter(d => d.mobile && !(d.w === 320 && d.h === 568)).map(d => [d.label, d.w, d.h, "mobile"])]
const REVIEW_SIZES = 7
const st = { size: 0, social: false, lang: "en", currency: "USD", badRgs: false, replay: null, bet: "1.00", mode: "float", game: "" }
let win = null, stage = null, session = null, info = null, url = ""

const lgs = { up: async () => (await api.get("/lgs/status")).up }

function frame(src) {
  url = src
  const [, w, ht] = SIZES[st.size]
  // The game is drawn at the exact review size and scaled down to fit the window, like a device preview.
  const box = h("div.pvbox", { style: { width: w + "px", height: ht + "px" } }, h("iframe", { src, allow: "autoplay; fullscreen", style: { width: w + "px", height: ht + "px" } }))
  clear(stage).append(box)
  fit()
}
function fit() {
  const box = stage?.querySelector(".pvbox"); if (!box) return
  const [, w, ht] = SIZES[st.size]
  const k = Math.min(1, (stage.clientWidth - 16) / w, (stage.clientHeight - 16) / ht)
  box.style.transform = `scale(${k})`
  win.querySelector(".pvscale").textContent = `${SIZES[st.size][0]} ${w}×${ht}` + (k < 1 ? ` · shown at ${Math.round(k * 100)}%` : "") + (st.replay ? ` · replay ${st.replay.mode} #${st.replay.event}` : st.social ? " · social" : "")
}
async function launch() {
  try {
    info ||= await api.get("/replay/info", { game: st.game })        // modes and book counts come from disk, not the server
    const status = await api.get("/lgs/status")
    if (!status.up) return offline()
    // The game server loads only the app's projects when it starts: a project added since needs a restart.
    if (status.games && !status.games.includes(st.game)) { toast("Restarting the game server to load " + st.game + "…"); return restart() }
    if (st.replay) {
      // A replay has no session: the game fetches the book from /bet/replay and plays it back.
      const q = new URLSearchParams({ replay: "true", game: st.game, version: "1", mode: st.replay.mode, event: String(st.replay.event), rgs_url: info.rgs, currency: st.social ? "XSC" : st.currency,
        amount: String(Math.round(Number(st.bet || 1) * 1e6)), lang: st.lang, device: SIZES[st.size][3], social: String(st.social) })
      return frame(`${info.web}?${q}`)
    }
    session = await api.post("/lgs/session", { gameId: st.game, social: st.social })
    const q = new URLSearchParams(session.launchQuery)
    q.set("rgs_url", st.badRgs ? "example.com" : session.rgs); q.set("lang", st.lang); q.set("device", SIZES[st.size][3]); q.set("social", String(st.social))
    frame(`${session.base}?${q}`)
  } catch (e) {
    clear(stage).append(h("div.stack", { style: { maxWidth: "420px", textAlign: "center" } }, h("div.bad", e.message), h("div.muted", "The local game server reads games when it starts. After publishing new math or adding a game, restart it."), h("div", h("button.btn", { onclick: restart }, "Restart the game server"))))
  }
}
function offline() {
  clear(stage).append(h("div.stack", { style: { textAlign: "center" } }, h("div.muted", "The local game server is not running."), h("div", h("button.btn.primary", { onclick: start }, "Start it and preview"))))
}
async function start() {
  clear(stage).append(h("div.muted", "Starting the local game server… it unpacks each game's books the first time, which can take a minute."))
  const r = await api.post("/lgs/start").catch(e => { toast(e.message); return null })
  if (!r) return offline()
  if (r.id) watchJob(r.id, "Local game server")
  for (let i = 0; i < 300; i++) { await new Promise(res => setTimeout(res, 1000)); if (!win) return; if (await lgs.up()) return launch() }
  clear(stage).append(h("div.bad", "The game server did not come up. See Output."))
}
async function restart() { await api.post("/lgs/stop"); await new Promise(r => setTimeout(r, 1500)); info = null; start() }

// ---------- menus ----------
let openMenu = null, outsideBound = false
function closeMenu() { openMenu?.remove(); openMenu = null; win?.querySelectorAll(".pvmenu button").forEach(b => b.classList.remove("on")) }
function menu(btn, build) {
  const was = openMenu && openMenu.dataset.for === btn.textContent
  closeMenu(); if (was) return
  const pop = h("div.popover", { "data-for": btn.textContent, onclick: e => e.stopPropagation() })
  build(pop)
  btn.classList.add("on"); btn.parentElement.append(pop); pop.style.left = btn.offsetLeft + "px"
  openMenu = pop
}
const item = (label, right, onclick, on) => h("button.mi" + (on ? ".on" : ""), { onclick: () => { onclick(); closeMenu() } }, h("span", label), right ? h("span.faint", right) : null)
const small = text => h("div.muted", { style: { fontSize: "12px" } }, text)

const MENUS = {
  Versions: pop => {
    const i = app.info || {}
    pop.append(h("div.kv", h("b", "Front"), h("span", i.frontend ? `${i.frontend} · ${mb(i.frontendBytes)}` : "no frontend")),
      h("div.kv", h("b", "Math"), h("span", i.publish ? `${i.publish}${info?.modes?.length ? " · " + info.modes.length + " modes" : ""}` : "nothing published")),
      small("The preview always runs what is on disk now: the local frontend folder and the published math."))
  },
  Settings: pop => {
    pop.append(h("label.row", h("input", { type: "checkbox", checked: st.social, onchange: e => { st.social = e.target.checked; launch() } }), "Social mode (Stake.US wording, SC currency)"),
      small("Language (Engine's supported list, plus an invalid and an empty value)"), h("select", { onchange: e => { st.lang = e.target.value; launch() } }, [...Object.entries(LANGUAGES), ["zz", "an invalid code"], ["", "empty"]].map(([l, name]) => h("option", { value: l, selected: l === st.lang }, l ? `${l}  ${name}` : "(empty)"))),
      small("Currency shown in replays, with how Engine displays 10"), h("select", { onchange: e => { st.currency = e.target.value; if (st.replay) launch() } }, [...Object.keys(CURRENCIES), "ZZZ"].map(c => h("option", { value: c, selected: c === st.currency }, `${c}   ${example(c)}` + (c === "ZZZ" ? "  (unknown code)" : "")))),
      small("Live sessions use the local server's currency (USD, or SC in social mode)."))
  },
  "Local Testing": pop => {
    const force = h("input", { type: "text", placeholder: "book id, or a payout like 250x", style: { width: "100%" } })
    // Outcomes by name: pick a mode and what should happen, and a matching book is forced.
    const fMode = h("select", (info?.modes || []).map(m => h("option", { value: m.name }, m.name)))
    const fWhat = h("select", { style: { width: "100%" } }, h("option", { value: "" }, "Choose what should happen"))
    let named = []
    const loadNamed = async () => { named = await api.get("/outcomes", { game: st.game, mode: fMode.value }).catch(() => []); clear(fWhat).append(h("option", { value: "" }, named.length ? "Choose what should happen" : "No outcomes found for this mode"), named.map((o, i) => h("option", { value: i }, `${o.label}  (${num(o.count)}${o.count >= 200 && o.source === "payout" ? "+" : ""})`))) }
    fMode.onchange = loadNamed; if (info?.modes?.length) loadNamed()
    fWhat.onchange = async () => {
      const o = named[fWhat.value]; if (!o) return
      if (!session) return toast("Start live play first.")
      const id = o.bookIds[Math.floor(Math.random() * o.bookIds.length)]
      const r = await api.post("/lgs/force", { sessionID: session.sessionID, force: { bookId: id } })
      toast(r.ok ? `Next ${fMode.value} rounds play book ${id}: ${o.label}.` : "The server refused that.", 5000); force.value = String(id)
    }
    pop.append(small("Make the next live rounds…"), h("div.row", { style: { flexWrap: "nowrap" } }, fMode, fWhat), small("Or force a book id or a payout"), force,
      h("div.row", h("button.btn.small", { onclick: async () => {
        if (!session) return toast("Start live play first.")
        const v = force.value.trim(), f = !v ? null : /x$/i.test(v) ? { payoutMultiplier: Number(v.slice(0, -1)) } : { bookId: Number(v) }
        const r = await api.post("/lgs/force", { sessionID: session.sessionID, force: f }); toast(r.ok ? (f ? "Next rounds are forced." : "Force cleared.") : "The server refused that.")
      } }, "Apply"), h("button.btn.small", { onclick: async () => { if (session) { await api.post("/lgs/force", { sessionID: session.sessionID, force: null }); toast("Force cleared.") } } }, "Clear")),
      h("label.row", { title: "Launch with rgs_url=example.com: the game must show a clear error" }, h("input", { type: "checkbox", checked: st.badRgs, onchange: e => { st.badRgs = e.target.checked; launch() } }), "Launch with a bad rgs_url"),
      h("div.row", h("button.btn.small", { onclick: () => { closeMenu(); launch() } }, "New session"), h("button.btn.small", { title: "Needed after publishing new math", onclick: () => { closeMenu(); restart() } }, "Restart game server")))
  },
  Screen: pop => {
    pop.append(h("div.faint", { style: { padding: "4px 10px", fontSize: "11px" } }, "Stake's review sizes"))
    SIZES.forEach(([label, w, ht], i) => {
      if (i === REVIEW_SIZES) pop.append(h("div.faint", { style: { padding: "8px 10px 4px", fontSize: "11px" } }, "Popular phones and tablets"))
      pop.append(item(`${label} (${w}×${ht})`, "", () => { st.size = i; launch() }, i === st.size))
    })
    pop.style.maxHeight = "70vh"; pop.style.overflow = "auto"
  },
  Replay: pop => {
    const modes = info?.modes || []
    const modeSel = h("select", { style: { width: "100%" } }, h("option", { value: "" }, "Select a game mode"), modes.map(m => h("option", { value: m.name, selected: st.replay?.mode === m.name }, `${m.name}  (${m.cost}x)`)))
    const eventIn = h("input", { type: "number", min: 0, value: st.replay?.event ?? 0, style: { width: "100%" } })
    const betIn = h("input", { type: "number", min: 0, step: "0.1", value: st.bet, style: { width: "100%" } })
    const range = small("Event ID (Range: 0 - 0)")
    const cur = () => modes.find(x => x.name === modeSel.value)
    const sync = () => { const m = cur(); range.textContent = `Event ID (Range: 0 - ${m ? num(Math.max(0, m.books - 1)) : 0})`; eventIn.max = m ? m.books - 1 : 0 }
    modeSel.onchange = sync; sync()
    const byName = h("select", { style: { width: "100%" } }, h("option", { value: "" }, "Or pick an outcome"))
    let rNamed = []
    const loadR = async () => { rNamed = cur() ? await api.get("/outcomes", { game: st.game, mode: modeSel.value }).catch(() => []) : []; clear(byName).append(h("option", { value: "" }, "Or pick an outcome"), rNamed.map((o, i) => h("option", { value: i }, o.label))) }
    modeSel.addEventListener("change", loadR); loadR()
    byName.onchange = () => { const o = rNamed[byName.value]; if (o) eventIn.value = o.bookIds[Math.floor(Math.random() * o.bookIds.length)] }
    pop.append(small("Game Mode"), modeSel, range, eventIn, byName, small("Bet shown in the replay"), betIn,
      h("div.row", h("button.btn.primary.small", { onclick: () => {
        const m = cur(); if (!m) return toast("Select a game mode.")
        st.replay = { mode: m.name, event: Math.max(0, Math.min(m.books - 1, Math.floor(Number(eventIn.value) || 0))) }; st.bet = betIn.value || "1"; closeMenu(); launch()
        lgs.up().then(up => { if (!up) toast("Start the game server (button in the preview) and the replay will play.") })
      } }, "Replay"), h("button.btn.small", { title: "A random book of this mode", onclick: () => { const m = cur(); if (m) eventIn.value = Math.floor(Math.random() * m.books) } }, "Random"),
        st.replay && h("button.btn.small", { onclick: () => { st.replay = null; closeMenu(); launch() } }, "Back to live")),
      modes.length ? null : small("No published math yet, so there are no books to replay."))
  },
}

// ---------- the window ----------
function setMode(mode) {
  st.mode = mode
  win.className = "pvwin " + mode
  if (mode !== "float") { win.style.left = win.style.top = win.style.width = win.style.height = "" }
  // Docked: sits between the work area and the chat, above the output bar, so nothing is covered.
  win.style.right = mode === "dock" ? document.getElementById("chat").offsetWidth + "px" : ""
  win.style.bottom = mode === "dock" ? document.getElementById("output").offsetHeight + "px" : ""
  requestAnimationFrame(fit)
}
export function close() { closeMenu(); win?.remove(); win = null; session = null }
export async function open() {
  if (!app.game) return toast("Open a project first.")
  if (!app.info?.frontend) return toast("This game has no frontend/index.html yet, so there is nothing to preview.")
  if (win && st.game === app.game) { if (st.mode === "min") setMode("float"); return }
  close()
  st.game = app.game; st.replay = null; info = null
  stage = h("div.pvstage")
  const grip = h("div.pvgrip", { title: "Drag to move" }, "⋮⋮")
  const bar = h("div.pvmenu", grip, Object.keys(MENUS).map(name => h("button", { onclick: e => { e.stopPropagation(); menu(e.currentTarget, MENUS[name]) } }, name)),
    h("div.grow"), h("span.pvscale.faint"),
    h("button.wc", { title: "Dock to the side", onclick: () => setMode(st.mode === "dock" ? "float" : "dock") }, "◫"),
    h("button.wc", { title: "Minimise", onclick: () => setMode(st.mode === "min" ? "float" : "min") }, "–"),
    h("button.wc", { title: "Maximise", onclick: () => setMode(st.mode === "max" ? "float" : "max") }, "⤢"),
    h("button.wc", { title: "Close", onclick: close }, "✕"))
  win = h("div.pvwin.float", bar, stage)
  document.body.append(win)
  // Drag by the grip (floating only).
  grip.onpointerdown = e => {
    if (st.mode !== "float") return
    const r = win.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top
    grip.setPointerCapture(e.pointerId)
    grip.onpointermove = m => { win.style.left = Math.max(0, Math.min(innerWidth - 120, m.clientX - dx)) + "px"; win.style.top = Math.max(0, Math.min(innerHeight - 40, m.clientY - dy)) + "px" }
    grip.onpointerup = () => { grip.onpointermove = null }
  }
  new ResizeObserver(() => win && fit()).observe(stage)
  win.addEventListener("click", closeMenu)
  if (!outsideBound) { outsideBound = true; document.addEventListener("click", e => { if (openMenu && win && !win.contains(e.target)) closeMenu() }); document.addEventListener("keydown", e => { if (e.key === "Escape" && openMenu) closeMenu() }) }
  setMode(st.mode === "min" ? "float" : st.mode)
  await launch()
}
