---
name: kit-checklist
description: Delivery checklist for every game made from the kit.
---

# Checklist (every game)

Lessons from the games in [GAMES.md](GAMES.md). Each line is something that went wrong once.

## Folders and rules
- [ ] Never change `games/cosmic-abduction` or `games/loot-goblin`. Do not build straight out of them either: the base is copied into the new game's `_base/` (new_game.py does this).
- [ ] The game lives in its own folder with `frontend/`, `math/`, `art/` (and `art/source/` for the build files).
- [ ] The bonus button reads **BONUS** in the pixel font. No emoji, no icon (kit_build.py does it).

## Math (burst)
- [ ] `game_config.json`: `gameID`, `workingName`, mode names, win table names/prizes, loss and save gags, raid tier labels, bust causes, empty-grab items.
- [ ] `python run.py --out out` → all gates pass (Claw and Stack: 184/184).
- [ ] `python gen_docs.py` → MATH_REPORT.md, README.md, STAKE_MATH_UPLOAD.txt and the 34 publish files in `stake_upload/`. Read the report once: the prose is themed by hand (Claw's said "Headclaw numbers" after a blind find-and-replace).
- [ ] `python verify_math.py` → PASS (20M draws). It reads the volatility cap from `stdLimit`; for a high-volatility game (West of Time: base std 15) raise `stdLimit` and run 50M+ draws.
- [ ] Reproducibility: `python run.py --out /tmp/x` again and diff against `stake_upload/` → 0 differences.
- [ ] MATH_SIGNOFF.md written from the previous game's, with the new numbers.

## Stake compliance (kit modules, `shared/`; KR-n = engine-review stake-dashboard.md)
- [ ] `frontend/kit/stake-kit.js` is there and loads before the game script (new_game.py / kit_build.py / reskin.py do it). Old kit game: `python _game-kit/shared/sync_kit.py games/<game>/frontend`.
- [ ] `node --test "_game-kit/shared/test/*.test.js"` passes; after social_words.py changes, `python _game-kit/shared/make_sweeps.py` and sync.
- [ ] KR-1: every Space binding is `StakeKit.installSpaceHandler`. No other keydown handler spins or lets a focused button take Space.
- [ ] KR-2/3/4: every amount goes through `formatBalance` / `formatBet` / `formatWin` (no `toFixed(2)` or `toLocaleString` on money). Mock with XSC, XGC, XEC, JPY and an unknown code.
- [ ] KR-5: new player text works in social mode; whole sentences that read badly word by word go in `StakeKit.addSocialPhrases`. Run social_text_check.py.
- [ ] KR-6: the bet after a refresh comes from `StakeKit.restoreBet` (no localStorage bet).
- [ ] KR-7: an open round on authenticate goes through `StakeKit.resumeRound` (Resume / Skip, end-round after). Test with `abort-end-round on`.
- [ ] KR-8: every play path (Space, button, autoplay, each buy, ante) checks `StakeKit.canAfford`. Mock `balance 0` and just below a buy: no `/wallet/play`.
- [ ] KR-12: replay goes through `StakeKit.createReplay`; any new bet control is in its `hide` list or marked `data-kit-bet`.
- [ ] KR-16/17: the rules page shows `StakeKit.disclaimerHtml()` and `StakeKit.controlsGuide(KIT_CONTROLS)`; a new control gets an entry (burst: `T['CONTROLS']` in theme.py).
- [ ] KR-19: a bonus calls `KIT_SKIP.stepBoundary()` at each free spin / grab, so a click finishes the current step only.
- [ ] KR-21: the game sets `--kit-bg`, `--kit-fg`, `--kit-accent` (and font) from its palette so the kit dialogs match.
- [ ] Still per game (no module): KR-9 ante vs buys, KR-10/11 layout at every size, KR-13/14/15 rules vs math, KR-18 tile art, KR-20 console (make the logo before review).

## Frontend
- [ ] `python art/source/kit_build.py` runs without "theme is missing words".
- [ ] Nothing refers to a prop by position at build time: a sequence built before the round starts must use constants (`castTo(126,55)`), not an object that is still `null` (`egg.x`).
- [ ] What the mascot lifts is what the round pays: `nextPrize` is set in startHeist (map features lift the upgrade item, losses lift a `LOSS_ITEM`).
- [ ] Sizes stay constant: no zoom punches on the scene, no scaled mascots, held items keep their size. A held item never overlaps the charm token.
- [ ] Forced rounds play cleanly with no page errors, in all three views:
      `node _game-kit/burst/test/shots.mjs --ids ids.json --view desktop|portrait|landscape '[...]'` (ids from `pick_ids.py`).
      Cover at least: every loss gag, a save, each loot tier, each feature, each raid (buy and organic), each bust, a level-up, ≥1000×, max win, multi-bet modes.
- [ ] A bonus buy that pays under ×5 plays to the end (Claw and Koi froze there until 15 Oct).
- [ ] Nothing in a sequence is built from state that only exists later: `foes`, `royal`, `egg` etc. are set inside `Do(...)`, never while the step list is being built (West of Time's first bonus build read `royal` before `raidFlavor` ran).
- [ ] A tween never touches an object something else can null (a tumbleweed that rolls off-screen): one TypeError inside a step stopped the whole frame loop until steps were wrapped in try/catch.
- [ ] Quick draws (3+ per round) open the iris themselves if the previous draw closed it, or the scene stays black.
- [ ] Module files load in order a → c → x: the sequence module (`_a.js`) cannot use the scene module's constants at load time, only inside functions.
- [ ] Sounds: `node _game-kit/burst/test/sfx_test.mjs` → every SFX has a peak of about 0.02 or more and no error. (Drop, whir, button and step were too quiet in Claw at first.)
- [ ] A blind review: a fresh agent rates screenshots out of 10 without seeing the code; fix what it flags.

- The engine already owns the globals `N` (music note), `NB` (noise buffer), `C`, `R`, `W`, `H`, `U`, `T`: a module that redeclares one
      fails at load with "Identifier has already been declared" and the title screen never enables (Block Blitz used `GRID`).
- An exception thrown while drawing (not only in a step) stops the whole requestAnimationFrame loop and the round hangs:
      `frame()` wraps `drawScene` in try/catch as well as `tickSeq`.
- A planner that searches with `while` must have a way out: Block Blitz's bonus planner looped forever when a max-win bonus
      needed more rows than a board has (the page froze, so even the test harness hung). Budget the resource, then start a fresh board.
- The kit builder reads the max win and RTP from `game_config.json` (`wincap`, `rtp`) for the intro list, the win ladder and the
      max-win plate; a game with another cap needs no patches. `verify_math.py` still has its own `CAP`/`TARGET_RTP` constants to edit.
- `_game-kit/burst/test/shots.mjs` and `sfx_test.mjs` end any open round before they start: an interrupted run leaves one on
      `dev_rgs.py`, and the resume dialog would otherwise block the next run. `pick_ids.py` takes `max` from the books' capped payout.

## Art
- [ ] `frontend/assets/game-logo.png` (make_logo.py).
- [ ] `art/thumbnail_background.png` 1280×1600, `thumbnail_background_square.png` 1600×1600, `thumbnail_foreground.png` and `_square.png` with transparency (make_thumbnails.mjs draws them with the game's own art).

## Delivery to the computer
- [ ] Commit every file, then check sha256 on the computer.
- [ ] PNGs are re-encoded on the way, so their bytes differ; compare pixels instead (PIL `Image.open(p).tobytes()` md5).
- [ ] The first hash read right after a commit can be stale: re-read (or re-commit) before calling it a mismatch.
- [ ] A preview page (build_preview.py) published for sharing, rebuilt from the final frontend.

- Portrait layout: `PORTRAIT_ASPECT` in theme.py (default 1.45) caps the portrait scene's width:height. A lower value gives a
  taller scene but a narrower view (about 112 × aspect game px wide), so check the two main actors still fit side by side
  (West of Time uses 1.25: a 140 px view). Spare height then grows the rail (`body.roomy`) and spreads the page evenly.
- Canvas text (speech bubbles, floating numbers) is not reached by the DOM social rewrite: route it through `socialText`
  when `SOCIAL` is on (West of Time: `socCanvas` in draw_a.js).
- A sampled music loop: keep it a separate asset fetched on first need (decoded audio is about 11 MB per minute, mono at 48 kHz),
  cut it on a musical repeat with a short baked crossfade, and let the chiptune play until it has decoded.

## 3D games (Gumdrop Trail, 26 Oct 2026)
- [ ] A smooth 3D reference (the Marble Run video) means a real WebGL scene: `art/source/draw_3d.js` (Three.js r170 bundled at
      `frontend/lib/three.module.min.js`, loaded by a `<script type="module">` that sets `window.THREE`; static-only, no CDN) under the
      2D canvas, which keeps the cards, bubbles, particles, HUD bits and transitions. `theme.py` `MODULES['more']` appends extra modules
      to the kit build. The 2D scene stays as the fallback (`?no3d=1`, or no WebGL).
- [ ] The 2D overlay reads positions from projections (`gob.x`/`gob.y` from the pawn mesh, `tileScreen(i)` from the tile mesh), so the
      sequence module never needs to know which layer draws the world.
- [ ] Items the pawn holds must sit just above the head (world y = head top), or they read as scenery.
- [ ] Scenery on the camera side of the trail stays small and far from the lens; tall props go on the far side.
- [ ] `sfx_test.mjs` against a 3D page under software GL samples too sparsely and calls everything quiet: run it with `?no3d=1`.
- [ ] Logo and lobby art come from the live world (`art/source/make_art.mjs`: `g3.snapWorld`, `g3.snapFg`), not the pixel logo maker.
- [ ] The bonus menu can show a rendered vignette of each park (`g3.parkThumb`) with an arcade mode-select layout (`.bthumb`, `.btag`).

## Card types and big book sets (Gumdrop Trail)
- [ ] A `boostModes` entry with `counts: [1,2,3,5,10]` is a family of modes (`<name>`, `<name>_2`, …) and the build adds a second
      bet picker (`#cardPick`, `CARD_MODES`, `homeRoom(mode)`); `T['CARD_PLAIN'] / CARD_ROOMS / CARD_SHORT / CARD_SPIN` name them.
- [ ] `game_config.json` `books: {base, bonus}` scales the seeds and levels so a mode has about that many books; `run.py` streams books
      to the zst file as it builds and runs modes in parallel (`--jobs`). 17.4M books / 888 MB took 12 minutes on 6 workers.
- [ ] With a million books per mode nothing may load a whole books file: `dev_rgs.py` unpacks each mode once into `.cache/` with a
      byte-offset index, `pick_ids.py` streams, `build_preview.py` streams and picks by id.
- [ ] 20 modes = 376 gates; `verify_math.py` at 20M draws per mode takes about 12 minutes.
- [ ] The engine ends every round with `play([M(HOME.x,HOME.y,30), ...])` (the mascot walks home). A game whose mascot keeps its
      place between rounds (Gumdrop Trail's pawn on the board) must make `M` steps a no-op in `tickSeq`, or the pawn snaps back
      to the same space after every round.
- [ ] Theme `EXTRA_PATCHES` entries may carry a third element `0` to replace every occurrence (Gumdrop Trail swaps the pixel font
      for a rounded one across the whole page that way; the platform bet bar keeps its own font).
- [ ] Transitions between parks can be soft (a pastel wash with clouds rising while the 3D camera lifts, `transCover()` read by the
      camera) instead of hard pixel wipes; the mode-change sweep is a sparkle pass.

