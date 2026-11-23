/**
 * Shared slot mechanics for local games (no dependencies, deterministic given the rng you pass).
 * Grids are reels[col][row] of symbol ids (strings or numbers). An empty symbol ("", 0, null) means "none".
 *
 *   cascade(reels, winPositions, opts)   tumbling reels: remove winners, gravity, refill from the top
 *   expandSymbols(reels, opts)           expanding symbols: column / row / cross / block2x2 / block3x3 / cell
 *   new StickySymbols(opts).do(reels)    sticky symbols across spins (sticky wilds, sticky respins)
 *
 * In a Slot Engine game: core's ctx.services.board.tumbleBoard() already does the cascade on the real board;
 * use expandSymbols / StickySymbols on getSymIds(board) and write the result back with board.setSymbol().
 * Behaviour follows the XGENIA node specs "Cascade The Reels", "Expand Symbols" and "Sticky Symbols".
 */
export type Sym = string | number
export type Grid = Sym[][]
export type Rng = () => number
const isNone = (s: Sym | null | undefined) => s === null || s === undefined || s === "" || s === 0 || s === "0"

function checkGrid(reels: unknown): reels is Grid {
  if (!Array.isArray(reels) || !reels.length || !Array.isArray(reels[0]) || !(reels[0] as unknown[]).length) return false
  const rows = (reels[0] as unknown[]).length
  return (reels as unknown[]).every((c) => Array.isArray(c) && c.length === rows)
}
const copy = (g: Grid): Grid => g.map((c) => c.slice())

/* ---------------- Cascade The Reels ---------------- */
export interface CascadeOptions {
  /** Weights for new symbols, e.g. {L1: 20, H1: 5}. Omitted: uniform over the unique symbols present in the input. */
  symbolWeights?: Record<string, number>
  rng?: Rng
}
export interface CascadeResult {
  reels: Grid
  /** per column, the new symbols dropped in from the top (top first) */
  fill: Sym[][]
  /** per column, where each surviving symbol moved: [fromRow, toRow] */
  moves: Array<Array<[number, number]>>
  removed: number
}
/** Removes the cells in winPositions ([col, row] pairs), lets the rest fall, and refills each column from the top. */
export function cascade(reels: Grid, winPositions: Array<[number, number]>, opts: CascadeOptions = {}): CascadeResult {
  if (!checkGrid(reels)) return { reels: [], fill: [], moves: [], removed: 0 }
  const rng = opts.rng ?? Math.random
  const rem = new Set(winPositions.map(([c, r]) => c + "," + r))
  let pick: () => Sym
  if (opts.symbolWeights && Object.keys(opts.symbolWeights).length) {
    const entries = Object.entries(opts.symbolWeights).filter(([, w]) => w > 0)
    const total = entries.reduce((a, [, w]) => a + w, 0)
    pick = () => { let x = rng() * total; for (const [s, w] of entries) { if ((x -= w) < 0) return s } return entries[entries.length - 1]![0] }
  } else {
    const uniq = [...new Set(reels.flat().filter((s) => !isNone(s)))]
    pick = () => uniq[Math.floor(rng() * uniq.length)]!
  }
  const rows = reels[0]!.length, out: Grid = [], fill: Sym[][] = [], moves: Array<Array<[number, number]>> = []
  let removed = 0
  reels.forEach((col, c) => {
    const keep: Array<[Sym, number]> = []
    col.forEach((s, r) => (rem.has(c + "," + r) ? removed++ : keep.push([s, r])))
    const n = rows - keep.length
    const nf = Array.from({ length: n }, pick)
    fill.push(nf)
    moves.push(keep.map(([, from], i) => [from, n + i]))
    out.push([...nf, ...keep.map(([s]) => s)])
  })
  return { reels: out, fill, moves, removed }
}

/* ---------------- Expand Symbols ---------------- */
export type ExpandMode = "column" | "row" | "cross" | "block2x2" | "block3x3" | "cell"
export interface ExpandOptions {
  symbol: Sym                // the symbol whose landed copies are anchors; none = nothing expands
  mode?: ExpandMode          // default "column"; unknown modes act as "cell"
  replaceWith?: Sym | null   // written into expanded cells; none = the symbol itself
  minCount?: number          // anchors needed before anything expands (default 1)
}
export interface Span { row: number; col: number; rows: number; cols: number; symbol: Sym }
export interface ExpandResult {
  reels: Grid
  spans: Span[]               // one rectangle per shape written, anchored at its top-left
  anchors: Array<[number, number]>   // [row, col] of every triggering cell (listed even when too few)
  expandedCount: number       // cells whose symbol changed
  changed: boolean
  error?: string
}
export function expandSymbols(reels: Grid, o: ExpandOptions): ExpandResult {
  if (!checkGrid(reels)) return { reels: [], spans: [], anchors: [], expandedCount: 0, changed: false, error: "empty or ragged grid" }
  const cols = reels.length, rows = reels[0]!.length
  const anchors: Array<[number, number]> = []
  if (!isNone(o.symbol)) for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) if (reels[c]![r] === o.symbol) anchors.push([r, c])
  const out = copy(reels)
  if (isNone(o.symbol) || anchors.length < Math.max(1, o.minCount ?? 1)) return { reels: out, spans: [], anchors, expandedCount: 0, changed: false }
  const write = isNone(o.replaceWith) ? o.symbol : (o.replaceWith as Sym)
  const mode: ExpandMode = (["column", "row", "cross", "block2x2", "block3x3", "cell"] as const).includes(o.mode as ExpandMode) ? o.mode! : o.mode === undefined ? "column" : "cell"
  const spans: Span[] = []
  let changedCells = 0
  const paint = (row: number, col: number, nr: number, nc: number) => {
    spans.push({ row, col, rows: nr, cols: nc, symbol: write })
    for (let c = col; c < col + nc; c++) for (let r = row; r < row + nr; r++) if (out[c]![r] !== write) { out[c]![r] = write; changedCells++ }
  }
  const clamp = (v: number, size: number, max: number) => Math.max(0, Math.min(v, max - size))
  if (mode === "column" || mode === "cross") for (const c of [...new Set(anchors.map(([, c]) => c))]) paint(0, c, rows, 1)
  if (mode === "row" || mode === "cross") for (const r of [...new Set(anchors.map(([r]) => r))]) paint(r, 0, 1, cols)
  if (mode === "block2x2") for (const [r, c] of anchors) paint(clamp(r, 2, rows), clamp(c, 2, cols), Math.min(2, rows), Math.min(2, cols))
  if (mode === "block3x3") for (const [r, c] of anchors) paint(clamp(r - 1, 3, rows), clamp(c - 1, 3, cols), Math.min(3, rows), Math.min(3, cols))
  if (mode === "cell") for (const [r, c] of anchors) paint(r, c, 1, 1)
  return { reels: out, spans, anchors, expandedCount: changedCells, changed: changedCells > 0 }
}

/* ---------------- Sticky Symbols ---------------- */
export interface StickyOptions {
  stickySymbol: Sym            // captured symbol; none = nothing is captured
  replaceWith?: Sym | null     // shown in sticky cells instead of the captured symbol
  duration?: number            // spins a sticky survives; 0 = until reset() (default 0)
  captureOnDo?: boolean        // default true
  tick?: boolean               // age stickies by one spin per evaluation (default true)
}
export interface StickyResult {
  reels: Grid
  stickyPositions: Array<[number, number]>   // [row, col], sorted by column then row
  stickyCount: number
  changed: boolean
  error?: string
}
interface Held { row: number; col: number; symbol: Sym; left: number }   // left = spins remaining (Infinity = until reset)
export class StickySymbols {
  private held: Held[] = []
  constructor(private o: StickyOptions) {}
  /** Merge the live stickies into the landed grid, age them, then (if captureOnDo) capture new ones. */
  do(reels: Grid): StickyResult { return this.run(reels, this.o.captureOnDo ?? true) }
  /** Same as do() but always captures, whatever captureOnDo says. Fire either do() or capture() for a spin, never both. */
  capture(reels: Grid): StickyResult { return this.run(reels, true) }
  reset(): StickyResult { const had = this.held.length > 0; this.held = []; return { reels: [], stickyPositions: [], stickyCount: 0, changed: had } }
  get state(): ReadonlyArray<Held> { return this.held }
  private run(landed: Grid, capture: boolean): StickyResult {
    if (!checkGrid(landed)) return { reels: [], stickyPositions: [], stickyCount: 0, changed: false, error: "empty or ragged grid" }
    const out = copy(landed)
    let changed = false
    // 1. write every live sticky into the grid
    for (const h of this.held) {
      if (h.col >= out.length || h.row >= out[0]!.length) continue
      const show = isNone(this.o.replaceWith) ? h.symbol : (this.o.replaceWith as Sym)
      if (out[h.col]![h.row] !== show) { out[h.col]![h.row] = show; changed = true }
    }
    // 2. age and drop the expired ones
    if (this.o.tick ?? true) { for (const h of this.held) h.left -= 1; this.held = this.held.filter((h) => h.left > 0) }
    // 3. capture from the landed grid (not the merged one), skipping cells already held
    if (capture && !isNone(this.o.stickySymbol)) {
      const dur = this.o.duration ?? 0
      for (let c = 0; c < landed.length; c++) for (let r = 0; r < landed[0]!.length; r++) {
        if (landed[c]![r] !== this.o.stickySymbol || this.held.some((h) => h.col === c && h.row === r)) continue
        this.held.push({ row: r, col: c, symbol: this.o.stickySymbol, left: dur > 0 ? dur : Infinity })
        changed = true
      }
    }
    const pos = this.held.map((h) => [h.row, h.col] as [number, number]).sort((a, b) => a[1] - b[1] || a[0] - b[0])
    return { reels: out, stickyPositions: pos, stickyCount: pos.length, changed }
  }
}

/** Slot Engine helper: symbol ids of a board (reels[col][row] of GameSymbol). */
export function symIds(reels: Array<Array<{ id: string }>>): string[][] { return reels.map((c) => c.map((s) => s.id)) }

/** Seeded rng (mulberry32) for tests and tools. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
