// Headless game driver for the running audit. Started as:  electron . --audit-run <job.json>
// The job lists visits (a URL at a window size) and what to do in each: wait, click, press Space, take a screenshot,
// read the page. It writes what it saw (action times, console errors, outside requests, page probes) to result.json.
const { app, BrowserWindow, session } = require("electron")
const fs = require("node:fs")
const path = require("node:path")

const jobFile = process.argv[process.argv.indexOf("--audit-run") + 1]
const job = JSON.parse(fs.readFileSync(jobFile, "utf8"))
const sleep = ms => new Promise(r => setTimeout(r, ms))
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/

async function visit(v, i) {
  const out = { name: v.name, actions: [], console: [], outside: [], probes: {}, shots: {}, loadError: null }
  const ses = session.fromPartition("audit-" + i + "-" + Date.now())
  ses.webRequest.onBeforeRequest((d, cb) => {
    try {
      const u = new URL(d.url)
      if (/^https?:$/.test(u.protocol) && !LOCAL.test(u.hostname) && !(v.allowHosts || []).includes(u.hostname)) out.outside.push({ url: d.url.slice(0, 200), type: d.resourceType })
    } catch {}
    cb({})
  })
  const win = new BrowserWindow({
    show: false, useContentSize: true, width: v.width, height: v.height, paintWhenInitiallyHidden: true,
    webPreferences: { session: ses, backgroundThrottling: false, contextIsolation: true, sandbox: true, autoplayPolicy: "no-user-gesture-required" },
  })
  win.webContents.setAudioMuted(true)
  win.webContents.on("console-message", (e, level, message, line, source) => {
    const lvl = typeof level === "number" ? level : ({ warning: 2, error: 3 }[e?.level] ?? 0)
    const msg = typeof message === "string" ? message : e?.message
    if (lvl >= 3 && out.console.length < 30) out.console.push(String(msg).slice(0, 300))
  })
  if (v.mobile) {
    win.webContents.setUserAgent(v.ios ? "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
      : "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36")
    // A real phone: touch, the phone's pixel density and mobile viewport rules, not just a narrow desktop window.
    try {
      // Commands sent before the first page has loaded wait forever, so start from a blank page.
      await win.loadURL("about:blank")
      win.webContents.debugger.attach("1.3")
      await win.webContents.debugger.sendCommand("Emulation.setDeviceMetricsOverride", { width: v.width, height: v.height, deviceScaleFactor: v.dpr || 3, mobile: true })
      await win.webContents.debugger.sendCommand("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 })
    } catch (e) { out.emulation = String(e.message || e) }
  }
  try { await win.loadURL(v.url) } catch (e) { out.loadError = String(e.message || e) }
  const cx = Math.round(v.width / 2), cy = Math.round(v.height / 2)
  for (const a of v.actions) {
    const rec = { type: a.type, name: a.name, t: Date.now() }
    out.actions.push(rec)
    try {
      if (a.type === "wait") await sleep(a.ms)
      else if (a.type === "click") {
        const x = a.x != null ? Math.round(a.x * v.width) : cx, y = a.y != null ? Math.round(a.y * v.height) : cy
        // A phone gets a finger tap (touch events, then the click the browser makes from it); mouse events are
        // ignored while touch is emulated.
        if (v.mobile && win.webContents.debugger.isAttached()) {
          const dbg = win.webContents.debugger
          await dbg.sendCommand("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] })
          await dbg.sendCommand("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] })
          rec.done = Date.now(); continue
        }
        win.webContents.sendInputEvent({ type: "mouseMove", x, y })
        win.webContents.sendInputEvent({ type: "mouseDown", x, y, button: "left", clickCount: 1 })
        win.webContents.sendInputEvent({ type: "mouseUp", x, y, button: "left", clickCount: 1 })
      } else if (a.type === "space") {
        win.webContents.sendInputEvent({ type: "keyDown", keyCode: "Space" })
        win.webContents.sendInputEvent({ type: "char", keyCode: " " })
        win.webContents.sendInputEvent({ type: "keyUp", keyCode: "Space" })
      } else if (a.type === "shot") {
        const img = await win.webContents.capturePage()
        const file = path.join(job.out, a.name + ".png")
        fs.writeFileSync(file, img.toPNG()); out.shots[a.name] = file
      } else if (a.type === "probe") {
        out.probes[a.name] = await win.webContents.executeJavaScript(`(() => { const d = document.documentElement, b = document.body; return {
          innerW: innerWidth, innerH: innerHeight, scrollW: Math.max(d.scrollWidth, b ? b.scrollWidth : 0), scrollH: Math.max(d.scrollHeight, b ? b.scrollHeight : 0),
          text: (b ? b.innerText : "").slice(0, 6000), title: document.title, canvases: document.querySelectorAll("canvas").length } })()`, true)
      } else if (a.type === "layout") {
        out.probes[a.name] = await win.webContents.executeJavaScript(`(${layoutProbe})()`, true)
      }
    } catch (e) { rec.error = String(e.message || e) }
    rec.done = Date.now()
  }
  win.destroy()
  return out
}

// Runs inside the game page. Finds what a player on this screen size would see as broken: controls or text past the
// edge of the window, text cut short by its box (numbers especially), controls on top of each other, text too small to
// read, tap targets too small for a finger, and a canvas stretched out of its own shape. Text inside a scrolling panel
// (the rules) is skipped, since it can be scrolled to.
function layoutProbe() {
  const W = innerWidth, H = innerHeight, mobile = matchMedia("(pointer: coarse)").matches
  const issues = []
  const vis = el => { const s = getComputedStyle(el); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false; const r = el.getBoundingClientRect(); return r.width > 1 && r.height > 1 }
  const shown = el => { for (let p = el; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false } return true }
  const inScroller = el => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if (/(auto|scroll)/.test(s.overflowY + s.overflowX) && (p.scrollHeight > p.clientHeight + 1 || p.scrollWidth > p.clientWidth + 1)) return true } return false }
  const label = el => (el.getAttribute("aria-label") || el.innerText || el.value || el.title || el.id || el.className || el.tagName).toString().replace(/\s+/g, " ").trim().slice(0, 40)
  const outside = r => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1
  const controls = [...document.querySelectorAll("button, [role=button], input, select, a[href]")].filter(el => vis(el) && shown(el))
  for (const el of controls) {
    const r = el.getBoundingClientRect()
    if (outside(r) && !inScroller(el)) issues.push({ kind: "cut", what: "control", label: label(el), box: [r.left, r.top, r.width, r.height].map(Math.round) })
    if (mobile && (r.width < 24 || r.height < 24)) issues.push({ kind: "tap", what: "control", label: label(el), box: [r.left, r.top, r.width, r.height].map(Math.round) })
  }
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = controls[i], b = controls[j]
    if (a.contains(b) || b.contains(a)) continue
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect()
    const ix = Math.max(0, Math.min(p.right, q.right) - Math.max(p.left, q.left)), iy = Math.max(0, Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top))
    if (ix * iy > 0.3 * Math.min(p.width * p.height, q.width * q.height)) issues.push({ kind: "overlap", what: "controls", label: label(a) + " / " + label(b) })
  }
  const texts = [...document.querySelectorAll("body *")].filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && vis(el) && shown(el)).slice(0, 2000)
  for (const el of texts) {
    if (inScroller(el)) continue
    const r = el.getBoundingClientRect(), s = getComputedStyle(el), t = el.innerText.replace(/\s+/g, " ").trim()
    if (!t) continue
    const num = /\d/.test(t)
    if (outside(r)) issues.push({ kind: "cut", what: num ? "number" : "text", label: t.slice(0, 40) })
    else if ((/(hidden|clip)/.test(s.overflowX + s.overflow) || s.textOverflow === "ellipsis") && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) issues.push({ kind: "clipped", what: num ? "number" : "text", label: t.slice(0, 40) })
    if (parseFloat(s.fontSize) < 9) issues.push({ kind: "tiny", what: num ? "number" : "text", label: t.slice(0, 40), size: parseFloat(s.fontSize) })
  }
  const canvases = [...document.querySelectorAll("canvas")].filter(vis).map(c => {
    const r = c.getBoundingClientRect(), css = r.width / r.height, buf = c.width / c.height
    const stretched = c.width > 0 && c.height > 0 && Math.abs(css / buf - 1) > 0.03
    if (stretched) issues.push({ kind: "stretched", what: "canvas", label: `${Math.round(r.width)}x${Math.round(r.height)} shown, ${c.width}x${c.height} drawn` })
    if (outside(r) && r.width * r.height > W * H * 0.2) issues.push({ kind: "cut", what: "canvas", label: `${Math.round(r.width)}x${Math.round(r.height)} at ${Math.round(r.left)},${Math.round(r.top)}` })
    return { w: Math.round(r.width), h: Math.round(r.height), cover: Math.round(r.width * r.height / (W * H) * 100) }
  })
  const d = document.documentElement
  return { W, H, mobile, scroll: d.scrollWidth > W + 1 || d.scrollHeight > H + 1, controls: [...new Set(controls.map(label))].slice(0, 40), canvases, issues: issues.slice(0, 60) }
}

// Each visit closes its window; the driver must keep going until every visit is done.
app.on("window-all-closed", () => {})
app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  const visits = []
  for (let i = 0; i < job.visits.length; i++) {
    visits.push(await visit(job.visits[i], i))
    fs.writeFileSync(path.join(job.out, "result.json"), JSON.stringify({ done: i + 1, of: job.visits.length, visits }))
    console.log(`AUDIT_VISIT ${i + 1}/${job.visits.length} ${job.visits[i].name}`)
  }
  app.exit(0)
}).catch(e => { console.error(e); app.exit(1) })
