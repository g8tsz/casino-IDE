// Design: plan a game's math from presets before building it. Pick slot or burst, the RTP, the max win and how
// swingy it is; pick base-game mechanics; add bonus modes (each in a size: mini, normal, medium, extreme, hidden,
// max potential) and extra modes; or describe something custom. Every choice is checked against Engine's limits as
// you go, and the finished spec goes to the AI (or the kit) to build the math. Presets come from data/presets.json.
import * as api from "./api.js"
import { h, clear, toast, num } from "./ui.js"
import { app } from "./main.js"
import * as chat from "./chat.js"

let P = null, d = null, root = null, q = "", open = null
const SPEC = () => `${app.game}/studio.design.json`
const blank = () => ({ family: "slot", rtp: 96.5, maxWin: 10000, volatility: "high", mechanics: [], bonuses: [], extras: [], burst: null, burstModes: [], depth: [], custom: "", name: "" })
// Whole-game starting points built from the presets (generic mechanics, no other studio's games).
const RECIPES = [
  { label: "Pay-anywhere tumble with multiplier orbs", vol: "extreme", max: 25000, mechanics: ["scatter-pays", "tumble", "multiplier-orbs"], bonuses: [["free-spins-sticky-total-multiplier", "normal"], ["super-free-spins", "extreme"]] },
  { label: "Cluster pays with multiplier spots", vol: "high", max: 15000, mechanics: ["cluster-pays", "tumble", "multiplier-spots"], bonuses: [["free-spins-sticky-spots", "normal"]] },
  { label: "Ways with expanding wilds", vol: "medium", max: 5000, mechanics: ["ways-243", "expanding-wilds"], bonuses: [["free-spins-classic", "normal"]] },
  { label: "Variable reels with tumbles", vol: "high", max: 25000, mechanics: ["variable-ways", "tumble", "unlimited-tumble-multiplier"], bonuses: [["cascade-bonus-increasing-multiplier", "normal"], ["guaranteed-max-potential", "maxwin"]] },
  { label: "Hold and respin cash collect", vol: "medium", max: 5000, mechanics: ["paylines", "cash-collect"], bonuses: [["hold-respin-bonus", "normal"]] },
  { label: "Walking wilds lines", vol: "medium", max: 5000, mechanics: ["paylines", "walking-wilds"], bonuses: [["free-spins-sticky-wilds", "normal"]] },
  { label: "Tumbling wilds with symbol removal", vol: "high", max: 10000, mechanics: ["cluster-pays", "tumble", "tumbling-wilds"], bonuses: [["free-spins-symbol-removal", "medium"]] },
  { label: "Expanding grid hunter", vol: "extreme", max: 50000, mechanics: ["ways-243", "expanding-grid", "wild-multipliers"], bonuses: [["free-spins-expanding-grid", "normal"], ["free-spins-wild-reels-multiplier", "hidden"]] },
  { label: "Classic three-reel", vol: "low", max: 1000, mechanics: ["classic-3-reel", "win-multiplier-reel"], bonuses: [["respin-ladder-bonus", "mini"]] },
]
const TIER_NAMES = { mini: "Mini", normal: "Normal", medium: "Medium", extreme: "Extreme", hidden: "Hidden", maxwin: "Max potential" }
// Mode names go into the math files and the replay: letters, digits, _ and -, and none of the social-mode words.
const BANNED_IN_NAMES = /buy|bet|pay|purchase|cash|stake|wager|gamble|money|credit|deposit/i
const modeName = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").replace(/buy|purchase/g, "feature").replace(/bet|wager|stake/g, "play").replace(/pay/g, "win").replace(/cash|money/g, "coin").slice(0, 32) || "mode"

export async function render(el) {
  root = el
  if (!P) P = await api.get("/presets").catch(e => ({ error: e.message }))
  if (P.error) return el.append(h("h2", "Design"), h("div.bad", P.error))
  if (!P.filled) fillTiers()
  d = blank()
  if (app.game) { try { const f = await api.get("/fs/read", { path: SPEC() }); if (f.text) d = { ...blank(), ...JSON.parse(f.text) } } catch {} }
  draw()
}
// Every bonus offers all six sizes. Sizes the research did not list are derived from its extreme size.
function fillTiers() {
  for (const b of P.bonusModes) {
    const ex = b.tiers.find(t => t.id === "extreme") || b.tiers[b.tiers.length - 1]
    if (!b.tiers.some(t => t.id === "hidden")) b.tiers.push({ id: "hidden", label: "Hidden", spins: ex.spins, buyCost: Math.round(ex.buyCost * 1.5), note: "A secret stronger version: found rarely in play, shown only when it lands. Derived from the extreme size; tune it in the math." })
    if (!b.tiers.some(t => t.id === "maxwin")) b.tiers.push({ id: "maxwin", label: "Max potential", spins: ex.spins, buyCost: Math.min(5000, Math.round(ex.buyCost * 3)), note: "Built so the max win can land: the bonus starts with its strongest modifiers. Derived from the extreme size; tune it in the math." })
  }
  P.filled = true
}
const find = (list, id) => P[list].find(x => x.id === id)
const save = async () => {
  if (!app.game) return toast("Open a project first to save the design.")
  await api.post("/fs/write", { path: SPEC(), text: JSON.stringify(d, null, 2) + "\n" }); toast("Saved to " + SPEC())
}

// Every mode this design makes, with its cost and why it exists.
function modes() {
  const out = [{ name: "base", cost: 1, from: "Base game" }]
  if (d.family === "burst" && d.burst) {
    const g = find("burstGames", d.burst)
    return d.burstModes.map(i => g.modes[i]).filter(Boolean).map((m, i) => ({ name: i === 0 ? "base" : modeName(m.name), cost: Number(m.cost) || 1, from: m.name }))
  }
  for (const b of d.bonuses) { const bm = find("bonusModes", b.id); if (bm) out.push({ name: modeName(`${bm.id.replace(/^free-spins-/, "")}_${b.tier}`), cost: Number(b.cost) || 1, from: `${bm.name} (${TIER_NAMES[b.tier] || b.tier})` }) }
  for (const x of d.extras) { const mi = find("modeIdeas", x.id); if (mi) out.push({ name: modeName(mi.id), cost: Number(x.cost ?? mi.cost) || 1, from: mi.name }) }
  return out
}
function checks() {
  const ms = modes(), list = []
  const add = (ok, text, level = "bad") => list.push({ ok, text, level })
  add(d.rtp >= 96 && d.rtp <= 96.7, `RTP ${d.rtp}% is inside Engine's 96.0-96.7% band`)
  add(ms.length <= 20, `${ms.length} mode${ms.length === 1 ? "" : "s"} (20 at most)`)
  add(Math.min(...ms.map(m => m.cost)) === 1, "The cheapest mode costs 1x")
  add(d.maxWin <= 1_000_000, `Max win ${num(d.maxWin)}x is under the 1,000,000x hard cap`)
  add(d.maxWin <= 100_000, `Max win ${num(d.maxWin)}x is at most 100,000x (more costs a risk class and smaller bets)`, "warn")
  const dear = ms.filter(m => m.cost > 5000)
  add(!dear.length, dear.length ? `Over 5,000x cost: ${dear.map(m => m.name).join(", ")} (lowers the bet caps)` : "Every cost is 5,000x or less", "warn")
  const dupes = ms.map(m => m.name).filter((n, i, a) => a.indexOf(n) !== i)
  add(!dupes.length, dupes.length ? `Two modes share a name: ${[...new Set(dupes)].join(", ")}` : "Mode names are unique")
  const banned = ms.filter(m => BANNED_IN_NAMES.test(m.name))
  add(!banned.length, banned.length ? `Mode names with social-mode words: ${banned.map(m => m.name).join(", ")}` : "Mode names avoid buy, bet, pay and the other social-mode words")
  const confirm = ms.filter(m => m.cost > 2)
  if (confirm.length) add(true, `${confirm.length} mode${confirm.length > 1 ? "s" : ""} over 2x need a confirmation before they start`, "info")
  if (d.family === "slot" && !d.mechanics.some(id => find("baseMechanics", id)?.category === "pays")) add(false, "Pick how the base game wins (a pays mechanic)", "warn")
  if (d.family === "burst" && d.burst) add(true, "Every 1x mode needs a standard deviation of 0.6 or more: very safe modes (targets under about 1.4x, one mine, a coin flip) can fail it, so do not make one of those the base mode", "info")
  if (d.family === "burst" && d.burst && d.depth.length === 0) add(false, "Simple burst concepts score low at review: add depth", "warn")
  return list
}

function draw() {
  clear(root)
  root.append(h("div.row", h("h2", "Design"), h("span.muted", app.game ? `for ${app.game}` : "(no project open)"), h("div.grow"),
    h("div.seg", ["slot", "burst"].map(f => h("button" + (d.family === f ? ".on" : ""), { onclick: () => { d.family = f; draw() } }, f === "slot" ? "Slot" : "Burst game")))),
    h("div.sub.muted", { style: { margin: "4px 0 14px", maxWidth: "760px" } }, "Plan the math from presets, then have it built. Every choice is checked against Engine's rules as you go. Presets describe mechanics in general terms; the game, its art and its names stay your own."))

  // Targets
  const vol = h("div.seg", P.targets.volatility.map(v => h("button" + (d.volatility === v.id ? ".on" : ""), { title: `${v.note} Hit rate about ${v.hitRate}, std dev ${v.stdDev}.`, onclick: () => { d.volatility = v.id; draw() } }, v.label)))
  const maxSel = h("select", { onchange: e => { d.maxWin = Number(e.target.value); draw() } }, [...new Set([...P.targets.maxWinOptions, d.maxWin])].sort((a, b) => a - b).map(v => h("option", { value: v, selected: d.maxWin === v }, num(v) + "x")))
  const custom = h("input", { type: "number", min: 10, max: 1000000, step: 10, value: d.maxWin, style: { width: "110px" }, onchange: e => { d.maxWin = Number(e.target.value) || d.maxWin; draw() } })
  const rtp = h("input", { type: "number", min: 96, max: 96.7, step: 0.05, value: d.rtp, style: { width: "80px" }, onchange: e => { d.rtp = Number(e.target.value); draw() } })
  root.append(h("div.card.stack", h("h3", "Targets"), h("div.bgrid",
    h("label.bfield", h("span", "RTP per mode (%)"), rtp), h("label.bfield", h("span", "Max win"), h("span.row", { style: { gap: "6px" } }, maxSel, custom)),
    h("label.bfield", h("span", "Volatility"), vol), h("label.bfield", h("span", "Working name"), h("input", { type: "text", value: d.name, placeholder: "optional", oninput: e => { d.name = e.target.value } })))))

  if (d.family === "slot") drawSlot(); else drawBurst()

  // Checks and output
  const c = checks(), ms = modes()
  const box = h("div.card.stack", { style: { marginTop: "14px" } }, h("h3", "Modes and checks"))
  const t = h("table", h("tr", h("th", "Mode name"), h("th", "Cost"), h("th", "From")))
  for (const m of ms) t.append(h("tr", h("td", h("code", m.name)), h("td", m.cost + "x"), h("td.muted", m.from)))
  box.append(t, h("div.stack", { style: { gap: "3px", marginTop: "8px" } }, c.map(x => h("div", h("span." + (x.ok ? "ok" : x.level === "warn" ? "warn" : x.level === "info" ? "faint" : "bad"), x.ok ? (x.level === "info" ? "• " : "✓ ") : "✕ "), x.text))))
  const customBox = h("textarea", { style: { width: "100%", height: "70px" }, placeholder: "Anything else, or a whole custom idea: \"a pirate ship cannon that fires multipliers onto the grid during free spins\"", oninput: e => { d.custom = e.target.value } }); customBox.value = d.custom
  box.append(h("h3", { style: { marginTop: "12px" } }, "Custom ideas"), customBox,
    h("div.row", { style: { gap: "8px", marginTop: "10px" } },
      h("button.btn.primary", { title: "Sends this spec to the AI with the math skills; it shows every change before it makes it", onclick: buildWithAI }, "Build the math with AI"),
      h("button.btn", { onclick: save }, "Save the design"),
      h("button.btn", { onclick: () => { navigator.clipboard?.writeText(specText()); toast("Spec copied.") } }, "Copy the spec"),
      h("div.grow"), h("button.link", { onclick: () => { d = blank(); draw() } }, "Start over")))
  root.append(box)
}

function card(item, on, toggle, extra) {
  return h("div.dcard" + (on ? ".on" : ""), { onclick: e => { if (!e.target.closest("button, select, input, details")) toggle() } },
    h("div.row", h("b", item.name), h("div.grow"), on ? h("span.ok", "✓") : ""),
    h("div.muted", { style: { fontSize: "12px" } }, item.summary),
    h("div.faint", { style: { fontSize: "11px" } }, [item.typicalVolatility && "Volatility " + item.typicalVolatility, item.typicalMaxWin && "max " + item.typicalMaxWin, item.typicalHitRate && "hits " + item.typicalHitRate].filter(Boolean).join(" · ")),
    h("details", h("summary", "How it works"), h("p", item.howItWorks), item.mathNotes && h("p.faint", "Math: " + item.mathNotes), item.frontendNotes && h("p.faint", "Screen: " + item.frontendNotes), item.rulesText && h("p.faint", "Rules text: " + item.rulesText)),
    extra || "")
}

function drawSlot() {
  // Recipes
  root.append(h("div.card.stack", { style: { marginTop: "14px" } }, h("h3", "Start from a recipe"),
    h("div.row", { style: { flexWrap: "wrap", gap: "6px" } }, RECIPES.map(r => h("button.btn.small", { onclick: () => {
      d.volatility = r.vol; d.maxWin = r.max; d.mechanics = r.mechanics.filter(id => find("baseMechanics", id))
      d.bonuses = r.bonuses.map(([id, tier]) => ({ id: find("bonusModes", id) ? id : "super-free-spins", tier })).map(b => ({ ...b, cost: tierOf(b.id, b.tier)?.buyCost || 100 })); draw()
    } }, r.label)))))
  // Base mechanics
  const search = h("input", { type: "text", placeholder: "Search mechanics", value: q, style: { width: "220px" }, oninput: e => { q = e.target.value; drawGrid() } })
  const grid = h("div")
  const drawGrid = () => {
    clear(grid)
    for (const [cat, label] of [["pays", "How it wins (pick one)"], ["reels", "Reels and grid"], ["modifier", "Modifiers"], ["feature", "Base-game features"]]) {
      const items = P.baseMechanics.filter(x => x.category === cat && (!q || (x.name + x.summary).toLowerCase().includes(q.toLowerCase())))
      if (!items.length) continue
      grid.append(h("div.faint", { style: { margin: "10px 0 6px", fontSize: "12px" } }, label), h("div.dgrid", items.map(x => card(x, d.mechanics.includes(x.id), () => {
        if (d.mechanics.includes(x.id)) d.mechanics = d.mechanics.filter(i => i !== x.id)
        else { if (cat === "pays") d.mechanics = d.mechanics.filter(i => find("baseMechanics", i)?.category !== "pays"); d.mechanics.push(x.id) }
        draw()
      }))))
    }
  }
  drawGrid()
  root.append(h("div.card.stack", { style: { marginTop: "14px" } }, h("div.row", h("h3", `Base game (${d.mechanics.length} picked)`), h("div.grow"), search), grid))

  // Bonus mode adder
  const pick = h("select", h("option", { value: "" }, "Add a bonus mode…"), P.bonusModes.map(b => h("option", { value: b.id }, b.name)))
  pick.onchange = () => { const b = find("bonusModes", pick.value); if (!b) return; const t = b.tiers.find(x => x.id === "normal") || b.tiers[0]; d.bonuses.push({ id: b.id, tier: t.id, cost: t.buyCost }); draw() }
  const rows = h("div.stack", { style: { gap: "8px" } })
  d.bonuses.forEach((b, i) => {
    const bm = find("bonusModes", b.id); if (!bm) return
    const tierSel = h("select", { onchange: e => { b.tier = e.target.value; b.cost = tierOf(b.id, b.tier)?.buyCost || b.cost; draw() } }, bm.tiers.map(t => h("option", { value: t.id, selected: b.tier === t.id }, `${TIER_NAMES[t.id] || t.label}${t.spins ? ` · ${t.spins} spins` : ""} · ${num(t.buyCost)}x`)))
    const cost = h("input", { type: "number", min: 1, max: 50000, value: b.cost, style: { width: "90px" }, onchange: e => { b.cost = Number(e.target.value) || b.cost; draw() } })
    const t = tierOf(b.id, b.tier)
    rows.append(h("div.bonusrow", h("div", h("b", bm.name), h("div.muted", { style: { fontSize: "12px" } }, `${bm.trigger ? "Triggered by " + bm.trigger + ". " : ""}${bm.summary}`), t?.note && h("div.faint", { style: { fontSize: "11px" } }, t.note), bm.retrigger && h("div.faint", { style: { fontSize: "11px" } }, "Re-trigger: " + bm.retrigger)),
      h("label.bfield", h("span", "Size"), tierSel), h("label.bfield", h("span", "Cost (x)"), cost),
      h("button.btn.small", { onclick: () => { d.bonuses.splice(i, 1); draw() } }, "Remove")))
  })
  const extraSel = h("select", h("option", { value: "" }, "Add another mode…"), P.modeIdeas.map(x => h("option", { value: x.id }, `${x.name} (${x.cost}x)`)))
  extraSel.onchange = () => { const x = find("modeIdeas", extraSel.value); if (x) { d.extras.push({ id: x.id, cost: x.cost }); draw() } }
  const extras = d.extras.map((x, i) => { const mi = find("modeIdeas", x.id); return mi ? h("div.bonusrow", h("div", h("b", mi.name), h("div.muted", { style: { fontSize: "12px" } }, mi.effect)), h("label.bfield", h("span", "Cost (x)"), h("input", { type: "number", min: 1, value: x.cost, style: { width: "90px" }, onchange: e => { x.cost = Number(e.target.value) || x.cost; draw() } })), h("button.btn.small", { onclick: () => { d.extras.splice(i, 1); draw() } }, "Remove")) : "" })
  root.append(h("div.card.stack", { style: { marginTop: "14px" } }, h("h3", "Bonus modes"),
    h("div.muted", { style: { fontSize: "12px" } }, "Each bonus can be found in the base game and also played directly as its own mode. Pick its size: mini, normal, medium and extreme change spins, cost and swing; hidden is a secret stronger version; max potential is built to reach the max win."),
    rows, h("div.row", { style: { gap: "8px" } }, pick, extraSel), ...extras))
}
const tierOf = (id, tier) => find("bonusModes", id)?.tiers.find(t => t.id === tier)

function drawBurst() {
  const grid = h("div.dgrid")
  for (const g of P.burstGames) grid.append(card(g, d.burst === g.id, () => { d.burst = g.id; d.burstModes = g.modes.map((_, i) => i); d.depth = []; draw() },
    h("div.faint", { style: { fontSize: "11px" } }, "On Stake: " + g.engineMapping)))
  root.append(h("div.card.stack", { style: { marginTop: "14px" } }, h("h3", "Burst game"), h("div.muted", { style: { fontSize: "12px" } }, "Every round is decided before it starts, so choices like a target or the number of mines become modes picked before the play. Simple concepts score low at review: give it depth."), grid))
  if (!d.burst) return
  const g = find("burstGames", d.burst)
  const ms = h("div.stack", { style: { gap: "4px" } }, g.modes.map((m, i) => h("label.row", { style: { gap: "8px" } }, h("input", { type: "checkbox", checked: d.burstModes.includes(i), onchange: e => { d.burstModes = e.target.checked ? [...d.burstModes, i].sort((a, b) => a - b) : d.burstModes.filter(x => x !== i); draw() } }), h("b", m.name), h("span.muted", `${m.cost}x`), h("span.faint", m.note || ""))))
  const depth = h("div.stack", { style: { gap: "4px" } }, (g.depthIdeas || []).map(x => h("label.row", { style: { gap: "8px" } }, h("input", { type: "checkbox", checked: d.depth.includes(x), onchange: e => { d.depth = e.target.checked ? [...d.depth, x] : d.depth.filter(y => y !== x); draw() } }), h("span", x))))
  root.append(h("div.card.stack", { style: { marginTop: "14px" } }, h("h3", `${g.name}: modes`), ms, h("h3", { style: { marginTop: "10px" } }, "Depth"), depth,
    g.mobileNotes && h("div.faint", { style: { fontSize: "12px" } }, "Phones: " + g.mobileNotes), g.mathNotes && h("div.faint", { style: { fontSize: "12px" } }, "Math: " + g.mathNotes)))
}

// The spec the AI gets: short and exact, so it costs few tokens.
function specText() {
  const ms = modes(), vol = P.targets.volatility.find(v => v.id === d.volatility)
  const lines = [`Game: ${d.name || app.game || "new game"} (${d.family}). RTP ${d.rtp}% every mode. Max win ${num(d.maxWin)}x. Volatility ${vol?.label} (hit rate about ${vol?.hitRate}, std dev ${vol?.stdDev}).`]
  if (d.family === "slot") {
    lines.push("Base game: " + (d.mechanics.map(id => { const x = find("baseMechanics", id); return `${x.name} (${x.howItWorks})` }).join("; ") || "not chosen"))
    for (const b of d.bonuses) { const bm = find("bonusModes", b.id), t = tierOf(b.id, b.tier); lines.push(`Bonus: ${bm.name}, ${TIER_NAMES[b.tier] || b.tier} size${t?.spins ? `, ${t.spins} spins` : ""}, ${b.cost}x. ${bm.howItWorks} Trigger: ${bm.trigger || "-"}. Re-trigger: ${bm.retrigger || "-"}.`) }
    for (const x of d.extras) { const mi = find("modeIdeas", x.id); lines.push(`Extra mode: ${mi.name}, ${x.cost}x: ${mi.effect}`) }
  } else if (d.burst) {
    const g = find("burstGames", d.burst)
    lines.push(`Burst game: ${g.name}. ${g.howItWorks} On Stake: ${g.engineMapping}`)
    if (d.depth.length) lines.push("Depth: " + d.depth.join("; "))
  }
  lines.push("Modes: " + ms.map(m => `${m.name} ${m.cost}x`).join(", "))
  if (d.custom.trim()) lines.push("Also: " + d.custom.trim())
  return lines.join("\n")
}
function buildWithAI() {
  const where = app.game ? `in ${app.game}` : "as a new game (start it from the kit with --family slot-engine first)"
  chat.ask(`Build the math for this design ${where}. Use Slot Engine 0.4. Keep every mode inside Engine's critical tests and check it with math_stats when it is simulated; tell me which risk classes it fails and why. Write the rules text for each mode as you go.\n\n${specText()}`,
    { kind: "math", skills: ["slot-mechanics-designer", "rtp-optimizer"] })
}
