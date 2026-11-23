// Overview: the path from an idea to an upload, with what is done and the next step for the current game.
import { h, mb } from "./ui.js"
import { app, go, newGameDialog } from "./main.js"
import * as chat from "./chat.js"
import * as preview from "./preview.js"
import * as api from "./api.js"
import { watchJob, reloadGames } from "./main.js"
import { toast } from "./ui.js"

// Tools the app relies on: shown only when something is missing.
let toolsCache = null
async function toolsCard(el) {
  const holder = h("div"); el.append(holder)
  toolsCache ||= await api.get("/tools").catch(() => null)
  const missing = (toolsCache || []).filter(t => !t.ok && !["cargo", "pnpm"].includes(t.name)), optional = (toolsCache || []).filter(t => !t.ok && ["cargo", "pnpm"].includes(t.name))
  if (!missing.length) return
  holder.append(h("div.banner.warn", { style: { marginBottom: "12px" } }, h("div", h("b", "Missing on this PC: " + missing.map(t => t.name).join(", ")), missing.map(t => h("div", `${t.name}: ${t.why}.`)),
    optional.length ? h("div.muted", "Also not found, only needed for some games: " + optional.map(t => `${t.name} (${t.why.toLowerCase()})`).join("; ") + ".") : null)))
}

export function render(el) {
  el.append(h("h2", app.game || "Casino Studio"), h("div.sub", app.game ? "Where this game stands, and what to do next." : "Open a project in the sidebar, or start a new one."))
  if (!app.state.workspaceOk) el.append(h("div.banner.warn", { style: { marginBottom: "12px" } }, h("div", h("b", "Point Casino Studio at your games folder"), `${app.state.workspace} has no _game-kit folder, so New game, Maths runs and Play will not work from here.`), h("div.grow"),
    h("button.btn.primary", { title: "Copies the game kit and Slot Engine tools into this folder and installs their packages. Nothing existing is overwritten.", onclick: async () => {
      try { const r = await api.post("/workspace/setup"); if (r.id) await watchJob(r.id, "Set up game tools"); toast("This folder is ready for games."); await reloadGames(app.game) } catch (e) { toast(e.message, 6000) }
    } }, "Set up this folder"), h("button.btn", { onclick: () => go("settings") }, "Pick another folder")))
  if (!app.game || !app.info) {
    toolsCard(el)
    el.append(h("div.card.stack", h("div", "Everything needed to take a slot or burst game from an idea to a Stake upload lives here: files, AI, maths, sounds, play and audit."),
      h("div.row", h("button.btn.primary", { onclick: newGameDialog }, "New game"), h("span.muted", app.state.games.length ? `${app.state.games.length} game${app.state.games.length > 1 ? "s" : ""} in the app` : "No projects yet. Start one, or use Add in the Projects sidebar for a game folder you already have."))))
    return
  }
  toolsCard(el)
  const i = app.info, s = i.steps
  const steps = [
    ["Start", true, `Folder ${i.id}, family: ${i.family}.`, null],
    ["Design", null, "Mechanics, modes and feel. Ask the AI with the designer skills loaded.", ["Plan with AI", () => chat.ask("Help me design this game: core loop, modes and their costs, bonus features and target feel. Ask me what you need to know first.", { kind: "code", skills: ["slot-mechanics-designer"] })]],
    ["Maths", s.math, s.math ? `Math in ${i.math.dir} (${i.math.family}).` : "No math folder yet.", ["Open Maths", () => go("maths")]],
    ["Publish", s.published, s.published ? `Upload files in ${i.publish}.` : "No index.json published yet.", ["Open Maths", () => go("maths")]],
    ["Frontend", s.frontend && s.size, !s.frontend ? "No frontend/index.html yet." : `${i.frontend}, ${mb(i.frontendBytes)}${s.size ? "" : " (over the 15 MB limit)"}.`, ["Open files", () => go("files", i.frontend || i.id)]],
    ["Sounds", s.sounds, s.sounds ? `Sounds in ${i.sfxDir}.` : "No sound folder yet. Make effects and a music loop with the synth.", ["Open Sounds", () => go("sound")]],
    ["Preview", null, "Play it in the preview window at every review size, and replay any book.", ["Open Preview", () => preview.open()]],
    ["Audit", s.audit ? s.audit.FAIL === 0 : false, s.audit ? `${s.audit.PASS} pass, ${s.audit.FAIL} fail, ${s.audit["AT RISK"]} at risk, ${s.audit["NEEDS A HUMAN"]} for a person.` : "Not audited yet.", ["Open Audit", () => go("audit")]],
    ["Upload", null, s.published ? `Upload the folder ${i.publish} as "Math" and the frontend folder in Stake Engine.` : "Publish the math first.", null],
  ]
  const next = steps.find(x => x[1] === false)
  if (next) el.append(h("div.banner.warn", h("div", h("b", "Next: " + next[0]), next[2]), h("div.grow"), next[3] && h("button.btn.primary", { onclick: next[3][1] }, next[3][0])))
  else el.append(h("div.banner.ok", h("div", h("b", "Every checked step is done"), "Play it at each size, clear the person-only audit items, then upload.")))
  const table = h("table", { style: { marginTop: "14px" } })
  steps.forEach((st, n) => table.append(h("tr",
    h("td.faint", { style: { width: "28px" } }, n + 1), h("td", { style: { width: "110px", fontWeight: 600 } }, st[0]),
    h("td", { style: { width: "80px" } }, st[1] === true ? h("span.ok", "Done") : st[1] === false ? h("span.warn", "To do") : h("span.faint", "By hand")),
    h("td.muted", st[2]), h("td", { style: { textAlign: "right" } }, st[3] && h("button.link", { onclick: st[3][1] }, st[3][0])))))
  el.append(table)
}
