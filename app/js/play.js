// Play: the game on the local game server (real books, like Stake's RGS), at every size reviewers use.
import * as api from "./api.js"
import { h, clear, toast } from "./ui.js"
import { app, watchJob } from "./main.js"

const SIZES = [["Laptop", 1024, 576, "desktop"], ["Popout S", 400, 225, "desktop"], ["Popout L", 800, 450, "desktop"], ["Mobile", 425, 812, "mobile"], ["Fit", 0, 0, "desktop"]]
let size = 0, social = false, lang = "en", badRgs = false, session = null

export async function render(el) {
  el.classList.add("flush"); el.style.flexDirection = "column"
  const bar = h("div.row", { style: { padding: "8px 12px", borderBottom: "1px solid var(--line)", flex: "none" } })
  const stage = h("div.stage")
  el.append(bar, stage)
  if (!app.game) { stage.append(h("div.muted", "Pick a game at the top first.")); return }
  if (!app.info?.frontend) { stage.append(h("div.muted", "This game has no frontend/index.html yet.")); return }
  const status = await api.get("/lgs/status")
  const launch = async () => {
    clear(stage)
    try {
      session = await api.post("/lgs/session", { gameId: app.game, social })
      const q = new URLSearchParams(session.launchQuery)
      q.set("rgs_url", badRgs ? "example.com" : session.rgs); q.set("lang", lang); q.set("device", SIZES[size][3]); q.set("social", String(social))
      const [, w, ht] = SIZES[size]
      stage.append(h("iframe", { src: `${session.base}?${q}`, allow: "autoplay; fullscreen", style: w ? { width: w + "px", height: ht + "px" } : { width: "100%", height: "100%" } }))
      stage.style.placeItems = w ? "center" : "stretch"
    } catch (e) { stage.append(h("div.stack", { style: { maxWidth: "460px" } }, h("div.bad", e.message), h("div.muted", "The local game server reads games when it starts. After publishing new math, restart it."), h("button.btn", { onclick: restart }, "Restart the game server"))) }
  }
  const start = async () => {
    clear(stage).append(h("div.muted", "Starting the local game server… it unpacks each game's books the first time, which can take a minute."))
    const r = await api.post("/lgs/start").catch(e => { toast(e.message); return null })
    if (!r) return
    if (r.id) watchJob(r.id, "Local game server")
    for (let i = 0; i < 180; i++) { await new Promise(res => setTimeout(res, 1000)); if ((await api.get("/lgs/status")).up) return launch() }
    clear(stage).append(h("div.bad", "The game server did not come up. See Output."))
  }
  const restart = async () => { await api.post("/lgs/stop"); await new Promise(r => setTimeout(r, 1500)); start() }
  const seg = h("div.seg"); SIZES.forEach(([label, w, ht], i) => seg.append(h("button" + (i === size ? ".on" : ""), { title: w ? `${w}×${ht}` : "Fill the panel", onclick: () => { size = i; clear(el); render(el) } }, label)))
  const force = h("input", { type: "text", placeholder: "book id, or 250x", style: { width: "120px" }, title: "Force the next rounds: a book id, or a payout like 250x. Empty clears it." })
  bar.append(seg,
    h("label.row", { style: { gap: "5px" } }, h("input", { type: "checkbox", checked: social, onchange: e => { social = e.target.checked; launch() } }), "Social"),
    h("select", { title: "Language", onchange: e => { lang = e.target.value; launch() } }, ["en", "fr", "de", "es", "ja", "zz"].map(l => h("option", { value: l, selected: l === lang }, l === "zz" ? "zz (invalid)" : l))),
    h("label.row", { style: { gap: "5px" }, title: "Launch with rgs_url=example.com: the game must show a clear error" }, h("input", { type: "checkbox", checked: badRgs, onchange: e => { badRgs = e.target.checked; launch() } }), "Bad rgs_url"),
    force, h("button.btn.small", { onclick: async () => {
      if (!session) return
      const v = force.value.trim()
      const f = !v ? null : /x$/i.test(v) ? { payoutMultiplier: Number(v.slice(0, -1)) } : { bookId: Number(v) }
      const r = await api.post("/lgs/force", { sessionID: session.sessionID, force: f }); toast(r.ok ? (f ? "Next rounds are forced." : "Force cleared.") : "The server refused that.")
    } }, "Force"),
    h("div.grow"), h("button.btn.small", { onclick: launch }, "Reload"), h("button.btn.small", { onclick: restart, title: "Needed after publishing new math" }, "Restart server"))
  if (status.up) launch(); else stage.append(h("div.stack", { style: { textAlign: "center" } }, h("div.muted", "The local game server is not running."), h("button.btn.primary", { onclick: start }, "Start it and play")))
}
