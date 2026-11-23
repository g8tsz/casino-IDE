# Math SDK: repository, GameState, game files and configuration

Source: Engine's Math SDK documentation, as supplied by the studio on 2026-11-23. Covers: SDK directory, State machine,
Game structure, Game format, Simulation acceptance, Game configuration, Bet modes, Distribution conditions, Symbols.

## SDK directory

| Folder | Holds |
|---|---|
| `games/` | Sample games: `0_0_cluster` (cascading cluster wins), `0_0_lines` (win lines), `0_0_ways` (ways), `0_0_scatter` (pay-anywhere cascading), `0_0_expwilds` (expanding wild reel + prize collection), `0_0_lines_feature_match` (lines game using the experimental `utils/merge_luts` to apply the bonus mode's freegame distribution to the base game), `fifty_fifty` (minimal game, half of rounds pay 2x, for connecting a frontend to the RGS), `template` (empty game files to copy). |
| `src/` | Reusable core shared by all games. **Edit with caution.** `calculations/` (board and symbol setup, win types), `config/` (config files for RGS, frontend, optimizer), `events/` (structures passed to the frontend), `executables/` (common groupings of logic and events), `state/` (game state during simulations), `wins/` (wallet manager), `write_data/` (writing simulation data, compression, force files). |
| `utils/` | `analysis/` (win-distribution properties, plots, challenge/promotion payout sheets), `game_analytics/` (hit rates from recorded events, paytables, lookup tables), `merge_luts/` (experimental bonus-to-base lookup substitution), `search_tool/` (search force files for simulation ids by recorded key or payout range), `rgs_verification.py` (format and statistics checks on publish files: `run_format_checks`), and command-line helpers `swap_lookups.py`, `get_file_hash.py`, `decompress_zstd.py`, `format_books_json.py`. |
| `tests/` | PyTest: `win_calculations/`. |
| `uploads/` | Legacy S3 upload helper. Math is now published by uploading `library/publish_files/` in Studio. |
| `optimization_program/` | Experimental genetic algorithm in Rust for balancing discrete-outcome games, plus the Python classes that configure and run it. |
| `docs/` | Markdown documentation. |

## State machine: `GameState`

`GameState` is the hub for a simulation batch: simulation parameters, game modes, configuration, results and output
files. `run.py` is the entry point: it builds the `Config` and creates the `GameState`.

- Simulation configuration: compression, tracing, multithreading, output files, cumulative win manager.
- Game configuration: bet-mode details (costs, names), paytable, symbols, reelsets.

These attributes are constant across modes and simulations. When a simulation runs, `run_spin()` works on a sub-instance,
so game data is changed through `self` instead of being passed between functions. After the simulations, output files
are written per `BetMode`; they can then be optimized and published in Studio.

### Class inheritance (Method Resolution Order)

Order: `GameState → GameStateOverride → GameExecutables → GameCalculations → Executables`.

- **`GameStateOverride`** (`game_override.py`): first in the MRO; modifies or extends `state.py`. Example, the scatter game
  resetting its tumble win:
  ```python
  def reset_book(self):
      super().reset_book()
      self.tumble_win = 0
  ```
- **`GameExecutables`** (`game_executables.py`): groups common game actions; override to add mechanics. Default free-spin
  award uses `config.freespin_triggers = {"basegame": {3: 8, 4: 10, 5: 12}, ...}`:
  ```python
  def update_freespin_amount(self, scatter_key: str = "scatter") -> None:
      self.tot_fs = self.config.freespin_triggers[self.gametype][self.count_special_symbols(scatter_key)]
      if self.gametype == self.config.basegame_type:
          basegame_trigger, freegame_trigger = True, False
      else:
          basegame_trigger, freegame_trigger = False, True
      fs_trigger_event(self, basegame_trigger=basegame_trigger, freegame_trigger=freegame_trigger)
  ```
  `0_0_scatter` overrides it so spins are 2x the number of Scatters: `self.tot_fs = self.count_special_symbols(scatter_key) * 2`.
- **`GameCalculations`** (`game_calculations.py`): game-specific calculations; inherits the shared `Executables`.

### Books and libraries

A **book** is one simulation result: payout multiplier, events, win conditions (`src/state/books.py`). The **library** is
all books of a batch, attached to the `GameState`.

```json
[ { "id": 0, "payoutMultiplier": 0, "events": [ {}, {}, {} ], "criteria": "", "baseGameWins": 0.0, "freeGameWins": 0.0 } ]
```

`payoutMultiplier` is an integer in hundredths of the bet (100 is 1x). `reset_book()` starts each simulation clean
(`self.book_id = self.sim; self.book = Book(self.book_id, self.criteria)`); when the simulation is accepted,
`imprint_wins()` stores `self.book.to_json()` in the library.

### Lookup tables

CSV summary of all payouts: simulation number, weight, payout multiplier (the final amount, base plus free game).
Used for win-distribution analysis, RTP, and as the optimizer's input.

- Initial: `library/lookup_tables/lookUpTable_<mode>.csv` (all weights 1)
- Optimized: `library/publish_files/lookUpTable_<mode>_0.csv` (weights changed by the optimizer)

## Game structure (files)

Copy `games/template`:

```
game/
├── library/   books/  configs/  forces/  lookup_tables/  optimization_files/  publish_files/
├── reels/
├── readme.txt            developer notes on the game's mechanics
├── run.py                simulation parameters
├── game_config.py        symbols, paytable, reels, bet modes
├── game_executables.py   reusable groups of logic and events
├── game_calculations.py  game-specific calculations
├── game_events.py
├── game_optimization.py  optimization parameters per bet mode
├── game_override.py      overrides of state.py
└── gamestate.py          run_spin(), run_freespin()
```

`library/` sub-folders are created automatically. `publish_files/` is what gets uploaded to Studio: compressed books,
optimized lookup tables, `index.json`.

### `run.py` parameters

| Parameter | Type | Meaning |
|---|---|---|
| `num_threads` | int | Threads for simulation |
| `rust_threads` | int | Threads for the Rust optimizer |
| `batching_size` | int | Simulations per thread per batch |
| `compression` | bool | `True`: `.jsonl.zst` books. `False`: uncompressed `.json` (or `.jsonl`) |
| `profiling` | bool | cProfile + snakeviz (needs `num_threads = 1`) |
| `num_sim_args` | dict[int] | Keys must match bet-mode names |
| `run_conditions` | dict[bool] | `run_sims`, `run_optimization`, `run_analysis`, `run_format_checks` |

```python
if __name__ == "__main__":
    num_threads = 1; rust_threads = 20; batching_size = 50000; compression = False; profiling = False
    num_sim_args = { "base": int(10), "bonus": int(10) }
    config = GameConfig()
    gamestate = GameState(config)
    create_books(gamestate, config, num_sim_args, batching_size, num_threads, compression, profiling)
    generate_configs(gamestate)
```

`create_books()` assigns win criteria to simulation numbers, runs them and writes `books/` (uncompressed) or
`publish_files/` (compressed), `forces/` and `lookup_tables/`. `generate_configs(gamestate)` writes the frontend config
(`config_fe_<game_id>.json`), backend config (`config.json`), optimizer config (`math_config.json`) and `index.json`.

### Outputs

- **Books**: all events and payout multipliers.
- **`lookup_tables/`**: payout summaries for the optimizer, plus `lookUpTableSegmented_<mode>.csv`: per simulation, its
  criteria (max-win, 0-win, freegame entry…) and the basegame and freegame wins making up its payout.
- **`forces/`**: everything recorded by `.record()`: frequency and average win of specific events; the optimizer also uses
  it to find which simulations match which criteria.
- **`configs/`**: frontend (symbols, bet modes), backend (file hashes), optimizer.

Win-evaluation classes in `src/calculations/`, called directly (e.g. `Lines.get_lines(...)`): **Lines**, **Ways**,
**Scatter** (pay anywhere), **Cluster**. Expanding wild + prize collection lives in the `0_0_expwilds` sample itself.
`Executables` covers free-spin triggers, retriggers, end of freegame, tumbling and tumble-win events, wincap check, global
multiplier, final win.

## Game format (how a game is put together)

### `GameConfig.__init__()`

```python
class GameConfig(Config):
    def __init__(self):
        super().__init__()
        self.game_id = ""
        self.provider_number = 0
        self.working_name = ""
        self.wincap = 0
        self.win_type = "lines"
        self.rtp = 0
        self.construct_paths()

        self.num_reels = 0
        self.num_rows = [0] * self.num_reels
        self.paytable = { (kind, symbol): payout }

        self.include_padding = True
        self.special_symbols = {"property": ["sym_name"]}

        self.freespin_triggers = {self.basegame_type: {}, self.freegame_type: {}}
        self.anticipation_triggers = {self.basegame_type: 0, self.freegame_type: 0}
        self.reels = {}
        self.bet_modes = []
```

### `run_spin()` and `run_freespin()`

```python
def run_spin(self, sim, simulation_seed=None):
    self.reset_seed(sim)              # RNG seeded with the simulation number: reproducible
    self.repeat = True
    while self.repeat:
        self.reset_book()             # resets per-simulation values (sets self.repeat = False)
        self.draw_board()             # board from reelstrips
        # evaluate win_data -> update win_manager -> emit events
        self.win_manager.update_gametype_wins(self.gametype)
        if self.check_fs_condition():
            self.run_freespin_from_base()
        self.evaluate_finalwin()
        self.check_repeat()           # distribution criteria satisfied? else run again
    self.imprint_wins()               # save the simulation

def run_freespin(self):
    self.reset_fs_spin()
    while self.fs < self.tot_fs:
        self.update_freespin()        # spin number + event
        self.draw_board()             # freegame reelstrips
        # evaluate win_data -> update win_manager -> emit events
        if self.check_fs_condition():
            self.update_fs_retrigger_amt()
        self.win_manager.update_gametype_wins(self.gametype)
    self.end_freespin()
```

Every sample game follows three steps per board: **1. work out the board state, 2. update the wallet manager, 3. emit events.**

## Simulation acceptance

Each mode is split into win criteria, each with a `quota` (its share of the mode's simulations). The samples use:
`0` (payout is exactly 0), `basegame` (payout > 0, freegame not triggered), `freegame` (freegame triggered from base),
`max-win`/`wincap` (maximum payout).

Why: to guarantee enough simulations of rare outcomes. If max wins carry 1% of RTP on a 5000x game, the natural hit rate
is 1 in 500,000; with 1 million simulations that would be about 2 books, so players would see the same max-win round.
The optimizer uses the same segmentation.

The criteria is **assigned to each simulation number before any simulation runs** (simulation 10 is predetermined to be,
say, a freegame). At the end of `run_spin()` the result is kept only if it meets its criteria (`check_repeat()`);
otherwise the spin repeats. The stricter the criteria, the longer it takes: for max wins, use a purpose-built reelstrip
and weight high multipliers/prizes in the bet-mode distribution, or the simulation stalls.

Predetermining matters for multithreading: max-win simulations take far longer, so assigning criteria afterwards would
leave one thread with all of them. A `Distribution` can set `fixed_amt` (an exact count) instead of `quota`.

## Game configuration details

- **Game types**: the engine needs to know basegame vs freegame (keys default to `basegame` and `freegame`). Typical use:
  ```python
  self.multiplier_values = {"basegame": {1: 100, 2: 50, 3: 10}, "freegame": {2: 20, 3: 50, 5: 20, 10: 10, 20: 1}}
  multiplier = get_random_outcome(self.config.multiplier_values[self.gametype])
  ```
  Simulations start in the basegame; `reset_fs_spin()` switches to freegame when `run_freespin()` is entered.
- **Reels**: `self.config.reels` is a dict of key → strip read from CSV. Several strips per game type, picked by weight, is
  one way to tune RTP.
  ```python
  reels = {"BR0": "BR0.csv", "FR0": "FR0.csv"}
  self.reels = {}
  for r, f in reels.items():
      self.reels[r] = self.read_reels_csv(str.join("/", [self.reels_path, f]))
  # in a Distribution:
  conditions = {"reel_weights": {self.basegame_type: {"BR0": 2, "BR1": 1}, self.freegame_type: {"FR0": 5, "FR1": 1}}}
  ```
- **Scatter triggers and anticipation** (`{num_scatters: num_spins}`):
  ```python
  self.freespin_triggers = {self.basegame_type: {3: 10, 4: 15, 5: 20}, self.freegame_type: {2: 4, 3: 6, 4: 8, 5: 10}}
  self.anticipation_triggers = {
      self.basegame_type: min(self.freespin_triggers[self.basegame_type].keys()) - 1,
      self.freegame_type: min(self.freespin_triggers[self.freegame_type].keys()) - 1,
  }
  ```
- **Valid symbols**: a name must be in `self.paytable` or `self.special_symbols`. A reelstrip symbol in neither raises
  `ValueError: Symbol '<name>' is not registered` when drawn.
- **Paytable**: `{(kind[int], name[str]): value[float]}`. For ranges that pay the same (cascading games, 14+ symbols), define
  `self.pay_group = {((min_kind, max_kind), name): value}` (inclusive) and call
  `self.paytable = self.convert_range_table(pay_group)`.
- **Special symbols**: `self.special_symbols = {attribute: [name, ...]}`. Symbols can share attributes and have several.
  Most games have at least `wild` and `scatter`.

## Bet modes

All modes go in `self.bet_modes = [...]`. `BetMode` sets cost, RTP, max win and distributions.

- `max_win` is per mode and is used as that mode's wincap while it is simulated, so modes can differ. **`rtp` must be below `1.0`.**
- `auto_close_disabled`: `False` means the round is closed automatically (the player cannot resume it). `True` in a bonus
  mode lets the player resume interrupted play even on a 0 payout, and the **frontend must close the round itself**.
  The SDK writes it to `config.json` (`autoEndRoundDisabled`), but **Studio does not read `config.json` on publish: set
  the mode's `endRound` in `index.json` instead** (`"never"` matches `auto_close_disabled=True`).
- `is_feature`: `True` tells the frontend to keep the current bet mode without asking again each round (unlike a bonus
  buy, which is confirmed each time).
- `is_buybonus`: the mode was bought directly (the frontend may change assets).

```python
BetMode(
    name="base", cost=1.0, rtp=self.rtp, max_win=self.wincap,
    auto_close_disabled=False, is_feature=True, is_buybonus=False,
    distributions=[
        Distribution(criteria="wincap", quota=0.001, win_criteria=self.wincap, conditions={
            "reel_weights": {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1}},
            "scatter_triggers": {4: 1, 5: 2}, "force_wincap": True, "force_freegame": True}),
        Distribution(criteria="freegame", quota=0.1, conditions={
            "reel_weights": {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1}},
            "scatter_triggers": {3: 50, 4: 20, 5: 5}, "force_wincap": False, "force_freegame": True}),
        Distribution(criteria="0", quota=0.4, win_criteria=0.0, conditions={"reel_weights": {self.basegame_type: {"BR0": 1}}}),
        Distribution(criteria="basegame", quota=0.5, conditions={"reel_weights": {self.basegame_type: {"BR0": 1}}}),
    ],
)
BetMode(
    name="bonus", cost=100.0, rtp=self.rtp, max_win=self.wincap,
    auto_close_disabled=False, is_feature=False, is_buybonus=True,
    distributions=[
        Distribution(criteria="wincap", quota=0.001, win_criteria=self.wincap, conditions={
            "reel_weights": {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1, "WCAP": 5}},
            "mult_values": {self.basegame_type: {1: 1}, self.freegame_type: {2: 10, 3: 20, 4: 50, 5: 60, 10: 100, 20: 90, 50: 50}},
            "scatter_triggers": {4: 1, 5: 2}, "force_wincap": True, "force_freegame": True}),
        Distribution(criteria="freegame", quota=0.1, conditions={
            "reel_weights": {self.basegame_type: {"BR0": 1}, self.freegame_type: {"FR0": 1}},
            "scatter_triggers": {3: 50, 4: 20, 5: 5},
            "mult_values": {self.basegame_type: {1: 1}, self.freegame_type: {2: 60, 3: 80, 4: 50, 5: 20, 10: 15, 20: 10, 50: 5}},
            "force_wincap": False, "force_freegame": True}),
    ],
)
```

## Distribution conditions

Each `Distribution` has:

1. **`criteria`**: a one-word name for the win condition.
2. **`quota`** or **`fixed_amt`** (exactly one): `quota` is the share of the mode's simulations; quotas are normalized, so
   they need not sum to 1, and every criteria gets at least 1 simulation. `fixed_amt` is an exact count; fixed amounts are
   assigned first and the rest split by quota. If fixed amounts exceed the number requested in `run.py`, the mode runs the
   larger number.
3. **`conditions`**: any keys. The SDK itself uses `reel_weights` (**required**), `force_wincap`, `force_freegame` (both
   default `False`) and `scatter_triggers` (weighted number of Scatters to force, read by `draw_board()` when
   `force_freegame` is `True`).
4. **`win_criteria`** (optional): if not `None`, the final win must equal it for the simulation to be accepted. Common
   values: `0.0` and `self.wincap`.

Reading the current simulation's conditions:

```python
multiplier = get_random_outcome(self.get_current_distribution_conditions()["mult_values"][self.gametype])
if self.get_current_distribution_conditions()["force_freegame"]:
    ...
```

The point: when a simulation is known to be, say, a max win, bias the reelset and weight large prizes or multipliers
instead of redrawing outcomes that will mostly be rejected.

## Symbols

When the `GameState` is created, `SymbolStorage` builds one `SymbolDefinition` per name in `config.paytable` or
`config.special_symbols`. Each symbol placed on the board is a light `Symbol` object from its definition
(`src/calculations/symbol.py`). A board is a 2D array of symbols.

Each symbol has:

- `name`: short name, usually 1 or 2 letters.
- `special_flags`, `is_special`: the `special_symbols` properties that list this name.
- `wild` / `scatter` are `True` when flagged; a `multiplier` flag starts at `multiplier = 1`, a `prize` flag at `prize = 0`.
- `defn.is_paying`, `defn.paytable`: set when the name is in `config.paytable`.

Special functions run on every new symbol of a given name (set in `GameStateOverride`, called once when the `GameState`
is created):

```python
def assign_special_sym_function(self):
    self.special_symbol_functions = { "W": [self.assign_mult_property] }

def assign_mult_property(self, symbol):
    multiplier_value = get_random_outcome(self.get_current_distribution_conditions()["mult_values"][self.gametype])
    symbol.assign_attribute({"multiplier": multiplier_value})
```

`Symbol` uses `__slots__`, so **only these attributes can be set**: `explode`, `locked`, `scatter`, `wild`,
`has_multiplier`, `multiplier`, `has_prize`, `prize`. Anything else raises `AttributeError`.

Attributes:

```python
if self.board[reel][row].check_attribute("prize", "multiplier"): ...   # True if any is set (not None/False) or is a special flag
if symbol.check_attribute("prize"):
    win += symbol.get_attribute("prize")

# an "enhance" symbol adding multipliers to wilds on the board
if len(self.special_syms_on_board["enhance"]) > 0:
    for sym in self.special_syms_on_board["wild"]:
        mult_val = get_random_outcome(self.config.mult_values[self.gametype])
        self.board[sym["reel"]][sym["row"]].assign_attribute({"multiplier": mult_val})
```
