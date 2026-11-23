// The game look, built one layer at a time: background, board, symbols, fonts, music, win tiers, text colours, sounds.
// Shared by the Build panel, the layer preview and the server. Each layer's settings live in
// <game>/frontend/layers/layers.json; its files sit next to it in frontend/layers/<layer>/.
export const STEPS = [
  { id: "background", title: "Moving background", short: "Background",
    what: "A background that is never a still picture: drifting layers, a slow zoom, particles, light rays, or a looping video. Build it from a far layer, a middle layer and a near layer so it has depth.",
    files: ["far", "mid", "near", "video"], ai: "Wide game background, no text, no symbols, no UI, painted for a casino slot, ", aiSize: "1536x1024" },
  { id: "board", title: "Symbol board", short: "Board",
    what: "The frame the symbols sit in: how many reels and rows, the gap between cells, the cell backing and the frame art around it. The board scales with the screen and keeps its shape.",
    files: ["frame", "cell"], ai: "Ornate frame for a slot reel window, transparent centre, no text, ", aiSize: "1024x1024" },
  { id: "symbols", title: "Symbols and animations", short: "Symbols",
    what: "One picture per symbol, and how each one moves: when idle, when it lands, and when it wins. High symbols get the most motion; low symbols stay calm so wins stand out.",
    files: [], ai: "Single slot symbol, centred, transparent background, no text, ", aiSize: "1024x1024" },
  { id: "fonts", title: "Fonts", short: "Fonts",
    what: "Fonts for the title, the numbers (balance, play amount, wins) and the labels. Drop .woff2 or .ttf files: they ship inside the game, never from the web. Numbers need a font with clear digits at small sizes.",
    files: ["title", "numbers", "labels"] },
  { id: "music", title: "Music", short: "Music",
    what: "A base-game loop and a bonus loop, short and seamless. Drop .ogg, .mp3 or .m4a files, or make them in Sounds. Keep each under about 1 MB so the game stays small.",
    files: ["base", "bonus"] },
  { id: "wins", title: "Win celebrations", short: "Wins",
    what: "Big, huge, mega and max win: from how many times the play amount each one starts, its words, colours and how it animates. The amount counts up as it plays.",
    files: ["big", "huge", "mega", "max"], ai: "Celebration banner art for a slot win screen, no text, transparent background, ", aiSize: "1536x1024" },
  { id: "colors", title: "Text colours", short: "Colours",
    what: "Colours for labels, numbers, win amounts and the title, with an outline and an optional gradient. Check them on every phone size in the preview: they must stay readable on the background.",
    files: [] },
  { id: "sounds", title: "Sounds", short: "Sounds",
    what: "One short sound per moment: spin, reel stop, small win, tumble, scatter land, bonus start, big win, button click. Drop files, or make them in Sounds.",
    files: ["spin", "stop", "win", "tumble", "scatter", "bonus", "bigwin", "click"] },
]

export const MOTIONS = [
  ["drift", "Slow drift sideways"], ["zoom", "Slow zoom in and out"], ["parallax", "Layers move with the pointer or phone tilt"],
  ["sway", "Gentle sway"], ["still", "No movement (this layer only)"],
]
export const PARTICLES = [["none", "No particles"], ["sparkles", "Sparkles"], ["embers", "Rising embers"], ["bubbles", "Bubbles"], ["snow", "Falling snow"], ["petals", "Falling petals"], ["stars", "Twinkling stars"], ["rays", "Turning light rays"]]
export const SYMBOL_ANIMS = {
  idle: [["none", "Still"], ["bob", "Bob up and down"], ["breathe", "Breathe"], ["shine", "Shine across"], ["sway", "Sway"]],
  land: [["none", "None"], ["bounce", "Bounce"], ["drop", "Drop in"], ["squash", "Squash"], ["flash", "Flash"]],
  win: [["pulse", "Pulse"], ["glow", "Glow"], ["shake", "Shake"], ["spin", "Spin"], ["burst", "Burst and fade (tumble)"]],
}
export const WIN_ANIMS = [["rise", "Rise and settle"], ["slam", "Slam in"], ["zoom", "Zoom out from the centre"], ["coins", "Coin shower"], ["shake", "Screen shake"]]

export function defaults() {
  return {
    version: 1,
    done: {},
    background: { color: "#0d0b1a", motion: { far: "drift", mid: "parallax", near: "sway" }, speed: 1, particles: "sparkles", particleColor: "#ffe9a8", density: 40, files: {} },
    board: { reels: 6, rows: 5, gap: 6, radius: 10, cellColor: "rgba(255,255,255,0.06)", frameInset: 6, maxWidth: 92, files: {} },
    symbols: { list: [
      { id: "H1", name: "High 1", tier: "high" }, { id: "H2", name: "High 2", tier: "high" }, { id: "H3", name: "High 3", tier: "high" }, { id: "H4", name: "High 4", tier: "high" },
      { id: "L1", name: "Low 1", tier: "low" }, { id: "L2", name: "Low 2", tier: "low" }, { id: "L3", name: "Low 3", tier: "low" }, { id: "L4", name: "Low 4", tier: "low" }, { id: "L5", name: "Low 5", tier: "low" },
      { id: "W", name: "Wild", tier: "special" }, { id: "S", name: "Scatter", tier: "special" },
    ], anims: { high: { idle: "breathe", land: "bounce", win: "glow" }, low: { idle: "none", land: "drop", win: "pulse" }, special: { idle: "shine", land: "squash", win: "spin" } }, files: {} },
    fonts: { files: {}, fallback: "system-ui, sans-serif", numberWeight: 800 },
    music: { volume: 0.5, files: {} },
    wins: { tiers: [
      { id: "big", label: "BIG WIN", from: 15, color: "#ffd24a", anim: "rise", seconds: 3 },
      { id: "huge", label: "HUGE WIN", from: 30, color: "#ff8a3d", anim: "slam", seconds: 4 },
      { id: "mega", label: "MEGA WIN", from: 50, color: "#ff4fa3", anim: "zoom", seconds: 5 },
      { id: "max", label: "MAX WIN", from: 0, color: "#7cf3ff", anim: "coins", seconds: 6, isMax: true },
    ], files: {} },
    colors: { label: "#c9c3e6", number: "#ffffff", win: "#ffd24a", title: "#ffe9a8", outline: "#1a0f2e", outlineWidth: 2, gradient: true, gradientTo: "#ff9a3d" },
    sounds: { volume: 0.8, files: {} },
  }
}
// Old or partial manifests get every field they lack.
export function complete(m) {
  const d = defaults(), out = { ...d, ...(m || {}) }
  for (const k of Object.keys(d)) if (d[k] && typeof d[k] === "object" && !Array.isArray(d[k])) out[k] = { ...d[k], ...((m || {})[k] || {}), files: { ...(d[k].files || {}), ...(((m || {})[k] || {}).files || {}) } }
  if (!out.done || typeof out.done !== "object") out.done = {}
  return out
}
