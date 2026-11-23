---
name: kit-burst-engine
description: Burst engine: the names each art module must provide.
---

# Burst engine: how the pieces fit

The burst engine is the Loot Goblin frontend (`base/frontend/index.html`). Its platform code (RGS wallet, bet bar, autoplay,
replay, book player, rules logic, big-win counter) is kept as is. `kit_build.py` swaps the presentation:

| Engine block in the base | Replaced by |
|---|---|
| `/* ---------- the hoard` … `/* ---------- play a round` | `<unit>_a.js` (sequences) |
| `const HR=2;` … `/* ---------- game info / paytable` | `<unit>_c.js` + `<unit>_x.js` (scene, art, extras) |
| `function startHeist(i){…}` | the kit's round player (reads the book, builds the `ui` callbacks, calls your sequences) |
| `THEMES`, `musicStep` | `theme.py` MUSIC_THEMES / MUSIC_EXTRA + the kit's chip instruments |
| `SFX` | `theme.py` SFX_INLINE + `<unit>_sfx.js` |
| `buildInfo`, `BUYS`, `BUY_INFO`, `PAYTABLE`, labels | `theme.py` + `math/game_config.json` |

On top, the build adds everything polished over the Koi and Claw reviews: live WIN readout, max-win plate tiers, milestone wins,
portrait rail and HUD rail, landscape side panels, the prize collection and skins panels, catch cards, the bonus cards and the
BONUS word button.

## Book events (the contract with the math)

Amounts are hundredths of the bet (100 = 1×). One book = one round = `heists[]`, one per bet unit.

| event | fields |
|---|---|
| `heistStart` | `goblin` (unit index), `seed` (drives all cosmetic randomness), `guard` (the passer-by gag) |
| `trap` | `gag` (loss cause, from `lossGags`/`saveGags`), `survived` (a save), `tease` `{mult}` (a charm that came close) |
| `loot` | `tier` handful / armful / vault, `variant`, `prize`, `winType`, `feature` `{kind: charm/friend/map, …}`, `climb[]`, `amount` |
| `raidStart` | `feature` (bonus name), `trigger` buy / organic (`secretDoor`) |
| `raidGrabs` | `grabs[]` `{item, prize, base, mult, amount, total, chest, crown, levelUp, extraGrabs}`, `finale` `{kind: egg/bust, cause, mult}` |
| `heistEnd` | `amount` |

Variants (from `winTypes[i].variant`): run, hood, juggle, overhead, goblet, fight, sack, buddy, dragon, maxwin.
Raid mechanics: `greed` (a streak multiplier), `egg` (a reveal ×1–×10 at the end), `crowns` (special pickups add +1).

## What the modules must provide

The rest of the engine calls these names, so every game's modules define them (Claw's are the reference).

**`<unit>_a.js` (sequences and state)**
`phase`, `HOME`, `newGob`, `gob`, `buddy`, `mx`, `freshMx`, `room`, `resetProps`, `parts`, `queue`, step helpers `M Wt Do Tw play tickSeq`,
`idleNext`, `idleAction`, effects `bubble shake flash hop coin coinBurst coinRain sparks smoke dust blast puff splash`, `up`,
sequences `seqIntro(ev)`, `seqQuick(tier,trap,loot,ui)`, `seqLoss(gag,ui)`, `seqSave(gag)`, `seqLoot(ev,m,ui)`, `seqCharm(mult)`,
`seqFeature(ev,m,ui)`, `seqRaid(start,grabs,ui)`, `gangMax(n,m,win,then)`, `LOSS_ITEM`, `BUST_CAP`, `charmFx`, `cam`, `punch`, `drawIris`.

**`<unit>_c.js` (scene)**
`HR`, `roomTheme`, `roomLayers(th)`, `roomImg`, `setRoom(th)`, `syncStageBackdrop`, `mkCanvas`, `OUTFITS`, `VIEW`, `A`, `disc`,
`FISH_L` (item lengths), `drawPrize(item,x,y,t)` (also used for icons, paytable and collection), `goldCoin`, `drawScene`, `frame`
(the main loop: calls `tickSeq`, `musicTick`, `panTick`, `motorTick` if present, `drawScene`, `presentScene`), `PV`, `panTarget`,
`panTick`, `presentScene`, `pendingRec`, `trophy`.
Room keys are engine slots: `crypt` (base game), `pavilion` (boost mode), plus one per bonus (`MUSIC_OF` in the theme maps bonus → music).

**`<unit>_x.js` (extras)**
`save`, `persist`, `SPECIES_NAME`, `FISH_CM`, `rarityOf`, `RARITY_COL`, `onFishShown`, skins `LURES buildLures`, `buildJournal`,
transitions `transStart transTick drawTrans`, `milestoneTier`, `milestoneWin`, `BONUS_INFO`, `bonusCardIntro`, `bonusCardSummary`,
`catchCard`, `buildRail`, `buildPondPanel`, `recordMonster`, `bigIcon`.

**`<unit>_sfx.js`**: adds to `SFX` (synth only, no audio files). Helpers in Claw's: `osc`, `nz`, `metal`, `clink`, `bell`, `chip`, `NOTE`,
an echo bus `sbus`, and `motorTick(dt)` for a continuous motor hum driven by movement speed.

## The scene

192×112 game pixels, drawn at `HR=2`, presented with an integer nearest-neighbour upscale then one smooth step (`presentScene`).
Portrait phones crop the width and pan (`PV`, `panTarget`); keep the action inside `VIEW.x0..x1`.

## Optional: a 3D layer
`theme.py` `MODULES['more']` lists extra modules appended after `<unit>_x.js`. Gumdrop Trail's `draw_3d.js` renders the world with
Three.js into a `#scene3d` canvas placed under `#scene`; `drawScene` then only draws the overlay, `tileScreen(i)` and `gob.x/gob.y`
come from projections, and `init3d()` is called from `frame()` once `window.THREE` exists (the library is a local module script).

