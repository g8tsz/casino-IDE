---
name: engine-math-sdk-docs
description: Engine's Math SDK documentation: what the SDK is and why outcomes are static files, setup (Python 3.12+, make setup, Rust/Cargo for the optimizer), quick start with run.py (num_sim_args, run_conditions, reading books and lookup tables, thread RTP output), and the strict math file format Studio enforces on upload (index.json rules, lookup CSV rules, game-logic rules, endRound). Load before generating, checking or publishing math, or when a math upload is rejected.
---

# Math SDK (Engine)

Source: Engine's Math SDK documentation, as supplied by the studio on 2026-11-23.

This file covers the overview, setup, quick start and the upload file format. Three reference files hold the rest; load
them with `load_skill` and `ref`:

- `references/game-state.md`: SDK directory, GameState and class inheritance, game files and `run.py`, how a game is put
  together (`GameConfig`, `run_spin`, `run_freespin`), simulation acceptance, game configuration (reels, scatter triggers,
  paytable, special symbols), bet modes, distribution conditions, symbols.
- `references/engine-internals.md`: board and padding, win methods and `win_data`, the win manager, events (format and
  every built-in event), force files, `Config` fields, `Executables`, `GeneralGameState` methods, output files.

- `references/wins-optimizer-utilities.md`: board drawing and forcing, anticipation, tumbles, the four win types (lines,
  ways, scatter pays, cluster) with their multiplier rules, every example game's rules, utilities (analytics, format
  checks, swap lookups, challenge sheets), and the optimization algorithm's setup.

Traps worth knowing before anything else:

- In the optimizer's `conditions`, order matters and `wincap` must come first, because each condition takes its
  simulations out of the pool.
- Lines choose between a wild-only win and a symbol win by **base** payout, ignoring multipliers; make Wilds pay only on
  a full line unless that is handled.

- An existing `publish_files/lookUpTable_<mode>_0.csv` is **not** overwritten when simulations are re-run. Re-run the
  optimization or delete it, or the table will not match the new books and publishing fails.
- Studio reads only `index.json` and the files it lists. `config.json` is ignored, so a mode that must stay open after a
  0 payout needs `"endRound": "never"` in `index.json`, not just `auto_close_disabled=True`.

## What it is

The Math SDK replaces hand-built slot math with:

- **Predefined frameworks**: customizable templates and sample games.
- **Mathematical precision**: simulate and optimize win distributions using discrete outcome probabilities.
- **Seamless integration**: outputs are formatted the way the Engine RGS expects.
- **Scalability**: multithreaded simulation and an optimizer for large runs.

### Static file outputs (why the math is files, not live logic)

Traditional slots run game logic on the backend: an RNG picks a reel stop per reel and the logic flows from that board.
With 100+ symbols per strip and 5 reels there are about 10 billion boards, so RTP can only be estimated by simulation.
**Engine requires every game outcome to be known at publication.** A subset of simulated results defines the game:

1. **Game-logic files** (books): per simulation, an ordered list of events (symbols, board positions, payouts, winning positions).
2. **CSV lookup tables**: per simulation, its number, selection weight and payout.

On a round request the RGS picks a simulation number from the lookup table by weight, returns that simulation's events
to the frontend, and updates the wallet with its payout. Because of this split, RTP and the win distribution are known
exactly at publication.

## Setup

Requires **Python 3.12 or newer** and pip. **Rust/Cargo** is needed only for the optimization algorithm.

```
git clone git@github.com:engineio/math-sdk.git
make setup                 # creates env/, installs requirements.txt and the editable math-sdk module
make run GAME=<game_id>    # runs that game's run.py
make test                  # win-calculation tests
```

- `make setup` cannot activate the environment for your shell; it prints the command (`source env/bin/activate`, or
  `env\Scripts\activate.bat` on Windows).
- If `compression = False` is set in a game's `run.py`, `make run` also pretty-prints the uncompressed books with
  `utils/format_books_json.py`.
- Cargo: `curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh`

Manual install (on Windows use `python` instead of `python3`):

```
python3 -m venv env
source env/bin/activate            # Windows: env\Scripts\activate.bat
python3 -m pip install -r requirements.txt
python3 -m pip install -e .
python3 -m pip list                # look for "stakeengine";  or:  python3 -c "import src"
deactivate
```

## Quick start

Example games live in `/games/`. `games/0_0_lines/` is a 3-row, 5-reel game paying on 20 lines: 3+ like symbols pay per
`GameConfig.paytable` along `GameConfig.paylines`.

Everything about a run is set in the game's `run.py`: number of simulations, which modes, optimization, analysis.

```
make run GAME=0_0_lines        # or: python3 games/0_0_lines/run.py
```

All files needed for publication end up in `library/publish_files/`. Even without the SDK, the books, lookup tables and
index file are required to publish.

### A small readable run (debugging)

```python
num_threads = 1
compression = False
num_sim_args = { "base": 100, "bonus": 100 }
run_conditions = { "run_sims": True, "run_optimization": False, "run_analysis": False, "run_format_checks": False }
```

- `num_sim_args` runs `run_spin()` in `gamestate.py` that many times, with criteria assigned in `GameConfig()`.
- `library/lookup_tables/lookUpTableSegmented_<mode>.csv` lists, per simulation: its number, its criteria (basegame,
  0-wins, feature games, max-wins…), and its basegame and freegame wins.
- Skip optimization, analysis and format checks at this size: 100 results are too few for statistics, and the format
  checks only read compressed books.
- `library/books/books_base.json` holds each simulation by `id` (0-99). Uncompressed books are one JSON array by
  default; set `self.output_regular_json = False` in `GameConfig` for one object per line (`books_base.jsonl`).
- Each simulation has `events` (what the frontend shows) and `payoutMultiplier`, **an integer in hundredths of the bet**
  (`10` is 0.1x). Win amounts inside events use the same format. It equals the value in
  `library/lookup_tables/lookUpTable_base.csv`. The RGS returns the contents of `events` from the play call.

```json
{ "id": 58, "payoutMultiplier": 10,
  "events": [
    { "index": 0, "type": "reveal", "board": [], "paddingPositions": [], "gameType": "basegame", "anticipation": [] },
    { "index": 1, "type": "winInfo", "totalWin": 10, "wins": [ { "symbol": "L5", "kind": 3, "win": 10, "positions": [], "meta": {} } ] },
    { "index": 2, "type": "setWin", "amount": 10, "winLevel": 2 },
    { "index": 3, "type": "setTotalWin", "amount": 10 },
    { "index": 4, "type": "finalWin", "amount": 10 } ],
  "criteria": "basegame", "baseGameWins": 0.1, "freeGameWins": 0.0 }
```

The lookup row for it is `58,1,10`. Every simulation starts with weight `1`; **the optimizer sets the weights** so the
mode hits its target RTP.

### Production-size runs

Start small and uncompressed, then scale up. For a production game run **100k+ simulations per mode**, for a wide range
of payouts to optimize over and so a player rarely sees the same round twice. The sample uses 10 threads
(`num_threads`) for simulation and 20 (`rust_threads`) for the optimizer; optimized weights go to
`library/publish_files/lookUpTable_base_0.csv`.

```python
num_sim_args = { "base": int(1e4), "bonus": int(1e4) }
run_conditions = { "run_sims": True, "run_optimization": True, "run_analysis": True, "run_format_checks": True }
```

Each thread prints its RTP as it finishes:

```
Thread 0 finished with 1.632 RTP. [baseGame: 0.043, freeGame: 1.588]
```

That is the **unoptimized** RTP (163.2% here): far more max-win simulations are forced than occur naturally, so a high
number is expected. The optimizer rebalances the weights.

- `run_analysis: True` writes a PAR sheet (hit rates, key statistics), using
  `lookUpTableSegmented_<mode>.csv`, the paytable and `library/forces/force_record_<mode>.json`.
- `run_format_checks: True` runs `utils/rgs_verification.py` on the compressed books and optimized tables in
  `library/publish_files/`: payouts must match between the two files; each mode's RTP and volatility go to
  `library/stats_summary.json`. It warns when a mode exceeds the volatility limits checked for approval, or when modes'
  RTPs differ by more than 5%. (This studio holds its own tighter rule: modes within 0.5% of each other.)

### Where code goes

Game-specific values (multipliers, prizes) go in `game_config.py`; unique calculations and events in the game's
`game_executables.py` and `game_calculations.py`. Reusable functions belong in `/src/`, one-off functionality in
`/games/<game_id>/`. The outputs correspond to the Storybook packages in the `web-sdk`.

## Math file format (what Studio enforces on upload)

When math is published, Engine checks the file format and that payouts in the game-logic file match the lookup table,
then analyses multipliers and probabilities into the game's statistics. You do not have to use the SDK, but the upload
must follow these rules.

### Minimum files

One mode needs 3 files: `index.json`, a lookup table (CSV) and a game-logic file (`.jsonl.zst`). Each extra mode adds
one lookup table and one game-logic file (modes may share files). File names in `index.json` are resolved relative to
the folder that contains it.

### `index.json`

```json
{ "modes": [
  { "name": "base",  "cost": 1.0,   "events": "books_base.jsonl.zst",  "weights": "lookUpTable_base_0.csv" },
  { "name": "bonus", "cost": 100.0, "events": "books_bonus.jsonl.zst", "weights": "lookUpTable_bonus_0.csv" } ] }
```

Enforced:

- `modes` has at least one mode and **at most 20** (more needs an exception: contact Support).
- `name`: required, **at most 32 characters**, only letters, digits, `-` and `_`. Names must be unique **ignoring case**.
- `cost`: the mode's cost multiplier, **greater than or equal to 1**.
- `events` and `weights`: required, and must name files that exist in the upload.
- `events` must be `.jsonl.zst` (`.zst` and `.zstd` count as compressed) or an uncompressed `.jsonl`.

Optional per mode, `endRound`:

| `endRound` | Behaviour |
|---|---|
| `"no_change"` (default) | Rounds paying 0 are closed automatically. Rounds with a payout stay open until end-round is called. |
| `"never"` | Rounds are never closed automatically. |
| `"always"` | Rounds are always closed automatically, whatever the payout. |

The SDK does not write `endRound`, so SDK modes use the default.

### Lookup table (CSV)

One row per round in the game-logic file: three **uint64** values, comma separated.

```
simulation number, round weight, payout multiplier
1,199895486317,0
2,25668581149,20
3,126752606,140
```

- No header row. Plain base-10 integers: no spaces, no decimal points.
- **Rows are matched to rounds by position**: row n describes line n of the game-logic file. The first column must be a
  valid uint64 but is not used for matching.
- A round's probability is its weight ÷ the sum of all weights. The sum must fit in a uint64 and be greater than 0.
  A row with weight 0 is never selected.
- **A mode in which every round with a non-zero weight pays 0 is rejected.**
- The third column must exactly equal the `payoutMultiplier` of the corresponding round. Payouts from both files are
  extracted in order and hashed; publishing fails if the hashes differ.
- Payout multipliers are integers in **hundredths of the base bet**: `100` is 1x, `20` is 0.2x. They are **not** scaled
  by the mode's cost. A mode's RTP is its expected payout ÷ its cost.

### Game logic (books)

One round per line of a JSON-lines file, compressed with zStandard. Each round needs:

```json
{"id": 1, "events": [{}], "payoutMultiplier": 1150}
```

- `payoutMultiplier`: non-negative integer, matching the lookup table (1150 is 11.5x).
- `events`: what the RGS returns to the frontend when the round is played.
- `id`: not used when publishing (matching is by position), but the SDK writes it and its format checks expect it.
  Extra SDK fields (`criteria`, `baseGameWins`, `freeGameWins`) are allowed and ignored.
- Empty lines are skipped. One round may be at most **1 MiB** of JSON; one game-logic file must be smaller than
  **4 GiB** (2^32 − 1 bytes).

Publishing again without changing any mode or file creates no new math version.
