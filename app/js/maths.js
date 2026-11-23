// Maths: run the simulation on this PC, then see whether the game can go live.
// Overview / Stake checks / Fun rules / Balance / Game settings, read from the published lookup tables.
import * as api from "./api.js"
import { h, clear, pct, oneIn, num, toast, ago } from "./ui.js"
import { app, watchJob, refreshGame } from "./main.js"
import * as chat from "./chat.js"
import { openFile } from "./files.js"

let tab = "overview", data = null, pane, side, running = null, size = "try"
const TABS = [["overview", "Overview", "Run it, see if it can go live"], ["stake", "Stake checks", "What Stake checks before launch"], ["fun", "Fun rules", "How it should feel"],
  ["balance", "Balance", "How often things happen"], ["settings", "Game settings", "What can happen"]]

export async function render(el) {
  el.classList.add("flush")
  if (!app.game) { el.classList.remove("flush"); el.append(h("h2", "Maths"), h("div.sub", "Open a project in the sidebar first.")); return }
  side = h("div.side"); pane = h("div.pane")
  el.append(h("div.split", side, pane))
  await load()
}
async function load() {
  data = await api.get("/math", { game: app.game }).catch(e => ({ error: e.message }))
  draw()
}
function draw() {
  clear(side)
  for (const [id, label, sub] of TABS) side.append(h("button" + (tab === id ? ".on" : ""), { onclick: () => { tab = id; draw() } }, label, h("small", sub)))
  clear(pane)
  if (data.error) return pane.append(h("div.banner.bad", h("div", h("b", "Could not read the math"), data.error)))
  ;({ overview, stake, fun, balance, settings })[tab]()
}
const st = () => data.stats
const failedList = list => list.filter(c => !c.pass)

async function run(step) {
  if (running) return
  try {
    const steps = step === "pipeline" ? [size, "publish"] : [step]
    running = { steps, at: 0, lines: 0 }
    draw()
    for (let i = 0; i < steps.length; i++) {
      running.at = i; draw()
      const { id } = await api.post("/math/run", { game: app.game, step: steps[i] })
      const prog = {}
      const code = await watchJob(id, `${app.game}: math ${steps[i]}`, (_, log) => {
        // The simulator prints "Mode: base  1250/50000" as it goes: turn that into a bar per mode.
        const tail = log.slice(-6000).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "\n")
        for (const m of tail.matchAll(/Mode:\s*(\S+)\s+(\d+)\/(\d+)/g)) if (m[1] !== "N/A" && Number(m[3]) > 0) prog[m[1]] = [Number(m[2]), Number(m[3])]
        const phase = /Starting analysis/.test(log.slice(-4000)) ? "Checking the result" : /Starting optimization|Optimization complete/.test(log.slice(-20000)) ? "Balancing to the target RTP" : ""
        const el = document.getElementById("runline"); if (!el) return
        el.replaceChildren(...Object.entries(prog).map(([mode, [done, total]]) => h("div.row", { style: { gap: "10px", margin: "3px 0" } }, h("div", { style: { width: "230px" } }, `Simulating ${mode}`),
          h("div.bar", { style: { width: "260px" } }, h("i", { style: { width: Math.round(100 * done / total) + "%" } })), h("span.muted", `${num(done)} of ${num(total)}`))), phase ? h("div.muted", phase + "…") : "")
      })
      if (code !== 0) { toast(`The ${steps[i]} step stopped with an error: see Output.`); break }
    }
  } catch (e) { toast(e.message) }
  running = null
  await refreshGame(); await load()
}

function overview() {
  const info = data.info, s = st(), m = info.math
  // Banner: can it go live?
  if (!s?.ok) pane.append(h("div.banner.warn", h("div", h("b", m ? "No published math yet" : "This game has no math folder"), m ? "Run the simulation below. It runs on this PC and writes the upload files." : "Start the game from the kit (New game), or add a math folder.")))
  else {
    const sf = failedList(s.stake).length, ff = failedList(s.fun).length
    if (sf) pane.append(h("div.banner.bad", h("div", h("b", `Not ready to publish: ${sf} Stake check${sf > 1 ? "s" : ""} failed`), "Stake would reject these files. Fix them and run again."), h("div.grow"), h("button.btn", { onclick: () => { tab = "stake"; draw() } }, "See what to fix")))
    else if (ff) pane.append(h("div.banner.warn", h("div", h("b", `Passes Stake's checks; ${ff} fun rule${ff > 1 ? "s" : ""} to look at`), `All ${s.stake.length} Stake checks pass. Fun rules are our own targets for feel, not Stake's.`), h("div.grow"), h("button.btn", { onclick: () => { tab = "fun"; draw() } }, "See what to fix")))
    else pane.append(h("div.banner.ok", h("div", h("b", "Ready to publish"), `All ${s.stake.length} Stake checks and all ${s.fun.length} fun rules pass.`)))
    const base = s.modes.find(x => x.cost === 1 && x.rows) || s.modes.find(x => x.rows)
    const rtps = s.modes.filter(x => x.rows).map(x => x.rtp), same = Math.max(...rtps) - Math.min(...rtps) < 0.00005
    const maxes = [...new Set(s.modes.filter(x => x.rows).map(x => x.maxWin))]
    pane.append(h("div.tiles", { style: { marginTop: "12px" } },
      tile("RTP", same ? pct(rtps[0], 3) : `${pct(Math.min(...rtps), 2)} to ${pct(Math.max(...rtps), 2)}`, same ? "Every mode, exact" : "Differs by mode"),
      tile("Max win", maxes.map(x => num(x) + "x").join(" / "), base ? `${oneIn(base.maxProb)} ${base.name} rounds` : ""),
      tile("Hit rate", base ? pct(base.hitRate) : "?", base ? `${base.name}: pays something` : ""),
      tile("Swing", base ? base.std.toFixed(1) + " bets" : "?", "Standard deviation per round"),
      tile("Stake checks", h("span." + (sf ? "bad" : "ok"), `${s.stakePassed} / ${s.stake.length}`), sf ? `${sf} to fix` : "Pass: RTP, limits, files"),
      tile("Fun rules", h("span." + (ff ? "warn" : "ok"), `${s.funPassed} / ${s.fun.length}`), ff ? `${ff} to look at` : "All pass")))
  }
  // Run box
  if (m) {
    const has = step => m.family !== "slot-engine" || m.scripts.includes({ try: "quick", full: "math", publish: "publish" }[step])
    const seg = h("div.seg")
    for (const [id, label] of [["try", "Try"], ["full", "Full"]]) if (has(id)) seg.append(h("button" + (size === id ? ".on" : ""), { onclick: () => { size = id; draw() } }, label))
    if (!has(size)) size = "full"
    const sizeNote = m.family === "slot-engine" ? (size === "try" ? "A tenth of the rounds. Minutes. For a fast look while you change things." : "Full simulation and balancing to the target RTP. Takes a few minutes or more.") : "Runs run.py, writes the docs and verifies."
    const box = h("div.card.stack", { style: { marginTop: "12px" } },
      h("div.row", h("span.muted", "Size"), seg, h("span.muted", sizeNote)),
      h("div.row", h("button.btn.primary", { disabled: !!running, onclick: () => run(has("publish") ? "pipeline" : size) }, running ? "Running…" : "▶ Run"),
        h("span.muted", "Simulates on your machine, then publishes and checks."),
        h("div.grow"),
        m.family === "slot-engine" && !m.installed && h("button.btn", { disabled: !!running, onclick: () => run("install") }, "Install packages first"),
        info.publish && h("button.btn", { disabled: !!running, title: "Runs verify_publish.py: Stake's own Math SDK checks on the upload folder", onclick: () => run("verify") }, "Full Stake verify")))
    if (running) {
      const names = { try: "Simulating (try size)", full: "Simulating and balancing", publish: "Publishing and checking", verify: "Verifying", install: "Installing packages" }
      const list = h("div.stack", { style: { gap: "6px" } })
      running.steps.forEach((sName, i) => list.append(h("div.row", h("div", { style: { width: "230px" } }, names[sName] || sName),
        h("div.bar", { style: { width: "260px" } }, h("i", { style: { width: i < running.at ? "100%" : i === running.at ? "45%" : "0" } })), h("span.muted", i < running.at ? "Done" : i === running.at ? "Running" : "Waiting"))))
      box.append(h("div", h("h3", "Running"), list, h("div", { id: "runline", style: { marginTop: "8px" } })))
    }
    pane.append(box)
  }
  if (s?.ok) {
    pane.append(h("div.row", { style: { margin: "18px 0 6px" } }, h("h3", "Published math"), h("span.muted", `${info.publish}, written ${ago(s.mtime)}`)))
    const t = h("table", h("tr", h("th", "Mode"), h("th", "Cost"), h("th", "RTP"), h("th", "Hit rate"), h("th", "Bonus"), h("th", "Max win"), h("th", "Max win chance"), h("th", "Rounds"), h("th", "Stake checks"), h("th", "Fun rules")))
    for (const x of s.modes) t.append(h("tr", h("td", x.name), h("td", x.cost + "x"), h("td", x.rows ? pct(x.rtp, 3) : "?"), h("td", x.rows ? pct(x.hitRate) : "?"), h("td", { title: x.bonusShare != null ? `${pct(x.bonusShare)} of the return comes from the bonus` : "Needs the Slot Engine build files" }, x.bonusRate == null ? "–" : x.kind === "buy" ? "Bought" : x.bonusRate > 0 ? oneIn(x.bonusRate) : "None"), h("td", x.rows ? num(x.maxWin) + "x" : "?"), h("td", x.rows ? oneIn(x.maxProb) : "?"), h("td", num(x.rows || 0)),
      h("td", x.stakePass ? h("span.ok", "✓ Pass") : h("span.bad", "✕ Failed")), h("td", x.funFailed ? h("span.warn", `✕ ${x.funFailed} failed`) : h("span.ok", "✓ All pass"))))
    pane.append(t)
  }
  pane.append(h("div.row", { style: { marginTop: "16px" } },
    h("button.btn", { onclick: () => chat.ask(`Look at the math for ${app.game} with math_stats and tell me what to change to fix the failed checks and fun rules. Then make the changes if I agree.`, { kind: "math", skills: ["senior-game-math-engineer"] }) }, "Ask AI to fix the math"),
    h("button.btn", { onclick: () => chat.ask(`I want to change how ${app.game} plays: `, { kind: "math", skills: ["slot-mechanics-designer"] }) }, "Ask AI to change a mechanic")))
}
const tile = (k, v, d) => h("div.tile", h("div.k", k), h("div.v", v), h("div.d", d))

function checkTable(list, emptyText) {
  if (!list.length) return h("div.muted", emptyText)
  const t = h("table", h("tr", h("th", ""), h("th", "Check"), h("th", "Mode"), h("th", "Found")))
  for (const c of [...list].sort((a, b) => a.pass - b.pass)) t.append(h("tr", h("td", { style: { width: "26px" } }, c.pass ? h("span.ok", "✓") : h("span.bad", "✕")), h("td", c.label), h("td.muted", c.mode || "all"), h("td" + (c.pass ? ".muted" : ""), c.detail)))
  return t
}
function stake() {
  pane.append(h("h2", "Stake checks"), h("div.sub.muted", { style: { margin: "4px 0 14px" } }, "What Stake's math review checks, worked out from the published index.json and lookup tables. \"Full Stake verify\" on the Overview also runs the Math SDK's own tests, books included."))
  pane.append(st() ? checkTable(st().stake) : h("div.muted", "Nothing published yet."))
  const r = st()?.risk
  if (!r) return
  // Engine's non-critical tests: they never block submission, but each failed class lowers the caps that decide the bet-level template.
  pane.append(h("h3", { style: { marginTop: "22px" } }, "Operator risk (decides the bet sizes Stake allows)"),
    h("div.sub.muted", { style: { margin: "4px 0 10px", maxWidth: "760px" } }, `These do not block submission. Each failed class lowers the exposure and bet-cost caps. ${r.failed} of 6 failed: exposure cap $${r.exposure.toLocaleString("en-US")}, bet-cost cap $${r.betCap.toLocaleString("en-US")}. ` + (r.viable ? `Largest base-bet maximum that fits: about $${r.largestTemplate.toLocaleString("en-US")}.` : "No bet-level template fits, so the game cannot be submitted.")))
  const t = h("table", h("tr", h("th", ""), h("th", "Class"), h("th", "Limit"), h("th", "Worst mode value"), h("th", "Modes over")))
  for (const c of r.classes) t.append(h("tr", h("td", { style: { width: "26px" } }, c.fail ? h("span.bad", "✕") : h("span.ok", "✓")), h("td", c.label), h("td.muted", c.limit), h("td", c.value), h("td.muted", c.modes || "")))
  pane.append(t)
}
function fun() {
  pane.append(h("h2", "Fun rules"), h("div.sub.muted", { style: { margin: "4px 0 14px" } }, "Our own targets for how a game should feel. They are not Stake rules: change the numbers in Settings to suit the game."))
  pane.append(st() ? checkTable(st().fun, "No rules apply.") : h("div.muted", "Nothing published yet."))
}
function balance() {
  pane.append(h("h2", "Balance"), h("div.sub.muted", { style: { margin: "4px 0 14px" } }, "How often each win size is dealt, and how much of the return it carries. Win sizes are multiples of the base bet."))
  if (!st()?.ok) return pane.append(h("div.muted", "Nothing published yet."))
  for (const m of st().modes.filter(x => x.rows)) {
    const peak = Math.max(...m.buckets.map(b => b.rtpShare))
    const t = h("table", h("tr", h("th", "Win"), h("th", "Dealt"), h("th", "How often"), h("th", "Share of the return"), h("th", { style: { width: "34%" } }, "")))
    for (const b of m.buckets) if (b.prob > 0) t.append(h("tr", h("td", b.label), h("td", pct(b.prob, b.prob < 0.001 ? 4 : 1)), h("td.muted", oneIn(b.prob)), h("td", pct(b.rtpShare)), h("td", h("div.bar", h("i", { style: { width: (peak ? 100 * b.rtpShare / peak : 0) + "%" } })))))
    pane.append(h("h3", { style: { margin: "14px 0 4px" } }, `${m.name} (${m.cost}x): how often each win size is dealt`), t)
  }
}
function settings() {
  const m = data.info.math
  pane.append(h("h2", "Game settings"), h("div.sub.muted", { style: { margin: "4px 0 14px" } }, "Where this game's symbols, pays, modes and targets live. Open a file to edit it, or tell the AI what you want changed."))
  if (!m) return pane.append(h("div.muted", "This game has no math folder."))
  const filesFor = m.family === "slot-engine" ? [["index.ts", "Game id, symbols and pays, modes and costs, RTP targets, simulation counts, optimizer targets"], ["src/reels.ts", "Reel strips made from symbol weights"], ["src/flow.ts", "What happens in a round: draws, wins, cascades, free spins, book events"], ["package.json", "The run steps: quick, math, publish"]]
    : [["game_config.json", "Win table, prizes, modes, bonus labels"], ["run.py", "The simulation"], ["verify_math.py", "The verifier"]]
  const t = h("table")
  for (const [f, what] of filesFor) t.append(h("tr", h("td", { style: { width: "170px" } }, h("button.link", { onclick: () => openFile(`${m.dir}/${f}`) }, f)), h("td.muted", what)))
  pane.append(h("div.muted", { style: { marginBottom: "8px" } }, `${m.dir} · ${m.family}${m.core ? " " + m.core : ""}`), t)
  const want = h("textarea", { style: { width: "100%", height: "70px", marginTop: "14px" }, placeholder: "For example: raise the max win to 10,000x, add a 250x super bonus buy, make the base game hit more often" })
  pane.append(want, h("div.row", { style: { marginTop: "8px" } }, h("button.btn.primary", { onclick: () => want.value.trim() && chat.ask(`Change the math of ${app.game}: ${want.value.trim()}\n\nEdit the math sources, run the try-size simulation, then report the new numbers with math_stats.`, { kind: "math", send: true, skills: ["senior-game-math-engineer"] }) }, "Have the AI make this change")))
}
