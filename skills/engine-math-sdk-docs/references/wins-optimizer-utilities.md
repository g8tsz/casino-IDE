# Math SDK: board calculations, tumbles, win types, example games, utilities, optimizer

Source: Engine's Math SDK documentation, as supplied by the studio on 2026-11-23.

## Board calculations (`Board`, `src/calculations/board.py`)

`create_board_reelstrips()` picks a reelset from the current `Distribution`'s `reel_weights` (which is why
`reel_weights` is required in every `Distribution`), then a uniformly random stop on each reel:

```python
self.reelstrip_id = get_random_outcome(self.get_current_distribution_conditions()["reel_weights"][self.gametype])
sym_id = self.reelstrip[reel][(reel_pos + row) % len(self.reelstrip[reel])]     # stops wrap around the strip
```

It attaches to the gamestate: the 2D list of `Symbol` objects, `special_syms_on_board`, `reel_positions`,
`top_symbols` / `bottom_symbols` (with `include_padding`), `reelstrip_id`.

- **Anticipation**: an array per reel, 0 until the number of Scatters set in `config.anticipation_triggers` is reached,
  then counting up. With 3 Scatters needed and Scatters on reels 0 and 1 of 5: `self.anticipation = [0, 0, 1, 2, 3]`.
  The frontend uses it to delay the remaining reels.
- **Forcing boards**: `force_board_from_reelstrips()` takes a reelstrip id and `{reel: stop}` (random where not given).
  `force_special_board()` searches a strip for a symbol name or special property and picks stops so a set number land
  on a random row.
- **`draw_board()`**: in the basegame, if the criteria sets `force_freegame`, it forces the number of Scatters drawn from
  `scatter_triggers`; otherwise it **redraws until the board does not trigger the freegame**. Then it emits `reveal`.
- Also: `create_symbol()`, printing the board, and looking up symbol positions by `config.special_symbols` property.

## Tumbles (`Tumble`, inherits `Board`)

Cluster and scatter win evaluation sets `explode = True` on winning symbols. `tumble_board()` scans each reel, counts
exploding symbols, removes them and appends the same number of new symbols, counting **backwards from
`self.reel_positions`** on the reelstrip (the symbols above). With padding, the stored `top_symbols` entry fills the
first vacated position and a new top symbol is read from the strip. The new symbols are in `new_symbols_from_tumble`,
sent by `tumble_board_event()`. `set_end_tumble_event()` emits `setWin` (if there was a win) and `setTotalWin` when the
sequence ends. Examples: `0_0_cluster`, `0_0_scatter`.

## Win types

All use `config.paytable = {(kind[int], symbol[str]): payout[float]}`.

### Lines (`Lines`, `src/calculations/lines.py`)

```python
config.paylines = { 0: [0,0,0,0,0], 1: [0,1,0,1,0], ... }     # index: row per reel
```

`Lines.get_lines(board, config, ...)` returns symbol, positions, consecutive count, win, and `meta` (multipliers, line
index). `wild_key` / `wild_sym` default to `"wild"` / `"W"`.

**Wild lines**: if `(kind, "W")` is in the paytable, the wild-only win is compared with the win of the first non-wild
symbol and the larger **base** payout is taken. `[W,W,W,L4,L4]` can be `(3,"W")` or `(5,"L4")`; if 3 Wilds pay more,
only the first three symbols win. The comparison ignores multipliers, so with symbol multipliers the "better" line may
be chosen wrongly. Common fix: make Wilds pay only on a full line (5-kind).

`Lines.record_lines_wins(gamestate)` writes force-file entries; `Lines.emit_linewin_events(gamestate)` emits events.
The sample calls all three from `evaluate_lines_board()` in `game_executables.py`.

### Ways (`Ways`, `src/calculations/ways.py`)

`Ways.get_ways_data(config, board, ...)` looks for like symbols (or Wilds) on consecutive reels.
`max_ways = num_rows ^ num_columns`. **It does not account for Wilds on the first reel.**

Multipliers: with the default `multiplier_strategy="symbol"`, a symbol multiplier **multiplies the number of ways** (so
wins grow much faster than on lines, where multipliers add). Example: `H1` on reels 1, 2, 3 with 1, 2 and 1 symbols and a
3x on the reel-3 `H1` gives `1 × 2 × 3 = 6` ways. `"board"` adds the multipliers on winning positions and applies the
sum; `"global"` applies `global_multiplier`. `meta` includes the number of ways and multiplier contributions.

### Scatter pays, pay anywhere (`Scatter`)

Wins on the total count of like symbols anywhere (typically 8+). Use pay ranges instead of listing every count:

```python
paygroup = { ((min_kind, max_kind), name): payout }      # inclusive; ((8,8),"H1"): 10
self.paytable = self.convert_range_table(paygroup)
```

Usually tumbling:

```python
while self.win_data["totalWin"] > 0 and not (self.wincap_triggered):
    self.tumble_game_board()
    self.get_scatterpays_update_wins()      # Scatter.get_scatterpay_wins(self.config, self.board, global_multiplier=...), record, update win manager
    self.emit_tumble_win_events()
```

It honours `multiplier` and `wild` attributes; Wilds count towards any symbol.

### Cluster pays (`Cluster`)

Wins for enough **horizontally or vertically** adjacent like symbols (diagonals do not count), typically 5+. Same
`paygroup` / `convert_range_table()` approach (`((5,5),"H1"): 10`). Clusters are found by breadth-first search. A Wild
can belong to several clusters, including clusters of different symbols.

```python
while self.win_data["totalWin"] > 0 and not (self.wincap_triggered):
    self.tumble_game_board()
    self.get_clusters_update_wins()         # Cluster.get_clusters(), evaluate, Cluster.record_cluster_wins(), update win manager
    self.emit_tumble_win_events()
```

Games without grid multipliers can use `Cluster.get_cluster_data(config, board, global_multiplier)` in one call.

## Example games

All have a `base` mode (1x) and a `bonus` mode (bought; every round triggers the freegame). Each has a `readme.txt`.

| Game | Board | Rules worth copying |
|---|---|---|
| `0_0_lines` | 5×3, 20 lines | Wilds carry multipliers in the freegame; a line win is multiplied by the **sum** of Wild multipliers above 1. 3+ Scatters trigger; in the freegame 2 Scatters (reels 2-4 only) retrigger. **Wilds pay only on 5-kind** (see the wild-line note above). |
| `0_0_ways` | 5×3 ways | 9 paying symbols (H1-H5, L1-L4), Wild, Scatter. Wilds not on reel 1. Max 1 Scatter per reel, 3 to trigger. Freegame Wild multipliers 1x-5x **compound multiplicatively**. |
| `0_0_cluster` | 7×7 cluster, tumbling | 5+ clusters; 4 Scatters trigger, 3 retrigger. Freegame: grid positions activate on a win at 1x and gain +1 per further winning cluster there (up to 512x). Needs an extra free-spin entry check, because Scatters can tumble in during basegame criteria. |
| `0_0_scatter` | 6×5 pay anywhere, tumbling | 8 paying symbols, pays grouped (8-8), (9-10), (11-13), (14-36). 3+ Scatters; **2 free spins per Scatter**, no upper limit (overrides `update_freespin_amount()`). Freegame: every tumble adds +1 to a persistent global multiplier, applied to tumble wins as they clear; after tumbles, board multiplier symbols are added to the global multiplier for the final evaluation. Events: `winInfo` per tumble, `tumbleBanner` (cumulative tumble win with global mult), `setWin` (whole spin, after tumbling stops), `setTotalWin` (round total). |
| `0_0_expwilds` | 5×5, 15 lines | Wilds pay 3/4/5-kind in base. Freegame: 1 Wild per reel expands to fill the reel, sticky for the rest of the feature, with a random 2x-50x multiplier each reveal; no retriggers. **Superspin** mode (50x, buy only, no freegame entry): hold-style, 3 lives, each prize symbol resets the lives, prizes are sticky and evaluated when spins run out; has a dead symbol and a prize symbol. |
| `0_0_lines_feature_match` | as lines | Demonstrates the experimental lookup-table merge tool. |
| `fifty_fifty` | none | One `base` mode: even simulations pay 2x, odd pay 0. For connecting a frontend to the RGS. |
| `template` | none | Empty game files, one `base` mode with `wincap`, `freegame`, `0`, `basegame` criteria. Copy to start a game. |

## Utilities

- **Game analytics**: `create_stat_sheet(gamestate, custom_keys=[{"symbol": "scatter"}])` in
  `utils/game_analytics/run_analysis.py` (run when `run_analysis` is on) writes an `.xlsx` and a JSON summary: hit rates,
  RTP contributions and simulation counts per win range, split by game type when `gametype` is recorded. It expects
  optimizer-format lookup tables and a `force_record_<mode>.json` where wins were recorded with `symbol` and `kind`
  (as `Lines.record_lines_wins()` does: `gamestate.record({"kind": kind, "symbol": symbol, "mult": mult, "gametype": gametype})`).
  Useful for choosing `scale_factor` values in the optimizer's `scaling`.
- **Analysis**: `utils/analysis/distribution_functions.py`: `make_win_distribution()` (payout → probability) and RTP,
  moments, median, hit rates, tail-risk measures. `plot_distribution.py` plots optimizer distributions.
- **Challenge sheets**: `python3 -m utils.analysis.challenge_sheets -g 0_0_lines` writes
  `library/challenge_amounts.xlsx`: payout multipliers for promotions with the probability of each, per mode and bet size.
- **Format checks**: `python3 -m utils.rgs_verification -g 0_0_lines` (also run by `run_format_checks`). For each mode it
  checks that every weight and payout is a non-negative integer, weights sum to at most the uint64 maximum, **payouts are
  multiples of 10 with a minimum non-zero payout of 10**, every book has `id`, `events`, `payoutMultiplier`, and book
  payouts match the table. Writes `library/stats_summary.json`; warns on volatility limits or modes more than 5% apart.
- **Swap lookups**: the optimizer leaves several viable tables in `library/optimization_files/` (`<mode>_0_<n>.csv`).
  `python3 utils/swap_lookups.py -g 0_0_lines -m base -n 2` copies candidate 2's weights into
  `publish_files/lookUpTable_base_0.csv`.
- **File hash**: `utils/get_file_hash.py` (`-f` file, `-d` directory): SHA-256, to compare with `config.json`.
- **Decompress books**: `decompress(input_path, save_output=False)` in `utils/decompress_zstd.py`; checks every line is
  valid JSON, optionally saves `decompressed.jsonl`.
- **Format books**: `utils/format_books_json.py` pretty-prints uncompressed books.
- **Merge lookup tables (experimental)**: `utils/merge_luts/merge_lookups.py` puts the bonus mode's optimized freegame
  probabilities into the base table so the base game's freegame distribution matches the bought bonus. Needs both tables
  optimized and the base game's freegame payouts to exactly match the bonus table; it overrides the freegame hit rate set
  in the optimization setup.

## Optimisation algorithm

Paper: https://studio.engine.io/docs-content/distribution_optimization.pdf. Implemented in Rust
(`optimization_program/src/`). `OptimizationExecution` runs `cargo run --release` from `optimization_program/`, so the
first run (and any run after the Rust source changes) compiles first. Needs Rust and Cargo.

Parameters live in the game's `game_optimization.py` (`OptimizationSetup`), one entry per bet mode:

```python
opt_params = { "<mode_name>": { "conditions": ..., "scaling": ..., "parameters": ..., "distribution_bias": ... } }   # bias optional
```

Builders in `optimization_program/optimization_config.py`: `ConstructConditions`, `ConstructScaling`,
`ConstructParameters`, `ConstructFenceBias`. `verify_optimization_input()` checks every mode's `conditions` cover all of
its `Distribution` criteria and that the condition RTPs add up to the mode's RTP.

- **Conditions**: which simulations the optimizer works on, and to what RTP. For each win type give **2 of 3**: `rtp`,
  `av_win`, `hr`. One hit rate may be left free (`hr="x"`), since all hit rates sum to exactly 1. `search_conditions`
  selects the simulations: a single payout (the wincap), a `(min, max)` payout range, or recorded force-file keys
  (`{"symbol": "scatter"}`).
  **Order matters.** Conditions are read in order; each takes its simulation ids out of the pool. A wincap simulation is
  usually also a freegame simulation, so **`wincap` must come first**.
- **Scaling**: bias a win range when trial distributions are generated. Each entry: `criteria`, `scale_factor`,
  `win_range`, `probability`. Heavy bias makes random distributions less likely to be accepted: use sparingly.
- **Parameters** (`ConstructParameters`): `num_show`, `num_per_fence`, `min_m2m`, `max_m2m` (mean-to-median bounds, which
  control volatility), `pmb_rtp`, `sim_trials`, `test_spins`, `test_weights`, `score_type` (default `"rtp"`),
  `max_trial_dist` (default `15`).
- **Distribution bias** (optional): `ConstructFenceBias(applied_criteria, bias_ranges, bias_weights)` biases where the
  mean of generated distributions sits for the given criteria.

Running it from `run.py`:

```python
target_modes = ["base", "bonus"]
OptimizationExecution().run_all_modes(config, target_modes, rust_threads)
generate_configs(gamestate)          # again, to refresh hashes and statistics
```

`generate_configs()` writes `math_config.json`; per mode, `OptimizationExecution` writes
`optimization_program/src/setup.toml` and runs the Rust program. Candidates go to `library/optimization_files/`, the
chosen weights to `library/publish_files/lookUpTable_<mode>_0.csv`.
