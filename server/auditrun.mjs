// The running half of the audit: plays the game on the local game server through a recording proxy, in a hidden
// browser window, and turns what the network and the page showed into verdicts. It replaces the code-reading verdict
// for the guidelines it can settle; where it could not get a bet through, it says so instead of guessing.
import fs from "node:fs"
import path from "node:path"
import readline from "node:readline"
import { spawn } from "node:child_process"
import { createRequire } from "node:module"
import * as ws from "./workspace.mjs"
import * as settings from "./settings.mjs"
import * as proxy from "./rgsproxy.mjs"
import * as auditor from "./audit.mjs"
import { DEVICES } from "../app/js/devices.js"

// Engine's restricted phrases for social mode, longest first so "bonus buy" wins over "buy".
const RESTRICTED = new RegExp("\\b(" + auditor.SOCIAL_SWAPS.map(([w]) => w).filter(w => !w.includes("/")).sort((a, b) => b.length - a.length)
  .map(w => w.replace(/'/g, ".").replace(/ /g, "\\s+")).join("|") + ")\\b", "gi")
const ERRORISH = /error|unable|failed|cannot|can't|could not|connection|connect|invalid|try again|unavailable|something went wrong/i

function electronCommand(jobFile) {
  // Inside the desktop app the running binary is Electron; from `npm run server` use the installed one.
  if (process.versions.electron) return process.env.CASINO_STUDIO_PACKAGED ? [process.execPath, ["--audit-run", jobFile]] : [process.execPath, [ws.APP_DIR, "--audit-run", jobFile]]
  const bin = createRequire(import.meta.url)("electron")
  return [bin, [ws.APP_DIR, "--audit-run", jobFile]]
}
// Smallest win above zero in the 1x mode, to force a winning round.
async function smallestWin(publishDir) {
  try {
    const index = JSON.parse(fs.readFileSync(path.join(publishDir, "index.json"), "utf8"))
    const base = index.modes.find(m => Number(m.cost) === 1) || index.modes[0]
    let best = Infinity, bestId = 0, n = 0
    for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(publishDir, base.weights)) })) {
      const p = line.split(","), v = Number(p[2]); if (v > 0 && Number(p[1]) > 0 && v < best) { best = v; bestId = n }
      if (++n > 200000) break
    }
    return { mode: base.name, payout: Number.isFinite(best) ? best / 100 : null, event: bestId }
  } catch { return { mode: "base", payout: null, event: 0 } }
}

export async function run(gameId, { lgs, self, onProgress = () => {} }) {
  const info = ws.gameInfo(gameId)
  if (!info.frontend) throw new Error("This game has no frontend/index.html to run.")
  const outDir = path.join(settings.DATA_DIR, "audits", gameId + "-shots")
  fs.rmSync(outDir, { recursive: true, force: true }); fs.mkdirSync(outDir, { recursive: true })
  const win = info.publish ? await smallestWin(ws.resolve(info.publish)) : { payout: null }

  const session = async (scenario, { social = false, force } = {}) => {
    const r = await fetch(`${lgs.rgs}/lgs/sessions`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ gameId, social }) })
    const s = await r.json()
    if (!r.ok) throw new Error(s.error || s.message || "The local game server does not know this game. Restart it after publishing math.")
    if (force) await fetch(`${lgs.rgs}/lgs/sessions/${encodeURIComponent(s.sessionID)}/force`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ force }) })
    const run = proxy.open({ target: lgs.rgs, scenario, sessionID: s.sessionID })
    const q = new URLSearchParams(s.launchQuery)
    q.set("rgs_url", self); q.set("social", String(social)); q.set("lang", "en")
    return { run, q, base: `${lgs.web}/play/${gameId}/index.html` }
  }
  const url = (s, extra = {}) => { const q = new URLSearchParams(s.q); for (const [k, v] of Object.entries(extra)) q.set(k, v); return `${s.base}?${q}` }
  // Get past any intro (click), then bet with the Space bar twice.
  // Driver notes (<game>/studio.audit.json) say how to drive this game: how to leave the intro, how to bet, and where
  // the autoplay and bonus buttons are (positions are fractions of the window: [0.5, 0.9] is centre-bottom).
  const notes = readNotes(gameId)
  const act = (a, name) => !a ? null : a.key ? { type: "space", name } : Array.isArray(a.click) ? { type: "click", x: a.click[0], y: a.click[1], name } : a.wait ? { type: "wait", ms: a.wait } : null
  const intro = Array.isArray(notes.intro) ? notes.intro.map(a => act(a)).filter(Boolean) : [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }]
  const betBySpace = !notes.bet || !!notes.bet.key
  const press = n => act(notes.bet, "space" + n) || { type: "space", name: "space" + n }
  const pause = notes.waitAfterBet || 6000
  // Without notes the first press often only closes the intro screen, so every betting check uses the same three presses.
  const bet = notes.bet || notes.intro ? [...intro, press(1), { type: "wait", ms: pause }, press(2), { type: "wait", ms: pause }]
    : [...intro, press(1), { type: "wait", ms: 5000 }, press(2), { type: "wait", ms: 6000 }, press(3), { type: "wait", ms: 6000 }]

  onProgress("Opening sessions on the local game server")
  const S = {
    lose: await session("normal", { force: { payoutMultiplier: 0 } }),
    win: win.payout ? await session("normal", { force: { payoutMultiplier: win.payout } }) : null,
    zero: await session("zeroBalance"),
    levels: await session("shortLevels"),
    bad: await session("normal"),
    small: await session("normal"), large: await session("normal"), mobile: await session("normal"),
    social: await session("normal", { social: true }),
  }
  // Every popular phone, tablet and popout size: one session each.
  for (const d of DEVICES) S["dev:" + d.id] = await session("normal")
  if (notes.autoplay) S.autoplay = await session("normal")
  if (notes.bonus) S.bonus = await session("normal")
  const visits = [
    { name: "lose", url: url(S.lose), width: 1024, height: 576, actions: [...bet, { type: "shot", name: "laptop-1024x576" }, { type: "probe", name: "page" }] },
    S.win && { name: "win", url: url(S.win), width: 1024, height: 576, actions: [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }, { type: "space", name: "space1" }, { type: "wait", ms: 14000 }, { type: "shot", name: "after-win" }] },
    { name: "zero", url: url(S.zero), width: 1024, height: 576, actions: [...bet, { type: "shot", name: "zero-balance" }, { type: "probe", name: "page" }] },
    { name: "levels", url: url(S.levels), width: 1024, height: 576, actions: bet },
    { name: "bad", url: url(S.bad, { rgs_url: "example.com" }), width: 1024, height: 576, allowHosts: ["example.com"], actions: [{ type: "wait", ms: 9000 }, { type: "shot", name: "bad-rgs-url" }, { type: "probe", name: "page" }] },
    { name: "small", url: url(S.small), width: 400, height: 225, actions: [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }, { type: "shot", name: "popout-s-400x225" }, { type: "probe", name: "page" }] },
    { name: "large", url: url(S.large), width: 800, height: 450, actions: [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }, { type: "shot", name: "popout-l-800x450" }, { type: "probe", name: "page" }] },
    { name: "mobile", url: url(S.mobile, { device: "mobile" }), width: 425, height: 812, mobile: true, actions: [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }, { type: "shot", name: "mobile-425x812" }, { type: "probe", name: "page" }] },
    { name: "social", url: url(S.social), width: 1024, height: 576, actions: [{ type: "wait", ms: 6000 }, { type: "click" }, { type: "wait", ms: 1500 }, { type: "shot", name: "social-mode" }, { type: "probe", name: "page" }] },
  ].filter(Boolean)
  // Phones load slower than the desktop and a splash can still be playing at the first tap: without driver notes, a second tap.
  for (const d of DEVICES) visits.push({ name: "dev:" + d.id, url: url(S["dev:" + d.id], d.mobile ? { device: "mobile" } : {}), width: d.w, height: d.h, mobile: !!d.mobile, ios: !!d.ios, dpr: d.dpr,
    actions: [...intro, { type: "wait", ms: 3000 }, ...(notes.intro ? [] : [{ type: "click" }, { type: "wait", ms: 2000 }]), { type: "shot", name: "size-" + d.id }, { type: "layout", name: "layout" }] })
  // One press of autoplay, and one press of the bonus button: neither may place a bet.
  if (notes.autoplay) visits.push({ name: "autoplay", url: url(S.autoplay), width: 1024, height: 576, actions: [...intro, act(notes.autoplay, "press"), { type: "wait", ms: 4000 }, { type: "shot", name: "autoplay-one-press" }] })
  if (notes.bonus) visits.push({ name: "bonus", url: url(S.bonus), width: 1024, height: 576, actions: [...intro, act(notes.bonus, "press"), { type: "wait", ms: 4000 }, { type: "shot", name: "bonus-one-press" }] })
  // A replay of a winning book: no session, so no wallet call may be made.
  const replayUrl = `${lgs.web}/play/${gameId}/index.html?` + new URLSearchParams({ replay: "true", game: gameId, version: "1", mode: win.mode || "base", event: String(win.event || 0), rgs_url: self, currency: "USD", amount: "1000000", lang: "en", device: "desktop", social: "false" })
  visits.push({ name: "replay", url: replayUrl, width: 1024, height: 576, actions: [{ type: "wait", ms: 7000 }, { type: "shot", name: "replay-loaded" }, { type: "probe", name: "loaded" }, { type: "click" }, { type: "wait", ms: 9000 }, { type: "shot", name: "replay-after-play" }, { type: "probe", name: "page" }] })
  visits.push({ name: "replaySmall", url: replayUrl, width: 400, height: 225, actions: [{ type: "wait", ms: 7000 }, { type: "shot", name: "replay-400x225" }, { type: "probe", name: "page" }] })
  proxy.openReplay({ target: lgs.rgs })
  const jobFile = path.join(outDir, "job.json")
  fs.writeFileSync(jobFile, JSON.stringify({ out: outDir, visits }))

  const [bin, args] = electronCommand(jobFile)
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; delete env.CASINO_STUDIO_SMOKE
  await new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env, windowsHide: true })
    let err = ""
    child.stdout.on("data", d => { const all = [...String(d).matchAll(/AUDIT_VISIT (\d+)\/(\d+)/g)]; const m = all[all.length - 1]; if (m) onProgress(`Played ${m[1]} of ${m[2]} checks`) })
    child.stderr.on("data", d => { err += d })
    const timer = setTimeout(() => child.kill(), 15 * 60_000)
    child.on("error", reject)
    child.on("close", code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error("The game runner stopped early. " + err.slice(-300))) })
  })
  const replayCalls = proxy.closeReplay()?.calls || []
  const result = JSON.parse(fs.readFileSync(path.join(outDir, "result.json"), "utf8"))
  if (result.done !== result.of) throw new Error(`The game runner finished only ${result.done} of ${result.of} checks.`)
  const V = Object.fromEntries(result.visits.map(v => [v.name, v]))
  const calls = name => proxy.close(S[name]?.run.id)?.calls || []
  const C = Object.fromEntries(Object.keys(S).filter(k => S[k]).map(k => [k, calls(k)]))
  const of = (list, p) => list.filter(c => c.path.endsWith(p))
  const shot = n => fs.existsSync(path.join(outDir, n + ".png")) ? n : null

  // ---------- verdicts ----------
  const report = await auditor.audit(gameId)       // fresh code-reading pass, then overlay what the run settled
  const set = (id, verdict, found, fix, shots = []) => {
    const it = report.items.find(i => i.id === id); if (!it) return
    Object.assign(it, { verdict, found, fix: fix ?? it.fix, ran: true, shots: shots.filter(Boolean) })
  }
  const addShots = (id, shots, note) => { const it = report.items.find(i => i.id === id); if (it) { it.shots = shots.filter(Boolean); it.ran = true; if (note) it.found = note } }

  const auth = of(C.lose, "/wallet/authenticate"), plays = of(C.lose, "/wallet/play"), ends = of(C.lose, "/wallet/end-round")
  const spaceT = V.lose?.actions.find(a => a.name === "space1")?.t || 0
  const playsAfterSpace = plays.filter(c => c.t >= spaceT)
  const couldNotBet = "The runner could not get a bet through (the game may need more than one click to leave its intro). Settle it in Play."
  if (auth.length && auth[0].status === 200) set("181", "PASS", `Ran it: /wallet/authenticate was called on launch with the session and answered 200.`, "")
  else set("181", "FAIL", auth.length ? `Ran it: authenticate answered ${auth[0].status}.` : "Ran it: the game never called /wallet/authenticate on the rgs_url it was given.", "Call POST {rgs_url}/wallet/authenticate with sessionID on load.", [shot("laptop-1024x576")])
  if (plays.length) {
    const b = plays[0].body || {}
    const okBody = b.sessionID && b.amount != null && b.mode
    set("183", okBody ? "PASS" : "FAIL", okBody ? `Ran it: a bet sent /wallet/play with amount ${b.amount} and mode "${b.mode}", answered ${plays[0].status}.` : `Ran it: /wallet/play was sent without ${!b.sessionID ? "sessionID" : b.amount == null ? "amount" : "mode"}.`, okBody ? "" : "Send { sessionID, amount, mode }.", [shot("laptop-1024x576")])
    if (betBySpace) set("228", playsAfterSpace.length ? "PASS" : "FAIL", playsAfterSpace.length ? `Ran it: pressing Space sent ${playsAfterSpace.length} play request(s).` : "Ran it: bets went out, but none followed a Space press.", playsAfterSpace.length ? "" : "Bind Space on window/document to the bet action.")
    // Forced 0x rounds: no end-round may be sent.
    const zeroRounds = plays.filter(c => c.response?.payoutMultiplier === 0)
    if (zeroRounds.length) set("221", ends.length ? "FAIL" : "PASS", ends.length ? `Ran it: ${zeroRounds.length} round(s) paid 0x and the game still sent ${ends.length} /wallet/end-round.` : `Ran it: ${zeroRounds.length} round(s) paid 0x and no /wallet/end-round was sent.`, ends.length ? "Only send end-round when payoutMultiplier > 0." : "")
  } else {
    for (const id of ["183", "228", "221"]) { const it = report.items.find(i => i.id === id); if (it && it.verdict === "PASS") set(id, "AT RISK", `Code reading said pass. ${couldNotBet}`, it.fix, [shot("laptop-1024x576")]) }
  }
  if (S.win) {
    const wp = of(C.win, "/wallet/play").filter(c => c.response?.payoutMultiplier > 0), we = of(C.win, "/wallet/end-round")
    const it = report.items.find(i => i.id === "221")
    if (wp.length && !we.length && it?.verdict !== "FAIL") set("221", "AT RISK", `Ran it: a forced ${win.payout}x win was played, but no /wallet/end-round followed within 14 seconds.`, "A winning round must send end-round when its animation ends. If the win animation is longer than 14 seconds this is fine.", [shot("after-win")])
    else if (wp.length && we.length && it?.verdict === "PASS") it.found += ` A forced ${win.payout}x win did send end-round.`
  }
  // Zero balance: no play request may leave the browser.
  const zp = of(C.zero, "/wallet/play"), zauth = of(C.zero, "/wallet/authenticate")
  // "No play sent" only counts when the same key presses did place bets in the normal run.
  if (zauth.length && (zp.length || plays.length)) set("222", zp.length ? "FAIL" : "PASS", zp.length ? `Ran it with a zero balance: the game still sent ${zp.length} /wallet/play request(s).` : `Ran it with a zero balance: the same key presses that placed ${plays.length} bet(s) with money sent no /wallet/play. Look at the screenshot to confirm the player is told why.`, zp.length ? "Compare balance with bet x mode cost before sending /wallet/play, and tell the player." : "The game must show a message, not just do nothing.", [shot("zero-balance")])
  // Bet levels rewritten by the proxy.
  const lv = S.levels.run.levels, lp = of(C.levels, "/wallet/play")
  if (lv && lp.length) {
    const amount = lp[0].body?.amount, inList = lv.levels.includes(amount)
    set("242", inList ? "PASS" : "FAIL", inList ? `Ran it with the bet levels cut from ${lv.original} to 4: the bet sent was ${amount}, ${amount === lv.default ? "the new default" : "one of the 4 levels"}.` : `Ran it with the bet levels cut to ${lv.levels.join(", ")}: the game bet ${amount}, which is not one of them.`, inList ? "" : "Take the default and every level from the authenticate response.")
  } else if (lv) { const it = report.items.find(i => i.id === "242"); if (it?.verdict === "PASS") set("242", "AT RISK", `Code reading said pass. ${couldNotBet}`, it.fix) }
  // Bad rgs_url.
  const badText = V.bad?.probes.page?.text || "", badCalls = C.bad.length
  if (badCalls) set("274", "FAIL", `Ran it with rgs_url=example.com: the game still reached the real server (${badCalls} call(s)).`, "Remove the fallback or hardcoded host.", [shot("bad-rgs-url")])
  else if (ERRORISH.test(badText)) set("274", "PASS", `Ran it with rgs_url=example.com: the page shows "${(ERRORISH.exec(badText).input.split("\n").find(l => ERRORISH.test(l)) || "").trim().slice(0, 120)}".`, "", [shot("bad-rgs-url")])
  else set("274", "NEEDS A HUMAN", "Ran it with rgs_url=example.com: no call reached a real server. No error text was found in the page's HTML; the message may be drawn on the canvas.", "Look at the screenshot: there must be a clear connection error, not an endless spinner.", [shot("bad-rgs-url")])
  // Scrolling and the review sizes.
  const sizes = [["lose", "1024x576"], ["small", "400x225"], ["large", "800x450"], ["mobile", "425x812"]]
  const over = sizes.filter(([n]) => { const p = V[n]?.probes.page; return p && (p.scrollW > p.innerW + 1 || p.scrollH > p.innerH + 1) })
  if (sizes.some(([n]) => V[n]?.probes.page)) set("227", over.length ? "FAIL" : "PASS", over.length ? `Ran it: the page is larger than the window at ${over.map(o => o[1]).join(", ")}, so it can scroll.` : "Ran it: no overflow at 1024x576, 400x225, 800x450 or 425x812.", over.length ? "Add html, body { margin: 0; overflow: hidden; height: 100%; } and size the game to the viewport." : "")
  addShots("193", [shot("laptop-1024x576")], "Screenshot taken at 1024x576 after two bets.")
  addShots("195", [shot("popout-s-400x225"), shot("popout-l-800x450")], "Screenshots taken at 400x225 and 800x450.")
  addShots("194", [shot("mobile-425x812")], "Screenshot taken at 425x812 with a phone browser identity.")
  // Every phone, tablet and popout size: cut-off controls and numbers, overlaps, tiny text, small tap targets,
  // a stretched canvas, scrolling, and the same controls on every size.
  {
    const rows = DEVICES.map(d => ({ d, p: V["dev:" + d.id]?.probes.layout })).filter(x => x.p)
    if (rows.length) {
      const KIND = { cut: "cut off at the edge", clipped: "cut short inside its box", overlap: "controls on top of each other", tiny: "text under 9px", tap: "tap target under 24px", stretched: "canvas stretched" }
      const bad = [], detail = []
      for (const { d, p } of rows) {
        const list = p.issues.filter(i => d.mobile || i.kind !== "tap")
        if (p.scroll) list.unshift({ kind: "scroll", label: "the page scrolls" })
        if (list.length) {
          bad.push(d)
          const byKind = {}
          for (const i of list) (byKind[i.kind] ||= []).push(i.label + (i.what === "number" ? " (number)" : ""))
          detail.push(`${d.label} ${d.w}x${d.h}: ` + Object.entries(byKind).map(([k, v]) => `${KIND[k] || k}: ${[...new Set(v)].slice(0, 4).join(", ")}`).join("; "))
        }
      }
      // The same controls everywhere: a control the player has on one phone must not vanish on another.
      const phones = rows.filter(x => x.d.mobile && x.p.controls.length)
      const all = new Set(phones.flatMap(x => x.p.controls)), missing = []
      for (const x of phones) { const gone = [...all].filter(c => !x.p.controls.includes(c)); if (gone.length && gone.length < all.size) missing.push(`${x.d.label}: no ${gone.slice(0, 4).join(", ")}`) }
      const numbers = detail.some(t => t.includes("(number)"))
      const canvasOnly = rows.every(x => !x.p.controls.length && x.p.canvases.length)
      set("phones", bad.length || missing.length ? "FAIL" : canvasOnly ? "NEEDS A HUMAN" : "PASS",
        (bad.length ? `Ran it at ${rows.length} sizes; problems on ${bad.length}${numbers ? ", numbers included" : ""}. ` + detail.slice(0, 8).join(" | ") : `Ran it at ${rows.length} sizes (${rows.filter(x => x.d.mobile).length} phones and tablets with touch): nothing cut off, no overlaps, no tiny text, no stretched canvas, no scrolling.`)
          + (missing.length ? " Controls missing on some sizes: " + missing.slice(0, 5).join("; ") + "." : "")
          + (canvasOnly ? " The game draws everything on a canvas, so text inside it cannot be measured: look at the screenshots." : ""),
        bad.length || missing.length ? "Size the game from the window (not a fixed design size), keep every control and number inside the safe area at the smallest phone (320x568) and sideways, and use one layout rule for all sizes. Open Preview → Screen to look at each size." : "",
        rows.map(x => shot("size-" + x.d.id)))
    }
  }
  // Social mode: words in the page's HTML text (text drawn on the canvas cannot be read).
  const socialText = V.social?.probes.page?.text || ""
  const words = [...new Set([...socialText.matchAll(RESTRICTED)].map(m => m[1].toUpperCase()))]
  const it77 = report.items.find(i => i.id === "77")
  if (words.length) set("77", "FAIL", `Ran it with social=true: the page still shows ${words.map(w => auditor.swapFor(w) ? `${w} (use "${auditor.swapFor(w)}")` : w).join(", ")}.`, "Route these labels through the social wording switch.", [shot("social-mode")])
  else if (it77 && it77.verdict !== "FAIL") { it77.shots = [shot("social-mode")].filter(Boolean); it77.ran = true; it77.found += " Ran it with social=true: no restricted word in the page's HTML text (canvas text is in the screenshot)." }
  // Autoplay and bonus: one press must not bet (needs their positions in the driver notes).
  for (const [key, id, what] of [["autoplay", "104", "autoplay"], ["bonus", "31", "the bonus button"]]) {
    if (!S[key]) continue
    const p = of(C[key], "/wallet/play")
    set(id, p.length ? "FAIL" : "PASS", p.length ? `Ran it: one press of ${what} sent ${p.length} /wallet/play request(s) straight away.` : `Ran it: one press of ${what} sent no /wallet/play. The screenshot shows what opened.`,
      p.length ? "The first press must open a panel or confirmation that shows the cost; only the confirm may bet." : "Check the screenshot shows settings or a confirmation with the cost.", [shot(key + "-one-press")])
  }
  // Replay.
  {
    const fetched = replayCalls.filter(c => c.path.startsWith("/bet/replay/")), wallet = replayCalls.filter(c => c.wallet)
    const shots = [shot("replay-loaded"), shot("replay-after-play")]
    if (!fetched.length) set("171", "FAIL", "Ran it: opened a replay URL and the game never requested /bet/replay from the rgs_url it was given.", "With replay=true, GET {rgs_url}/bet/replay/{game}/{version}/{mode}/{event} and play that book.", shots)
    else if (wallet.length) set("171", "FAIL", `Ran it: the replay made ${wallet.length} wallet call(s) (${[...new Set(wallet.map(c => c.path))].join(", ")}). A replay has no session.`, "Make no wallet calls in replay mode.", shots)
    else set("171", "NEEDS A HUMAN", `Ran it: the replay of ${win.mode} event ${win.event} was fetched and no wallet call was made. Whether it plays correctly is in the screenshots.`, "Look at the two screenshots: a Play button first, then the finished round with its result left on screen and no betting controls.", shots)
    const text = (V.replay?.probes.page?.text || "") + " " + (V.replay?.probes.loaded?.text || "")
    const it172 = report.items.find(i => i.id === "172")
    if (fetched.length && it172) { it172.ran = true; it172.shots = shots.filter(Boolean); if (/1\.00/.test(text)) { it172.verdict = "PASS"; it172.found = "Ran it with amount=1000000 and currency=USD: the page shows 1.00." } else it172.found += " Ran it: 1.00 was not found in the page's HTML text; check the screenshots for the bet amount." }
    const small = V.replaySmall?.probes.page
    if (small) set("243", small.scrollW > small.innerW + 1 || small.scrollH > small.innerH + 1 ? "FAIL" : "NEEDS A HUMAN", small.scrollW > small.innerW + 1 || small.scrollH > small.innerH + 1 ? "Ran it: the replay is larger than the window at 400x225, so it scrolls." : "Ran it: the replay fits at 400x225 without scrolling.", "Check the screenshot: the replay is readable and its controls are usable at this size.", [shot("replay-400x225")])
  }
  // Outside hosts and console errors seen while running.
  const outside = [...new Map(result.visits.filter(v => v.name !== "bad").flatMap(v => v.outside).map(o => [o.url, o])).values()]
  if (outside.length) set("static", "FAIL", `Ran it: the game requested ${outside.length} outside URL(s): ${outside.slice(0, 4).map(o => o.url).join(", ")}.`, "Bundle these files into the build.")
  else { const it = report.items.find(i => i.id === "static"); if (it) { it.ran = true; if (it.verdict === "PASS") it.found += " Ran it: no outside requests." } }
  const errors = [...new Set(result.visits.filter(v => v.name !== "bad" && v.name !== "zero").flatMap(v => v.console))]
  report.items.push({ id: "console", section: "Also worth checking", title: "No console errors while playing", verdict: errors.length ? "AT RISK" : "PASS", ran: true, shots: [],
    found: errors.length ? `Ran it: ${errors.length} console error(s). First: ${errors[0]}` : "Ran it: no console errors during launch and play.", fix: errors.length ? "Open the game in Play with dev tools and clear these." : "", evidence: [] })
  report.ran = true
  report.ranAt = new Date().toISOString()
  report.betPlaced = plays.length > 0
  return auditor.store(report)
}
// Driver notes are optional. A missing or broken file means the defaults.
export const notesPath = gameId => `${gameId}/studio.audit.json`
function readNotes(gameId) { try { return JSON.parse(fs.readFileSync(ws.resolve(notesPath(gameId)), "utf8")) } catch { return {} } }
export const NOTES_TEMPLATE = JSON.stringify({
  "_help": "How the audit drives this game. Positions are fractions of the window: [0.5, 0.5] is the centre, [0.9, 0.9] is bottom-right. Delete what you do not need.",
  intro: [{ wait: 6000 }, { click: [0.5, 0.5] }, { wait: 1500 }],
  bet: { key: "Space" },
  waitAfterBet: 6000,
  autoplay: { click: [0.8, 0.92] },
  bonus: { click: [0.1, 0.92] },
}, null, 2)
export const shotFile = (gameId, name) => path.join(settings.DATA_DIR, "audits", gameId + "-shots", String(name).replace(/[^a-z0-9-]/gi, "") + ".png")
