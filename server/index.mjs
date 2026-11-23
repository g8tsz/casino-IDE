// Casino Studio backend. One local HTTP server: the desktop app (Electron) starts it and loads the page from it;
// `npm run server` runs the same thing for a browser. Binds to 127.0.0.1 only; /api needs the session token when one is set.
import http from "node:http"
import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"
import * as settings from "./settings.mjs"
import * as ws from "./workspace.mjs"
import * as proc from "./proc.mjs"
import * as ledger from "./ledger.mjs"
import * as skills from "./skills.mjs"
import * as auditor from "./audit.mjs"
import { analyze, DEFAULT_FUN } from "./mathstats.mjs"
import * as chat from "./ai/chat.mjs"
import * as promptopt from "./ai/promptopt.mjs"
import * as layers from "./layers.mjs"
// Mechanic, bonus and burst-game presets for the Design page (data/presets.json, researched; read once).
let presetCache = null
const presets = () => presetCache ||= JSON.parse(fs.readFileSync(path.join(ws.APP_DIR, "data", "presets.json"), "utf8"))
import * as claude from "./ai/claude.mjs"
import * as openai from "./ai/openai.mjs"
import * as images from "./ai/images.mjs"
import * as imgtools from "./imgtools.mjs"
import * as rgsproxy from "./rgsproxy.mjs"
import * as auditrun from "./auditrun.mjs"
import * as books from "./books.mjs"
import * as wiki from "./wiki.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const APP = path.resolve(HERE, "..", "app")
const MONACO = path.resolve(HERE, "..", "node_modules", "monaco-editor", "min")
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".wav": "audio/wav", ".ogg": "audio/ogg", ".mp3": "audio/mpeg", ".ttf": "font/ttf", ".woff2": "font/woff2", ".woff": "font/woff", ".map": "application/json" }
const LGS_PORT = Number(process.env.LGS_PORT || 7771), LGS_WEB_PORT = Number(process.env.LGS_WEB_PORT || 7772)

const json = (res, data, code = 200) => { res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }); res.end(JSON.stringify(data)) }
async function body(req) {
  const chunks = []; let size = 0
  for await (const c of req) { size += c.length; if (size > 80 * 1024 * 1024) throw new Error("Request too large"); chunks.push(c) }
  const text = Buffer.concat(chunks).toString("utf8")
  return text ? JSON.parse(text) : {}
}
function sse(res) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store", connection: "keep-alive" })
  return data => { if (!res.writableEnded) res.write("data: " + JSON.stringify(data) + "\n\n") }
}
async function serveFile(res, file) {
  try {
    const st = await fsp.stat(file)
    if (st.isDirectory()) throw new Error("dir")
    res.writeHead(200, { "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "cache-control": "no-store", "content-length": st.size })
    fs.createReadStream(file).pipe(res)
  } catch { res.writeHead(404); res.end("not found") }
}

// Commands the Maths panel runs, decided here (never taken from the page).
function mathCommand(game, step) {
  const abs = ws.resolve(game), src = ws.mathSource(abs)
  if (!src) throw new Error("This game has no math folder.")
  const q = p => `"${p}"`
  if (src.family === "slot-engine") {
    const s = src.scripts
    const pick = { install: 'npm install --no-audit --no-fund --cache "%TEMP%\\npm-cache-studio"', try: s.quick && "npm run quick", full: (s.math && "npm run math") || (s.build && "npm run build"), publish: s.publish && "npm run publish" }[step]
    if (!pick) throw new Error(`This game's math has no "${step}" step (package.json scripts: ${Object.keys(s).join(", ") || "none"}).`)
    return { command: pick, cwd: src.dir }
  }
  if (step === "full" || step === "try") {
    const parts = ["python run.py --out out"]
    if (src.docs) parts.push("python gen_docs.py")
    if (src.verify) parts.push("python verify_math.py")
    return { command: parts.join(" && "), cwd: src.dir }
  }
  if (step === "publish" && src.verify) return { command: "python verify_math.py", cwd: src.dir }
  throw new Error(`No "${step}" step for this kind of math.`)
}
function verifyCommand(game) {
  const info = ws.gameInfo(game)
  if (!info.publish) throw new Error("Nothing published yet for this game.")
  const script = path.join(ws.root(), "_slot-engine", "verify_publish.py")
  if (!fs.existsSync(script)) throw new Error("verify_publish.py was not found in _slot-engine.")
  return { command: `python "${script}" "${ws.resolve(info.publish)}"`, cwd: ws.root() }
}
let lgsGames = null      // which games the game server we started has loaded (null: all, or started elsewhere)
const lgsJob = () => proc.listJobs().find(j => j.title === "Local game server" && !j.ended)
async function lgsUp() { try { const r = await fetch(`http://localhost:${LGS_WEB_PORT}/`, { signal: AbortSignal.timeout(900) }); return r.ok } catch { return false } }

async function api(req, res, url) {
  const p = url.pathname.slice(4), q = url.searchParams, m = req.method
  switch (m + " " + p) {
    case "GET /state": {
      const s = settings.publicView()
      return json(res, { settings: s, workspace: ws.root(), workspaceOk: ws.looksLikeGames(), ffmpeg: true, repo: ws.repoRoot(), games: await ws.games(), defaultFun: DEFAULT_FUN,
        providers: { claude: claude.available(), openai: openai.available() }, images: images.available(), lgs: { port: LGS_PORT, web: LGS_WEB_PORT } })
    }
    case "GET /games": return json(res, await ws.games())
    case "POST /games/add": {
      const b = await body(req), id = String(b.id || "").trim().replace(/[\\/]+$/, "")
      if (!/^[A-Za-z0-9][A-Za-z0-9 _-]*$/.test(id) || !fs.existsSync(ws.resolve(id)) || !fs.statSync(ws.resolve(id)).isDirectory()) throw new Error(`There is no folder named "${id}" in ${ws.root()}.`)
      const list = settings.load().myGames || []
      if (!list.includes(id)) settings.save({ myGames: [...list, id] })
      return json(res, await ws.games())
    }
    case "POST /games/remove": {
      const b = await body(req)
      settings.save({ myGames: (settings.load().myGames || []).filter(x => x !== b.id) })
      return json(res, await ws.games())
    }
    case "GET /game": return json(res, ws.gameInfo(q.get("id")))
    case "GET /fs/list": return json(res, await ws.list(q.get("path") || ""))
    case "GET /fs/read": return json(res, await ws.read(q.get("path")))
    case "GET /fs/raw": return serveFile(res, ws.resolve(q.get("path")))
    case "GET /git": {
      // Branch and whether the project folder has uncommitted changes, for the status line.
      const dir = q.get("game") ? ws.resolve(q.get("game")) : ws.root()
      const b = await proc.run({ command: "git rev-parse --abbrev-ref HEAD", cwd: dir, timeoutMs: 6000 })
      if (b.code !== 0) return json(res, { branch: "" })
      const st = await proc.run({ command: "git status --porcelain -- .", cwd: dir, timeoutMs: 8000 })
      return json(res, { branch: b.output.trim().split(/\r?\n/).pop(), dirty: st.code === 0 && !!st.output.trim() })
    }
    case "GET /wiki/list": { await wiki.init(); return json(res, { vault: wiki.VAULT, pages: await wiki.list() }) }
    case "GET /wiki/page": { const p = await wiki.read(q.get("name")); return p ? json(res, p) : json(res, { error: "No such page" }, 404) }
    case "GET /wiki/search": return json(res, await wiki.search(q.get("q") || "", 12))
    case "GET /wiki/lint": return json(res, await wiki.lint())
    case "POST /wiki/save": {
      const b = await body(req)
      if (!String(b.title || "").trim()) throw new Error("Give the page a title.")
      const p = await wiki.plan(b)
      await ws.write(p.path, p.after); await wiki.afterSave(p, b.summary)
      return json(res, { path: p.path, name: p.name })
    }
    case "GET /fs/files": return json(res, await ws.files(q.get("path") || ""))
    case "GET /tools": {
      // What this PC has installed, and what each tool is needed for.
      const want = [["node", "node -v", "Runs the app and Slot Engine math"], ["npm", "npm -v", "Installs math packages"], ["python", "python --version", "The game kit, burst math and the Stake verify script"],
        ["ffmpeg", "ffmpeg -version", "Saving sounds as .ogg, shrinking art to WebP, packing sprite sheets"], ["git", "git --version", "Version history"],
        ["cargo", "cargo --version", "The Math SDK optimizer (only for Python Math SDK games)"], ["pnpm", "pnpm -v", "The Web SDK (only for Svelte + Pixi frontends)"]]
      const out = await Promise.all(want.map(async ([name, cmd, why]) => { const r = await proc.run({ command: cmd, cwd: ws.root(), timeoutMs: 8000 }); const line = (r.output.split(/\r?\n/).find(l => /\d+\.\d+/.test(l)) || "").trim().slice(0, 60); return { name, ok: r.code === 0 && !!line, version: line, why } }))
      return json(res, out)
    }
    case "GET /outcomes": {
      const info = ws.gameInfo(q.get("game"))
      return json(res, info.publish ? await books.outcomes(ws.resolve(info.publish), q.get("mode"), ws.buildDirs(ws.resolve(q.get("game")))) : [])
    }
    case "GET /fs/search": return json(res, await ws.search(q.get("q") || "", q.get("path") || "", { regex: q.get("regex") === "1" }))
    case "POST /fs/write": { const b = await body(req); return json(res, await ws.write(b.path, b.text)) }
    case "POST /fs/mkdir": { const b = await body(req); return json(res, await ws.mkdir(b.path)) }
    case "POST /fs/rename": { const b = await body(req); return json(res, await ws.rename(b.from, b.to)) }

    case "POST /run": { const b = await body(req); const j = proc.start({ command: b.command, cwd: ws.resolve(b.cwd || ""), title: b.title }); return json(res, { id: j.id }) }
    case "GET /run/list": return json(res, proc.listJobs())
    case "POST /run/kill": { const b = await body(req); return json(res, { ok: proc.kill(b.id) }) }
    case "GET /run/stream": {
      const job = proc.get(q.get("id")); if (!job) return json(res, { error: "No such job" }, 404)
      const send = sse(res)
      send({ type: "data", text: job.log })
      if (job.ended) { send({ type: "end", code: job.code }); return res.end() }
      const onData = text => send({ type: "data", text }), onEnd = code => { send({ type: "end", code }); res.end() }
      job.events.on("data", onData); job.events.once("end", onEnd)
      req.on("close", () => { job.events.off("data", onData); job.events.off("end", onEnd) })
      return
    }

    case "GET /math": {
      const info = ws.gameInfo(q.get("game"))
      if (!info.publish) return json(res, { info, stats: null })
      return json(res, { info, stats: await analyze(ws.resolve(info.publish), settings.load().funRules, ws.buildDirs(ws.resolve(q.get("game")))) })
    }
    case "POST /math/run": {
      const b = await body(req)
      const c = b.step === "verify" ? verifyCommand(b.game) : mathCommand(b.game, b.step)
      const j = proc.start({ ...c, title: `${b.game}: math ${b.step}` })
      return json(res, { id: j.id, command: c.command })
    }
    case "POST /newgame": {
      const b = await body(req)
      if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(b.folder || "")) throw new Error("Folder name: lower-case letters, numbers and dashes only.")
      if (!["burst", "slot", "slot-engine"].includes(b.family)) throw new Error("Pick a family.")
      const safe = v => String(v || "").replace(/[^A-Za-z0-9 _,'!-]/g, "").trim()
      let cmd = `python _game-kit/new_game.py ${b.folder} "${safe(b.name) || b.folder}" --family ${b.family}`
      if (b.family === "burst") {
        if (safe(b.unit)) cmd += ` --unit ${safe(b.unit).replace(/\s+/g, "_")}`
        if (safe(b.buys)) cmd += ` --buys ${safe(b.buys).replace(/\s+/g, "")}`
        if (safe(b.organic)) cmd += ` --organic ${safe(b.organic).replace(/\s+/g, "_")}`
      }
      const j = proc.start({ command: cmd, cwd: ws.root(), title: `New game: ${b.folder}` })
      return json(res, { id: j.id, command: cmd })
    }

    case "GET /audit": return json(res, auditor.last(q.get("game")))
    case "POST /audit": { const b = await body(req); return json(res, await auditor.audit(b.game)) }
    case "POST /audit/run": {
      const b = await body(req)
      if (!(await lgsUp())) throw new Error("Start the local game server first (Preview → Start), then run it again.")
      const send = sse(res)
      try {
        const report = await auditrun.run(b.game, { lgs: { rgs: `http://localhost:${LGS_PORT}`, web: `http://localhost:${LGS_WEB_PORT}` }, self: `http://localhost:${serverPort}`, onProgress: text => send({ type: "progress", text }) })
        send({ type: "done", report })
      } catch (e) { send({ type: "error", text: e.message || String(e) }) }
      return res.end()
    }
    case "GET /audit/shot": return serveFile(res, auditrun.shotFile(q.get("game"), q.get("name")))
    case "POST /audit/notes": {
      // Creates the driver notes file for a game if it is not there, and returns its path to open in the editor.
      const b = await body(req), p = auditrun.notesPath(b.game)
      if (!fs.existsSync(ws.resolve(p))) await ws.write(p, auditrun.NOTES_TEMPLATE)
      return json(res, { path: p })
    }
    case "GET /audit/md": { const r = auditor.last(q.get("game")); return json(res, { markdown: r ? auditor.markdown(r) : "" }) }
    case "GET /audit/prompt": return json(res, { prompt: auditor.reviewPrompt() })

    case "GET /skills": return json(res, await skills.all(q.get("refresh") === "1"))
    case "GET /skill": { const s = await skills.get(q.get("name")); return s ? json(res, s) : json(res, { error: "No such skill" }, 404) }

    case "POST /chat": {
      const b = await body(req)
      const send = sse(res)
      try { await chat.send(b, send) } catch (e) { send({ type: "error", text: e.message || String(e) }) }
      return res.end()
    }
    case "POST /chat/approve": { const b = await body(req); chat.approve(b.id, { ok: !!b.ok, note: b.note, contents: b.contents }); return json(res, { ok: true }) }
    case "POST /chat/notes": {
      const b = await body(req), p = chat.notesPath(b.game)
      if (!fs.existsSync(ws.resolve(p))) await ws.write(p, chat.NOTES_TEMPLATE(b.game))
      return json(res, { path: p })
    }
    case "GET /chat/history": return json(res, chat.history(q.get("chatId") || "main"))
    case "POST /chat/stop": { const b = await body(req); chat.stop(b.chatId || "main"); return json(res, { ok: true }) }
    case "POST /chat/reset": { const b = await body(req); chat.reset(b.chatId || "main"); return json(res, { ok: true }) }
    case "POST /chat/route": { const b = await body(req); return json(res, chat.route(b.model, b.kind, b.text || "")) }
    case "POST /prompt/optimize": { const b = await body(req); return json(res, await promptopt.optimize({ text: b.text, game: b.game })) }

    case "GET /layers": return json(res, await layers.read(q.get("game")))
    case "POST /layers/save": { const b = await body(req); return json(res, await layers.save(b.game, b.manifest)) }
    case "POST /layers/upload": { const b = await body(req); return json(res, await layers.upload(b)) }
    case "GET /layers/connect": return json(res, await layers.connectPlan(q.get("game")))
    case "POST /layers/connect": { const b = await body(req); return json(res, await layers.connect(b.game)) }
    case "GET /presets": return json(res, presets())

    case "GET /spend": return json(res, ledger.summary({ period: q.get("period") || "month", tz: Number(q.get("tz")) || 0 }))
    case "GET /spend/csv": res.writeHead(200, { "content-type": "text/csv", "content-disposition": 'attachment; filename="ai-spend.csv"', "cache-control": "no-store" }); return res.end(ledger.csv())
    case "GET /settings": return json(res, settings.publicView())
    case "POST /settings": { const b = await body(req); const out = settings.save(b); chat.invalidateSystem(); return json(res, out) }
    case "POST /settings/key": { const b = await body(req); settings.setKey(b.provider, (b.key || "").trim()); return json(res, settings.publicView()) }
    case "POST /settings/datadir": { const b = await body(req); return json(res, { dataDir: settings.moveDataTo(b.path), restart: true }) }
    case "GET /models/live": return json(res, await (q.get("provider") === "openai" ? openai : claude).listModels())

    case "POST /sound/save": {
      const b = await body(req)
      const name = String(b.name || "sound").replace(/[^a-z0-9_-]/gi, "_").slice(0, 60)
      const dir = String(b.dir || "").replace(/^[\\/]+/, "")
      const wav = Buffer.from(b.wavBase64, "base64")
      const wavRel = `${dir}/${name}.wav`
      await ws.writeBinary(wavRel, wav)
      if (b.format !== "ogg") return json(res, { path: wavRel, bytes: wav.length })
      const oggRel = `${dir}/${name}.ogg`
      const r = await proc.run({ command: `ffmpeg -y -loglevel error -i "${ws.resolve(wavRel)}" -c:a libvorbis -q:a ${b.quality ?? 3} "${ws.resolve(oggRel)}"`, cwd: ws.root(), timeoutMs: 60_000 })
      if (r.code !== 0) return json(res, { path: wavRel, bytes: wav.length, note: "ffmpeg could not make the .ogg, kept the .wav: " + r.output.slice(0, 300) })
      await fsp.unlink(ws.resolve(wavRel))
      return json(res, { path: oggRel, bytes: (await fsp.stat(ws.resolve(oggRel))).size })
    }

    case "POST /image/resize": { const b = await body(req); return json(res, await imgtools.resize(b)) }
    case "POST /image/sheet": { const b = await body(req); return json(res, await imgtools.sheet(b)) }
    case "POST /workspace/setup": {
      const copied = await ws.installKit()
      const dir = path.join(ws.root(), "_slot-engine")
      const j = fs.existsSync(path.join(dir, "node_modules")) ? null : proc.start({ command: 'npm install --no-audit --no-fund --cache "%TEMP%\\npm-cache-studio"', cwd: dir, title: "Set up game tools" })
      return json(res, { copied, id: j?.id || null })
    }
    case "POST /term/open": {
      const b = await body(req)
      const cwd = ws.resolve(b.cwd || "")
      // A PowerShell that reads commands from its input: the folder and variables carry over between commands.
      const j = proc.start({ command: "powershell -NoLogo -NoProfile -Command -", cwd, title: "Terminal" })
      j.child.stdin.write('function prompt { "" }; Write-Host ("PS " + (Get-Location).Path + ">")\n')
      return json(res, { id: j.id })
    }
    case "POST /term/send": {
      const b = await body(req), j = proc.get(b.id)
      if (!j || j.ended) return json(res, { error: "That terminal has closed." }, 400)
      j.events.emit("data", "> " + b.text + "\n"); j.log += "> " + b.text + "\n"
      j.child.stdin.write(b.text + '\nWrite-Host ("PS " + (Get-Location).Path + ">")\n')
      return json(res, { ok: true })
    }
    case "GET /replay/info": {
      // Modes and how many books each has, for the replay picker.
      const info = ws.gameInfo(q.get("game"))
      if (!info.publish) return json(res, { modes: [] })
      const stats = await analyze(ws.resolve(info.publish), settings.load().funRules)
      return json(res, { modes: stats.modes.map(m => ({ name: m.name, cost: m.cost, books: m.rows || 0 })), web: `http://localhost:${LGS_WEB_PORT}/play/${q.get("game")}/index.html`, rgs: `http://localhost:${LGS_PORT}` })
    }
    case "POST /image": { const b = await body(req); return json(res, await images.generate(b)) }
    case "GET /image/gallery": return json(res, await images.gallery(q.get("dir") || ""))

    case "GET /lgs/status": return json(res, { up: await lgsUp(), job: lgsJob()?.id || null, web: LGS_WEB_PORT, rgs: LGS_PORT, games: lgsJob() ? lgsGames : null })
    case "POST /lgs/start": {
      if (await lgsUp()) return json(res, { up: true })
      const dir = path.join(ws.root(), "_slot-engine")
      if (!fs.existsSync(path.join(dir, "lgs.ts"))) throw new Error("The local game server (_slot-engine/lgs.ts) was not found in this workspace.")
      // Load only this app's projects: the shared server otherwise unpacks every game in the folder (about a minute).
      const mine = (await ws.games()).map(g => g.id).filter(id => /^[A-Za-z0-9_-]+$/.test(id))
      let j = lgsJob()
      if (!j) { lgsGames = mine.length ? mine : null; j = proc.start({ command: "npm run lgs" + (mine.length ? " -- " + mine.join(" ") : ""), cwd: dir, title: "Local game server" }) }
      return json(res, { up: false, id: j.id })
    }
    case "POST /lgs/stop": { const j = lgsJob(); if (j) proc.kill(j.id); lgsGames = null; return json(res, { ok: true }) }
    case "POST /lgs/session": {
      const b = await body(req)
      const r = await fetch(`http://localhost:${LGS_PORT}/lgs/sessions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId: b.gameId, social: !!b.social }) })
      const s = await r.json()
      if (!r.ok) return json(res, { error: s.error || s.message || "The local game server does not know this game. Restart it after publishing math." }, 400)
      return json(res, { launchQuery: s.launchQuery, sessionID: s.sessionID, base: `http://localhost:${LGS_WEB_PORT}/play/${b.gameId}/index.html`, rgs: `http://localhost:${LGS_PORT}` })
    }
    case "POST /lgs/force": {
      const b = await body(req)
      const r = await fetch(`http://localhost:${LGS_PORT}/lgs/sessions/${encodeURIComponent(b.sessionID)}/force`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ force: b.force ?? null }) })
      return json(res, { ok: r.ok })
    }
  }
  json(res, { error: "Unknown API route: " + m + " " + p }, 404)
}

let serverPort = 7795
export async function startServer({ port = 7795, token = "", secretBox = null } = {}) {
  if (secretBox) settings.setSecretBox(secretBox)
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://127.0.0.1")
    try {
      if (await rgsproxy.handle(req, res, url)) return
      if (url.pathname.startsWith("/api/")) {
        // Only this app's own page may call the API.
        const origin = req.headers.origin
        if (origin && new URL(origin).host !== req.headers.host) return json(res, { error: "Cross-site request refused" }, 403)
        if (token && req.headers["x-studio-token"] !== token && url.searchParams.get("t") !== token) return json(res, { error: "Not allowed" }, 401)
        return await api(req, res, url)
      }
      if (url.pathname.startsWith("/monaco/")) return serveFile(res, path.join(MONACO, path.normalize(url.pathname.slice(8))))
      const rel = path.normalize(url.pathname === "/" ? "index.html" : url.pathname.slice(1))
      if (rel.startsWith("..")) { res.writeHead(403); return res.end() }
      return serveFile(res, path.join(APP, rel))
    } catch (e) {
      if (!res.headersSent) json(res, { error: e.message || String(e) }, 400)
      else res.end()
    }
  })
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(port, "127.0.0.1", resolve) })
  serverPort = server.address().port
  return { port: serverPort, token, close: () => { proc.killAll(); server.close() } }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf("--port")
  const { port } = await startServer({ port: i > 0 ? Number(process.argv[i + 1]) : Number(process.env.PORT || 7795) })
  console.log(`Casino Studio on http://127.0.0.1:${port}  (workspace: ${ws.root()})`)
}
