---
name: kit-burst-theme
description: Burst theme guide: every piece of text, rules page, music and sounds.
---

# theme.py: every word, rule, tune and sound of a burst game

`kit_build.py` reads `art/source/theme.py` (a dict `T`) and `math/game_config.json`. The example in `build/theme.py` is Claw Machine Frenzy's;
building with it gives Claw's exact frontend. new_game.py starts each game from a renamed copy.

## Taken from the math config, so never typed twice
Mode names and costs (`MODE_COST`, `GANG_MODE`, `modeName`), the bonus list and prices (`BUYS`), the win table (`PAYTABLE` from `winTypes`:
name, pays, prize item), the number of bonus games.

## Keys

| key | what it is | Claw |
|---|---|---|
| `NAME` | the game's name (title, logo alt, portrait banner) | `Claw Machine Frenzy` |
| `MODULES` | file names of the four art modules | `claw_a.js` … |
| `WORDS.UNIT/UNITS/Unit/Units/unit` | what one bet buys, in every case form | GRAB, GRABS, Grab, Grabs, grab |
| `WORDS.SPIN` | the spin button word | GRAB |
| `WORDS.BOOST/Boost/BOOST_SHORT/BOOST_SPIN` | the 1.25× mode's names | LUCKY TOKEN, Lucky Token, TOKEN, TOKEN GRAB |
| `WORDS.ORG_INTRO` | banner when a normal spin finds the bonus | BONUS TICKET! |
| `WORDS.TEASE` | speech bubble when a charm nearly helps | lucky token! |
| `WORDS.IN_HAND` | climb banner while a prize is held | IN THE CLAW |
| `WORDS.POT` | the bonus pot word in the HUD (`POT x12 · $1.20`); the sequences must write it the same way | BIN |
| `WORDS.BUST_SUB / LOSS_SUB` | under-captions for a busted bonus / a loss | THE BIN IS EMPTY / NO PRIZE |
| `WORDS.ALL_LOST / ALL_LOST_SUB` | multi-bet round with no wins | NO PRIZES / TRY AGAIN |
| `WORDS.CAP1/2/3` | win captions at 20× / 100× / 500× | NICE / TROPHY / RECORD PRIZE |
| `WORDS.MAX_SUB / MAX_SUB_BONUS / MAX_ICON` | max-win sub-line (base / bonus) and the `drawPrize` item shown | THE WHOLE MACHINE IS YOURS … `machine` |
| `WORDS.MAP_ITEM` | the item lifted during a map (upgrade) feature | capsule |
| `WORDS.INTRO_SUB / INTRO_TIP / SCENE_ARIA` | title-screen line, tip, screen-reader description | |
| `WORDS.COLLECTION* / SKINS*` | the two menu panels (collection journal, cosmetic skins) | Prize collection, Claw colours |
| `WORDS.RAIL_ARIA / PANEL_ARIA` | screen-reader names of the side rails | Biggest prizes, Your prizes |
| `WORDS.MODE_SFX` | the sound when the bet mode changes | whir |
| `ACCENT` | brand colour, dark shade, light tint | `#ff4aa8`, `#a01a60`, `#ffb0dc` |
| `BADGE` | five `drawPrize` items on the title badge | |
| `RAID_LABEL` | label per bonus, including the organic one | |
| `LOSS_CAP` | the banner per loss gag; one entry per `lossGags` name in the config | |
| `BUY_BLURB` | one line per bonus buy for the buy panel | |
| `ROOMS_NOTE` | which scene each mode uses (a code comment) | |
| `MUSIC_STYLE / MUSIC_NOTE` | music comments | |
| `RULES_NOTE` | the hidden summary paragraph | |
| `BUY_INFO` | JS: per-bonus rules (game name, multipliers, text) | |
| `MUSIC_THEMES` | JS: `THEMES` with `crypt` (base) and `raid` (bonus) tunes, written as note bars | |
| `MUSIC_EXTRA` | JS: more tunes (`pavilion` = boost, one per bonus), `MUSIC_OF` (bonus → tune), `HOME_THEMES` | |
| `PORTRAIT_ASPECT` | optional number: the portrait-phone scene's width:height cap (default 1.45; lower = taller scene, gentle pan) | |
| `SFX_INLINE` | JS: quick `Object.assign(SFX,{…})` overrides; the big sound set lives in `<unit>_sfx.js` | |
| `INFO` | JS: the whole game-info page (`buildInfo`) | |
| `LOGO` / `LOGO_EMBLEM` | rows of words with colour ramps for make_logo.py, and an optional emblem painter | |
| `EXTRA_PATCHES` | optional list of `(find, replace)` pairs applied last, for anything game-specific | — |

Music notes: each tune is bars of 8 steps, `C5 - E5 G5 - …` (`-` holds the note). Instruments: `inst` `erhu` or `bell` (default square lead),
`inst2:'bell'` adds a bell an octave up on beat 1, `drums` `calm` / `taiko` / `festival` / `storm`.

## Words the build checks
After building, every `@@WORD@@` must have been filled; if one is missing the build stops and names it. It also prints any leftover
Loot Goblin words when `T['VERBOSE']=True`.
