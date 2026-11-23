// A recording proxy in front of the local game server, used by the running audit.
// The game is launched with rgs_url pointing here; every wallet call is logged, and a scenario can rewrite
// the answers the way a Stake reviewer does (zero balance, a short list of bet levels).
const runs = new Map()
let seq = 0

// Games use only the host of rgs_url, so a run is recognised by the session id in each request body.
export function open({ target, scenario, sessionID }) {
  const id = "r" + (++seq) + Math.random().toString(36).slice(2, 8)
  runs.set(id, { id, target, scenario: scenario || "normal", sessionID, calls: [], levels: null })
  return runs.get(id)
}
// A replay has no session: while one replay run is open, its book request is forwarded and logged, and any wallet
// call from an unknown session is logged against it (a replay must make none).
let replayRun = null
export function openReplay({ target }) { replayRun = { target, calls: [] }; return replayRun }
export function closeReplay() { const r = replayRun; replayRun = null; return r }
const bySession = sid => [...runs.values()].find(r => r.sessionID && r.sessionID === sid)
export const get = id => runs.get(id)
export function close(id) { const r = runs.get(id); runs.delete(id); return r }

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,OPTIONS" }

function rewrite(run, path, data) {
  if (!data || typeof data !== "object") return data
  if (run.scenario === "zeroBalance" && data.balance && typeof data.balance === "object") data.balance.amount = 0
  if (run.scenario === "shortLevels" && path.endsWith("/wallet/authenticate") && Array.isArray(data.config?.betLevels) && data.config.betLevels.length >= 4) {
    // Four real levels from the middle of the list, so the bets are still ones the server accepts.
    const all = data.config.betLevels, start = Math.max(0, Math.floor(all.length / 2) - 2)
    const levels = all.slice(start, start + 4)
    data.config.betLevels = levels
    data.config.minBet = levels[0]; data.config.maxBet = levels[3]; data.config.defaultBetLevel = levels[1]
    run.levels = { levels, default: levels[1], original: all.length }
  }
  return data
}

// Handles /rgs/<runId>/<rest>. Returns false when the path is not for the proxy.
export async function handle(req, res, url) {
  if (!/^\/(wallet|bet)\//.test(url.pathname) || (!runs.size && !replayRun)) return false
  if (replayRun && req.method === "GET" && url.pathname.startsWith("/bet/replay/")) {
    replayRun.calls.push({ t: Date.now(), method: "GET", path: url.pathname })
    try { const r = await fetch(replayRun.target + url.pathname); const text = await r.text(); res.writeHead(r.status, { ...CORS, "content-type": "application/json" }); res.end(text) }
    catch (e) { res.writeHead(502, CORS); res.end("{}") }
    return true
  }
  const m = [null, null, url.pathname]
  if (req.method === "OPTIONS") { res.writeHead(204, CORS); res.end(); return true }
  const chunks = []
  for await (const c of req) chunks.push(c)
  const bodyText = Buffer.concat(chunks).toString("utf8")
  let body = null; try { body = bodyText ? JSON.parse(bodyText) : null } catch {}
  const run = bySession(body?.sessionID)
  if (!run && replayRun) replayRun.calls.push({ t: Date.now(), method: req.method, path: url.pathname, wallet: true })
  if (!run) { res.writeHead(400, { ...CORS, "content-type": "application/json" }); res.end(JSON.stringify({ error: "ERR_VAL", message: "Unknown session" })); return true }
  const call = { t: Date.now(), method: req.method, path: m[2], body, status: 0, response: null }
  run.calls.push(call)
  try {
    const r = await fetch(run.target + m[2] + url.search, { method: req.method, headers: { "content-type": "application/json" }, body: ["GET", "HEAD"].includes(req.method) ? undefined : bodyText })
    const text = await r.text()
    let data = null; try { data = JSON.parse(text) } catch {}
    data = rewrite(run, m[2], data)
    call.status = r.status
    call.response = data ? { balance: data.balance?.amount, payoutMultiplier: data.round?.payoutMultiplier, active: data.round?.active, error: data.error } : null
    res.writeHead(r.status, { ...CORS, "content-type": "application/json" })
    res.end(data ? JSON.stringify(data) : text)
  } catch (e) {
    call.status = 502
    res.writeHead(502, { ...CORS, "content-type": "application/json" }); res.end(JSON.stringify({ error: "ERR_GEN", message: String(e.message || e) }))
  }
  return true
}
