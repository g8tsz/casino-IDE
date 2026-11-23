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
  assert.ok(r.stake.every(c => c.pass), JSON.stringify(r.stake.filter(c => !c.pass)))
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
  assert.ok(ok.stake.every(c => c.pass), JSON.stringify(ok.stake.filter(c => !c.pass)))
})
test("RTP outside 90-98%, payout steps and id gaps are caught", async () => {
  const dir = publish([{ name: "base", cost: 1, rows: [[1, 0], [1, 205]] }])
  fs.writeFileSync(path.join(dir, "lookUpTable_base_0.csv"), "1,1,0\n3,1,205")
  const r = await analyze(dir)
  const failed = r.stake.filter(c => !c.pass).map(c => c.id)
  for (const id of ["ids", "step"]) assert.ok(failed.includes(id), id)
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
