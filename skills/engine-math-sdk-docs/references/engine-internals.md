# Math SDK: board, wins, events, force files, config, executables, state, win manager, outputs

Source: Engine's Math SDK documentation, as supplied by the studio on 2026-11-23.

## Board

The board is a 2D array of symbol objects, `self.board[reel][row]`; each position has its own symbol instance.

```
self.print_board(self.board) ->
L5 L3 L4 L4 L4
L3 H4 L3 H1 L4
L3 H1 S  L3 H1
```

- **Special symbols on the board**: when a board is drawn, symbols listed in `config.special_symbols` are collected in
  `special_syms_on_board = {'property': [{'reel': int, 'row': int}]}`.
  ```python
  if len(self.special_syms_on_board['scatter']) >= min_scatter:
      self.run_freespin_from_base()
  ```
  After cascades or any custom action that changes symbols, call `get_special_symbols_on_board()` (from `Board`) to refresh it.
- **Tumbling**: winning symbols get the attribute `explode`; `tumble_board()` (class `Tumble`) removes them and refills
  each reel from the symbols above it on the reelstrip.
- **Padding (top/bottom symbols)**: with `config.include_padding = True`, the symbols just above and below the board are
  included in the `reveal` event's `board`. **In emitted events the active board then starts at `row = 1`** (row 0 is the
  top symbol, row `len(board) + 1` the bottom), and row positions in win and tumble events are shifted by one. Inside the
  gamestate, `self.board` holds only the active rows from 0; padding is in `self.top_symbols` / `self.bottom_symbols`.
  In tumbling games the top symbol is preserved during the tumble.

## Wins

Built-in win methods, each a class in `src/calculations/`: **Lines**, **Ways**, **Cluster**, **Scatter**
(e.g. `Lines.get_lines(self.board, self.config)`). All return the same structure, stored in `self.win_data`:

```python
win_data = { 'totalWin': float, 'wins': [ {...}, ... ] }

# a line win
{ 'symbol': 'H1', 'kind': 5, 'win': 300, 'positions': [{'reel': 1, 'row': 1}, ...],
  'meta': { 'lineIndex': 12, 'multiplier': 10, 'winWithoutMult': 30, 'globalMult': 1, 'lineMultiplier': 10 } }
```

- Entries in `wins` must have `positions` when using the predefined win events (rows are shifted for padding).
- `meta` carries what the frontend may need: multipliers applied, the base win, `lineIndex` (from `config.paylines = {index: [line]}`).
- **Units**: in `win_data` amounts are floats in multiples of the bet. **Emitted events use integers in hundredths of the
  bet**, so the `300` above is sent as `30000`.
- **Multipliers**: lines use `apply_mult()` from `src/wins/multiplier_strategy.py` with a strategy (`global`, `symbol`,
  `combined`); with `combined` or `symbol`, multipliers above 1 on winning positions are **added together**. Ways handles
  its own (`symbol`: symbol multipliers multiply the number of ways; `board`; `global`). Cluster and scatter add up the
  winning symbols' `multiplier` attributes and multiply by the global multiplier.
- **Overlay**: cluster and scatter wins include `meta.overlay = {'reel': int, 'row': int}`, the board position closest to
  the centre of mass of the winning symbols (where the frontend shows the win amount).

Typical win step in `run_spin()` (logic, wallet, events kept separate):

```python
self.win_data = Lines.get_lines(self.board, self.config, global_multiplier=self.global_multiplier)
Lines.record_lines_wins(self)
self.win_manager.update_spinwin(self.win_data["totalWin"])
Lines.emit_linewin_events(self)
```

## Win manager (`self.win_manager`, `src/wins/win_manager.py`)

A new `WinManager` is created per bet mode in `run_sims()`, with that mode's maximum win.

| Value | Meaning | Updated by |
|---|---|---|
| `spin_win` | Win of one `reveal`; reset for each free spin | `update_spinwin(amount)` adds, `set_spin_win(amount)` replaces (e.g. apply a multiplier at the end of a tumble sequence), `reset_spin_win()` clears |
| `tumble_win` | Running win across consecutive tumbles in one reveal (for banners, end-of-sequence multipliers) | game code |
| `running_bet_win` | Cumulative win of the simulation; its final value equals the payout multiplier | automatically by `update_spinwin` / `set_spin_win` |
| `basegame_wins` / `freegame_wins` | Per-simulation split, reset in `reset_book()`; written to `lookUpTableSegmented` | `update_gametype_wins(self.gametype)` once base-game actions finish and at the end of **each** free spin |
| `total_cumulative_wins`, `cumulative_base_wins`, `cumulative_free_wins` | Across the mode, for the RTP printed in the terminal; each capped at `max_allowed_win` | `update_end_round_wins()` inside `imprint_wins()` |

**`self.final_win` must equal `basegame_wins + freegame_wins`**, or an `AssertionError` (`Base + Free game payout mismatch!`)
is raised. Forgetting `update_gametype_wins()` is the usual cause.

## Events

Events are the JSON objects the RGS returns from the play call, and most of a game's library. **Anything not contained in
or implied by the events cannot be shown to the player**: board symbols, free-spin counters, win counters, symbol wins,
multipliers, special symbol actions. Every event must be handled by the frontend.

```python
event = { "index": int, "type": str, "<field>": ... }      # index counts events in the simulation; type is a one-word id
gamestate.book.add_event(event)
```

Built-in `type` names are in `EventConstants` (`src/events/event_constants.py`). Win amounts are integers in hundredths of
the bet, capped at the wincap. Events are imported explicitly (not attached to the gamestate) and should be emitted
**immediately after** the board change they describe, so each is a snapshot of the game at that moment:

```python
from src.events.events import update_freespin_event
update_freespin_event(self)
```

### Built-in events (`src/events/events.py`)

| Function | Event `type` | What it logs |
|---|---|---|
| `reveal_event(gamestate)` | `reveal` | The board, with padding symbols if enabled |
| `win_info_event(gamestate, include_padding_index=True)` | `winInfo` | Winning positions and amounts (rows adjusted for padding) |
| `set_win_event(gamestate, winlevel_key='standard')` | `setWin` | Cumulative win of one outcome, with its win level |
| `set_total_event(gamestate)` | `setTotalWin` | Total win of the round including all free spins |
| `set_tumble_event(gamestate)` | `setTumbleWin` | Wins from consecutive tumbles |
| `update_tumble_win_event(gamestate)` | `updateTumbleWin` | Tumble win banner amount |
| `tumble_board_event(gamestate)` | `tumbleBoard` | Positions removed in a tumble and their replacements |
| `update_global_mult_event(gamestate)` | `updateGlobalMult` | Global multiplier changes |
| `fs_trigger_event(gamestate, include_padding_index, basegame_trigger, freegame_trigger)` | `freeSpinTrigger` / `freeSpinRetrigger` | Free spins triggered or retriggered, with Scatter positions. Exactly one of the two trigger flags must be `True`; `tot_fs` must be > 0 |
| `update_freespin_event(gamestate)` | `updateFreeSpin` | Current free spin number and total |
| `freespin_end_event(gamestate, winlevel_key='endFeature')` | `freeSpinEnd` | End of the feature, with the final win level |
| `enter_bonus_event(gamestate)` | `enterBonus` | Feature entry, with `gamestate.bonus_type` as the reason |
| `wincap_event(gamestate)` | `wincap` | Max win reached; stops further spins |
| `final_win_event(gamestate)` | `finalWin` | Final payout multiplier of the simulation |

`json_ready_sym(symbol, special_attributes)` turns a symbol into a dict with only the listed attributes that are set (or
are special flags). Events are deep-copied so later changes do not alter past events.

## Force files

Each bet mode gets `force_record_<betmode>.json`: for every key passed to `self.record()`, the book ids where it happened.

```python
def run_freespin_from_base(self, scatter_key: str = "scatter") -> None:
    self.record({ "kind": self.count_special_symbols(scatter_key), "symbol": scatter_key, "gametype": self.gametype })
    self.update_freespin_amount()
    self.run_freespin()
```

```json
[ { "search": [ {"name": "gametype", "value": "basegame"}, {"name": "kind", "value": "5"}, {"name": "symbol", "value": "scatter"} ],
    "timesTriggered": 22134, "bookIds": [7, 12] } ]
```

- Keys and values are converted to strings. Keys are unique; a book id is not repeated within a key but can appear under several keys.
- `record()` only stages the entry (`self.temp_wins`); it is written in `imprint_wins()` once the simulation is **accepted**,
  so rejected simulations leave nothing behind.
- `force.json` (written after all modes) lists every unique search field and value per mode: use it to build a
  drop-down of forceable outcomes while prototyping.
- The optimizer uses these keys to find max-win and freegame books.
- Searching: `ForceTool` in `utils/search_tool/forcetool_ids.py`: `find_partial_key_match`, `find_union_key_match`,
  `find_payout_range_ids` (payout range in the lookup table). Examples in `utils/search_tool/forcetool_example.py`.

## Config

`GameConfig` inherits `Config`, which defines win levels, output paths (`construct_paths()`, **call it after `game_id` is
set**) and `read_reels_csv()`.

Win levels come from `get_win_level(win_amount, winlevel_key)`: key `"standard"` for `setWin` events, `"endFeature"` for
`freeSpinEnd`. Both split wins into 10 levels, the top ones relative to the wincap of the mode being simulated. Override
`get_win_level()` in `GameConfig` for custom levels.

| Field | Default | Meaning |
|---|---|---|
| `basegame_type` / `freegame_type` | `"basegame"` / `"freegame"` | Gametype keys used throughout the engine |
| `include_padding` | `True` | Include the symbols above and below the board in events |
| `output_regular_json` | `True` | Uncompressed books as one JSON array (`.json`); `False` writes JSON lines (`.jsonl`) |
| `write_event_list` | `True` | Write `event_config_<mode>.json`, one example of every event type the mode emits |
| `min_denomination` | `0.1` | Written to `config.json` |

## Executables (`src/executables/executables.py`)

Reusable actions, overridable in `GameExecutables` / `GameCalculations`. They generally return nothing. `Executables`
inherits `Conditions` and `Tumble` (and through it `Board` and `GeneralGameState`), so `draw_board()`,
`force_special_board()`, `get_syms_on_reel()` and `count_special_symbols()` are available on the gamestate.

| Function | Does |
|---|---|
| `tumble_game_board()` | Removes winning symbols, refills, emits the tumble board event |
| `emit_tumble_win_events()` | Sends win and new board information after a tumble |
| `evaluate_wincap()` | Stops further spins when the running win reaches the wincap |
| `check_fs_condition(scatter_key="scatter") -> bool` | Enough Scatters to trigger free spins? |
| `check_freespin_entry(scatter_key="scatter") -> bool` | Is the bet mode criteria expecting a free-spin trigger? |
| `run_freespin_from_base(scatter_key="scatter")` | Records the trigger, sets total free spins, runs the free spins |
| `update_freespin_amount(scatter_key="scatter")` | Sets the initial number of spins and emits the event |
| `update_fs_retrigger_amt(scatter_key="scatter")` | Adds spins on a retrigger |
| `update_freespin()` | Before each free-spin reveal: resets spin win data |
| `end_freespin()` | Emits the total awarded in the free spins |
| `evaluate_finalwin()` | Checks base + free sums and sets the payout multiplier |
| `update_global_mult()` | Increments the global multiplier and emits the event |

Win-type events are static methods on the calculation classes: `Lines.emit_linewin_events(gamestate)`,
`Ways.emit_wayswin_events(gamestate)`.

## State (`GeneralGameState`, `src/state/state.py`)

Abstract base of every gamestate.

| Method | Does |
|---|---|
| `create_symbol_map()` | Builds `SymbolStorage` from the paytable and special symbols |
| `assign_special_sym_function()` *(abstract)* | Override to define special symbol behaviour; warns if none are defined |
| `reset_book()` | New `Book`, clears board, win data, win manager and per-simulation values |
| `reset_seed(sim=0, seed_override=None)` | Seeds the RNG from the simulation number (reproducible) |
| `reset_fs_spin()` | Enters the free game: updates `gametype`, resets spin wins |
| `get_betmode(name)` / `get_current_betmode()` | Bet mode config (warns if not found) |
| `get_current_betmode_distributions()` / `get_current_distribution_conditions()` | Distribution / conditions for the current simulation's criteria |
| `check_current_repeat_count(warn_after_count=1000)` | Warns every N repeats of one simulation: a criteria is hard to satisfy |
| `record(description)` | Stages a force-file key for this simulation |
| `check_force_keys(description)` / `combine(modes, betmode_name)` | Maintain the force-key set across modes |
| `imprint_wins()` | Saves the accepted simulation to the library and updates the win manager |
| `update_final_win()` | Computes and verifies the final win; caps at the wincap; asserts base + free = final |
| `check_repeat()` | Decides whether the spin must be repeated to meet its criteria |
| `run_spin(sim, simulation_seed)` / `run_freespin()` *(abstract)* | Implemented by each game |
| `run_sims(...)` | Runs a batch for a mode on a thread: new `WinManager`, RTP printout, temporary books and lookup tables |

`Conditions` (`src/state/state_conditions.py`) adds: `in_criteria(*args)`, `in_mode(*args)`, `is_wincap()`,
`is_in_gametype(*args)`, `get_wincap_triggered()`.

## Outputs (`game/library/`)

- **Books**: `books/books_<mode>.json` uncompressed (for frontend testing and debugging events: run only a few), or
  `publish_files/books_<mode>.jsonl.zst` compressed (what is uploaded and returned by the play call).
  `configs/books_<mode>.verification.json` holds a hash of the book payouts, the SHA-256 of the books file and the entry
  count; `utils/rgs_verification.py` uses it to compare books with the lookup table without decompressing.
- **Force files**: `force_record_<mode>.json` per mode, then `force.json`.
- **Lookup tables**: `lookup_tables/lookUpTable_<mode>.csv` (weights 1, the optimizer's input) →
  `publish_files/lookUpTable_<mode>_0.csv` (optimized; starts as a copy of the unoptimized table).
  **An existing `lookUpTable_<mode>_0.csv` is NOT overwritten when simulations are run again.** After regenerating
  books, re-run the optimization or delete the old file, or its payouts will no longer match the new books and
  publishing fails.
  `lookUpTableSegmented_<mode>.csv` (criteria and base/free wins per simulation) is for analysis only and is not uploaded.
- **Configs** (`configs/`, written by `generate_configs()` after simulations and again after optimization):
  `math_config.json` (optimizer: bet modes, RTP splits, parameters), `config_fe_<game_id>.json` (frontend: symbols, padding
  reels, bet modes), `config.json` (bet modes and file hashes). **Studio does not read `config.json`; it reads only
  `index.json` and the files it lists.** With `write_event_list`, `configs/event_config_<mode>.json` lists one example of
  every event type per mode.
- `publish_files/index.json`: each mode's name, cost, books file and optimized lookup table.
- Paths are built by `OutputFiles` in `src/config/output_filenames.py`.
