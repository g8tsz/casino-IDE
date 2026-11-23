// Art: generate symbols, backgrounds and logos with OpenAI's image model (the ChatGPT image generator),
// one file per image, saved into the game. A shared style line keeps a set looking like one set.
import * as api from "./api.js"
import { h, clear, toast, money } from "./ui.js"
import { app, go, refreshSpend } from "./main.js"
import * as chat from "./chat.js"

const KINDS = {
  "Symbol set": { size: "1024x1024", transparent: true, tail: "Slot game symbol, single centred object filling most of the frame, bold readable silhouette, soft rim light, no text, no border, no background.",
    items: "wild: a glowing golden wild emblem\nscatter: an ornate bonus scatter medallion\nhigh_1: the most valuable themed object\nhigh_2: second themed object\nhigh_3: third themed object\nhigh_4: fourth themed object\nlow_a: the letter A as a carved themed token\nlow_k: the letter K as a carved themed token\nlow_q: the letter Q as a carved themed token\nlow_j: the letter J as a carved themed token\nlow_10: the number 10 as a carved themed token" },
  "Background": { size: "1536x1024", transparent: false, tail: "Wide game background, calm centre where the reels sit, detail towards the edges, no text, no characters in the middle.", items: "background_base: the main scene\nbackground_bonus: the same scene transformed for the bonus round" },
  "Mobile background": { size: "1024x1536", transparent: false, tail: "Tall portrait game background, calm centre where the reels sit, no text.", items: "background_mobile: the main scene in portrait" },
  "Logo": { size: "1536x1024", transparent: true, tail: "Game logo lettering, thick dimensional letters, readable at small size, no background.", items: "logo: the game title as a logo" },
  "Character": { size: "1024x1536", transparent: true, tail: "Full-body game mascot, clear pose, clean edges, no text, no background.", items: "mascot_idle: the mascot standing ready\nmascot_win: the mascot celebrating" },
}
const s = { kind: "Symbol set", style: "", items: KINDS["Symbol set"].items, size: "1024x1024", transparent: true, quality: "", where: "art", reference: "" }
let running = false, vidSrc, vidAsk
const picked = new Set()

export async function render(el) {
  el.append(h("h2", "Art"), h("div.sub", "Generate game art with ChatGPT's image model while you work: symbols, backgrounds, logos, characters. Each image is its own file in the game folder."))
  if (!app.game) return el.append(h("div.muted", "Open a project in the sidebar first."))
  const dirOf = () => s.where === "art" ? `${app.game}/art/generated` : `${app.info?.frontend || app.game + "/frontend"}/assets/generated`
  if (!app.state.images) el.append(h("div.banner.warn", { style: { marginBottom: "12px" } }, h("div", h("b", "Connect ChatGPT first"), "Image generation uses your OpenAI API key."), h("div.grow"), h("button.btn", { onclick: () => go("settings") }, "Open Settings")))

  const kindSeg = h("div.presets")
  for (const k of Object.keys(KINDS)) kindSeg.append(h("button.btn.small" + (s.kind === k ? ".primary" : ""), { onclick: () => { Object.assign(s, { kind: k, items: KINDS[k].items, size: KINDS[k].size, transparent: KINDS[k].transparent }); clear(el); render(el) } }, k))
  const style = h("textarea", { style: { width: "100%", height: "54px" }, placeholder: "The look every image shares, for example: glowing mushroom forest, hand-painted, teal and amber, soft bloom", oninput: e => { s.style = e.target.value } }, s.style)
  const items = h("textarea.mono", { style: { width: "100%", height: "190px" }, oninput: e => { s.items = e.target.value } }, s.items)
  const size = h("select", { onchange: e => { s.size = e.target.value } }, [["1024x1024", "Square 1024"], ["1536x1024", "Wide 1536×1024"], ["1024x1536", "Tall 1024×1536"]].map(([v, l]) => h("option", { value: v, selected: s.size === v }, l)))
  const quality = h("select", { title: "Higher quality costs more per image", onchange: e => { s.quality = e.target.value } }, [["", `Default (${app.state.settings.imageQuality})`], ["low", "Low (drafts)"], ["medium", "Medium"], ["high", "High"]].map(([v, l]) => h("option", { value: v, selected: s.quality === v }, l)))
  const where = h("select", { onchange: e => { s.where = e.target.value; drawGallery() } }, h("option", { value: "art", selected: s.where === "art" }, "art/generated (source art)"), h("option", { value: "frontend", selected: s.where === "frontend" }, "frontend/assets/generated (ships with the game)"))
  const refNote = h("span.muted")
  const drawRef = () => { clear(refNote); if (s.reference) refNote.append("Matching ", h("b", s.reference.split("/").pop()), " ", h("button.link", { onclick: () => { s.reference = ""; drawRef() } }, "clear")) }
  const gallery = h("div.gallery")
  const count = () => s.items.split("\n").filter(l => l.trim()).length
  const runBtn = h("button.btn.primary", { disabled: !app.state.images, onclick: generate }, "Generate")

  // Generated art is 1024 px and heavy. Game-ready copies are small WebP files in the frontend; originals stay.
  const countEl = h("span.muted", picked.size + " picked")
  const rSize = h("select", { title: "Size of each game-ready image" }, [128, 192, 256, 384, 512, 1024, 1920].map(v => h("option", { value: v, selected: v === 256 }, v + " px")))
  const outDir = () => `${app.info?.frontend || app.game + "/frontend"}/assets/${s.kind.includes("ackground") ? "backgrounds" : "symbols"}`
  const chosen = () => { const list = [...picked].filter(p => p.startsWith(dirOf() + "/")); if (!list.length) toast("Tick the images to use first."); return list }
  const kb = n => Math.round(n / 1024) + " KB"
  const readyRow = h("div.row", { style: { marginBottom: "8px" } }, countEl,
    h("button.link", { onclick: async () => { for (const im of await api.get("/image/gallery", { dir: dirOf() })) picked.add(im.path); drawGallery() } }, "all"), h("button.link", { onclick: () => { picked.clear(); drawGallery() } }, "none"), rSize,
    h("button.btn", { title: "Shrinks the picked images to this size and saves them as WebP in the frontend", onclick: async () => {
      const paths = chosen(); if (!paths.length) return
      try { const r = await api.post("/image/resize", { paths, dest: outDir(), size: Number(rSize.value), square: !s.kind.includes("ackground") && s.kind !== "Logo", format: "webp" })
        toast(`${r.length} saved to ${outDir()}: ${kb(r.reduce((a, x) => a + x.before, 0))} down to ${kb(r.reduce((a, x) => a + x.bytes, 0))}`, 7000) } catch (e) { toast(e.message, 7000) }
    } }, "Make game-ready"),
    h("button.btn", { title: "Packs the picked images into one sheet plus a JSON file with each frame's position", onclick: async () => {
      const paths = chosen(); if (!paths.length) return
      try { const r = await api.post("/image/sheet", { paths, dest: outDir(), name: "symbols", size: Math.min(512, Number(rSize.value)), format: "webp" })
        toast(`Sheet saved: ${r.path} (${r.cols}×${r.rows}, ${kb(r.bytes)}) with ${r.atlas.split("/").pop()}`, 7000) } catch (e) { toast(e.message, 7000) }
    } }, "Pack a sheet"))

  async function drawGallery(pending = []) {
    countEl.textContent = picked.size + " picked"
    const list = await api.get("/image/gallery", { dir: dirOf() })
    clear(gallery)
    for (const p of pending) gallery.append(h("div.shot" + (p.error ? ".err" : ".wait"), p.error ? h("div", h("b", p.name), h("div", p.error)) : h("div", { style: { textAlign: "center" } }, p.name, h("div.faint", p.state))))
    for (const im of list) gallery.append(h("div.shot", h("img.checker", { src: api.rawUrl(im.path) + "&v=" + Math.round(im.mtime), loading: "lazy", title: im.path }),
      h("label.row", { style: { gap: "5px", flexWrap: "nowrap", marginTop: "4px" } }, h("input", { type: "checkbox", checked: picked.has(im.path), onchange: e => { e.target.checked ? picked.add(im.path) : picked.delete(im.path); countEl.textContent = picked.size + " picked" } }), h("span.nm", { title: im.name, style: { marginTop: 0 } }, im.name)),
      h("div.row", { style: { gap: "8px" } }, h("span.faint", Math.round(im.bytes / 1024) + " KB"), h("div.grow"), h("button.link", { title: "Generate the next images to match this one", onclick: () => { s.reference = im.path; drawRef(); toast("New images will match " + im.name) } }, "Match this"))))
    if (!list.length && !pending.length) gallery.append(h("div.muted", "Nothing generated here yet."))
  }
  async function generate() {
    if (running) return
    const jobs = s.items.split("\n").map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf(":"); return i > 0 ? { name: l.slice(0, i).trim(), what: l.slice(i + 1).trim() } : { name: l.slice(0, 40), what: l } })
    if (!jobs.length) return toast("List what to generate, one per line.")
    running = true; runBtn.disabled = true
    const pending = jobs.map(j => ({ name: j.name, state: "waiting" }))
    let spent = 0, priced = true, made = 0
    // Two at a time: fast enough, and gentle on rate limits.
    let next = 0
    const worker = async () => {
      for (;;) {
        const i = next++; if (i >= jobs.length) return
        pending[i].state = "generating…"; await drawGallery(pending.filter(p => p.state || p.error))
        try {
          const prompt = [jobs[i].what, s.style && "Style: " + s.style, KINDS[s.kind].tail].filter(Boolean).join(". ")
          const r = await api.post("/image", { prompt, name: jobs[i].name, dir: dirOf(), size: s.size, transparent: s.transparent, quality: s.quality || undefined, reference: s.reference || undefined, game: app.game })
          made++; if (r.usd == null) priced = false; else spent += r.usd
          pending[i].state = ""
        } catch (e) { pending[i].state = ""; pending[i].error = e.message }
        await drawGallery(pending.filter(p => p.state || p.error))
      }
    }
    await Promise.all([worker(), worker()])
    running = false; runBtn.disabled = false
    toast(`${made} of ${jobs.length} images made` + (made ? (priced ? `, ${money(spent)}` : ", cost not priced (set image prices in Settings)") : ""), 6000)
    refreshSpend()
  }

  el.append(h("div.stack",
    h("div.card.stack", h("div.row", h("span.muted", "Make"), kindSeg),
      h("div", h("div.muted", { style: { marginBottom: "4px" } }, "Style for the whole set"), style),
      h("div", h("div.muted", { style: { marginBottom: "4px" } }, "What to generate, one per line as  file_name: description"), items),
      h("div.row", size, h("label.row", { style: { gap: "5px" } }, h("input", { type: "checkbox", checked: s.transparent, onchange: e => { s.transparent = e.target.checked } }), "Transparent background"), quality, h("span.muted", "Save to"), where),
      h("div.row", runBtn, h("span.muted", `Model ${app.state.settings.imageModel}. One request per line; nothing is overwritten.`), h("div.grow"), refNote,
        h("button.btn", { onclick: () => chat.ask(`Write the art list for ${app.game}: read the game's math and rules to learn its real symbols, then give me one line per image as "file_name: description" plus one shared style line. If I say go, generate them with generate_image into ${app.game}/art/generated (transparent for symbols).`, { kind: "code", skills: ["slot-vfx-artist"] }) }, "Ask AI to plan the art"))),
    h("h3", "Generated"), readyRow, gallery,
    h("div.card.stack", { style: { marginTop: "8px" } }, h("h3", "Have the AI watch a video"),
      h("div.muted", "A recording of this game, or a reference clip, as a file in the project folder or a web address. The AI gets frames with timestamps and any captions. Use it to learn pacing and feature flow, not to copy another game's look."),
      h("div.row", (vidSrc = h("input", { type: "text", placeholder: `${app.game}/art/reference.mp4  or  https://…`, style: { flex: 1, minWidth: "260px" } })), (vidAsk = h("input", { type: "text", placeholder: "What should it look for?", style: { flex: 1, minWidth: "220px" } })),
        h("button.btn", { onclick: () => { if (!vidSrc.value.trim()) return toast("Give a video file or address first."); chat.ask(`Watch the video ${vidSrc.value.trim()} with watch_video and tell me: ${vidAsk.value.trim() || "how the game plays: the base loop, features and how they trigger, pacing of wins, and UI layout, with timestamps"}.`, { send: true, kind: "code", label: `Watch ${vidSrc.value.trim()}` }) } }, "Watch")))))
  drawRef(); drawGallery()
}
