---
name: kit-overview
description: Game kit: start a new burst, slot or Slot Engine game and the rules that always apply.
---

# Game Kit

Everything we learned making games in this collection, packed so the next game starts from a working base instead of from scratch.
It is built only from the games made in this project (see [GAMES.md](GAMES.md)). Nothing in the kit edits another game's folder.

## Start a new game

```
python games/_game-kit/new_game.py <folder-name> "<Game Name>" --family burst --unit <word> --buys a,b,c,d --organic <name>
python games/_game-kit/new_game.py <folder-name> "<Game Name>" --family slot
python games/_game-kit/new_game.py <folder-name> "<Game Name>" --family slot-engine   # default for new slot math
```

**New slot math uses Slot Engine 0.4** (TypeScript): see [slot-engine/README.md](slot-engine/README.md).
**Play any game locally** with the shared Slot Engine LGS: `cd games/_slot-engine && npm run lgs`, then http://localhost:7772
(see [../_slot-engine/README.md](../_slot-engine/README.md)).

Example (how Stack Up would be started):

```
python games/_game-kit/new_game.py stack-up "Stack Up" --family burst --unit stack \
       --buys perfect_streak,glass_tower,skyscraper,gold_bricks --organic bonus_block
```

That creates `games/<folder-name>/` with the standard layout, already wired to build and run:

```
<game>/
  _base/frontend/     untouched copy of the engine frontend (the build reads it, never edits it)
  frontend/           the built game (index.html + assets, fonts, intro video)
  math/               math sources + game_config.json, renamed for the new game
  art/source/         kit_build.py (or reskin.py), theme.py, the art/animation modules, logo + thumbnail makers
  art/                thumbnail_background(.png/_square.png), thumbnail_foreground(.png/_square.png)
  README.md           the to-do list for this game
```

## Pick the family

| Family | What it is | Made from | Pick it when |
|---|---|---|---|
| **burst** | One pixel scene, a mascot does one action per bet (grab, cast, heist, drop). Win table of ~40 prizes, multi-bet modes (1/2/3/5/10), a 1.25× boost mode and 4 bonus buys with greed / egg / crowns mechanics. | Loot Goblin engine → Cove Raider → Koi Pond Catch → Claw Machine Frenzy | The idea is "a character does a thing and brings back a prize". Most of our newer pixel games. |
| **slot-engine** | Math-first start on Slot Engine 0.4: 7×5 cluster pays, cascades, free spins with sticky wilds, 100× buy, optimizer, `upload/Math` publish + checks. | Slot Engine's cluster example, reworked | Any new slot math (the default). Pair it with a frontend that reads its book events. |
| **slot** | 7×5 cluster-pays tumble slot with sticky multiplier wilds, a collector, 3 bonus buys, an ante mode and a Max Win Hunt. | Cosmic Abduction framework → Kraken's Plunder, Sushi Conveyor, Retro Racer, Blood Moon Ball | The idea is a symbol grid. |

## Then, for a burst game

1. **Math**: edit `math/game_config.json` (win table names and prizes, loss gags, bonus labels; keep the pays unless you want to retune), then
   `cd math && python run.py --out out && python gen_docs.py && python verify_math.py`. All gates must pass and the verifier must say PASS.
2. **Words**: edit `art/source/theme.py` (every piece of text, the rules page, music, sounds). See [burst/THEME_GUIDE.md](burst/THEME_GUIDE.md).
3. **Art and animation**: rewrite the four modules in `art/source/` (`<unit>_c.js` scene, `<unit>_a.js` sequences, `<unit>_x.js` extras, `<unit>_sfx.js` sounds). They start as the Claw versions so the game runs on day one. The names each module must provide are listed in [burst/ENGINE.md](burst/ENGINE.md).
4. **Build**: `python art/source/kit_build.py` (writes `frontend/index.html`). It stops with a clear message if the theme is missing a word.
5. **Logo and lobby art**: `python art/source/make_logo.py`, `node art/source/make_thumbnails.mjs`.
6. **Test**: see [CHECKLIST.md](CHECKLIST.md): forced rounds in all three views, the SFX meter, a blind screenshot review.
7. **Preview page**: `python art/source/build_preview.py` makes a single offline HTML preview with real books.

## Then, for a slot game

See [slot/README.md](slot/README.md): edit `art/source/reskin.py` (names, colours, text) and the three art files, run it, then the same checklist.

## Stake compliance (built in)

Every new game gets `frontend/kit/stake-kit.js`: currency formatting, Space bar, bet restore, resume after refresh,
balance guard, replay mode, social wording, the rules disclaimer and controls guide, and bonus click handling.
These fix the rejections Stake has sent us (KR-1 to KR-21 in the engine-review skill). Use them, don't re-write them per game:
see [shared/README.md](shared/README.md). Tests: `node --test "_game-kit/shared/test/*.test.js"`.

## Rules that always apply

Read [CHECKLIST.md](CHECKLIST.md) before delivering. The short version:

- Never change `games/cosmic-abduction` or `games/loot-goblin`. Bases are copied into the new game's own `_base`.
- Every game gets its own folder with `frontend`, `math` and `art`.
- The bonus button shows only the word **BONUS**: no emoji, no icon.

## Tools that call the Claude API: always use prompt caching

Game frontends never call the Claude API (Stake allows no outside fetches at runtime). This rule is for our own tools and scripts
(rig studio, art or text helpers, game-info writers, CRM tools). Every request they send uses prompt caching:

- **Stable first, changing last.** Order the prompt tools → system → messages. Instructions, tool lists, style guides and
  reference docs go first; timestamps, the user's input and per-game data go last.
- **Mark the end of the stable part.** Put `cache_control: {"type": "ephemeral"}` on the last block that is identical on every
  request (usually the last system block or the last tool). Never put it on a block that changes each request: that writes a new
  cache entry every time and never gets a hit.
- **Chats:** for a growing conversation, set `cache_control` at the top level of the request (automatic caching). It moves the
  cache point forward each turn.
- **Size:** on Claude 5 models, prompts under 512 tokens are not cached (and no error is returned).
- **Lifetime:** the default is 5 minutes, refreshed for free on each hit. Use `{"type": "ephemeral", "ttl": "1h"}` only when calls
  are usually more than 5 minutes apart (it costs 2× base input to write).
- **Check it works:** on the second call, `usage.cache_read_input_tokens` must be above 0. If both it and
  `cache_creation_input_tokens` are 0, the prompt was too short or the breakpoint is on changing content.

Docs: https://platform.claude.com/docs/en/build-with-claude/prompt-caching
