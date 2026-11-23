import { GeneratedReelSet } from "@slot-engine/core"

/** Reel strips are generated from symbol weights (rerun `npm run math` after a change). */
const LOWS = { L1: 22, L2: 24, L3: 26, L4: 28 }
const HIGHS = { H1: 6, H2: 8, H3: 10, H4: 12 }

const spacing = { S: { S: 4 } }              // no two scatters close together on a reel
export const REEL_SETS = {
  base: new GeneratedReelSet({ id: "base", symbolWeights: { ...LOWS, ...HIGHS, W: 2, S: 2.2 }, spaceBetweenSymbols: spacing }),
  free: new GeneratedReelSet({ id: "free", symbolWeights: { ...LOWS, ...HIGHS, W: 3, S: 1.2 }, spaceBetweenSymbols: spacing }),
  // max-win search strip: almost all top symbol + wild, so cascades chain cluster after cluster up to the cap
  maxwin: new GeneratedReelSet({ id: "maxwin", symbolWeights: { H1: 30, W: 25, H2: 3, S: 1 }, spaceBetweenSymbols: spacing }),
} as const
