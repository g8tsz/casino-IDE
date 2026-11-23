/**
 * Game flow: draw -> cascades (core tumbleBoard) -> scatters -> free spins with sticky wilds.
 * Book events (amounts are x the bet; the frontend multiplies by the bet):
 *   reveal {board, padTop, anticipation, spinType}   clusterWin {wins:[{symbol, size, positions:[[reel,row]], win}], win, spinWin}
 *   tumble {removed:[[reel,row]], fill:{reel:[symbol...]}}   fsTrigger {spins, scatters}   fsSpin {spin, of}
 *   sticky {positions:[[row,col]]}   spinWin {amount}   fsEnd {total}   finalWin {amount}
 */
import { ClusterWinType, GameContext, Reels, SPIN_TYPE, SpinType } from "@slot-engine/core"
import { StickySymbols, symIds } from "../../../_slot-engine/features"
import type { GameModesType, SymbolsType, UserStateType } from "../index"

type Context = GameContext<GameModesType, SymbolsType, UserStateType>

/** Scatter rules live in the game since Slot Engine 0.4. */
const FREESPINS_BY_SCATTERS: Record<SpinType, Record<number, number>> = {
  [SPIN_TYPE.BASE_GAME]: { 4: 10, 5: 12, 6: 15 },
  [SPIN_TYPE.FREE_SPINS]: { 4: 5, 5: 5, 6: 5 },
}
const freespinsFor = (t: SpinType, n: number) => FREESPINS_BY_SCATTERS[t][Math.min(n, 6)] ?? 0
const anticipationTrigger = (t: SpinType) => Math.min(...Object.keys(FREESPINS_BY_SCATTERS[t]).map(Number)) - 1
const ev = (ctx: Context, type: string, data: Record<string, unknown>) => ctx.services.data.addBookEvent({ type, data })
const ids = (r: Reels) => r.map((c) => c.map((s) => s.id))

export function onHandleGameFlow(ctx: Context) {
  spin(ctx, null)
  ctx.services.wallet.confirmSpinWin()
  if (!ctx.state.triggeredMaxWin) checkFreespins(ctx)
  ev(ctx, "finalWin", { amount: Math.min(ctx.services.wallet.getCurrentWin(), ctx.config.maxWinX) })
}

/** One spin: draw, merge stickies (free spins), cascade until no win. */
function spin(ctx: Context, sticky: StickySymbols | null) {
  drawBoard(ctx)
  if (sticky) {
    const wild = ctx.config.symbols.get("W")!
    const res = sticky.do(symIds(ctx.services.board.getBoardReels()))
    for (const [row, col] of res.stickyPositions) ctx.services.board.setSymbol(col, row, wild)
    ctx.state.userData.stickyCount = res.stickyCount
  }
  markAnticipation(ctx)
  ev(ctx, "reveal", {
    board: ids(ctx.services.board.getBoardReels()), padTop: ids(ctx.services.board.getPaddingTop()),
    anticipation: ctx.services.board.getAnticipation(), spinType: ctx.state.currentSpinType,
  })
  if (sticky) ev(ctx, "sticky", { positions: sticky.state.map((h: { row: number; col: number }) => [h.row, h.col]) })
  cascades(ctx)
}

function drawBoard(ctx: Context) {
  const reels = ctx.services.board.getRandomReelset()
  const scatter = ctx.config.symbols.get("S")!
  const forceFs = ctx.state.currentResultSet.forceFreespins && ctx.state.currentSpinType === SPIN_TYPE.BASE_GAME
  const want = forceFs ? Number(ctx.services.rng.weightedRandom({ 4: 70, 5: 22, 6: 8 })) : 0
  for (let tries = 0; ; tries++) {
    ctx.services.board.resetBoard()
    if (forceFs) {
      const stops = ctx.services.board.getRandomReelStops(reels, ctx.services.board.getReelStopsForSymbol(reels, scatter), want)
      ctx.services.board.drawBoardWithForcedStops({ reels, forcedStops: stops })
    } else ctx.services.board.drawBoardWithRandomStops(reels)
    const [n] = ctx.services.board.countSymbolsOnBoard(scatter)
    const multi = ctx.services.board.isSymbolOnAnyReelMultipleTimes(scatter)
    if (multi) continue
    if (forceFs && n !== want) continue
    if (!forceFs && ctx.state.currentSpinType === SPIN_TYPE.BASE_GAME && n > anticipationTrigger(SPIN_TYPE.BASE_GAME)) continue
    break
  }
}

function markAnticipation(ctx: Context) {
  const [, perReel] = ctx.services.board.countSymbolsOnBoard(ctx.config.symbols.get("S")!)
  let count = 0
  ctx.services.board.getBoardReels().forEach((_, i) => {
    if (count >= anticipationTrigger(ctx.state.currentSpinType)) ctx.services.board.setAnticipationForReel(i, true)
    if ((perReel[i] ?? 0) > 0) count++
  })
}

/** Cascade the reels: pay every cluster, remove the winners, let symbols fall and refill, repeat. */
function cascades(ctx: Context) {
  const cluster = new ClusterWinType({ ctx, wildSymbol: { isWild: true } })
  let spinWin = 0
  while (true) {
    const { payout, winCombinations } = cluster.evaluateWins(ctx.services.board.getBoardReels()).getWins()
    if (payout <= 0) break
    spinWin += payout
    ev(ctx, "clusterWin", {
      wins: winCombinations.map((w: any) => ({ symbol: w.baseSymbol?.id ?? w.symbols[0]?.symbol?.id, size: w.symbols.length,
        positions: w.symbols.map((s: any) => [s.reelIndex, s.posIndex]), win: w.payout })),
      win: payout, spinWin,
    })
    ctx.services.wallet.addTumbleWin(payout)
    const removed = ctx.services.game.dedupeWinSymbols(winCombinations)
    const { newBoardSymbols } = ctx.services.board.tumbleBoard(removed)
    ev(ctx, "tumble", {
      removed: removed.map((s) => [s.reelIdx, s.rowIdx]),
      fill: Object.fromEntries(Object.entries(newBoardSymbols).map(([r, syms]) => [r, syms.map((s) => s.id)])),
    })
    if (ctx.services.wallet.getCurrentWin() >= ctx.config.maxWinX) { ctx.state.triggeredMaxWin = true; break }
  }
  if (spinWin) ev(ctx, "spinWin", { amount: spinWin })
}

function checkFreespins(ctx: Context) {
  const [n] = ctx.services.board.countSymbolsOnBoard(ctx.config.symbols.get("S")!)
  const spins = freespinsFor(SPIN_TYPE.BASE_GAME, n)
  if (spins <= 0) return
  if (["0", "basegame"].includes(ctx.state.currentResultSet.criteria)) {
    ctx.services.wallet.addSpinWin(-999_999_999)    // a cascade dropped in the trigger on a non-feature result set: reject this sim
    return
  }
  ctx.services.game.awardFreespins(spins)
  ctx.services.data.tag({ triggeredFS: true, scatters: n })
  ev(ctx, "fsTrigger", { spins, scatters: n })
  ctx.state.currentSpinType = SPIN_TYPE.FREE_SPINS
  const sticky = new StickySymbols({ stickySymbol: "W", duration: 0 })   // sticky wilds held for the whole feature
  let played = 0
  while (ctx.state.currentFreespinAmount > 0) {
    ctx.state.currentFreespinAmount--
    played++
    ev(ctx, "fsSpin", { spin: played, of: played + ctx.state.currentFreespinAmount })
    spin(ctx, sticky)
    ctx.services.wallet.confirmSpinWin()
    if (ctx.state.triggeredMaxWin) break
    const [m] = ctx.services.board.countSymbolsOnBoard(ctx.config.symbols.get("S")!)
    const extra = freespinsFor(SPIN_TYPE.FREE_SPINS, m)
    if (extra > 0) { ctx.services.game.awardFreespins(extra); ev(ctx, "fsRetrigger", { add: extra }) }
  }
  sticky.reset()
  ev(ctx, "fsEnd", { total: Math.min(ctx.services.wallet.getCurrentWin(), ctx.config.maxWinX) })
}
