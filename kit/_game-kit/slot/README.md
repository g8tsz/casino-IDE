# Slot family (7×5 cluster tumble)

The base is the Cosmic Abduction framework, taken from its copy in `blood-moon-ball/_base` (Cosmic itself is never touched).
The template is **Blood Moon Ball**: `build/reskin.py` + the art files rebuilt Blood Moon Ball's frontend byte for byte until the Stake compliance modules (`../shared/`) went into the base (26 Oct 2026).

```
base/frontend/   the engine frontend (book player, RGS, controls, rules logic, board, tumbles, wilds, bonus cards)
base/math/       game.py (rules), run.py (books, weights, gates), game_config.json (weights and tuning), dev_rgs.py
build/           reskin.py, art_symbols.js, art_scene.js, art_cards.js, make_logo.py, make_thumbnails.mjs, assets/ (fonts, logo)
```

## Re-theming: what lives where in `reskin.py`

| Section | What you change |
|---|---|
| 1. symbols | `art_symbols.js`: `makeSym(k,f)` draws every symbol (L1–L4 lows, H1–H4 highs, W wild, S scatter) as 40×40 sprites with 32 frames (0 rest, 1–15 idle loop, 16–31 win loop). |
| 2. colours | `CMAP`: every colour of the old palette mapped to the new one, plus the `rgba(` tints. |
| 3. scene | `art_scene.js`: `paintBg`, `paintFrame`, the mascot (`drawUfo` slot), ambient particles, the patch feature (`drawCrop` slot). `art_cards.js`: the three bonus title cards. |
| 4. names and text | `SYM_NAME`, `BONUS_STYLE`, `BUYS`, title, intro, storage keys (`bmb_vol`), font and logo file names. |
| 5. rules page | the info text, feature names, bonus names. |
| 6. sound | effects and the music theme. |
| 7. leftovers | a final sweep for the old theme's words. |

The book events (`reveal`, `ufoWilds`, `cropCircle`, `cowCollect`, `cowBonus`, `wildsWalk`, `wildsCharge`, `clusterWin`, `tumble`,
`setWin`, `fsTrigger`, `fsSpin`, `fsRetrigger`, `fsEnd`, `wincap`, `finalWin`) keep their names in every re-theme: only what they look like changes.
`base/math/README.md` has the fields.

## Math

`game.py` holds the rules (grid, cluster sizes, pays, wild drops, collector size, patch feature, free-spin awards); `game_config.json`
holds the weights. Kaiju Rampage's README shows a typical re-tune table (collector every 12 instead of 15, patch 2.8%, base wild drop 3.5%,
reshaped paytable). Run `python run.py` (about 8 minutes); every gate must pass.

## Variants made on this engine

- Kraken's Plunder: ocean theme.
- Sushi Conveyor: the bottom row rides a conveyor.
- Retro Racer: 6×4, 4,096 ways.
