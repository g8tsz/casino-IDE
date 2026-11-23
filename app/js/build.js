// Build: make the game's look one layer at a time, in order: moving background, symbol board, symbols and their
// animations, fonts, music, win celebrations, text colours, sounds. Drop files on a layer (or make them with AI), tune
// it, see it live in the preview at phone size, mark it done and move on. Everything is saved to
// <game>/frontend/layers/ and the game loads it with one script tag.
import * as api from "./api.js"
import { h, clear, toast, modal, closeModal, mb } from "./ui.js"
import { app } from "./main.js"
import * as chat from "./chat.js"
import { STEPS, MOTIONS, PARTICLES, SYMBOL_ANIMS, WIN_ANIMS } from "./layers-def.js"

let data = null, m = null, step = null, root = null, frame = null, frameSize = "phone"
const token = new URLSearchParams(location.search).get("t") || ""
const SIZES = { phone: [390, 844, "Phone 390×844"], small: [360, 640, "Small phone 360×640"], popout: [400, 225, "Popout S 400×225"], desktop: [1200, 675, "Desktop 1200×675"] }
const IMG = /\.(png|webp|jpe?g|gif|svg)$/i

export async function render(el) {
  root = el; el.classList.add("flush")
  if (!app.game) return el.append(h("div.pane", h("h2", "Build"), h("div.muted", "Open a project first.")))
  clear(el).append(h("div.pane.muted", "Loading the layers…"))
  try { data = await api.get("/layers", { game: app.game }) } catch (e) { return clear(el).append(h("div.pane", h("div.bad", e.message))) }
  m = data.manifest
  // A first visit takes the symbols and the board size from the game's own files.
  if (!data.saved && data.detected) {
    if (data.detected.symbols?.length) m.symbols.list = data.detected.symbols
    if (data.detected.reels) m.board.reels = data.detected.reels
    if (data.detected.rows) m.board.rows = data.detected.rows
  }
  step = step && STEPS.some(s => s.id === step) ? step : (STEPS.find(s => !m.done[s.id]) || STEPS[0]).id
  draw()
}

let saveTimer = 0, previewTimer = 0
function changed({ now = false } = {}) {
  clearTimeout(saveTimer); clearTimeout(previewTimer)
  const go = async () => { try { data = { ...data, ...(await api.post("/layers/save", { game: app.game, manifest: m })) }; drawMeter() } catch (e) { toast(e.message, 6000) } }
  if (now) return go()
  saveTimer = setTimeout(go, 500)
  previewTimer = setTimeout(reloadPreview, 350)
}

let meterEl = null, connectEl = null
function drawMeter() {
  if (!meterEl) return
  const k = data.frontendBytes / data.limit
  clear(meterEl).append(h("span.faint", "Frontend size "), h("b" + (k > 1 ? ".bad" : k > 0.8 ? ".warn" : ""), `${mb(data.frontendBytes)} of 15 MB`))
  if (connectEl) {
    clear(connectEl)
    if (data.hasFrontend && !data.connected) connectEl.append(h("div.banner.warn", h("div", h("b", "The game does not load these layers yet"), "One line goes into frontend/index.html so the game gets the background, fonts, colours, sounds and win celebrations."), h("div.grow"), h("button.btn.primary.small", { onclick: connect }, "Show the change")))
    else if (!data.hasFrontend) connectEl.append(h("div.banner.warn", h("div", h("b", "No frontend/index.html yet"), "The layers are saved; connect them once the game has a frontend.")))
  }
}
async function connect() {
  const p = await api.get("/layers/connect", { game: app.game })
  if (p.already) { data.connected = true; drawMeter(); return toast("Already connected.") }
  modal([h("h2", "Add the layers to the game"), h("p.muted", `This adds one line to ${p.path}, just before </head>:`), h("pre.out", p.line),
    h("p.muted", "The game then has window.STUDIO: STUDIO.board(), STUDIO.showWin(), STUDIO.sound(), STUDIO.music.play() and the .sl-* classes. Its own code decides when to call them."),
    h("div.row", { style: { justifyContent: "flex-end" } }, h("button.btn", { onclick: closeModal }, "Cancel"), h("button.btn.primary", { onclick: async () => { await api.post("/layers/connect", { game: app.game }); closeModal(); data.connected = true; drawMeter(); toast("Connected.") } }, "Add it"),
      h("button.btn", { onclick: () => { closeModal(); chat.ask(`Use the layers in ${app.game}/frontend/layers/layers.js (window.STUDIO) in the game: draw the board with STUDIO.board or STUDIO.boardSpec, play STUDIO.sound at spin, stop, win, tumble, scatter and bonus, STUDIO.music.play("base"/"bonus"), STUDIO.showWin(winX, format, isMax) after a win, STUDIO.setMuted with the sound button, and the .sl-number/.sl-label/.sl-win/.sl-title classes on the text. Show me each change.`, { kind: "code" }) } }, "Have the AI wire it in"))])
}

function draw() {
  clear(root)
  const list = h("div.buildsteps")
  STEPS.forEach((s, i) => {
    const done = !!m.done[s.id]
    list.append(h("button.buildstep" + (s.id === step ? ".on" : "") + (done ? ".done" : ""), { title: `${i + 1}. ${s.title}`, onclick: () => { step = s.id; draw() } },
      h("span.n", done ? "✓" : String(i + 1)), h("span", h("b", s.short), h("small", s.title))))
  })
  meterEl = h("div.buildmeter"); connectEl = h("div")
  const s = STEPS.find(x => x.id === step), i = STEPS.indexOf(s)
  const body = h("div.buildbody")
  body.append(connectEl, h("div.row", h("h2", `${i + 1}. ${s.title}`), h("div.grow"), meterEl),
    h("div.sub.muted", { style: { margin: "4px 0 14px", maxWidth: "640px" } }, s.what))
  PANELS[s.id](body, s)
  body.append(h("div.row", { style: { marginTop: "18px", gap: "8px" } },
    h("button.btn.primary", { onclick: async () => { m.done[s.id] = true; await changed({ now: true }); step = (STEPS[i + 1] || s).id; draw() } }, i < STEPS.length - 1 ? `Done: on to ${STEPS[i + 1].short}` : "Done"),
    m.done[s.id] && h("button.btn", { onclick: () => { delete m.done[s.id]; changed(); draw() } }, "Not done yet"),
    h("div.grow"),
    h("button.link", { onclick: () => chat.ask(`Help me with the ${s.title.toLowerCase()} layer of ${app.game}. Its settings are in ${data.base}layers.json under "${s.id}". `, { kind: s.id === "symbols" || s.id === "background" ? "text" : "code" }) }, "Ask the AI about this layer")))
  const pv = h("div.buildpv")
  const sizeSel = h("div.seg", Object.entries(SIZES).map(([k, [, , label]]) => h("button" + (k === frameSize ? ".on" : ""), { title: label, onclick: () => { frameSize = k; draw() } }, label.split(" ")[0] === "Small" ? "Small" : label.split(" ")[0])))
  const tools = h("div.row", { style: { gap: "6px", flexWrap: "wrap" } },
    h("button.btn.small", { onclick: () => post({ type: "spin" }) }, "Spin"),
    ...m.wins.tiers.map(t => h("button.btn.small", { onclick: () => post({ type: "win", x: t.isMax ? 5000 : Math.max(1, t.from) * 1.6, max: !!t.isMax }) }, t.label.replace(/ WIN$/i, ""))),
    h("button.btn.small", { onclick: () => post({ type: "music", which: "base" }) }, "♪ Base"), h("button.btn.small", { onclick: () => post({ type: "music", which: "" }) }, "Stop"))
  const [w, ht, label] = SIZES[frameSize]
  const holder = h("div.pvholder")
  frame = h("iframe", { style: { width: w + "px", height: ht + "px" } })
  holder.append(h("div.pvbox", { style: { width: w + "px", height: ht + "px" } }, frame))
  pv.append(h("div.row", h("b", "Preview"), h("span.faint", label), h("div.grow"), sizeSel), tools, holder)
  root.append(h("div.buildwrap", h("div.buildinner", list, body, pv)))
  const fit = () => { const k = Math.min(1, (holder.clientWidth - 8) / w, (holder.clientHeight - 8) / ht); if (k > 0) holder.firstChild.style.transform = `scale(${k})` }
  requestAnimationFrame(fit); new ResizeObserver(fit).observe(holder)
  drawMeter(); reloadPreview()
}
function reloadPreview() {
  if (!frame) return
  frame.onload = () => frame.contentWindow.postMessage({ type: "layers", manifest: m, base: data.base, title: app.info?.name || app.game, show: step }, location.origin)
  frame.src = "/layer-preview.html?t=" + token + "&r=" + Date.now()
}
const post = msg => frame?.contentWindow?.postMessage(msg, location.origin)

// ---------- small form helpers ----------
const field = (label, input, hint) => h("label.bfield", { title: hint || "" }, h("span", label), input)
const num = (obj, key, opt = {}) => { const i = h("input", { type: "number", value: obj[key], min: opt.min, max: opt.max, step: opt.step || 1, style: { width: "84px" }, oninput: () => { obj[key] = Number(i.value); changed() } }); return i }
const text = (obj, key, w = "160px") => { const i = h("input", { type: "text", value: obj[key] || "", style: { width: w }, oninput: () => { obj[key] = i.value; changed() } }); return i }
const color = (obj, key) => { const i = h("input", { type: "color", value: /^#[0-9a-f]{6}$/i.test(obj[key]) ? obj[key] : "#ffffff", oninput: () => { obj[key] = i.value; changed() } }); return i }
const select = (obj, key, options) => h("select", { onchange: e => { obj[key] = e.target.value; changed() } }, options.map(([v, l]) => h("option", { value: v, selected: obj[key] === v }, l)))
const range = (obj, key, min, max, stepv) => { const out = h("span.faint", String(obj[key])); const i = h("input", { type: "range", min, max, step: stepv, value: obj[key], oninput: () => { obj[key] = Number(i.value); out.textContent = i.value; changed() } }); return h("span.row", { style: { gap: "6px" } }, i, out) }

// A drop zone for one file of a layer: drop, click to choose, or make it with AI (images).
function slot(layer, key, label, { accept = "", ai = null, transparent = false, square = false } = {}) {
  const files = m[layer].files
  const cur = files[key]
  const zone = h("div.dropzone" + (cur ? ".has" : ""))
  const input = h("input", { type: "file", accept, hidden: true, onchange: () => input.files[0] && send(input.files[0]) })
  const send = async file => {
    zone.classList.add("busy")
    try {
      const b64 = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(file) })
      const r = await api.post("/layers/upload", { game: app.game, layer, slot: key, name: file.name, data: b64 })
      files[key] = r.file; data.frontendBytes = r.frontendBytes
      if (r.over) toast("The frontend is now over 15 MB. Compress or remove files.", 7000)
      await changed({ now: true }); draw()
    } catch (e) { toast(e.message, 7000) } finally { zone.classList.remove("busy") }
  }
  zone.ondragover = e => { e.preventDefault(); zone.classList.add("over") }
  zone.ondragleave = () => zone.classList.remove("over")
  zone.ondrop = e => { e.preventDefault(); zone.classList.remove("over"); const f = e.dataTransfer.files[0]; if (f) send(f) }
  zone.onclick = e => { if (!e.target.closest("button")) input.click() }
  const src = cur ? api.rawUrl(data.base + cur) + "&v=" + Date.now() : ""
  zone.append(input,
    cur && IMG.test(cur) ? h("img", { src, alt: key }) : h("div.dzicon", cur ? "✓" : "+"),
    h("div.dzlabel", h("b", label), h("small", cur ? cur.split("/").pop() : "Drop a file or click")),
    h("div.row", { style: { gap: "4px" } },
      ai && h("button.btn.small", { title: "Make it with the image AI (OpenAI key needed)", onclick: () => makeImage(layer, key, label, ai, transparent, square) }, "AI"),
      cur && h("button.btn.small", { title: "Remove from this layer (the file stays on disk)", onclick: () => { delete files[key]; changed(); draw() } }, "✕")))
  return zone
}
function makeImage(layer, key, label, ai, transparent, square) {
  if (!app.state.providers.openai) return toast("Image AI needs an OpenAI key. Add one in Settings.", 6000)
  const prompt = h("textarea", { style: { width: "100%", height: "110px" } }); prompt.value = ai.prompt + (label ? label.toLowerCase() + ", " : "")
  const err = h("div.bad")
  modal([h("h2", `Make: ${label}`), h("p.muted", "Describe the look. Use the same style words for every image in the game so they match. It is saved as a small WebP in the layer."), prompt, err,
    h("div.row", { style: { justifyContent: "flex-end", marginTop: "10px" } }, h("button.btn", { onclick: closeModal }, "Cancel"), h("button.btn.primary", { onclick: async e => {
      e.target.disabled = true; e.target.textContent = "Making…"
      try {
        const gen = await api.post("/image", { prompt: prompt.value, name: `${layer}-${key}`, dir: `${app.game}/art/generated/layers`, size: ai.size, transparent, game: app.game })
        const [small] = await api.post("/image/resize", { paths: [gen.path], dest: `${data.base}${layer}`, size: square ? 512 : 1600, square, format: "webp" })
        m[layer].files[key] = small.path.slice(data.base.length)
        closeModal(); await changed({ now: true }); draw()
      } catch (x) { err.textContent = x.message; e.target.disabled = false; e.target.textContent = "Make it" }
    } }, "Make it"))])
}

// ---------- one panel per layer ----------
const PANELS = {
  background(el, s) {
    const b = m.background
    el.append(h("div.slots", slot("background", "far", "Far layer (sky, distance)", { accept: "image/*", ai: { prompt: s.ai, size: s.aiSize } }),
      slot("background", "mid", "Middle layer", { accept: "image/*", ai: { prompt: s.ai + "middle depth layer with transparent sky, ", size: s.aiSize }, transparent: true }),
      slot("background", "near", "Near layer (foreground edges)", { accept: "image/*", ai: { prompt: s.ai + "foreground edges only, open centre, transparent, ", size: s.aiSize }, transparent: true }),
      slot("background", "video", "Or a looping video", { accept: "video/mp4,video/webm" })))
    el.append(h("div.bgrid",
      field("Base colour", color(b, "color")),
      field("Far layer moves", select(b.motion, "far", MOTIONS)), field("Middle layer moves", select(b.motion, "mid", MOTIONS)), field("Near layer moves", select(b.motion, "near", MOTIONS)),
      field("Speed", range(b, "speed", 0.25, 3, 0.25)), field("Particles", select(b, "particles", PARTICLES)),
      field("Particle colour", color(b, "particleColor")), field("How many", range(b, "density", 0, 160, 10))))
  },
  board(el, s) {
    const b = m.board
    el.append(h("div.slots", slot("board", "frame", "Frame around the board", { accept: "image/*", ai: { prompt: s.ai, size: s.aiSize }, transparent: true }),
      slot("board", "cell", "Cell backing (optional)", { accept: "image/*", ai: { prompt: "Single slot cell backing tile, subtle, square, ", size: "1024x1024" }, square: true })))
    el.append(h("div.bgrid",
      field("Reels (columns)", num(b, "reels", { min: 1, max: 12 })), field("Rows", num(b, "rows", { min: 1, max: 12 })),
      field("Gap between cells (px)", num(b, "gap", { min: 0, max: 30 })), field("Cell corners (px)", num(b, "radius", { min: 0, max: 40 })),
      field("Cell colour", text(b, "cellColor")), field("Frame inset (%)", num(b, "frameInset", { min: 0, max: 20 })),
      field("Widest on screen (% of width)", num(b, "maxWidth", { min: 40, max: 100 }))),
      data.detected?.reels ? h("div.faint", `Read from the math: ${data.detected.reels} reels × ${data.detected.rows} rows.`) : "")
  },
  symbols(el, s) {
    const S = m.symbols
    const tbl = h("table.symtable", h("tr", h("th", "Picture"), h("th", "Id"), h("th", "Name"), h("th", "Kind"), h("th", "")))
    S.list.forEach((sym, i) => tbl.append(h("tr",
      h("td", slot("symbols", sym.id, sym.name || sym.id, { accept: "image/*", ai: { prompt: s.ai + (sym.tier === "high" ? "premium high-value symbol, " : sym.tier === "special" ? "special feature symbol, " : "simple low-value symbol, "), size: s.aiSize }, transparent: true, square: true })),
      h("td", text(sym, "id", "64px")), h("td", text(sym, "name", "120px")),
      h("td", select(sym, "tier", [["high", "High"], ["low", "Low"], ["special", "Wild / scatter / special"]])),
      h("td", h("button.btn.small", { onclick: () => { S.list.splice(i, 1); changed(); draw() } }, "Remove")))))
    el.append(tbl, h("div.row", { style: { gap: "8px", margin: "8px 0 14px" } },
      h("button.btn.small", { onclick: () => { S.list.push({ id: "N" + (S.list.length + 1), name: "New symbol", tier: "low" }); changed(); draw() } }, "Add a symbol"),
      data.detected?.symbols?.length && h("button.btn.small", { onclick: () => { S.list = data.detected.symbols.map(x => ({ ...x })); changed(); draw() } }, "Take the list from the game")))
    const anim = h("table", h("tr", h("th", "Kind"), h("th", "Idle"), h("th", "Lands"), h("th", "Wins")))
    for (const [tier, label] of [["high", "High symbols"], ["low", "Low symbols"], ["special", "Wild / scatter / special"]]) anim.append(h("tr", h("td", label),
      h("td", select(S.anims[tier], "idle", SYMBOL_ANIMS.idle)), h("td", select(S.anims[tier], "land", SYMBOL_ANIMS.land)), h("td", select(S.anims[tier], "win", SYMBOL_ANIMS.win))))
    el.append(h("h3", "Animations"), anim, h("div.faint", { style: { marginTop: "6px" } }, "Press Spin in the preview to see them land and win."))
  },
  fonts(el) {
    const f = m.fonts
    el.append(h("div.slots", slot("fonts", "title", "Title font", { accept: ".woff2,.woff,.ttf,.otf" }), slot("fonts", "numbers", "Numbers font", { accept: ".woff2,.woff,.ttf,.otf" }), slot("fonts", "labels", "Labels font", { accept: ".woff2,.woff,.ttf,.otf" })),
      h("div.bgrid", field("Fallback fonts", text(f, "fallback", "220px")), field("Number weight", select({ get w() { return String(f.numberWeight) }, set w(v) { f.numberWeight = Number(v) } }, "w", [["600", "Semibold"], ["700", "Bold"], ["800", "Extra bold"], ["900", "Black"]]))),
      h("div.faint", { style: { marginTop: "8px", maxWidth: "640px" } }, "Fonts must ship inside the game: Stake's checks fail a game that loads fonts from the web. Use fonts whose licence allows embedding; .woff2 is smallest."))
  },
  music(el) {
    el.append(h("div.slots", slot("music", "base", "Base game loop", { accept: "audio/*" }), slot("music", "bonus", "Bonus loop", { accept: "audio/*" })),
      h("div.bgrid", field("Volume", range(m.music, "volume", 0, 1, 0.05))),
      h("div.row", { style: { gap: "6px", marginTop: "8px" } }, h("button.btn.small", { onclick: () => post({ type: "music", which: "base" }) }, "Play base"), h("button.btn.small", { onclick: () => post({ type: "music", which: "bonus" }) }, "Play bonus"), h("button.btn.small", { onclick: () => post({ type: "music", which: "" }) }, "Stop"),
        h("button.link", { onclick: async () => (await import("./main.js")).go("sound") }, "Make music in Sounds")))
  },
  wins(el, s) {
    const t = h("table", h("tr", h("th", "Words"), h("th", "From (x play)"), h("th", "Colour"), h("th", "Animation"), h("th", "Seconds"), h("th", "Banner art"), h("th", "")))
    for (const tier of m.wins.tiers) t.append(h("tr",
      h("td", text(tier, "label", "110px")),
      h("td", tier.isMax ? h("span.faint", "the max win") : num(tier, "from", { min: 1, max: 100000 })),
      h("td", color(tier, "color")), h("td", select(tier, "anim", WIN_ANIMS)), h("td", num(tier, "seconds", { min: 1, max: 12 })),
      h("td", slot("wins", tier.id, tier.label, { accept: "image/*", ai: { prompt: s.ai + tier.label.toLowerCase() + " mood, ", size: s.aiSize }, transparent: true })),
      h("td", h("button.btn.small", { onclick: () => post({ type: "win", x: tier.isMax ? 5000 : Math.max(1, tier.from) * 1.6, max: !!tier.isMax }) }, "Try it"))))
    const order = m.wins.tiers.filter(x => !x.isMax).map(x => x.from)
    el.append(t, order.some((v, i) => i && v <= order[i - 1]) ? h("div.warn", "Each tier should start higher than the one before it.") : "",
      h("div.faint", { style: { marginTop: "8px", maxWidth: "640px" } }, "The amount counts up as it plays and a tap shows the full amount at once. The final win must always be readable, at every speed and on the smallest phone."))
  },
  colors(el) {
    const c = m.colors
    const ratio = contrast(c.number, m.background.color), lr = contrast(c.label, m.background.color)
    el.append(h("div.bgrid",
      field("Labels", color(c, "label")), field("Numbers", color(c, "number")), field("Win amounts", color(c, "win")), field("Title", color(c, "title")),
      field("Outline", color(c, "outline")), field("Outline width", num(c, "outlineWidth", { min: 0, max: 8 })),
      field("Gradient on wins and title", h("input", { type: "checkbox", checked: !!c.gradient, onchange: e => { c.gradient = e.target.checked; changed() } })), field("Gradient to", color(c, "gradientTo"))),
      h("div" + (ratio < 4.5 || lr < 3 ? ".warn" : ".faint"), { style: { marginTop: "10px" } }, `Contrast on the base colour: numbers ${ratio.toFixed(1)}:1, labels ${lr.toFixed(1)}:1. ` + (ratio < 4.5 || lr < 3 ? "Too low to read on a phone in daylight: aim for 4.5:1 for numbers and 3:1 for labels, or use the outline." : "Readable.")),
      h("div.faint", "Check them over the busiest part of the background in the preview, at Small phone size."))
  },
  sounds(el) {
    const names = { spin: "Spin", stop: "Reel stop", win: "Small win", tumble: "Tumble / symbols removed", scatter: "Scatter lands", bonus: "Bonus starts", bigwin: "Big win", click: "Button click" }
    el.append(h("div.slots", ...Object.entries(names).map(([k, label]) => h("div.stack", { style: { gap: "4px" } }, slot("sounds", k, label, { accept: "audio/*" }), m.sounds.files[k] && h("button.btn.small", { onclick: () => post({ type: "sound", name: k }) }, "Play")))),
      h("div.bgrid", field("Volume", range(m.sounds, "volume", 0, 1, 0.05))),
      h("div.row", { style: { marginTop: "8px" } }, h("button.link", { onclick: async () => (await import("./main.js")).go("sound") }, "Make sounds with the synth in Sounds")))
  },
}

// WCAG contrast ratio of two #rrggbb colours.
function contrast(a, b) {
  const lum = hex => { const v = [1, 3, 5].map(i => parseInt(String(hex || "#000000").slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
