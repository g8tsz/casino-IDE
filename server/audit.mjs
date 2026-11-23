// Pre-submission audit: Engine's approval checklist as code checks over a game's frontend and math files.
// Verdicts follow the checklist: PASS, FAIL, AT RISK, NEEDS A HUMAN, N/A. A code check never claims more than it saw:
// anything that only a run or a person can settle is AT RISK or NEEDS A HUMAN with what to do.
import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import * as ws from "./workspace.mjs"
import * as settings from "./settings.mjs"
import { analyze } from "./mathstats.mjs"
import { eventTypes } from "./books.mjs"
import { CURRENCIES, SOCIAL_CURRENCIES, LANGUAGES, example } from "../app/js/currencies.js"
import { DEVICES } from "../app/js/devices.js"

const TEXT_EXT = new Set([".html", ".htm", ".js", ".mjs", ".ts", ".svelte", ".jsx", ".tsx", ".css", ".json"])
// Engine's restricted phrases for social mode (Jurisdiction requirements) with their replacements. Only these are
// banned; every other word is fine. "paytable" is added because it contains "pay".
export const SOCIAL_SWAPS = [["at the cost of", "for"], ["be awarded to player's accounts", "appear in player's accounts"], ["bet", "play"], ["bet/s", "play/s"],
  ["betting", "play / playing"], ["bets", "plays"], ["bonus buy", "bonus / feature"], ["bought", "instantly triggered"], ["buy", "play"], ["buy bonus", "get bonus"],
  ["cash", "coins"], ["cost of", "can be played for"], ["credit", "balance"], ["currency", "token"], ["deposit", "get coins"], ["fund", "balance"], ["gamble", "play"],
  ["money", "coins"], ["paid", "won"], ["paid out", "win"], ["pay", "win"], ["pay out", "win / won"], ["payer", "winner"], ["pays", "wins"], ["pays out", "won"],
  ["place your bets", "come and play / join in the game"], ["purchase", "play"], ["rebet", "respin"], ["stake", "play amount"], ["total bet", "total play"],
  ["wager", "play"], ["withdraw", "redeem"], ["win feature", "play feature"], ["paytable", "win table"], ["pay table", "win table"]]
const RESTRICTED = [...new Set(SOCIAL_SWAPS.map(([w]) => w.replace("bet/s", "bets").replace("player's", "player.s")))]
export const swapFor = word => SOCIAL_SWAPS.find(([w]) => w === String(word).toLowerCase())?.[1] || ""
const TITLE_BAN = /megaways|x-?ways|enhanced|boosted|\brtp\b|\d\d(\.\d+)?\s*%|gates of|bonanza|olympus|\brush\b|kraken|waylanders/i

async function loadFiles(dir) {
  const files = []
  for await (const abs of ws.walk(dir, { exts: TEXT_EXT, maxFiles: 1500 })) {
    let st; try { st = await fsp.stat(abs) } catch { continue }
    if (st.size > 12 * 1024 * 1024) continue
    let text = await fsp.readFile(abs, "utf8")
    // Embedded art and fonts are not code: drop them before scanning.
    text = text.replace(/data:[a-z0-9.+/-]+;base64,[A-Za-z0-9+/=]+/gi, "data:(embedded)")
    const lines = text.split("\n")
    if (lines.some(l => l.length > 200_000)) continue        // still a bundle of data
    files.push({ rel: ws.rel(abs), ext: path.extname(abs).toLowerCase(), lines, text })
  }
  return files
}

export async function audit(gameId) {
  const info = ws.gameInfo(gameId)
  const report = { game: gameId, at: new Date().toISOString(), ran: false, items: [], counts: {}, math: null }
  const frontendAbs = info.frontend ? ws.resolve(info.frontend) : null
  const files = frontendAbs ? await loadFiles(frontendAbs) : []
  const math = info.publish ? await analyze(ws.resolve(info.publish), settings.load().funRules) : null
  report.math = math ? { dir: info.publish, modes: math.modes.map(m => ({ name: m.name, cost: m.cost, rtp: m.rtp, maxWin: m.maxWin })) } : null

  const find = (re, { max = 6, exts = null } = {}) => {
    const hits = []
    for (const f of files) {
      if (exts && !exts.includes(f.ext)) continue
      for (let i = 0; i < f.lines.length && hits.length < max; i++) {
        if (re.test(f.lines[i])) hits.push({ file: f.rel, line: i + 1, text: f.lines[i].trim().slice(0, 200) })
      }
      if (hits.length >= max) break
    }
    return hits
  }
  const near = (hit, re, span = 8) => {
    const f = files.find(x => x.rel === hit.file); if (!f) return false
    for (let i = Math.max(0, hit.line - 1 - span); i < Math.min(f.lines.length, hit.line + span); i++) if (re.test(f.lines[i])) return true
    return false
  }
  const add = (id, section, title, verdict, found, fix, evidence = []) =>
    report.items.push({ id, section, title, verdict, found, fix: fix || "", evidence: evidence.slice(0, 8) })

  if (!frontendAbs) {
    add("setup", "Pre-checks", "Game has a frontend", "FAIL", "No frontend/index.html in this game folder.", "Build the frontend into <game>/frontend.")
    return finish(report)
  }
  const allText = files.map(f => f.text).join("\n")
  const html = files.filter(f => f.ext === ".html" || f.ext === ".htm")
  const index = html.find(f => /(^|\/)frontend\/index\.html$/.test(f.rel)) || html[0]

  // ---------- Pre-checks ----------
  const auth = find(/wallet\/authenticate/), rgs = find(/rgs_url/), sess = find(/sessionID/)
  const hardHosts = find(/https?:\/\/[a-z0-9.-]*(rgs|stake-engine|stakeengine|engine\.io)[a-z0-9.-]*/i).filter(h => !/example\.|docs|github/.test(h.text))
  const scheme = find(/startsWith\(\s*['"`]http|\^https\?|['"`]https:\/\/['"`]\s*\+|`https:\/\/\$\{|https?:\\\/\\\//)
  if (!auth.length) add("181", "Pre-checks", "Authenticates with the RGS on launch", "FAIL", "No call to /wallet/authenticate found.", "Call POST {rgs_url}/wallet/authenticate with the URL's sessionID on load.")
  else if (!rgs.length || !sess.length) add("181", "Pre-checks", "Authenticates with the RGS on launch", "FAIL", `authenticate is called but ${!rgs.length ? "rgs_url" : "sessionID"} is never read from the URL.`, "Take the host from the rgs_url param and the session from sessionID.", auth)
  else if (hardHosts.length) add("181", "Pre-checks", "Authenticates with the RGS on launch", "FAIL", "A hardcoded RGS host is in the build.", "Remove it; every RGS request must use rgs_url.", hardHosts)
  else if (!scheme.length) add("181", "Pre-checks", "Authenticates with the RGS on launch", "AT RISK", "authenticate uses rgs_url, but no code adds https:// when rgs_url arrives as a bare host.", "Prefix https:// when rgs_url has no scheme. Settle it by launching with rgs_url=<bare host>.", [...auth, ...rgs].slice(0, 4))
  else add("181", "Pre-checks", "Authenticates with the RGS on launch", "PASS", "authenticate is called against rgs_url with sessionID, scheme is added when missing, no hardcoded host.", "", [...auth.slice(0, 2), ...scheme.slice(0, 1)])

  add("274", "Pre-checks", "Fails correctly with an invalid rgs_url", hardHosts.length ? "FAIL" : "NEEDS A HUMAN",
    hardHosts.length ? "A hardcoded host could be reached when rgs_url is wrong." : "Needs a run: code reading cannot show what the player sees.",
    hardHosts.length ? "Remove the hardcoded host." : "In Play, launch with rgs_url=example.com: a clear connection error must show, not an endless spinner.", hardHosts)

  const play = find(/wallet\/play/)
  const playBody = play.filter(h => near(h, /amount/) && near(h, /mode/))
  add("183", "Pre-checks", "Pressing bet sends a play request", !play.length ? "FAIL" : playBody.length ? "PASS" : "AT RISK",
    !play.length ? "No call to /wallet/play found." : playBody.length ? "/wallet/play is sent with amount and mode." : "/wallet/play is called but amount/mode were not seen next to it.",
    !play.length ? "Send POST {rgs_url}/wallet/play with { sessionID, amount, mode }." : playBody.length ? "" : "Check the play body has sessionID, amount (micro-units) and mode.", play)

  const loader = find(/stake[\s-]?engine|powered by stake|engine-?loader/i).filter(h => !/^\s*(\/\/|\/\*|\*|<!--)/.test(h.text) && !/docs|github\.com|stakeengine\.github/.test(h.text))
  add("275", "Pre-checks", "No Stake Engine loader", loader.length ? "AT RISK" : "PASS",
    loader.length ? "Stake Engine wording is in the build. It fails if a player can see it." : "No Stake Engine loader wording or files found.",
    loader.length ? "Remove the old loader, or confirm these lines are never shown." : "", loader)

  // ---------- Compliance ----------
  const title = index ? (/<title[^>]*>([^<]*)<\/title>/i.exec(index.text)?.[1] || "").trim() : ""
  add("213", "Compliance", "Title avoids restricted terms", !title ? "AT RISK" : TITLE_BAN.test(title) ? "FAIL" : "PASS",
    !title ? "No <title> found in index.html." : `Title: "${title}"` + (TITLE_BAN.test(title) ? ` contains a restricted term ("${TITLE_BAN.exec(title)[0]}").` : ""),
    !title ? "Set the game title in <title>." : TITLE_BAN.test(title) ? "Rename the game; also check the logo and loading screen." : "Also check the logo art and loading screen by eye.")
  add("217", "Compliance", "No offensive or inappropriate content", "NEEDS A HUMAN", "Artwork can only be judged by eye.", "Look through symbols, backgrounds and characters: nothing hateful, sexual, gory or illegal, and no minors.")
  add("253", "Compliance", "Distinct from existing titles", "NEEDS A HUMAN", "Only a person can compare with existing games.", "Check title, logo, main character, theme, mechanic and presentation against well-known slots: two or more close matches fails.")

  // ---------- Bet levels ----------
  const levels = find(/betLevels/), defLevel = find(/defaultBetLevel/)
  const hardBets = find(/\[\s*0?\.\d+\s*,\s*0?\.\d+\s*,\s*[\d.]+\s*,\s*[\d.]+/).filter(h => /bet|stake|level/i.test(h.text))
  add("242", "Bet levels", "Uses every bet parameter from authenticate", !levels.length ? "FAIL" : !defLevel.length ? "FAIL" : hardBets.length ? "AT RISK" : "PASS",
    !levels.length ? "betLevels from authenticate is never read." : !defLevel.length ? "defaultBetLevel is never read: the game cannot open on the RGS default." : hardBets.length ? "betLevels is read, but a hardcoded bet list is also in the code." : "betLevels and defaultBetLevel are read from authenticate.",
    !levels.length || !defLevel.length ? "Take minBet, maxBet, stepBet, defaultBetLevel and betLevels from the authenticate response." : hardBets.length ? "Make sure the hardcoded list is never used once authenticate answers. Settle it by rewriting betLevels in a run." : "",
    [...levels.slice(0, 2), ...defLevel.slice(0, 2), ...hardBets.slice(0, 2)])
  const active = find(/round\??\.active|activeRound|round\??\.amount|resumeRound|restoreBet/i)
  const restore = find(/round\??\.amount|restoreBet|setBet\([^)]*round/i)
  add("187", "Bet levels", "An active round restores its bet amount", !active.length ? "FAIL" : restore.length ? "PASS" : "AT RISK",
    !active.length ? "No handling of an unfinished round (round.active) found." : restore.length ? "The open round's amount is used to set the bet." : "The round is resumed, but round.amount was not seen being applied to the bet.",
    !active.length ? "When authenticate returns round.active, resume it and set the bet to round.amount." : restore.length ? "" : "Set the selected bet to round.amount and keep it after the round ends.", [...restore, ...active].slice(0, 4))

  // ---------- Currency ----------
  const intl = find(/style\s*:\s*['"`]currency['"`]/)
  const intlUnsafe = intl.filter(h => !near(h, /catch|USDT|XSC|length\s*[!=]==?\s*3|fallback/i, 14))
  const dollar = find(/['"`>]\$\s?\d|['"`]\$['"`]\s*\+|\+\s*['"`]\$['"`]|`\$\$\{/).filter(h => !/jquery|\$\(/i.test(h.text))
  const decimals = find(/\bJPY\b|decimals\s*:/).length
  add("219", "Currency", "Supports and displays currencies correctly", intlUnsafe.length ? "FAIL" : dollar.length ? "AT RISK" : decimals ? "PASS" : "AT RISK",
    intlUnsafe.length ? "Intl.NumberFormat with style 'currency' has no fallback: it throws on USDT and other non-3-letter codes." : dollar.length ? "A fixed \"$\" is written next to an amount." : decimals ? "A per-currency table drives the formatter and no fixed \"$\" was found." : "No per-currency decimals were found (JPY has 0, BTC has 6).",
    intlUnsafe.length ? "Wrap it in try/catch with a code-suffix fallback (\"10.00 USDT\"), or use the kit's currency module." : dollar.length ? "Format every amount through the currency formatter." : decimals ? "Still look at USD, EUR, CAD, MXN, JPY, USDT, BTC in Play." : "Use a currency table for symbol, decimals and position.",
    [...intlUnsafe, ...dollar].slice(0, 6))
  // Engine's full currency list: which codes the game's own table knows, and whether unknown codes have a fallback.
  {
    const codes = Object.keys(CURRENCIES)
    const known = codes.filter(c => new RegExp(`(^|[^A-Za-z])${c}\\s*['"\`]?\\s*:`).test(allText))
    const it = report.items.find(i => i.id === "219")
    if (it && known.length >= 3) {
      const missing = codes.filter(c => !known.includes(c))
      const fallback = find(/symbolAfter|\?\?\s*\{[^}]*symbol|\|\|\s*\{[^}]*symbol|unknown currenc|fallback/i).length > 0
      // Decimals that differ from Engine's table are the usual review failure (JPY with decimals, BTC with 2).
      const wrong = []
      for (const c of known) {
        const m = new RegExp(`(^|[^A-Za-z])${c}\\s*['"\`]?\\s*:\\s*\\{[^}]*decimals\\s*:\\s*(\\d)`).exec(allText)
        if (m && Number(m[2]) !== CURRENCIES[c][1]) wrong.push(`${c} has ${m[2]}, Engine shows ${CURRENCIES[c][1]} (${example(c)})`)
      }
      it.found += ` The game's currency table covers ${known.length} of Engine's ${codes.length} codes` + (missing.length ? ` (not listed: ${missing.slice(0, 8).join(", ")}${missing.length > 8 ? ", …" : ""})` : "") + "."
      if (wrong.length) { it.found += ` Decimals that differ from Engine's table: ${wrong.slice(0, 6).join("; ")}.`; if (it.verdict === "PASS") { it.verdict = "AT RISK"; it.fix = "Match Engine's decimals per currency, or confirm with Stake that a different rule was agreed for this game. Load the engine-rgs-api skill for the table." } }
      if (missing.length && !fallback && it.verdict === "PASS") { it.verdict = "AT RISK"; it.fix = "Unknown or unlisted codes must still display: show the code after the amount with 2 decimals (see the engine-rgs-api skill)." }
    }
  }
  add("273", "Currency", "Sub-cent payouts display correctly", "NEEDS A HUMAN", "Needs a run with a small bet.", "Force a 0.1x win on the lowest bet: the win must show extra decimals, not 0.00 or 0.01.")

  // ---------- RGS requests ----------
  const end = find(/wallet\/end-round|end-round|endRound/i)
  const endCond = end.filter(h => near(h, /payoutMultiplier\s*>\s*0|\.active|win\w*\s*>\s*0|payout\w*\s*>\s*0|if\s*\(\s*!?\w*(win|payout|active)/i, 12))
  add("221", "RGS requests", "Zero-win rounds send no end-round", !end.length ? "FAIL" : endCond.length ? "PASS" : "AT RISK",
    !end.length ? "No /wallet/end-round call found: winning rounds would never be closed." : endCond.length ? "end-round is sent behind a win / active-round condition." : "end-round is called, but no win condition was seen around it.",
    !end.length ? "Send end-round after every round that pays more than 0x." : endCond.length ? "" : "Only send end-round when the play response says round.active (a win). A 0x round is already closed by /wallet/play.", end)
  const balCheck = find(/balance\w*\s*<\s*\w|<\s*=?\s*\w*balance|insufficient|not enough|canAfford|hasEnough/i).filter(h => !/ERR_IPB/.test(h.text))
  const ipb = find(/ERR_IPB/)
  add("222", "RGS requests", "Insufficient balance sends no play request", balCheck.length ? "PASS" : ipb.length ? "FAIL" : "FAIL",
    balCheck.length ? "A balance check runs before betting." : ipb.length ? "Only the RGS reply ERR_IPB is handled: the play request still goes out." : "No balance check before betting was found.",
    balCheck.length ? "Confirm it also guards the Space bar, autoplay and bonus buys with the mode's real cost." : "Compare balance with bet x mode cost before sending /wallet/play and tell the player.", [...balCheck, ...ipb].slice(0, 4))

  // ---------- Front end ----------
  const keys = find(/addEventListener\(\s*['"`]key(down|up|press)['"`]|onkeydown/)
  const space = find(/['"`]Space['"`]|['"`] ['"`]\s*[=)]|keyCode\s*===?\s*32|which\s*===?\s*32|Spacebar/)
  const spacePrevent = space.filter(h => near(h, /preventDefault/, 10))
  add("228", "Front end", "Space bar places a bet", !space.length ? "FAIL" : spacePrevent.length ? "PASS" : "AT RISK",
    !space.length ? "No Space key handling found." : spacePrevent.length ? "Space is handled and preventDefault() is called." : "Space is handled, but preventDefault() was not seen: the page may scroll.",
    !space.length ? "Bind Space on window/document to the same action as the bet button." : spacePrevent.length ? "Confirm it works without first clicking the canvas." : "Call preventDefault() in the Space handler.", [...space, ...keys].slice(0, 4))
  const overflow = find(/overflow\s*:\s*hidden/, { exts: [".html", ".htm", ".css"] })
  add("227", "Front end", "Main frame doesn't scroll", overflow.length ? "PASS" : "AT RISK",
    overflow.length ? "overflow: hidden is set in the page styles." : "No overflow: hidden on html/body was found.",
    overflow.length ? "Check at 1024x576, 400x225, 800x450 and 425x812 in Play." : "Add html, body { margin: 0; overflow: hidden; height: 100%; }.", overflow.slice(0, 2))
  const auto = find(/auto[-_ ]?(play|spin|bet)/i)
  const autoConfirm = auto.filter(h => near(h, /confirm|modal|panel|menu|popup|dialog|picker|options/i, 15))
  add("104", "Front end", "Autoplay needs a confirmation step", !auto.length ? "N/A" : autoConfirm.length ? "PASS" : "AT RISK",
    !auto.length ? "No autoplay in the code." : autoConfirm.length ? "Autoplay opens a panel/confirmation before it starts." : "Autoplay exists, but no panel or confirmation was seen next to it.",
    !auto.length ? "" : autoConfirm.length ? "Confirm by pressing autoplay once: no play request may be sent." : "Open a settings/confirm panel on the first press.", auto.slice(0, 4))
  const costly = (math?.modes || []).filter(m => m.cost > 2)
  const buyConfirm = find(/confirm/i).filter(h => near(h, /buy|bonus|cost|mode|feature/i, 12))
  add("31", "Front end", "High-cost modes need confirmation", !math ? "AT RISK" : !costly.length ? "N/A" : buyConfirm.length ? "PASS" : "FAIL",
    !math ? "No math files found, so the modes are unknown." : !costly.length ? "No mode costs more than 2x." : buyConfirm.length ? `${costly.length} mode(s) above 2x (${costly.map(m => m.name + " " + m.cost + "x").join(", ")}); a confirmation is in the code.` : `${costly.map(m => m.name + " " + m.cost + "x").join(", ")}: no confirmation found.`,
    !math ? "Publish the math, then re-run." : !costly.length ? "" : buyConfirm.length ? "Confirm each one shows its cost before betting." : "Add a confirmation that states the cost, or a toggle that shows the new cost per bet.", buyConfirm.slice(0, 4))
  const audio = find(/new Audio\(|AudioContext|Howl\(|\.play\(\)|createBufferSource|createOscillator/)
  const mute = find(/mute|soundOn|soundEnabled|sfxEnabled|musicEnabled|setVolume|\.volume\s*=|gain\.value/i)
  add("107", "Front end", "Sound can be turned off", !audio.length ? "N/A" : mute.length ? "NEEDS A HUMAN" : "FAIL",
    !audio.length ? "No audio code found." : mute.length ? "A mute/volume setting exists. Whether every sound obeys it needs ears." : "Audio plays but no mute or volume control was found.",
    !audio.length ? "" : mute.length ? "Mute, then play a win, a bonus and a big win: nothing may sound." : "Add a visible sound control that every audio source goes through.", [...mute.slice(0, 3), ...audio.slice(0, 2)])

  // ---------- Game rules ----------
  if (math?.modes.length) {
    const want = [...new Set(math.modes.filter(m => m.rtp).map(m => (m.rtp * 100).toFixed(2)))]
    const shown = [...new Set([...allText.matchAll(/(\d{2}\.\d{1,3})\s*%/g)].map(m => Number(m[1]).toFixed(2)))]
    const rtpWord = find(/\bRTP\b|return to player/i)
    const missing = want.filter(w => !shown.includes(w))
    const maxes = [...new Set(math.modes.map(m => m.maxWin))]
    // The number may be written out ("50,000x") or built from a constant (MAX_WIN = 50000).
    const maxMissing = maxes.filter(x => !new RegExp(`(^|[^\\d.])${Math.round(x).toLocaleString("en-US").replace(/,/g, "[,_]?")}(?![\\d.])`).test(allText))
    const verdict = !rtpWord.length ? "FAIL" : missing.length ? "FAIL" : maxMissing.length ? "AT RISK" : "PASS"
    add("25", "Game rules", "RTP and max win are stated", verdict,
      !rtpWord.length ? "RTP is not mentioned in the build." : missing.length ? `Math RTP ${want.join("%, ")}% but the build shows ${shown.length ? shown.slice(0, 6).join("%, ") + "%" : "no percentage"}. Missing: ${missing.join("%, ")}%.` : maxMissing.length ? `RTP matches the math. Max win ${maxMissing.map(x => x.toLocaleString("en-US") + "x").join(", ")} was not found as text.` : `RTP ${want.join("%, ")}% and max win ${maxes.map(x => x.toLocaleString("en-US") + "x").join(", ")} are in the build and match the math.`,
      verdict === "PASS" ? "Confirm they are listed per mode on the rules page." : "State RTP and max win per mode in the rules, taken from the lookup tables.", rtpWord.slice(0, 3))
    const side = math.modes.filter(m => m.cost !== 1)
    const costMissing = side.filter(m => !new RegExp(`\\b${String(m.cost).replace(".", "\\.")}\\s*[x×]`, "i").test(allText))
    add("27", "Game rules", "Every mode has a description and cost", !side.length ? "N/A" : costMissing.length ? "AT RISK" : "NEEDS A HUMAN",
      !side.length ? "Only the base mode exists." : costMissing.length ? `Cost not found as text for: ${costMissing.map(m => m.name + " (" + m.cost + "x)").join(", ")}.` : `Every mode cost (${side.map(m => m.cost + "x").join(", ")}) appears in the build.`,
      !side.length ? "" : "Each mode needs what it does and its cost on the rules page, matching index.json.")
  } else {
    add("25", "Game rules", "RTP and max win are stated", "AT RISK", "No math files to compare with.", "Publish the math, then re-run the audit.")
    add("27", "Game rules", "Every mode has a description and cost", "AT RISK", "No math files to compare with.", "Publish the math, then re-run the audit.")
  }
  add("24", "Game rules", "Every symbol's payout is shown", "NEEDS A HUMAN", "The paytable has to be compared with the math by a person (or the AI deep review).", "Open the rules: every paying symbol listed with its pays, matching the math.")
  add("26", "Game rules", "Win combinations are explained", "NEEDS A HUMAN", "Wording check.", "Rules explain how wins form (lines, ways, clusters, scatters, cascades, multipliers) as the game really pays.")
  const free = find(/free\s?spins?|freespin|free games?|bonus round/i)
  add("29", "Game rules", "Free games and re-triggers are explained", free.length ? "NEEDS A HUMAN" : "N/A", free.length ? "The game has free games / a bonus round." : "No free games found in the build.", free.length ? "Rules say what triggers them, how many are awarded, and how re-triggers work." : "", free.slice(0, 2))
  const guideWords = ["autoplay", "sound", "space"].filter(w => !new RegExp(w, "i").test(allText))
  add("235", "Game rules", "Every control is explained", guideWords.length ? "AT RISK" : "NEEDS A HUMAN", guideWords.length ? `The build never mentions: ${guideWords.join(", ")}.` : "A controls guide may exist; it has to be compared with the buttons.", "The rules need an interaction guide covering every button the player can press.")
  const points = [["malfunction voids", /malfunction\s+voids/i], ["internet connection", /internet connection/i], ["reload to finish rounds", /reload/i],
    ["expected return over many plays", /expected return|over many (plays|rounds|spins)/i], ["display is illustrative", /illustrative/i], ["settled by the Remote Game Server", /remote game server/i]]
  const lacking = points.filter(([, re]) => !re.test(allText)).map(([n]) => n)
  add("185", "Game rules", "General disclaimer is present", lacking.length === points.length ? "FAIL" : lacking.length ? "AT RISK" : "PASS",
    lacking.length === points.length ? "No disclaimer text found." : lacking.length ? "Disclaimer is missing: " + lacking.join("; ") + "." : "All six disclaimer points are present.",
    lacking.length ? "Add the standard disclaimer to the rules (the kit's rules boilerplate has it)." : "", find(/malfunction/i).slice(0, 1))
  const mystery = find(/mystery/i)
  add("266", "Game rules", "Mystery Mode chances are accurate", mystery.length ? "NEEDS A HUMAN" : "N/A", mystery.length ? "The build mentions a mystery feature." : "No Mystery Mode in the build or the math.", mystery.length ? "Every chance shown must equal the lookup-table odds." : "", mystery.slice(0, 2))

  // ---------- Responsive ----------
  add("193", "Responsive", "Laptop 1024x576", "NEEDS A HUMAN", "Layout has to be looked at.", "Play at 1024x576: every control visible, nothing overlapping, a bet can be placed.")
  add("195", "Responsive", "Popout S 400x225 and L 800x450", "NEEDS A HUMAN", "Layout has to be looked at.", "Play at 400x225 and 800x450: readable text, reachable controls.")
  add("194", "Responsive", "Mobile 425x812", "NEEDS A HUMAN", "Layout has to be looked at.", "Play at 425x812 with touch: all controls work.")
  add("phones", "Responsive", `Every popular phone, tablet and popout size (${DEVICES.length}): nothing cut off, the same controls everywhere`, "NEEDS A HUMAN",
    "Most play is on phones. This is measured when the audit plays the game (Run it too).", `Run the playing audit: it opens the game at ${DEVICES.map(d => `${d.w}x${d.h}`).join(", ")} with touch and checks for cut-off numbers and controls, overlaps, tiny text, small tap targets, a stretched board and scrolling.`)
  const viewport = index ? /<meta[^>]+name=["']viewport["'][^>]*>/i.exec(index.text)?.[0] || "" : ""
  const noZoom = /user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b/i.test(viewport)
  const touch = find(/touch-action\s*:\s*(none|manipulation)/)
  add("223", "Responsive", "Double-tap zoom is disabled on mobile", noZoom || touch.length ? "PASS" : "FAIL",
    noZoom ? "Viewport meta stops zooming." : touch.length ? "touch-action stops double-tap zoom." : viewport ? `Viewport is "${viewport.slice(0, 140)}": width=device-width alone still zooms on iOS.` : "No viewport meta found.",
    noZoom || touch.length ? "" : 'Use <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no"> and touch-action: none on the game surface.', touch.slice(0, 1))

  // ---------- Language ----------
  const lang = find(/[?&'"`]lang['"`]?|get\(\s*['"`]lang['"`]\)/)
  const fallback = lang.filter(h => near(h, /['"`]en['"`]/, 12))
  add("239", "Language", "English is supported", "NEEDS A HUMAN", "Text has to be read on screen.", `With lang=en: no keys like ui.bet_button, no undefined, NaN or {placeholder} anywhere, including rules and modals. Engine can send ${Object.keys(LANGUAGES).join(", ")}, an empty value, or anything else: unsupported ones must fall back to English.`)
  add("240", "Language", "Invalid languages don't break the display", !lang.length ? "PASS" : fallback.length ? "PASS" : "AT RISK",
    !lang.length ? "The game never reads lang, so it is always English." : fallback.length ? "lang is read with an 'en' fallback." : "lang is read, but no fallback to 'en' was seen.",
    !lang.length || fallback.length ? "" : "Fall back to English for unknown codes and missing keys. Settle it with lang=zz.", lang.slice(0, 3))

  // ---------- Social ----------
  const social = find(/[?&'"`.]social\b|socialCasino/)
  const words = new Map()
  const wordRe = new RegExp(`\\b(${RESTRICTED.map(w => w.replace(/ /g, "\\s+")).join("|")})\\b`, "gi")
  for (const f of files) {
    for (let i = 0; i < f.lines.length; i++) {
      // Comments and the social swap table itself (pairs of "restricted", "replacement") are not player text.
      if (/^\s*(\/\/|\/\*|\*|<!--)/.test(f.lines[i]) || /^\s*\[\s*(['"`]).*\1\s*,\s*(['"`]).*\2\s*\]\s*,?\s*$/.test(f.lines[i])) continue
      // Player-facing text only: quoted strings with a space or capitals, and HTML text between tags.
      const chunks = [...f.lines[i].matchAll(/(['"`])((?:(?!\1)[^\\]|\\.){2,120})\1|>([^<>{}]{2,160})</g)].map(m => m[2] || m[3] || "")
      for (const c of chunks) {
        if (!/[A-Z ]/.test(c) || /^[\w./-]+$/.test(c) && c === c.toLowerCase() || /[=;{}()]|\/\/|\.(js|css|png|json)/.test(c)) continue
        for (const m of c.matchAll(wordRe)) {
          const w = m[1].toUpperCase().replace(/\s+/g, " ")
          if (!words.has(w)) words.set(w, { file: f.rel, line: i + 1, text: c.trim().slice(0, 120) })
        }
      }
    }
  }
  const socialMap = find(/play amount|total play|get bonus|symbol wins|win table|socialText|socialWord|toSocial/i)
  add("77", "Social mode", "All text uses social wording", !social.length ? "FAIL" : !words.size ? "PASS" : socialMap.length ? "AT RISK" : "FAIL",
    !social.length ? "The social param is never read." : !words.size ? "No restricted words found in player-facing text." : `Restricted words in the build: ${[...words.keys()].map(w => swapFor(w) ? `${w} (use "${swapFor(w)}")` : w).join(", ")}.` + (socialMap.length ? " A social word swap exists; each of these has to go through it." : " No social word swap was found."),
    !social.length ? "Read social=true (and config.jurisdiction.socialCasino) and switch to social wording." : !words.size ? "" : "Route every label through the social wording switch (kit: social wording module). Check them in Play with Social on.", [...words.values()].slice(0, 8))
  const sc = find(/\bXSC\b|\bXGC\b/)
  add("78", "Social mode", "SC and GC currencies, no \"$\"", sc.length ? "PASS" : "FAIL", sc.length ? "XSC / XGC are handled by the formatter." : "XSC / XGC are not handled anywhere.", sc.length ? "Look at it in Play with currency XSC and XGC: amounts read \"10.00 SC\" / \"10.00 GC\"." : "Add XSC -> \"SC\" and XGC -> \"GC\" suffix formats.", sc.slice(0, 2))
  {
    const it = report.items.find(i => i.id === "78")
    const lacking = SOCIAL_CURRENCIES.filter(c => !new RegExp(`\\b${c}\\b`).test(allText))
    if (it && sc.length && lacking.length) it.found += ` Engine also sends ${lacking.join(", ")} for sweeps play (shown as SC); the game does not name ${lacking.length > 1 ? "them" : "it"}, so they rely on the unknown-code fallback.`
  }
  const badModes = (math?.modes || []).filter(m => m.name.split(/[_\s-]+/).some(t => ["bet", "buy", "bought", "pay", "wager", "stake", "cash", "money", "purchase", "gamble"].includes(t.toLowerCase())))
  add("225", "Social mode", "Mode names use social wording", !math ? "AT RISK" : badModes.length ? "AT RISK" : "PASS",
    !math ? "No math files to read mode names from." : badModes.length ? `Mode names with restricted words: ${badModes.map(m => m.name).join(", ")}. They fail if shown to the player as-is.` : "No restricted words in the mode names.",
    badModes.length ? "Show a social-safe label for these modes everywhere, replay included." : "")
  // ---------- Replay ----------
  const replay = find(/bet\/replay/), replayParam = find(/[?&'"`]replay\b/)
  add("171", "Replay", "Replay URLs load and play the event", !replay.length ? "FAIL" : "NEEDS A HUMAN",
    !replay.length ? "No call to /bet/replay found." : "The replay endpoint is called. Playing it has to be watched.",
    !replay.length ? "With replay=true, GET {rgs_url}/bet/replay/{game}/{version}/{mode}/{event} and play it with no wallet calls." : "Open a replay: it loads, shows Play, plays the round, makes no wallet calls and offers no real play.", [...replay, ...replayParam].slice(0, 3))
  const amountParam = find(/get\(\s*['"`]amount['"`]\)|[?&]amount=|params\.amount|query\.amount/)
  add("172", "Replay", "Optional parameters are applied", !replay.length ? "FAIL" : amountParam.length ? "PASS" : "AT RISK",
    !replay.length ? "No replay support." : amountParam.length ? "The amount param is read for the replay." : "The amount URL param was not seen being read.",
    amountParam.length ? "" : "Read currency, lang and amount from the replay URL and show the bet.", amountParam.slice(0, 2))
  const again = find(/replay again|play again|watch again|replayAgain|restartReplay/i)
  add("173", "Replay", "The replay can be watched again", !replay.length ? "FAIL" : again.length ? "PASS" : "AT RISK", !replay.length ? "No replay support." : again.length ? "A play-again control exists." : "No play-again control was found.", again.length ? "" : "Add a Replay / Play Again control that restarts the same event.", again.slice(0, 2))
  const costMult = find(/costMultiplier/)
  add("174", "Replay", "Bet cost and multiplier are shown", !replay.length ? "FAIL" : costMult.length ? "PASS" : "FAIL", !replay.length ? "No replay support." : costMult.length ? "costMultiplier from the replay is used." : "costMultiplier is never read: the real cost cannot be shown.", costMult.length ? "Check the replay shows bet and real cost (amount x costMultiplier)." : "Show bet and, above 1x, the multiplier and real cost.", costMult.slice(0, 2))
  add("188", "Replay", "The replay has no restricted words", replay.length ? "NEEDS A HUMAN" : "FAIL", replay.length ? "Has to be read on screen." : "No replay support.", "Open a replay with social=true&currency=XSC and read all its text.")
  add("243", "Replay", "Replays work at popout S (400x225)", replay.length ? "NEEDS A HUMAN" : "FAIL", replay.length ? "Has to be looked at." : "No replay support.", "Open a replay at 400x225: loads, plays, controls usable.")

  // ---------- Operator switches from authenticate (config.jurisdiction) ----------
  {
    const flags = [["disabledAutoplay", "autoplay", auto.length > 0], ["disabledSpacebar", "the Space bar", space.length > 0], ["disabledBuyFeature", "feature buys", costly.length > 0],
      ["disabledTurbo", "turbo", find(/turbo|quick\s?spin|fast\s?play/i).length > 0], ["disabledFullscreen", "fullscreen", find(/requestFullscreen|fullscreen/i).length > 0]]
    const applies = flags.filter(f => f[2]), unread = applies.filter(f => !find(new RegExp(f[0])).length)
    const shows = ["displayRTP", "displayNetPosition", "displaySessionTimer", "minimumRoundDuration"].filter(f => !find(new RegExp(f)).length)
    add("jurisdiction", "RGS requests", "Operator switches from authenticate are honoured", !applies.length ? "N/A" : unread.length ? "AT RISK" : "PASS",
      !applies.length ? "The game has none of the features an operator can switch off." : unread.length ? `config.jurisdiction is not read for: ${unread.map(f => `${f[0]} (${f[1]})`).join(", ")}. An operator that turns one of these off would still get it.` : `The game reads ${applies.map(f => f[0]).join(", ")}.`,
      (unread.length ? "Hide or disable each feature when its flag in the authenticate response is true. " : "") + (shows.length ? `Also not read anywhere: ${shows.join(", ")}. Not a numbered guideline, but operators in regulated markets set them.` : ""),
      find(/jurisdiction/).slice(0, 3))
  }

  // ---------- Also worth checking ----------
  const ext = find(/(src|href)\s*=\s*["']https?:\/\/|@import\s+(url\()?["']?https?:\/\/|fonts\.googleapis|cdn\.jsdelivr|cdnjs\.|unpkg\.com|googletagmanager|google-analytics/i, { max: 10 })
    .filter(h => !/w3\.org|rel=["']canonical/.test(h.text))
  add("static", "Also worth checking", "Static files only, no outside hosts", ext.length ? "FAIL" : "PASS", ext.length ? "The build loads from outside hosts." : "No scripts, styles or fonts are loaded from outside hosts.", ext.length ? "Bundle these files into the build." : "", ext)
  const mb = info.frontendBytes / 1024 / 1024
  add("size", "Also worth checking", "Frontend is under 15 MB", mb < 15 ? "PASS" : "FAIL", `frontend/ is ${mb.toFixed(1)} MB.`, mb < 15 ? "" : "Re-encode music (Vorbis q1) and move unused art out of frontend/.")
  if (math) {
    const failed = math.stake.filter(c => !c.pass)
    add("math", "Also worth checking", "Math files pass the Stake checks", failed.length ? "FAIL" : "PASS",
      failed.length ? failed.map(c => (c.mode ? c.mode + ": " : "") + c.label + (c.detail ? " (" + c.detail + ")" : "")).join("; ") : `${math.stake.length} checks pass across ${math.modes.length} mode(s).`,
      failed.length ? "Open the Maths panel for this game." : "")
  } else add("math", "Also worth checking", "Math files pass the Stake checks", "FAIL", "No published math (index.json) found for this game.", "Run the math and publish it from the Maths panel.")
  // Every event type in the books must be handled by the frontend, or that part of a round silently does not show.
  if (math && info.publish) {
    let index = null; try { index = JSON.parse(fs.readFileSync(path.join(ws.resolve(info.publish), "index.json"), "utf8")) } catch {}
    const seen = new Map(); let unread = null
    for (const m of index?.modes || []) {
      const r = await eventTypes(path.join(ws.resolve(info.publish), m.events))
      if (r.error) { unread = r.error; continue }
      for (const t of r.types) seen.set(t.type, [...(seen.get(t.type) || []), m.name])
    }
    if (seen.size) {
      const missing = [...seen.keys()].filter(t => !new RegExp(`['"\`]${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}['"\`]`).test(allText) && !new RegExp(`\\b${t}\\s*[:(]`).test(allText))
      add("events", "Also worth checking", "Every book event is handled by the frontend", missing.length ? "AT RISK" : "PASS",
        missing.length ? `The books contain event types the frontend never names: ${missing.map(t => `${t} (${[...new Set(seen.get(t))].join(", ")})`).join("; ")}.` : `All ${seen.size} event types in the books (${[...seen.keys()].join(", ")}) appear in the frontend code.`,
        missing.length ? "Add a handler for each, or the player never sees that part of the round. Sampled from the first 4,000 books of each mode." : "")
    } else if (unread) add("events", "Also worth checking", "Every book event is handled by the frontend", "AT RISK", "The books could not be read: " + unread, "Re-publish the math (the kit's repack step fixes books Node cannot read).")
  }
  return finish(report)
}

export const store = report => finish(report)
function finish(report) {
  const counts = { PASS: 0, FAIL: 0, "AT RISK": 0, "NEEDS A HUMAN": 0, "N/A": 0 }
  for (const it of report.items) counts[it.verdict] = (counts[it.verdict] || 0) + 1
  report.counts = counts
  const dir = path.join(settings.DATA_DIR, "audits")
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, report.game + ".json"), JSON.stringify(report, null, 2))
  return report
}
export function last(gameId) {
  try { return JSON.parse(fs.readFileSync(path.join(settings.DATA_DIR, "audits", gameId + ".json"), "utf8")) } catch { return null }
}
export function markdown(r) {
  const c = r.counts, ev = it => it.evidence.map(e => `\`${e.file}:${e.line}\``).join(", ")
  const lines = [`# Engine review self-check: ${r.game}`, "", `${c.PASS} PASS · ${c.FAIL} FAIL · ${c["AT RISK"]} AT RISK · ${c["NEEDS A HUMAN"]} NEEDS A HUMAN · ${c["N/A"]} N/A. ${r.ran ? "Code reading plus a run on the local game server." : "Code reading only; the game was not run."}`, ""]
  for (const v of ["FAIL", "AT RISK"]) for (const it of r.items.filter(i => i.verdict === v)) {
    lines.push(`## [${it.id}] ${it.title}: ${v}`, `**Found:** ${it.found}${it.evidence.length ? " " + ev(it) : ""}`, `**Fix:** ${it.fix}`, "")
  }
  lines.push("## Full table", "", "| ID | Guideline | Verdict | Evidence |", "| --- | --- | --- | --- |")
  for (const it of r.items) lines.push(`| ${it.id} | ${it.title} | ${it.verdict} | ${(it.found + (it.evidence.length ? " " + ev(it) : "")).replace(/\|/g, "\\|")} |`)
  lines.push("", "## For a person to check", "")
  for (const it of r.items.filter(i => i.verdict === "NEEDS A HUMAN")) lines.push(`- [${it.id}] ${it.title}: ${it.fix}`)
  return lines.join("\n")
}
export const reviewPrompt = () => fs.readFileSync(new URL("./audit/engine-review-prompt.md", import.meta.url), "utf8")
