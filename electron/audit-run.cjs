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
  if (v.mobile) win.webContents.setUserAgent("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36")
  try { await win.loadURL(v.url) } catch (e) { out.loadError = String(e.message || e) }
  const cx = Math.round(v.width / 2), cy = Math.round(v.height / 2)
  for (const a of v.actions) {
    const rec = { type: a.type, name: a.name, t: Date.now() }
    out.actions.push(rec)
    try {
      if (a.type === "wait") await sleep(a.ms)
      else if (a.type === "click") {
        const x = a.x != null ? Math.round(a.x * v.width) : cx, y = a.y != null ? Math.round(a.y * v.height) : cy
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
      }
    } catch (e) { rec.error = String(e.message || e) }
    rec.done = Date.now()
  }
  win.destroy()
  return out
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
