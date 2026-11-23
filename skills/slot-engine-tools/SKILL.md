---
name: slot-engine-tools
description: Shared Slot Engine tools: local game server, verify_publish.py, shared mechanics.
---

# Slot Engine tools (shared by every local game)

Slot Engine 0.4 ([docs](https://slot-engine.dev/docs/core), [migration guide](https://slot-engine.dev/docs/core/other/migration-guides)) installed once here:
`@slot-engine/core` 0.4.0, `@slot-engine/lgs` 0.1.0, `@slot-engine/optimizer` 0.2.0, `@slot-engine/panel` 0.3.0.

## Play any game locally

```
cd games/_slot-engine
npm run lgs                  # every game; or: npm run lgs -- lantern-tide derby-dash
```

- RGS (Slot Engine LGS) on `http://localhost:7771`, frontends + launcher on **http://localhost:7772**.
- The launcher lists every game it found (64 today) with **PLAY** and **SOCIAL** buttons. Each makes a fresh session
  (10,000.00 USD) and opens `games/<game>/frontend/index.html?sessionID=…&rgs_url=http://localhost:7771`.
- Outcomes are drawn from the game's published lookup table and books, exactly like Stake's RGS, so play RTP = table RTP.
  It works for Slot Engine games **and** Python Math SDK games: the server reads the files, not the game code.
- Math is found in the first of: `math/stake_upload`, `math/__build__/publish_files`, `math-slot-engine/__build__/publish_files`,
  `math/library/publish_files`, `math` (any folder with `index.json` + `lookUpTable_<mode>_0.csv` + `books_<mode>.jsonl.zst`).
- Force an outcome for a session: `PUT http://localhost:7771/lgs/sessions/<sessionID>/force` with `{"force": {"bookId": 123}}`
  or `{"force": {"payoutMultiplier": 250}}`; clear it with `{"force": null}`. Replays: `GET /bet/replay/<game>/<version>/<mode>/<event>`.
- `npm run lgs -- --list` lists what it found. Books are unpacked once to `.cache/` (refreshed when the books change).
- Ports: `LGS_PORT`, `LGS_WEB_PORT` env vars. In the desktop app: preview config `local-games`.

## Check a math upload folder (any game)

```
python games/_slot-engine/verify_publish.py <folder> --rtp 0.967 --max-win 10000
```

Ids from 0, payouts in steps of 10, book payout == table payout, RTP per mode, modes within 0.5%, and the official
Math SDK `rgs_verification.execute_all_tests`.

## Shared mechanics: `features/`

Dependency-free TypeScript, `reels[col][row]` grids (follows the XGENIA node specs of the same names):

| Function | What it does |
|---|---|
| `cascade(reels, winPositions, {symbolWeights, rng})` | Cascade The Reels: remove winners, gravity, refill from the top (weighted, or uniform over symbols present). Returns `reels`, `fill`, `moves`. |
| `expandSymbols(reels, {symbol, mode, replaceWith, minCount})` | Expand Symbols: `column` / `row` / `cross` / `block2x2` / `block3x3` / `cell`. Returns `reels`, `spans`, `anchors` (`[row, col]`), `expandedCount`, `changed`. |
| `new StickySymbols({stickySymbol, replaceWith, duration, captureOnDo, tick})` | Sticky Symbols: `.do(reels)`, `.capture(reels)`, `.reset()`. Merge → age → capture from the landed grid. Returns `reels`, `stickyPositions`, `stickyCount`, `changed`. |

Inside a Slot Engine game, core's `ctx.services.board.tumbleBoard()` already does the cascade on the real board; use
`expandSymbols` / `StickySymbols` on `symIds(board.getBoardReels())` and write back with `board.setSymbol(col, row, sym)`.
Tests: `node --import tsx --test features/features.test.ts`.

## New games

`python games/_game-kit/new_game.py <folder> "<Name>" --family slot-engine` (see `_game-kit/slot-engine/README.md`).

## Older Slot Engine games (0.3.x)

They keep their own pinned `node_modules` (0.3.1 / 0.3.2) and still work. Four games (chicken-chase, ghoulful-chase,
hammer-swine, piggy-smash) have no local install and use the repo root's 0.3.1, so the root stays on 0.3.x.
To move a game to 0.4: pin `@slot-engine/core` 0.4.0 in its `package.json`, then follow the migration guide:
book ids start at 0 (drop any `id - 1`), `scatterToFreespins` / `anticipationTriggers` / `getFreeSpinsForScatters()` /
`verifyScatterCount()` move into the game, `record()` → `tag()`, re-run simulations.
