# Slot Engine family (math in TypeScript, Slot Engine 0.4)

The default for new slot math in this repo.

```
python games/_game-kit/new_game.py <folder> "<Game Name>" --family slot-engine
cd games/<folder>/math
npm run quick        # 10% simulation for a fast look
npm run math         # full simulation (500k base / 100k bonus) + optimization to 96.7% + analysis
npm run publish      # -> games/<folder>/upload/Math  + checks (upload exactly that folder, named "Math")
cd ../../_slot-engine && npm run lgs   # play it at http://localhost:7772
```

## What the template is

`template/math/` starts from Slot Engine's own cluster example, reworked:

| File | Holds |
|---|---|
| `index.ts` | game id/name, symbols and cluster pays (5..15+), the two modes (base 1x, bonus buy 100x), result sets, simulation counts, optimizer targets, `rootDir: __dirname` (needed by the LGS/Panel) |
| `src/reels.ts` | generated reel strips from symbol weights: `base`, `free`, and a `maxwin` search strip (top symbol + wild, so cascades chain up to the cap) |
| `src/flow.ts` | the round: draw, sticky wilds (free spins), cascades via core `tumbleBoard`, scatter rules (game-owned since 0.4), free spins + retriggers, book events |
| `publish.mjs` | copies `__build__/publish_files` to `../upload/Math`, runs `_slot-engine/verify_publish.py` |

Book events (amounts are x the bet): `reveal`, `sticky`, `clusterWin`, `tumble`, `spinWin`, `fsTrigger`, `fsSpin`,
`fsRetrigger`, `fsEnd`, `finalWin`. The frontend reads them; see the comment at the top of `src/flow.ts`.

## Starter frontend

`template/frontend/` is copied to `games/<folder>/frontend/` (`{{GAME_NAME}}`, `{{GAME_ID}}`, `{{GAME_FOLDER}}` filled in), next to
`kit/stake-kit.js`. Plain HTML/CSS/JS, no build step, no art, about 120 KB with the kit: the game is playable right after
`npm run publish` (`cd games/_slot-engine && npm run lgs -- <folder>`, restart it after the first publish).

| File | Holds |
|---|---|
| `config.js` | **edit first**: RTP and max win per mode, mode names and costs, symbols (tile text, colour, pays), scatter tables, autoplay counts, animation times. Must equal the math; the rules page, bonus confirmation and balance check read from it |
| `game.js` | launch params, RGS calls, one handler per book event (`EVENTS`), board animation, autoplay, bonus buy, rules page, replay, resume |
| `style.css` | layout for 1200x675 down to 400x225 (buttons beside the board) and phones (buttons under it); lines marked KEEP are approval rules |
| `index.html` | the page; loads `kit/stake-kit.js`, `config.js`, `game.js` |

What it already does for approval: `sessionID` / `rgs_url` / `lang` / `currency` / `device` / `social` / `demo` from the URL;
authenticate on load; bet levels and default from authenticate; `config.jurisdiction` switches; balance check before every
play; end-round only when `round.active`; resume dialog for an open round; RGS errors as text; currency through the kit's
table; Space = spin; autoplay settings and bonus confirmation before any play; sound toggle; rules with RTP, max win, pays,
modes, controls and the disclaimer; social wording; replay (`replay=true&game=&version=&mode=&event=`) with Play / Play again.

When the math changes: a new book event needs a handler in `EVENTS` (unknown types are skipped), new symbols or modes go
in `config.js`, and the rules text in `rulesHtml()` must still describe how the game pays. Then run the checks in
`_game-kit/CHECKLIST.md`.

## Rules that save time

- Every rare criteria needs an easy way to happen, or the simulation stalls (it retries until the criteria is met):
  give `maxwin` its own rich strip, force scatters with `drawBoardWithForcedStops` for `freespins`.
- A cascade can drop in a trigger on a `0` / `basegame` result set: the flow rejects that sim (`addSpinWin(-999999999)`).
- The optimizer needs one target without `hitRate` per mode (it absorbs the rest) and at least one target with open RTP.
- Keep pays multiples of 0.1x; max win via `maxWinX`; target RTP per mode via `GameMode.rtp` (Stake band 90–98%).
- 0.4 rules: book ids start at 0; scatter → free-spin tables live in the game; `tag()` (not `record()`); run with `--slot-engine-run`.
- Shared mechanics in `games/_slot-engine/features`: `cascade`, `expandSymbols`, `StickySymbols` (import
  `../../../_slot-engine/features` from `math/src`). The template uses `StickySymbols` for sticky wilds in free spins.
- `npm run publish` first runs `tools/repack_books.py`: Slot Engine writes empty zstd frames into the books and the local
  server (Node zstd) fails on them with "Unknown frame descriptor". Restart the LGS after publishing.
- `npm run math` takes a few minutes at full size; use `npm run quick` while changing things.

Smoke test (1 Nov 2026): a game made from the template simulated, optimized to 96.700% in both modes, published to
`upload/Math` and passed `verify_publish.py` including the Math SDK checks; `tsc --noEmit` clean.
