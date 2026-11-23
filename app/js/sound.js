// Sounds: a synth that makes game effects and music loops from scratch (no samples, nothing to license),
// rendered on this PC and saved into the game's frontend as .ogg or .wav.
import * as api from "./api.js"
import { h, clear, toast } from "./ui.js"
import { app, refreshGame } from "./main.js"
import * as chat from "./chat.js"

const SR = 44100
// One effect = two oscillators + FM + noise through a filter, an envelope, a pitch sweep, optional note run, echo and drive.
const DEF = { wave: "sine", wave2: "off", detune: 7, mix2: 0.4, f0: 440, f1: 440, dur: 0.4, attack: 0.005, decay: 0.12, sustain: 0.4, release: 0.15,
  fmRatio: 2, fmDepth: 0, noise: 0, filter: "lowpass", cut0: 8000, cut1: 8000, q: 1, vibRate: 0, vibDepth: 0, notes: "", noteLen: 0.08, echo: 0, echoTime: 0.18, drive: 0, volume: 0.8 }
const PRESETS = {
  "Button click": { wave: "square", f0: 900, f1: 500, dur: 0.05, attack: 0.001, decay: 0.03, sustain: 0, release: 0.02, cut0: 4000, cut1: 1500, volume: 0.5 },
  "Spin start": { wave: "sawtooth", f0: 180, f1: 620, dur: 0.35, attack: 0.01, decay: 0.2, sustain: 0.3, release: 0.12, noise: 0.25, cut0: 600, cut1: 5000, q: 3 },
  "Reel stop": { wave: "triangle", f0: 160, f1: 70, dur: 0.14, attack: 0.001, decay: 0.09, sustain: 0, release: 0.05, noise: 0.5, cut0: 1800, cut1: 300 },
  "Tumble pop": { wave: "sine", f0: 300, f1: 900, dur: 0.11, attack: 0.002, decay: 0.07, sustain: 0, release: 0.04, fmDepth: 120, fmRatio: 1.5 },
  "Coin": { wave: "square", wave2: "sine", mix2: 0.6, f0: 988, f1: 988, notes: "0,5", noteLen: 0.07, dur: 0.4, attack: 0.001, decay: 0.25, sustain: 0.1, release: 0.2, cut0: 7000, cut1: 5000, echo: 0.15 },
  "Small win": { wave: "triangle", wave2: "sine", f0: 523, f1: 523, notes: "0,4,7,12", noteLen: 0.09, dur: 0.55, attack: 0.003, decay: 0.2, sustain: 0.3, release: 0.25, echo: 0.2 },
  "Big win fanfare": { wave: "sawtooth", wave2: "square", detune: 12, mix2: 0.5, f0: 392, f1: 392, notes: "0,0,4,7,12,7,12,16", noteLen: 0.13, dur: 1.5, attack: 0.005, decay: 0.3, sustain: 0.6, release: 0.5, cut0: 2500, cut1: 6500, q: 2, echo: 0.3, echoTime: 0.26, drive: 0.2 },
  "Bonus trigger": { wave: "sawtooth", wave2: "sawtooth", detune: 18, f0: 220, f1: 880, dur: 1.1, attack: 0.02, decay: 0.4, sustain: 0.7, release: 0.4, fmDepth: 60, fmRatio: 0.5, cut0: 500, cut1: 9000, q: 5, vibRate: 9, vibDepth: 12, echo: 0.35, echoTime: 0.2 },
  "Scatter land": { wave: "sine", wave2: "triangle", f0: 660, f1: 1320, dur: 0.45, attack: 0.002, decay: 0.3, sustain: 0.1, release: 0.3, fmDepth: 400, fmRatio: 3.5, echo: 0.3 },
  "Count-up tick": { wave: "square", f0: 1400, f1: 1400, dur: 0.035, attack: 0.001, decay: 0.02, sustain: 0, release: 0.01, cut0: 5000, cut1: 5000, volume: 0.4 },
  "Whoosh": { wave: "sine", f0: 200, f1: 200, dur: 0.6, attack: 0.25, decay: 0.2, sustain: 0.2, release: 0.2, noise: 1, filter: "bandpass", cut0: 300, cut1: 6000, q: 2.5, volume: 0.7 },
  "Lose thud": { wave: "sine", f0: 140, f1: 45, dur: 0.3, attack: 0.002, decay: 0.2, sustain: 0, release: 0.1, noise: 0.15, cut0: 900, cut1: 200, drive: 0.3 },
  "Multiplier rise": { wave: "sawtooth", f0: 300, f1: 1500, dur: 0.5, attack: 0.01, decay: 0.3, sustain: 0.5, release: 0.15, cut0: 1200, cut1: 8000, q: 4, vibRate: 14, vibDepth: 20 },
  "Error": { wave: "square", f0: 160, f1: 140, notes: "0,-2", noteLen: 0.12, dur: 0.3, attack: 0.002, decay: 0.1, sustain: 0.5, release: 0.08, cut0: 1500, cut1: 1500, volume: 0.5 },
}
const KNOBS = [
  ["Tone", [["wave", "Wave", ["sine", "triangle", "square", "sawtooth"]], ["wave2", "Second wave", ["off", "sine", "triangle", "square", "sawtooth"]], ["mix2", "Second level", 0, 1, 0.01], ["detune", "Detune (cents)", 0, 50, 1],
    ["fmDepth", "FM amount", 0, 1200, 1], ["fmRatio", "FM ratio", 0.25, 8, 0.25], ["noise", "Noise", 0, 1, 0.01], ["drive", "Drive", 0, 1, 0.01]]],
  ["Pitch", [["f0", "Start (Hz)", 30, 4000, 1], ["f1", "End (Hz)", 30, 4000, 1], ["vibRate", "Vibrato rate", 0, 20, 0.5], ["vibDepth", "Vibrato depth", 0, 60, 1], ["notes", "Note run", "text"], ["noteLen", "Note length (s)", 0.03, 0.4, 0.01]]],
  ["Shape", [["dur", "Length (s)", 0.02, 4, 0.01], ["attack", "Attack", 0.001, 1, 0.001], ["decay", "Decay", 0.005, 1.5, 0.005], ["sustain", "Sustain", 0, 1, 0.01], ["release", "Release", 0.005, 2, 0.005], ["volume", "Volume", 0.05, 1, 0.01]]],
  ["Filter and echo", [["filter", "Filter", ["lowpass", "highpass", "bandpass"]], ["cut0", "Cutoff start", 60, 12000, 10], ["cut1", "Cutoff end", 60, 12000, 10], ["q", "Resonance", 0.3, 15, 0.1], ["echo", "Echo", 0, 0.7, 0.01], ["echoTime", "Echo time (s)", 0.03, 0.6, 0.01]]],
]
let p = { ...DEF, ...PRESETS["Small win"] }, name = "small_win", buffer = null, actx = null, playing = null, tab = "fx"

function noiseBuffer(ctx, seconds) {
  const b = ctx.createBuffer(1, Math.ceil(seconds * SR), SR), d = b.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  return b
}
function driveCurve(amount) {
  const n = 512, c = new Float32Array(n), k = amount * 40
  for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)) }
  return c
}
// One voice into `out`, starting at t0 with base frequencies fa -> fb.
function voice(ctx, out, q, t0, fa, fb, dur) {
  const env = ctx.createGain(), end = t0 + dur
  const hold = Math.max(t0 + q.attack + q.decay, end - q.release)
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(1, t0 + q.attack)
  env.gain.linearRampToValueAtTime(Math.max(q.sustain, 0.0001), Math.min(t0 + q.attack + q.decay, end))
  env.gain.setValueAtTime(Math.max(q.sustain, 0.0001), Math.min(hold, end))
  env.gain.linearRampToValueAtTime(0, end)
  env.connect(out)
  const sweep = osc => { osc.frequency.setValueAtTime(fa, t0); osc.frequency.exponentialRampToValueAtTime(Math.max(fb, 1), end) }
  const oscs = []
  const add = (type, level, cents) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; sweep(o); o.detune.value = cents; g.gain.value = level; o.connect(g).connect(env); oscs.push(o) }
  if (q.noise < 1) add(q.wave, (1 - q.noise) * (q.wave2 === "off" ? 1 : 1 - q.mix2 / 2), 0)
  if (q.wave2 !== "off" && q.noise < 1) add(q.wave2, (1 - q.noise) * q.mix2, q.detune)
  if (q.fmDepth > 0) { const m = ctx.createOscillator(), g = ctx.createGain(); m.frequency.setValueAtTime(fa * q.fmRatio, t0); g.gain.value = q.fmDepth; m.connect(g); oscs.slice().forEach(o => g.connect(o.frequency)); oscs.push(m) }
  if (q.vibDepth > 0 && q.vibRate > 0) { const l = ctx.createOscillator(), g = ctx.createGain(); l.frequency.value = q.vibRate; g.gain.value = q.vibDepth; l.connect(g); oscs.forEach(o => o.detune && g.connect(o.detune)); oscs.push(l) }
  if (q.noise > 0) { const n = ctx.createBufferSource(), g = ctx.createGain(); n.buffer = noiseBuffer(ctx, dur + 0.05); g.gain.value = q.noise; n.connect(g).connect(env); n.start(t0); n.stop(end + 0.02) }
  for (const o of oscs) { o.start(t0); o.stop(end + 0.02) }
}
export async function renderEffect(q) {
  const tail = q.echo > 0 ? q.echoTime * 6 : 0.05
  const ctx = new OfflineAudioContext(1, Math.ceil((q.dur + tail) * SR), SR)
  const filter = ctx.createBiquadFilter(); filter.type = q.filter; filter.Q.value = q.q
  filter.frequency.setValueAtTime(q.cut0, 0); filter.frequency.exponentialRampToValueAtTime(Math.max(q.cut1, 20), q.dur)
  const master = ctx.createGain(); master.gain.value = q.volume
  let node = filter
  if (q.drive > 0) { const ws = ctx.createWaveShaper(); ws.curve = driveCurve(q.drive); filter.connect(ws); node = ws }
  node.connect(master)
  if (q.echo > 0) { const d = ctx.createDelay(1), fb = ctx.createGain(); d.delayTime.value = q.echoTime; fb.gain.value = q.echo; node.connect(d); d.connect(fb).connect(d); d.connect(master) }
  master.connect(ctx.destination)
  const steps = String(q.notes || "").split(",").map(s => s.trim()).filter(s => s !== "" && !isNaN(s)).map(Number)
  if (steps.length) {
    steps.forEach((semi, i) => {
      const r = Math.pow(2, semi / 12), t0 = i * q.noteLen
      const len = i === steps.length - 1 ? Math.max(q.dur - t0, q.noteLen) : q.noteLen * 1.6
      if (t0 < q.dur) voice(ctx, filter, { ...q, release: Math.min(q.release, len * 0.6) }, t0, q.f0 * r, q.f1 * r, Math.min(len, q.dur - t0))
    })
  } else voice(ctx, filter, q, 0, q.f0, q.f1, q.dur)
  const out = await ctx.startRendering()
  // Overlapping notes and echo can add up past full scale: bring the peak back under it so nothing clips.
  const d = out.getChannelData(0)
  let peak = 0; for (let i = 0; i < d.length; i++) { const a = Math.abs(d[i]); if (a > peak) peak = a }
  if (peak > 0.95) { const k = 0.95 / peak; for (let i = 0; i < d.length; i++) d[i] *= k }
  return out
}

// ---------- music loop ----------
const SCALES = { "Minor pentatonic": [0, 3, 5, 7, 10], Major: [0, 2, 4, 5, 7, 9, 11], Minor: [0, 2, 3, 5, 7, 8, 10], Dorian: [0, 2, 3, 5, 7, 9, 10], "Major pentatonic": [0, 2, 4, 7, 9] }
const ROOTS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
const loop = { bpm: 110, root: 9, scale: "Minor pentatonic", bars: 2, lead: "square", bass: "sawtooth", swing: 0,
  kick: Array(16).fill(0), snare: Array(16).fill(0), hat: Array(16).fill(0), bassN: Array(16).fill(0), leadN: Array(16).fill(0) }
function rollLoop() {
  const r = Math.random
  for (let i = 0; i < 16; i++) {
    loop.kick[i] = i % 4 === 0 || (i % 8 === 6 && r() < 0.5) ? 1 : 0
    loop.snare[i] = i % 8 === 4 ? 1 : (i === 15 && r() < 0.4 ? 1 : 0)
    loop.hat[i] = i % 2 === 0 || r() < 0.35 ? 1 : 0
    loop.bassN[i] = i % 4 === 0 ? 1 : (r() < 0.3 ? 1 + Math.floor(r() * 3) : 0)
    loop.leadN[i] = r() < 0.45 ? 1 + Math.floor(r() * 7) : 0
  }
}
rollLoop()
const degFreq = (deg, octave) => {
  const sc = SCALES[loop.scale], i = deg - 1
  const semi = sc[i % sc.length] + 12 * Math.floor(i / sc.length)
  return 440 * Math.pow(2, (loop.root - 9 + semi) / 12 + (octave - 4))
}
async function renderLoop() {
  const step = 60 / loop.bpm / 4, total = step * 16 * loop.bars
  const ctx = new OfflineAudioContext(1, Math.ceil(total * SR), SR)
  const master = ctx.createGain(); master.gain.value = 0.7
  const comp = ctx.createDynamicsCompressor(); master.connect(comp).connect(ctx.destination)
  const nb = noiseBuffer(ctx, 0.4)
  const hit = (t, type) => {
    if (type === "kick") { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12); g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.22); o.connect(g).connect(master); o.start(t); o.stop(t + 0.25) }
    else { const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = nb; f.type = type === "hat" ? "highpass" : "bandpass"; f.frequency.value = type === "hat" ? 7500 : 1900
      const len = type === "hat" ? 0.04 : 0.16; g.gain.setValueAtTime(type === "hat" ? 0.25 : 0.6, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); n.connect(f).connect(g).connect(master); n.start(t); n.stop(t + len + 0.02) }
  }
  const note = (t, freq, type, len, level, cutoff) => {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    o.type = type; o.frequency.value = freq; f.type = "lowpass"; f.frequency.setValueAtTime(cutoff, t); f.frequency.exponentialRampToValueAtTime(cutoff / 3, t + len)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.008); g.gain.linearRampToValueAtTime(0, t + len)
    o.connect(f).connect(g).connect(master); o.start(t); o.stop(t + len + 0.02)
  }
  for (let bar = 0; bar < loop.bars; bar++) for (let i = 0; i < 16; i++) {
    const t = (bar * 16 + i) * step + (i % 2 ? loop.swing * step * 0.5 : 0)
    if (loop.kick[i]) hit(t, "kick"); if (loop.snare[i]) hit(t, "snare"); if (loop.hat[i]) hit(t, "hat")
    if (loop.bassN[i]) note(t, degFreq(loop.bassN[i], 2), loop.bass, step * 1.8, 0.45, 900)
    if (loop.leadN[i]) note(t, degFreq(loop.leadN[i], 4), loop.lead, step * 1.5, 0.22, 3200)
  }
  return ctx.startRendering()
}

// ---------- shared: play, draw, save ----------
function wavBase64(buf) {
  const d = buf.getChannelData(0), out = new DataView(new ArrayBuffer(44 + d.length * 2))
  const str = (o, s) => { for (let i = 0; i < s.length; i++) out.setUint8(o + i, s.charCodeAt(i)) }
  str(0, "RIFF"); out.setUint32(4, 36 + d.length * 2, true); str(8, "WAVEfmt "); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true)
  out.setUint32(24, SR, true); out.setUint32(28, SR * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); str(36, "data"); out.setUint32(40, d.length * 2, true)
  let peak = 0; for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]))
  const norm = peak > 0.98 ? 0.98 / peak : 1
  for (let i = 0; i < d.length; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i] * norm)) * 32767, true)
  const bytes = new Uint8Array(out.buffer); let bin = ""
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
function drawWave(canvas, buf) {
  const w = canvas.width = canvas.clientWidth * devicePixelRatio, ht = canvas.height = canvas.clientHeight * devicePixelRatio
  const g = canvas.getContext("2d"), d = buf.getChannelData(0), per = Math.max(1, Math.floor(d.length / w))
  g.clearRect(0, 0, w, ht); g.fillStyle = "#5b9df5"
  for (let x = 0; x < w; x++) { let lo = 1, hi = -1; for (let i = x * per; i < (x + 1) * per && i < d.length; i++) { if (d[i] < lo) lo = d[i]; if (d[i] > hi) hi = d[i] } g.fillRect(x, (1 - hi) * ht / 2, 1, Math.max(1, (hi - lo) * ht / 2)) }
}
function playBuffer(buf, looped) {
  actx ||= new AudioContext()
  try { playing?.stop() } catch {}
  const s = actx.createBufferSource(); s.buffer = buf; s.loop = !!looped; s.connect(actx.destination); s.start(); playing = s
}
const stop = () => { try { playing?.stop() } catch {} playing = null }

let root
export function render(el) {
  root = el
  el.append(h("h2", "Sounds"), h("div.sub", "Synth-made effects and music loops: built from oscillators and noise on this PC, so there is nothing to license. Saved straight into the game."))
  const seg = h("div.seg", h("button" + (tab === "fx" ? ".on" : ""), { onclick: () => { tab = "fx"; stop(); clear(el); render(el) } }, "Effects"), h("button" + (tab === "loop" ? ".on" : ""), { onclick: () => { tab = "loop"; stop(); clear(el); render(el) } }, "Music loop"), h("button" + (tab === "lib" ? ".on" : ""), { onclick: () => { tab = "lib"; stop(); clear(el); render(el) } }, "In this game"))
  el.append(seg)
  const body = h("div.stack", { style: { marginTop: "14px" } }); el.append(body)
  ;({ fx, loop: loopView, lib })[tab](body)
}
function saveRow(getBuffer, getName) {
  const fmt = h("select", h("option", { value: "ogg" }, ".ogg (small, for the game)"), h("option", { value: "wav" }, ".wav (full quality)"))
  const dir = app.info?.sfxDir || (app.info?.frontend ? app.info.frontend + "/assets/sfx" : "")
  return h("div.row", h("button.btn.primary", { disabled: !dir, onclick: async () => {
    try {
      const buf = await getBuffer()
      const r = await api.post("/sound/save", { dir, name: getName(), wavBase64: wavBase64(buf), format: fmt.value, quality: 3 })
      toast(`Saved ${r.path} (${(r.bytes / 1024).toFixed(1)} KB)` + (r.note ? ". " + r.note : "")); refreshGame()
    } catch (e) { toast(e.message) }
  } }, "Save to game"), fmt, h("span.muted", dir ? "into " + dir : "Open a project that has a frontend to save."))
}
function fx(body) {
  const canvas = h("canvas.wave")
  const nameIn = h("input", { type: "text", value: name, style: { width: "170px" }, oninput: e => { name = e.target.value } })
  let timer
  const update = async (play = true) => { buffer = await renderEffect(p); drawWave(canvas, buffer); if (play) playBuffer(buffer) }
  const queue = () => { clearTimeout(timer); timer = setTimeout(() => update(), 140) }
  const presets = h("div.presets")
  for (const k of Object.keys(PRESETS)) presets.append(h("button.btn.small", { onclick: () => { p = { ...DEF, ...PRESETS[k] }; name = k.toLowerCase().replace(/[^a-z0-9]+/g, "_"); clear(root); render(root) } }, k))
  const groups = h("div.stack")
  for (const [title, list] of KNOBS) {
    const grid = h("div.knobs")
    for (const [key, label, a, b, step] of list) {
      if (Array.isArray(a)) grid.append(h("div.knob", h("label", label), h("select", { onchange: e => { p[key] = e.target.value; queue() } }, a.map(o => h("option", { value: o, selected: p[key] === o }, o)))))
      else if (a === "text") grid.append(h("div.knob", h("label", { title: "Semitone steps played one after another, for example 0,4,7,12" }, label), h("input", { type: "text", value: p[key], placeholder: "0,4,7,12", style: { gridColumn: "2 / 4" }, onchange: e => { p[key] = e.target.value; queue() } })))
      else { const out = h("output", String(p[key])); grid.append(h("div.knob", h("label", label), h("input", { type: "range", min: a, max: b, step, value: p[key], oninput: e => { p[key] = Number(e.target.value); out.textContent = e.target.value; queue() } }), out)) }
    }
    groups.append(h("div.card", h("h3", { style: { marginBottom: "8px" } }, title), grid))
  }
  const mutate = () => {
    for (const [, list] of KNOBS) for (const [key, , a, b] of list) if (typeof a === "number" && key !== "volume") p[key] = Math.min(b, Math.max(a, p[key] * (1 + (Math.random() - 0.5) * 0.3)))
    clear(root); render(root)
  }
  body.append(h("div.card.stack", h("div.muted", "Start from a preset, then shape it."), presets), canvas,
    h("div.row", h("button.btn", { onclick: () => update() }, "▶ Play"), h("button.btn", { onclick: mutate, title: "Nudge every dial a little for a variation" }, "Vary it"), h("span.muted", "Name"), nameIn),
    saveRow(async () => buffer || renderEffect(p), () => name || "sound"), groups,
    h("div.row", h("button.btn", { onclick: () => chat.ask(`List the sound effects ${app.game || "this game"} needs (every event the frontend plays a sound for), and for each give synth settings I can dial in: wave, start and end pitch, length, envelope, filter, note run.`, { kind: "code", skills: ["slot-audio-engineer"] }) }, "Ask AI which sounds this game needs")))
  update(false)
}
function loopView(body) {
  const canvas = h("canvas.wave"); let buf = null
  const again = async play => { buf = await renderLoop(); drawWave(canvas, buf); if (play) playBuffer(buf, true) }
  const grid = h("div.grid16")
  const rows = [["Kick", "kick", 1], ["Snare", "snare", 1], ["Hat", "hat", 1], ["Bass", "bassN", 5], ["Lead", "leadN", 8]]
  const drawGrid = () => {
    clear(grid)
    for (const [label, key, max] of rows) {
      grid.append(h("div.lab", label))
      for (let i = 0; i < 16; i++) grid.append(h("button.cell" + (loop[key][i] ? ".on" : "") + (i % 4 === 0 ? ".beat" : ""), { title: max > 1 ? "Click to step through the scale notes" : "", onclick: () => { loop[key][i] = (loop[key][i] + 1) % (max + 1); drawGrid(); again(false) } }, max > 1 && loop[key][i] ? loop[key][i] : ""))
    }
  }
  const sel = (key, options, cast = String) => h("select", { onchange: e => { loop[key] = cast(e.target.value); again(false) } }, options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return h("option", { value: v, selected: String(loop[key]) === String(v) }, l) }))
  const nameIn = h("input", { type: "text", value: "music_loop", style: { width: "170px" } })
  body.append(h("div.card.row",
    h("span.muted", "Tempo"), h("input", { type: "number", value: loop.bpm, min: 60, max: 180, style: { width: "70px" }, onchange: e => { loop.bpm = Number(e.target.value) || 110; again(false) } }),
    h("span.muted", "Key"), sel("root", ROOTS.map((r, i) => [i, r]), Number), sel("scale", Object.keys(SCALES)),
    h("span.muted", "Bars"), sel("bars", [1, 2, 4], Number), h("span.muted", "Bass"), sel("bass", ["sawtooth", "square", "triangle", "sine"]), h("span.muted", "Lead"), sel("lead", ["square", "sawtooth", "triangle", "sine"]),
    h("span.muted", "Swing"), h("input", { type: "range", min: 0, max: 0.6, step: 0.05, value: loop.swing, oninput: e => { loop.swing = Number(e.target.value); again(false) } })),
    h("div.card", grid), canvas,
    h("div.row", h("button.btn", { onclick: () => again(true) }, "▶ Play loop"), h("button.btn", { onclick: stop }, "Stop"), h("button.btn", { onclick: () => { rollLoop(); drawGrid(); again(true) } }, "Roll a new loop"), h("span.muted", "Name"), nameIn),
    saveRow(async () => buf || renderLoop(), () => nameIn.value || "music_loop"),
    h("div.muted", "The loop is cut exactly on the bar, so it repeats without a gap. Numbers on Bass and Lead are steps of the scale."))
  drawGrid(); again(false)
}
async function lib(body) {
  const dir = app.info?.sfxDir
  if (!dir) return body.append(h("div.muted", app.game ? "This game has no sound folder yet. Save a sound and one is made." : "Open a project in the sidebar first."))
  const items = (await api.get("/fs/list", { path: dir })).filter(i => /\.(ogg|wav|mp3)$/i.test(i.name))
  const t = h("table", h("tr", h("th", "File"), h("th", "")))
  for (const it of items) t.append(h("tr", h("td", it.name), h("td", h("audio", { controls: true, preload: "none", src: api.rawUrl(it.path), style: { height: "28px" } }))))
  body.append(h("div.muted", `${items.length} sound files in ${dir}`), t)
}
