// Backend checks that need no API key: math numbers, path safety, routing, pricing.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
process.env.CASINO_STUDIO_DATA = fs.mkdtempSync(path.join(os.tmpdir(), "cs-test-"))
const { analyze } = await import("../server/mathstats.mjs")
const ws = await import("../server/workspace.mjs")
const ledger = await import("../server/ledger.mjs")
const chat = await import("../server/ai/chat.mjs")
const { validate, TOOLS } = await import("../server/ai/tools.mjs")

function publish(modes) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-math-"))
  fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ modes: modes.map(m => ({ name: m.name, cost: m.cost, events: `books_${m.name}.jsonl.zst`, weights: `lookUpTable_${m.name}_0.csv` })) }))
  for (const m of modes) {
    fs.writeFileSync(path.join(dir, `lookUpTable_${m.name}_0.csv`), m.rows.map((r, i) => `${i},${r[0]},${r[1]}`).join("\n"))
    fs.writeFileSync(path.join(dir, `books_${m.name}.jsonl.zst`), "x")
  }
  return dir
}
test("RTP, max win and hit rate come from the lookup table", async () => {
  // 70% pay 0, 20% pay 2x, 10% pay 5.6x -> RTP 0.96
  const r = await analyze(publish([{ name: "base", cost: 1, rows: [[70, 0], [20, 200], [10, 560]] }]))
  const m = r.modes[0]
  assert.ok(Math.abs(m.rtp - 0.96) < 1e-9)
  assert.equal(m.maxWin, 5.6)
  assert.ok(Math.abs(m.hitRate - 0.3) < 1e-9)
  assert.ok(r.stake.every(c => c.pass || c.id === "sims"), JSON.stringify(r.stake.filter(c => !c.pass)))
})
test("a bought mode divides by its cost, and a wide RTP gap fails the spread check", async () => {
  const r = await analyze(publish([{ name: "base", cost: 1, rows: [[70, 0], [20, 200], [10, 560]] }, { name: "bonus", cost: 100, rows: [[1, 9000], [1, 9400]] }]))
  assert.ok(Math.abs(r.modes[1].rtp - 0.92) < 1e-9)
  assert.equal(r.stake.find(c => c.id === "spread").pass, false)
})
test("Engine's file-format rules: names, cost, plain integers, a mode that never pays", async () => {
  const dir = publish([{ name: "Base Game!", cost: 0.5, rows: [[1, 0], [1, 200]] }, { name: "dead", cost: 1, rows: [[5, 0], [0, 500]] }])
  fs.writeFileSync(path.join(dir, "lookUpTable_Base Game!_0.csv"), "0,1,0\n1, 1,96.5")
  const r = await analyze(dir)
  const failed = r.stake.filter(c => !c.pass).map(c => c.id + ":" + (c.mode || ""))
  for (const id of ["mode-name-format:", "cost:Base Game!", "weights:Base Game!", "pays:dead"]) assert.ok(failed.includes(id), id + " not in " + failed)
  const ok = await analyze(publish([{ name: "base", cost: 1, rows: [[70, 0], [0, 999990], [20, 200], [10, 560]] }]))   // weight 0 rows are allowed
  assert.ok(ok.stake.every(c => c.pass || c.id === "sims"), JSON.stringify(ok.stake.filter(c => !c.pass)))
})
test("RTP outside 96.0-96.7%, payout steps and id gaps are caught", async () => {
  const dir = publish([{ name: "base", cost: 1, rows: [[1, 0], [1, 205]] }])
  fs.writeFileSync(path.join(dir, "lookUpTable_base_0.csv"), "1,1,0\n3,1,205")
  const r = await analyze(dir)
  const failed = r.stake.filter(c => !c.pass).map(c => c.id)
  for (const id of ["ids", "step"]) assert.ok(failed.includes(id), id)
})
test("Engine risk classes: tails, CVaR and tail liability lower the caps; a huge max win leaves no template", async () => {
  // 1 in 1,000 rounds pays 500,000x: RTP is 500 per bet, far outside the band, but the risk figures are what is tested.
  const r = await analyze(publish([{ name: "base", cost: 1, rows: [[999, 0], [1, 50_000_000]] }]))
  const fail = r.risk.classes.filter(c => c.fail).map(c => c.id).sort()
  assert.deepEqual(fail, ["cvar", "etl", "payout", "std", "tail"])
  assert.equal(r.risk.failed, 5); assert.equal(r.risk.exposure, 1e6)
  assert.equal(r.risk.largestTemplate, 2)                              // 500,000x x $2 is the most under a $1,000,000 cap
  const none = await analyze(publish([{ name: "base", cost: 1, rows: [[999, 0], [1, 300_000_000]] }]))   // 3,000,000x
  assert.equal(none.risk.viable, false)
  assert.equal(none.stake.find(c => c.id === "template").pass, false)
  assert.equal(none.stake.find(c => c.id === "max-payout").pass, false)
  assert.equal(r.stake.find(c => c.id === "rtp-band").pass, false)
  const calm = await analyze(publish([{ name: "base", cost: 1, rows: [[70, 0], [20, 200], [10, 560]] }]))
  assert.equal(calm.risk.failed, 0); assert.equal(calm.risk.largestTemplate, 1000)
})
test("paths outside the workspace are refused", () => {
  assert.throws(() => ws.resolve("../outside.txt"))
  assert.throws(() => ws.resolve("a/../../x"))
  assert.ok(ws.resolve("some-game/math/index.ts").startsWith(ws.root()))
})
test("cost uses the model's prices, cached input included", () => {
  const usd = ledger.cost("claude-opus-5-5", { in: 1e6, out: 1e6, cacheRead: 1e6, cacheWrite: 0 })
  assert.ok(Math.abs(usd - 24.2) < 1e-9)
  assert.equal(ledger.cost("no-such-model", { in: 1, out: 1 }), null)
})
test("Auto routes by the kind of job", () => {
  assert.equal(chat.route("auto", null, "tune the RTP of the bonus mode").kind, "math")
  assert.equal(chat.route("auto", null, "run the approval audit on this game").kind, "audit")
  assert.equal(chat.route("auto", "math", "anything").kind, "math")
  assert.equal(chat.route("gpt-5", null, "x").model, "gpt-5")
})
test("tool inputs are validated before they run", () => {
  const write = TOOLS.find(t => t.name === "write_file")
  assert.equal(validate(write, { path: "a.txt", contents: "x", reason: "why" }), null)
  assert.ok(validate(write, { path: "a.txt", contents: "x" }))                 // a change must say why
  assert.ok(validate(write, { path: "a.txt", reason: "why" }))
  assert.ok(validate(write, { path: 5, contents: "x", reason: "why" }))
  assert.ok(validate(write, { path: "a", contents: "x", reason: "why", extra: 1 }))
})

// ---- Engine currency table ----
const cur = await import("../app/js/currencies.js")
test("amounts are shown the way Engine's table says", () => {
  assert.equal(cur.example("USD"), "$10.00"); assert.equal(cur.example("JPY"), "¥10"); assert.equal(cur.example("CAD"), "CA$10.00")
  assert.equal(cur.example("BTC"), "10.000000 BTC"); assert.equal(cur.example("USDT"), "10.00 USDT"); assert.equal(cur.example("DKK"), "10.00 kr")
  assert.equal(cur.example("XSC"), "10.00 SC"); assert.equal(cur.example("XGC"), "10.00 GC"); assert.equal(cur.example("KWD"), "KD10.000")
  assert.equal(cur.example("NOPE"), "10.00 NOPE")                    // unknown code: shown after the amount
  assert.equal(Object.keys(cur.CURRENCIES).length, 85); assert.equal(Object.keys(cur.LANGUAGES).length, 17)
})

// ---- changes are shown before they happen; chats are saved ----
const { prepareChange } = await import("../server/ai/tools.mjs")
const settingsMod = await import("../server/settings.mjs")
test("a proposed edit carries before and after, and a bad edit is refused before asking", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cs-ws-"))
  settingsMod.save({ workspace: dir })
  fs.writeFileSync(path.join(dir, "a.txt"), "one\ntwo\nthree\n")
  const c = await prepareChange("edit_file", { path: "a.txt", old_text: "two", new_text: "TWO", reason: "r" })
  assert.equal(c.before, "one\ntwo\nthree\n"); assert.equal(c.after, "one\nTWO\nthree\n"); assert.equal(c.isNew, false)
  await assert.rejects(prepareChange("edit_file", { path: "a.txt", old_text: "nope", new_text: "x" }))
  const n = await prepareChange("write_file", { path: "new/b.txt", contents: "hi" })
  assert.equal(n.isNew, true); assert.equal(n.before, "")
  assert.equal(await prepareChange("run_command", { command: "dir" }), null)
})
test("accept, accept with edits, and send back with a note", async () => {
  const dir = settingsMod.load().workspace
  const run = async answer => {
    const events = []
    const p = chat.runToolCall({ name: "edit_file", input: { path: "a.txt", old_text: "one", new_text: "ONE", reason: "Capitalise the first line." }, emit: ev => { events.push(ev); if (ev.type === "approval") setTimeout(() => chat.approve(ev.id, answer), 5) } })
    return { result: await p, events }
  }
  let r = await run({ ok: false, note: "use 1 instead" })
  assert.ok(r.result.error); assert.match(r.result.text, /use 1 instead/)
  assert.equal(fs.readFileSync(path.join(dir, "a.txt"), "utf8"), "one\ntwo\nthree\n")           // nothing written
  const ap = r.events.find(e => e.type === "approval")
  assert.equal(ap.reason, "Capitalise the first line."); assert.ok(ap.change.before.includes("one")); assert.ok(ap.change.after.includes("ONE"))
  r = await run({ ok: true, contents: "mine\ntwo\nthree\n" })
  assert.match(r.result.text, /edited your change/)
  assert.equal(fs.readFileSync(path.join(dir, "a.txt"), "utf8"), "mine\ntwo\nthree\n")
  fs.writeFileSync(path.join(dir, "a.txt"), "one\n")
  r = await run({ ok: true })
  assert.equal(fs.readFileSync(path.join(dir, "a.txt"), "utf8"), "ONE\n")
})
test("a chat is saved to disk and comes back", async () => {
  const events = []
  await chat.send({ chatId: "test-project", text: "hello there", model: "claude-opus-5-5" }, ev => events.push(ev))
  assert.ok(events.some(e => e.type === "error"))                    // no key in the test
  const file = path.join(process.env.CASINO_STUDIO_DATA, "chats", "test-project.json")
  // Regression: ISSUE-005 - a message that never reached a model must not be saved into the conversation.
  assert.deepEqual(JSON.parse(fs.readFileSync(file, "utf8")).view, [])
  chat.history("test-project").push({ role: "user", text: "kept" })
  chat.reset("test-project"); assert.ok(!fs.existsSync(file)); assert.deepEqual(chat.history("test-project"), [])
})

// ---- books, named outcomes, stale tables, compact tool results ----
const booksMod = await import("../server/books.mjs")
test("event types are read from books, and outcomes are named from the table", async () => {
  const dir = publish([{ name: "base", cost: 1, rows: [[70, 0], [20, 200], [9, 2000], [1, 500000]] }])
  fs.writeFileSync(path.join(dir, "books_base.jsonl"), [0, 200, 2000, 500000].map((p, i) => JSON.stringify({ id: i, payoutMultiplier: p, events: [{ type: "reveal" }, ...(p ? [{ type: "winInfo" }] : []), { type: "finalWin" }] })).join("\n"))
  const t = await booksMod.eventTypes(path.join(dir, "books_base.jsonl"))
  assert.deepEqual(t.types.map(x => x.type).sort(), ["finalWin", "reveal", "winInfo"]); assert.equal(t.books, 4)
  const o = await booksMod.outcomes(dir, "base")
  assert.deepEqual(o.find(x => x.label.startsWith("Max win")).bookIds, [3])
  assert.deepEqual(o.find(x => x.label === "No win").bookIds, [0])
  assert.deepEqual(o.find(x => x.label === "10x to 100x").bookIds, [2])
})
test("a published table that no longer matches the latest simulation is flagged", async () => {
  const lib = fs.mkdtempSync(path.join(os.tmpdir(), "cs-lib-")), pub = path.join(lib, "publish_files")
  fs.mkdirSync(pub); fs.mkdirSync(path.join(lib, "lookup_tables"))
  fs.writeFileSync(path.join(pub, "index.json"), JSON.stringify({ modes: [{ name: "base", cost: 1, events: "books_base.jsonl.zst", weights: "lookUpTable_base_0.csv" }] }))
  fs.writeFileSync(path.join(pub, "books_base.jsonl.zst"), "x")
  fs.writeFileSync(path.join(pub, "lookUpTable_base_0.csv"), "0,70,0\n1,20,200\n2,10,560")
  fs.writeFileSync(path.join(lib, "lookup_tables", "lookUpTable_base.csv"), "0,1,0\n1,1,200\n2,1,560")
  assert.equal((await analyze(pub)).stake.find(c => c.id === "stale").pass, true)
  fs.writeFileSync(path.join(lib, "lookup_tables", "lookUpTable_base.csv"), "0,1,0\n1,1,300\n2,1,560")      // re-simulated: payouts moved
  assert.equal((await analyze(pub)).stake.find(c => c.id === "stale").pass, false)
})
test("tool results stay small: long files stop at 400 lines and say how to get the rest", async () => {
  const { execute } = await import("../server/ai/tools.mjs")
  const dir = settingsMod.load().workspace
  fs.writeFileSync(path.join(dir, "long.txt"), Array.from({ length: 1000 }, (_, i) => "line " + (i + 1)).join("\n"))
  const whole = await execute("read_file", { path: "long.txt" })
  assert.match(whole, /600 more lines \(file has 1000\)/); assert.ok(!whole.includes("line 401\n"))
  const part = await execute("read_file", { path: "long.txt", start_line: 900, end_line: 905 })
  assert.equal(part.split("\n").length, 6); assert.match(part, /^900\tline 900/)
})

// ---- studio wiki and video captions ----
const wikiMod = await import("../server/wiki.mjs")
test("a wiki page is planned, saved, indexed, logged, found and linted", async () => {
  const dir = settingsMod.load().workspace
  const p = await wikiMod.plan({ title: "Zero-win rounds", type: "concept", body: "A 0x round is closed by play. See [[End round]] and [[Missing Page]].", tags: "rgs, rule" })
  assert.equal(p.isNew, true); assert.match(p.path, /_studio-wiki\/wiki\/concepts\/Zero-win rounds\.md$/); assert.match(p.after, /^---\ntype: concept\ntitle: Zero-win rounds\nstatus: developing/)
  fs.mkdirSync(path.dirname(path.join(dir, p.path)), { recursive: true }); fs.writeFileSync(path.join(dir, p.path), p.after)
  await wikiMod.afterSave(p, "0x rounds need no end-round call")
  const q = await wikiMod.plan({ title: "End round", type: "concept", body: "Only for rounds still active.", tags: "" })
  fs.writeFileSync(path.join(dir, q.path), q.after); await wikiMod.afterSave(q, "when to call it")
  const index = fs.readFileSync(path.join(dir, "_studio-wiki/wiki/index.md"), "utf8")
  assert.match(index, /## Concepts\n- \[\[End round\]\]: when to call it\n- \[\[Zero-win rounds\]\]/)
  assert.match(fs.readFileSync(path.join(dir, "_studio-wiki/wiki/log.md"), "utf8"), /added \[\[End round\]\] \(concept\)\n- .* added \[\[Zero-win rounds\]\]/)
  assert.match(await wikiMod.hot(), /\[\[End round\]\]: when to call it/)
  assert.equal((await wikiMod.search("zero win round closed"))[0].name, "Zero-win rounds")
  const page = await wikiMod.read("End round")
  assert.deepEqual(page.backlinks.map(b => b.name), ["Zero-win rounds"])
  const lint = await wikiMod.lint()
  assert.deepEqual(lint.dead.map(d => d.link), ["Missing Page"]); assert.ok(lint.orphans.includes("Zero-win rounds")); assert.ok(!lint.orphans.includes("End round"))
  const again = await wikiMod.plan({ title: "zero-win rounds", type: "concept", body: "Updated.", tags: "" })
  assert.equal(again.isNew, false); assert.equal(again.path, p.path)            // same page, whatever the letter case
})
test("captions become timestamped lines without repeats", async () => {
  const { captionsToText } = await import("../server/video.mjs")
  const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello <c>there</c>\n\n00:00:03.000 --> 00:00:05.000\nHello there\n\n00:01:10.500 --> 00:01:12.000\nBig win\n"
  assert.equal(captionsToText(vtt), "[0:01] Hello there\n[1:10] Big win")
  assert.equal(captionsToText(vtt, 60), "[1:10] Big win")
})

test("prompt optimizer: free hints and the cases that never call a model", async () => {
  const po = await import("../server/ai/promptopt.mjs")
  const vague = po.hints("could you please fix it, the spin button is broken somewhere in the game and needs a change")
  assert.ok(vague.some(s => s.includes("fix it")))
  assert.ok(vague.some(s => s.includes("Name the file")))
  assert.ok(vague.length <= 3)
  assert.ok(po.hints("thanks, can you add a sound to the win counter").some(s => s.includes("Courtesy")))
  assert.deepEqual(po.hints("Set base RTP in spore-kingdom/math/index.ts to 96.5% and rerun the publish."), [])
  assert.deepEqual(po.hints("*fix it please, send as typed"), [])
  assert.deepEqual(po.hints("short"), [])
  assert.equal((await po.optimize({ text: "hi" })).skipped, true)
  assert.match((await po.optimize({ text: "*leave this message exactly as it is" })).reason, /\*/)
  // No keys in the test data folder (and none in the environment here): it says so instead of calling out.
  if (!process.env.ANTHROPIC_API_KEY && !process.env.OPENAI_API_KEY) assert.match((await po.optimize({ text: "make the reels spin faster in the base game" })).reason, /API key/)
})

test("layers: detect from the game's files, save writes the manifest and runtime, uploads are checked", async () => {
  const work = ws.root()
  const layers = await import("../server/layers.mjs")
  const g = "layers-demo"
  fs.mkdirSync(path.join(work, g, "frontend"), { recursive: true }); fs.mkdirSync(path.join(work, g, "math"))
  fs.writeFileSync(path.join(work, g, "frontend", "index.html"), "<html><head><title>x</title></head><body></body></html>")
  fs.writeFileSync(path.join(work, g, "math", "index.ts"), 'const REELS = 6\nconst ROWS = 5\nnew GameSymbol({ id: "H1", pays: {} })\nnew GameSymbol({ id: "W", properties: { isWild: true } })\nnew GameSymbol({ id: "L1" })')
  const r = await layers.read(g)
  assert.equal(r.saved, false); assert.equal(r.connected, false)
  assert.deepEqual(r.detected.symbols.map(s => s.id + ":" + s.tier), ["H1:high", "W:special", "L1:low"])
  assert.equal(r.detected.reels, 6); assert.equal(r.detected.rows, 5)
  const saved = await layers.save(g, r.manifest)
  assert.equal(saved.saved, true)
  const js = fs.readFileSync(path.join(work, g, "frontend", "layers", "layers.js"), "utf8")
  assert.match(js, /^window\.STUDIO_LAYERS = \{/)
  const up = await layers.upload({ game: g, layer: "background", slot: "far", name: "sky.png", data: Buffer.from("png").toString("base64") })
  assert.equal(up.file, "background/far.png")
  await layers.upload({ game: g, layer: "background", slot: "far", name: "sky.webp", data: Buffer.from("webp").toString("base64") })
  assert.deepEqual(fs.readdirSync(path.join(work, g, "frontend", "layers", "background")), ["far.webp"])
  await assert.rejects(layers.upload({ game: g, layer: "music", slot: "base", name: "x.png", data: "eA==" }), /music takes/)
  await assert.rejects(layers.upload({ game: g, layer: "nope", slot: "a", name: "a.png", data: "eA==" }), /Unknown layer/)
  const plan = await layers.connectPlan(g)
  assert.match(plan.after, /<script src="layers\/layers.js"><\/script>\n<\/head>/)
  await layers.connect(g)
  assert.equal((await layers.read(g)).connected, true)
})

test("spend: periods, every day of the last 30, cache savings and CSV", () => {
  const before = ledger.summary({ period: "all" }).total.requests
  ledger.record({ provider: "claude", model: "claude-sonnet-5-5", usage: { in: 1000, out: 500, cacheRead: 100000, cacheWrite: 0 }, kind: "chat", game: "demo" })
  const s = ledger.summary({ period: "7d", tz: new Date().getTimezoneOffset() })
  assert.equal(s.days.length, 30)
  assert.equal(ledger.summary({ period: "all" }).total.requests, before + 1)
  assert.ok(s.selected.requests >= 1 && s.selected.saved > 0)
  assert.ok(s.byGame.demo.requests >= 1)
  assert.ok(s.today.requests >= 1)
  assert.match(ledger.csv().split("\n")[0], /^t,provider,model/)
  assert.equal(ledger.summary({ period: "bogus" }).period, "month")
})
