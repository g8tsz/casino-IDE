# Cosmic Abduction — Math

Stake Engine math for **Cosmic Abduction** (`cosmic_abduction`): a 7 × 5 cluster-pays slot with tumbles, a base-game
UFO wild feature, Crop Circles, and free spins with sticky, charging multiplier wilds, a Cow Collector, Wild Walk
(Warp Storm) and a Mothership Finale.

- **Bet modes:** `base` (1×), `ante` (1.5×, Double Chance: free spins twice as often), `bonus` (100×), `bonus_fury` (300×, Warp Storm), `bonus_wrath` (600×, Mothership) and `hunt` (500×, Max Win Hunt: 4 free spins with 1–3 big wilds every spin and a small max-win chance).
- **Files:** `game.py` (rules), `game_config.json` (weights and tuning), `run.py` (books + weights + checks), `out/` (upload).
- **Regenerate:** `pip install zstandard && python run.py` (about 8 minutes). Output goes to `out/`.
- **Local test:** `cd out && python dev_rgs.py`, then open the URL it prints. Force a round with
  `curl -X POST http://127.0.0.1:8787/dev/force -d '{"mode":"base","criteria":"freegame"}'` (criteria: `0`, `basegame`, `freegame`, `wincap`) or `{"mode":"bonus","bookId":123}`.

## Book events (amounts in hundredths of the bet)
| type | fields |
|---|---|
| `reveal` | `board[reel][row]` (row 0 at the top), `gameType` (`basegame` / `freegame`) |
| `ufoWilds` | `wilds[{reel,row,mult}]`, `sticky`, `finale` (true when the Mothership Finale beams them) |
| `cropCircle` | `symbol`, `cells[[reel,row]]` — base game: the patch turns into `symbol` before the board pays |
| `cowCollect` | `positions[[reel,row]]`, `add`, `cows` (running count), `every` (15) — free spins: cows that landed |
| `cowBonus` | `times`, `add` (spins added, 0 in the hunt), `left`, `wilds[{reel,row,mult}]` (sticky wilds after +1x each) |
| `wildsWalk` | `moves[{from:[reel,row],to:[reel,row],mult}]` — Warp Storm: sticky wilds hop one cell before the spin |
| `wildsCharge` | `wilds[{reel,row,mult}]` — sticky wilds after charging up |
| `clusterWin` | `wins[{symbol,size,positions,base,mult,win}]`, `step`, `spinWin`, `total` |
| `tumble` | `removed[[reel,row]]`, `fill[reel]` = new symbols, top first (sticky wilds hold their cells) |
| `setWin` | `amount` (spin win), `total` |
| `fsTrigger` | `spins`, `positions`, `bonus` (`bonus` / `bonus_fury` / `bonus_wrath`: which free-spins game opens) |
| `fsSpin` | `spin`, `left`, `total` |
| `fsRetrigger` | `add`, `positions`, `left` |
| `fsEnd` | `total`, `spins` |
| `wincap` | `amount` |
| `finalWin` | `amount` (== payoutMultiplier) |

See `MATH_REPORT.md` for the numbers.
