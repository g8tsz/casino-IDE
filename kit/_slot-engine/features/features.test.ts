import { test } from "node:test"
import assert from "node:assert/strict"
import { cascade, expandSymbols, StickySymbols, seededRng } from "./index.ts"

// grids are reels[col][row]; 3 cols x 3 rows
const G = () => [["A", "B", "C"], ["W", "B", "C"], ["A", "A", "W"]]

test("cascade: gravity keeps order, refills the top, reports moves", () => {
  const r = cascade([["A", "B", "C"], ["D", "E", "F"]], [[0, 2], [0, 0]], { symbolWeights: { X: 1 }, rng: seededRng(1) })
  assert.deepEqual(r.reels, [["X", "X", "B"], ["D", "E", "F"]])
  assert.deepEqual(r.fill, [["X", "X"], []])
  assert.deepEqual(r.moves[0], [[1, 2]])
  assert.equal(r.removed, 2)
})
test("cascade: without weights refills from symbols present in the input", () => {
  const r = cascade([["A", "A"], ["B", "B"]], [[0, 0], [1, 0]], { rng: seededRng(7) })
  for (const s of r.fill.flat()) assert.ok(["A", "B"].includes(s as string))
})
test("cascade: ragged grid returns empty", () => {
  assert.deepEqual(cascade([["A"], ["B", "C"]], []).reels, [])
})

test("expand: column expands each distinct column once", () => {
  const r = expandSymbols([["W", "A", "W"], ["B", "B", "B"]], { symbol: "W" })
  assert.deepEqual(r.reels, [["W", "W", "W"], ["B", "B", "B"]])
  assert.equal(r.spans.length, 1)
  assert.deepEqual(r.spans[0], { row: 0, col: 0, rows: 3, cols: 1, symbol: "W" })
  assert.deepEqual(r.anchors, [[0, 0], [2, 0]])
  assert.equal(r.expandedCount, 1)
  assert.equal(r.changed, true)
})
test("expand: row, cross, replaceWith", () => {
  const row = expandSymbols(G(), { symbol: "W", mode: "row" })
  assert.deepEqual(row.anchors, [[0, 1], [2, 2]])
  assert.deepEqual(row.reels.map((c) => c[0]), ["W", "W", "W"])
  const cross = expandSymbols(G(), { symbol: "W", mode: "cross", replaceWith: "X" })
  assert.equal(cross.spans.length, 4)
  assert.equal(cross.reels[1]!.every((s) => s === "X"), true)
})
test("expand: block3x3 centred and pushed inside the edge; block2x2 from the top-left", () => {
  const g = Array.from({ length: 5 }, () => Array(4).fill("L"))
  g[0]![0] = "E"
  const b3 = expandSymbols(g, { symbol: "E", mode: "block3x3" })
  assert.deepEqual(b3.spans[0], { row: 0, col: 0, rows: 3, cols: 3, symbol: "E" })
  assert.equal(b3.expandedCount, 8)
  const g2 = Array.from({ length: 5 }, () => Array(4).fill("L"))
  g2[4]![3] = "E"
  const b2 = expandSymbols(g2, { symbol: "E", mode: "block2x2" })
  assert.deepEqual(b2.spans[0], { row: 2, col: 3, rows: 2, cols: 2, symbol: "E" })
})
test("expand: minCount, symbol none, unknown mode = cell, ragged grid", () => {
  const few = expandSymbols(G(), { symbol: "W", minCount: 3 })
  assert.equal(few.changed, false); assert.equal(few.anchors.length, 2); assert.deepEqual(few.reels, G())
  assert.equal(expandSymbols(G(), { symbol: 0 }).changed, false)
  const cell = expandSymbols(G(), { symbol: "W", mode: "weird" as never, replaceWith: "Q" })
  assert.equal(cell.expandedCount, 2)
  assert.ok(expandSymbols([["A"], []], { symbol: "A" }).error)
})

test("sticky: captured wild shows for the next `duration` spins, then expires", () => {
  const st = new StickySymbols({ stickySymbol: "W", duration: 2 })
  const s1 = st.do([["W", "A"], ["B", "B"]])
  assert.deepEqual(s1.stickyPositions, [[0, 0]])
  const s2 = st.do([["A", "A"], ["B", "B"]])
  assert.equal(s2.reels[0]![0], "W")
  const s3 = st.do([["A", "A"], ["B", "B"]])
  assert.equal(s3.reels[0]![0], "W")
  const s4 = st.do([["A", "A"], ["B", "B"]])
  assert.equal(s4.reels[0]![0], "A")
  assert.equal(s4.stickyCount, 0)
})
test("sticky: duration 0 holds until reset; replaceWith; capture reads the landed grid", () => {
  const st = new StickySymbols({ stickySymbol: "W", replaceWith: "SW" })
  st.do([["W", "A"]])
  for (let i = 0; i < 5; i++) assert.equal(st.do([["A", "A"]]).reels[0]![0], "SW")
  const r = st.reset(); assert.equal(r.changed, true)
  assert.equal(st.do([["A", "A"]]).reels[0]![0], "A")
})
test("sticky: captureOnDo off captures only with capture(); positions sorted by column then row", () => {
  const st = new StickySymbols({ stickySymbol: "W", captureOnDo: false })
  assert.equal(st.do([["W", "W"], ["W", "A"]]).stickyCount, 0)
  const c = st.capture([["A", "W"], ["W", "A"]])
  assert.deepEqual(c.stickyPositions, [[1, 0], [0, 1]])
})
