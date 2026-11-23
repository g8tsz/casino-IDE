/**
 * __GAME_NAME__ - math (Slot Engine 0.4).
 *
 *   npm run math      simulate every mode, optimize the lookup tables to the target RTP, write analysis
 *   npm run publish   copy __build__/publish_files -> ../upload/Math (the folder you upload to Stake) and run the checks
 *
 * Starter game: 7 reels x 5 rows, cluster pays (5+ touching), cascades (core tumbleBoard), 4+ scatters award free
 * spins, sticky wilds during free spins (shared feature library), a 100x bonus buy. Change symbols, pays, reel weights,
 * the flow in src/flow.ts and the optimizer targets below; keep every pay a multiple of 0.1x.
 * Migration notes (0.3 -> 0.4): book IDs start at 0, scatter rules live in the game (src/flow.ts FREESPINS_BY_SCATTERS),
 * tag() replaces record(), runs need --slot-engine-run.
 */
import {
  GameMode, GameSymbol, InferGameType, ResultSet, SPIN_TYPE,
  createSlotGame, defineGameModes, defineSymbols, defineUserState,
} from "@slot-engine/core"
import { REEL_SETS } from "./src/reels"
import { onHandleGameFlow } from "./src/flow"

export const GAME_ID = "__GAME_ID__"
export const TARGET_RTP = 0.967
export const MAX_WIN_X = 10_000
export const BONUS_COST = 100
const REELS = 7, ROWS = 5

export const userState = defineUserState({ stickyCount: 0 })
export type UserStateType = typeof userState

/** Cluster pays by size (5..15+), x the bet. */
const pays = (base: number) => {
  const shape = [1, 1.25, 1.5, 2, 2.5, 4, 6, 10, 20, 40, 80]
  return Object.fromEntries(shape.map((m, i) => [5 + i, Math.round(base * m * 10) / 10 || 0.1]))
}
export const symbols = defineSymbols({
  S: new GameSymbol({ id: "S", properties: { isScatter: true } }),
  W: new GameSymbol({ id: "W", properties: { isWild: true } }),
  H1: new GameSymbol({ id: "H1", pays: pays(1.0) }),
  H2: new GameSymbol({ id: "H2", pays: pays(0.8) }),
  H3: new GameSymbol({ id: "H3", pays: pays(0.6) }),
  H4: new GameSymbol({ id: "H4", pays: pays(0.5) }),
  L1: new GameSymbol({ id: "L1", pays: pays(0.4) }),
  L2: new GameSymbol({ id: "L2", pays: pays(0.3) }),
  L3: new GameSymbol({ id: "L3", pays: pays(0.25) }),
  L4: new GameSymbol({ id: "L4", pays: pays(0.2) }),
})
export type SymbolsType = typeof symbols

const W = (base: string, fs: string) => ({ [SPIN_TYPE.BASE_GAME]: { [base]: 1 }, [SPIN_TYPE.FREE_SPINS]: { [fs]: 1 } })
const maxwinReels = { ...W("base", "maxwin"), evaluate: (ctx: any) => (ctx.state.currentResultSet.forceMaxWin ? { maxwin: 1 } : undefined) }

export const gameModes = defineGameModes({
  base: new GameMode({
    name: "base", cost: 1, rtp: TARGET_RTP, reelsAmount: REELS, symbolsPerReel: Array(REELS).fill(ROWS), isBonusBuy: false,
    reelSets: Object.values(REEL_SETS),
    resultSets: [
      new ResultSet({ criteria: "0", quota: 0.4, multiplier: 0, reelWeights: W("base", "free") }),
      new ResultSet({ criteria: "basegame", quota: 0.45, reelWeights: W("base", "free") }),
      new ResultSet({ criteria: "freespins", quota: 0.14, forceFreespins: true, reelWeights: W("base", "free") }),
      new ResultSet({ criteria: "maxwin", quota: 0.01, forceMaxWin: true, forceFreespins: true, reelWeights: maxwinReels }),
    ],
  }),
  bonus: new GameMode({
    name: "bonus", cost: BONUS_COST, rtp: TARGET_RTP, reelsAmount: REELS, symbolsPerReel: Array(REELS).fill(ROWS), isBonusBuy: true,
    reelSets: Object.values(REEL_SETS),
    resultSets: [
      new ResultSet({ criteria: "freespins", quota: 0.98, forceFreespins: true, reelWeights: W("base", "free") }),
      new ResultSet({ criteria: "maxwin", quota: 0.02, forceMaxWin: true, forceFreespins: true, reelWeights: maxwinReels }),
    ],
  }),
})
export type GameModesType = typeof gameModes
export type GameType = InferGameType<GameModesType, SymbolsType, UserStateType>

export const game = createSlotGame<GameType>({
  id: GAME_ID,
  name: "__GAME_NAME__",
  maxWinX: MAX_WIN_X,
  gameModes,
  symbols,
  padSymbols: 1,
  userState,
  hooks: { onHandleGameFlow },
  rootDir: __dirname,          // required by the shared LGS / Panel
})

const scale = Number(process.env.SIM_SCALE || 1)
game.configureSimulation({
  simRunsAmount: { base: Math.round(500_000 * scale), bonus: Math.round(100_000 * scale) },
  concurrency: 8,
})

/** Hit rates are "1 in N rounds". The target without hitRate absorbs the rest; targets without rtp share the remaining RTP. */
game.configureOptimization({
  base: { targets: { "0": {}, basegame: { hitRate: 3.5 }, freespins: { hitRate: 220 }, maxwin: { hitRate: 5_000_000 } } },
  bonus: { targets: { freespins: {}, maxwin: { hitRate: 25_000 } } },
})

game.runTasks({
  doSimulation: true,
  doOptimization: true,
  doAnalysis: true,
  analysisOpts: { gameModes: ["base", "bonus"], tagStats: [{ groupBy: ["criteria"] }] },
})
