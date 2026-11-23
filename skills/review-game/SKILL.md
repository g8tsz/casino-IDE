---
name: review-game
description: The one command to review a Stake game before submission - runs the creative review, the game on all 12 screen sizes, Stake's full approval checklist (engine-review, known rejections KR-1…, restricted words) and the quality benchmarks, then predicts the Stake star rating and can fix what failed (--fix). Creative part: visual quality, AI-generated asset defects, animation quality, concept strength, originality vs. known providers, commercial presentation and a brutal first-impression test, ending in one of six visual verdicts and a Keep/Improve/Redesign/Replace table per asset. Works from the real art (contact sheets of every image) and, if allowed, live screenshots. Use for "/review-game <game>", "creative review of <game>", "is <game> visually ready for a publisher", "review the art/animations of <game>", "would this hold up next to released slots", "is <game> ready for Stake", or "review and fix <game>". With --design it runs the design gate instead: reviews a concept or design doc before any art or code (mechanics depth, symbol hierarchy, colour budget, focal points, popups, UI palette, benchmark and [253] resemblance, load budget), gives GO / FIX FIRST and writes the game's art style guide that later reviews measure art against. Math generation is out of scope (it reads math only to check it); /engine-review alone runs just the approval part.
argument-hint: "<game-folder> [--design] [--fix] [--code-only] [--quick]"
---

# Creative quality and production-value review

Judges whether a game *looks and feels* commercially ready, as a publisher's art director would. The criteria are the source of truth: [references/criteria.md](references/criteria.md). Stake's known rejection reasons are a hard gate checked on every review: [references/quality-bar.md](references/quality-bar.md) (QB-1…). Stake's approval rejections (restricted words, currency, replay, and so on) are checked too, from `engine-review`'s Known rejections list (Step 6). The report shape is fixed: [references/report-template.md](references/report-template.md). This file is the workflow that makes the review repeatable and grounded in evidence.

## One command

`/review-game <game>` runs **everything**, in this order, and ends with one report:

| # | Step | What runs | Covers |
|---|---|---|---|
| 0 | Resolve, history, style guide | Step 0, 0.5 | earlier findings, `design/style_guide.json` |
| 1 | Art | `asset_inventory.py`, `visual_checks.py` (+ style guide) | QB-3, QB-5, QB-7, PT-1, PT-7 |
| 2 | First glance, look, benchmarks | Step 2, 2b, `benchmark_metrics.py` | Player Gut Check, PT-1…, QB-8 |
| 3 | Motion code | Step 3 | QB-1, PT-8/9/11 |
| 4 | Run it on every screen | mock RGS + `capture.py` (12 screens, big wins on the smallest, flow timing) | QB-9, QB-10, KR-11 |
| 5 | Approval | engine-review `ship_check.py` (or its parts, see Step 6) | all Stake dashboard lines, KR-1…, restricted words |
| 6 | Report | report-template.md + predicted Stake rating + a row in `_quality-benchmarks/SUBMISSION_LOG.md` | |
| 7 | Fix (`--fix`) | fix every KR, then QB FAIL, re-run each check | |

Flags: `--design` = design gate only (before anything is built). `--fix` = review, then fix everything that failed. `--code-only` = no server, no browser (steps 4–5 become code reads, marked AT RISK). `--quick` = Stake's 7 screens only and no re-lock probe. Running `/review-game` is the user's go-ahead to start the local mock RGS and a headless browser on fake balances (it never touches real money or real sessions). Stop every server it started.

## Ground rules

- **Read-only unless `--fix`.** No edits, commits or asset changes during the review. Report first. Exceptions: design mode writes the style guide (`<game>/design/STYLE_GUIDE.md` + `style_guide.json`, asking first if one exists), and every review appends its prediction row to `_quality-benchmarks/SUBMISSION_LOG.md`. Never commit unless asked.
- **Look at the art, don't infer it.** A verdict on an asset requires having actually viewed it (contact sheet, the image itself, or a screenshot). File names and CSS are not evidence of quality. If you could not view something, say so under **Not assessed**; never grade it.
- **Evidence for every finding:** an asset path, a `file:line` for code-driven effects, or a screenshot name.
- **Be direct.** Use the honest-language rules below. Don't inflate the verdict because one category is strong.
- **Ask before** installing anything. Starting the local mock RGS and headless browser is part of the command (skip with `--code-only`).

## Design gate mode (`--design`)

`/review-game <game> --design` (or "design gate", "review the concept/GDD of <game>") checks the **design doc before anything is built**, so the problems that sink our Stake ratings (one mechanic, no symbol hierarchy, loud backgrounds, static or code-drawn popups, a look too close to an existing title) are caught while they are cheap to change. Follow [references/design-gate.md](references/design-gate.md):

1. Step 0 below to find the game (the folder may hold only a doc). Read every input the gate lists: `<game>/design/`, README, math modes, mood boards, all benchmark and `_anti` NOTES.
2. Give each **DG-1…DG-8** item PASS or FIX FIRST with the doc section as evidence. Missing information is FIX FIRST. "Proposed" features count as missing.
3. Print the gate report in the shape design-gate.md gives: **GO** only if all eight pass.
4. Fill the style guide from [references/style-guide-template.md](references/style-guide-template.md): `<game>/design/STYLE_GUIDE.md` and `<game>/design/style_guide.json`. Values the doc doesn't give are proposed from the benchmarks and marked **PROPOSED**; the JSON keeps `"status": "proposed"` until the team signs it off. This is the one write design mode makes: ask before overwriting an existing guide, and show the diff.
5. If art already exists, run Step 1 and Step 1b with the new guide on it and add the violations to the report as "art already off-guide".

Design mode skips Steps 2–6 (there is nothing finished to look at). Offer the full review once the first art is in.

## Step 0: Resolve the game

1. The argument is a game folder name (e.g. `cult-tumble`). Look for it relative to the current directory, then the repo root, then a `games/` subfolder. With no argument, use the current directory if it looks like a game; otherwise list folders that contain `frontend/index.html` (or `index.html` + `assets/`) and ask which one.
2. **Frontend** = `<game>/frontend/` if present, else the folder holding `index.html`. If there's a built `dist/` or `build/`, review the source but note the build is what ships. If a staged upload exists (this repo: `publishes/<game>/frontend/`), run `python .claude/skills/engine-review/scripts/build_diff.py <game>`: changed or missing files mean the upload differs from what you're reviewing. Say so in the header, and rerun the inventory on the build if they differ in art.
3. Also note, if present: `<game>/art/` (lobby thumbnails, logo sources), `<game>/README.md` or a design doc (stated concept/theme), `<game>/design/STYLE_GUIDE.md` + `style_guide.json` (the agreed art direction: read it before looking at the art), and the rules/paytable source (often `js/paytable.js`, `locales/`, or inline in `index.html`).

## Step 0.5: Read the history

A repeat review is only useful if it says what changed since the last one. Before looking at any art, gather the earlier findings:

1. Look in `<game>/` and `<game>/design/` (and `docs/` if present) for: `CREATIVE_REVIEW*.md`, `IMPROVEMENTS.md`, `CHANGELOG.md`, `*AUDIT*.md`, `*REVIEW*.md`, `*SIGNOFF*.md`. Also run `git log --oneline -15 -- <game>` to see recent passes, when the repo is a git repo.
2. Pull out every earlier creative finding and every item listed as "still open", "remains open", "needs an artist" or similar, each with its source (`file` + heading or line).
3. Note the build/version each one came from, and the current build (from README, `build.json` or the latest IMPROVEMENTS entry).
4. Treat these as claims to check, not facts. "Fixed" in a changelog means someone says it was changed. Confirm it in the art or the code during Steps 2–3.

When nothing is found, say "first review" in the report header and skip the **Since last review** section.

## Step 1: Inventory the assets (script)

Run the helper (Python 3 + Pillow; read-only, a few seconds). Output goes to a scratch folder, never the game:

```bash
python <this-skill-dir>/scripts/asset_inventory.py <game>/frontend --out <scratch>/review-<game>
# and, if the game has one:
python <this-skill-dir>/scripts/asset_inventory.py <game>/art --out <scratch>/review-<game>-art
```

`<this-skill-dir>` is the folder this SKILL.md is in. If Pillow is missing, ask before `pip install pillow`; without it, fall back to opening images individually.

It writes `inventory.md` (read it), `inventory.json`, and contact sheets on a checkerboard (so halos and bad cutouts show):
- `sheet_<folder>[_pN].png`: still images, paginated (`--max-sheet`, default 48 per page). Nothing is cut off.
- `sheet_<folder>_atlases[_pN].png`: one row per sprite atlas, showing its **key frames** at readable size: first, named phases (anticipation/action/settle… when the metadata has them), the frame that differs most from frame 0 ("peak"), and last. Frame rects come from any JSON that lists them (`frameRects`, TexturePacker `frames`+`meta.image`, …). Otherwise they're guessed from transparent gutters or square-strip shape ("guessed" in the table). Use these to judge whether a win animation is a real pose change or a scale-and-glow on one drawing.

It reports:
- image counts and size spread per folder
- **flags**: low-res backgrounds/symbols, inconsistent sizes in a folder, art filling little of its canvas (uneven scale between symbols), opaque symbols, heavy soft-alpha areas (halos / glow hiding edges), heavy files. Atlases and layered rig parts (`layers/`, `parts/`, or folders whose siblings are all sparse on one shared canvas) are exempt from fill/size flags, because their sparseness is intended.
- byte-identical duplicates
- unreferenced assets, after matching names the code builds at runtime (`'assets/'+tier+'-win.webp'`, `` `dir/${id}.png` ``). Mostly-dead folders collapse to one line.
- referenced-but-missing files. Tails of runtime-built names are skipped, and references whose file ships under another extension (`.png` named, `.webp` shipped) are listed separately as **extension mismatch**: check the loader swaps it, otherwise it's a broken reference.
- a sprite-atlas table: frames, cell size, total duration, loop, where the metadata came from
- animation tech found in source (keyframes, rAF, GSAP, Pixi, Spine, canvas, particles, easing, shake) with file hit counts and keyframe names
- audio and fonts

**Flags are leads, not verdicts.** Confirm each by looking.

## Step 1b: Measured visual checks (script)

Run after the inventory (needs numpy too; ask before `pip install numpy`):

```bash
python <this-skill-dir>/scripts/visual_checks.py <game>/frontend --inventory <scratch>/review-<game>/inventory.json \
  --out <scratch>/review-<game> --cell-px <measured> --board-bg <board colour> [--extra <game>/art]
```

Measure `--cell-px` first: the symbol cell's CSS width on a 425 px-wide phone, from the board layout code/CSS or a mobile screenshot. Without it the script estimates from `--cols` and says so; record the estimate under **Not assessed**. `--board-bg` is the colour behind the symbols. Pass `--symbols "<glob>"` if the detected symbol list (printed in the report) is wrong.

It writes `visual_checks.md` (read it) plus:
- **`style_lineup.png` + style table:** median outline darkness/thickness, saturation, flat-fill share, specular highlights and colour count per family (symbols, character, ui, plates, logo, background). Families that drift from the symbols are listed. This is the evidence for "these assets look like they come from different games". Quote the numbers, then confirm on the line-up.
- **`readability.png`:** every symbol at its real cell size in colour, greyscale and a low-res blur row, on the board colour. Pairs that share a colour (ΔE < 15, or the same saturated hue family) or that match in brightness and silhouette are listed.
- **`lobby_test.png`:** logo and thumbnails at 200 px and 100 px on dark, lobby-navy and light tiles, plus 100 px greyscale.
- **`text_check_pN.png`:** every asset likely to carry text (symbols, plates, logos, buttons, rooms, marketing tiles), cropped and enlarged.
- **Style guide (section 5)**, when `<game>/design/style_guide.json` exists (found automatically; `--style-guide <json>` to point elsewhere, `--style-guide none` to skip): each family measured against the guide at its reference size: outline px and colour, saturation per family, background vs symbol saturation, low < high < special order, palette distance (with the off-palette colours as hex), hue count, gloss, fonts used outside the guide, banned code FX (`conic-gradient`). Each violation names the asset, the rule, the measured value and the guide value. A guide still `proposed` gives leads for the guide as well as the art. No guide: say so in the report and suggest `--design`.
- **Restricted-word leads:** image file names and SVG `<text>` containing Engine's restricted social words, and whether a social variant or a social switch exists for them. Also the `<title>` against restricted title terms [213] and Stake Engine loader traces [275].

OCR runs when Tesseract is installed (ask before installing it). It's a rough aid either way: stylised slot lettering defeats it, so **reading the text sheets yourself is the check, not the OCR.**

## Step 2: Look at everything

0. **First-glance test (do this before anything else).** Open the idle screenshot (or the background + symbol sheet if the game wasn't run) and look at it for 10 seconds as a player, not a reviewer. Write down your gut reaction in plain words, then go through the **Playtester red flags** PT-1… in [quality-bar.md](references/quality-bar.md#playtester-red-flags-first-glance-test) and mark each one seen / not seen / not checked. These are things real players said about our slots; the report opens with them (Player Gut Check). Don't let the detailed scoring later talk you out of a first-glance reaction: if it looks AI or overloaded at a glance, that is what players will see.
1. **Open every contact sheet** with the Read tool (it displays images), including every `_atlases` sheet and every page. Compare symbols side by side for style, outline weight, lighting direction, palette, scale and padding, and look for AI tells (see criteria). On atlas sheets, compare first → peak → last. Almost identical key frames mean the animation is transform-only or barely moves.
   For each history item from Step 0.5, note which sheet or file confirms or refutes it.
2. **Transcribe every text sheet.** Write down every word, letter and glyph visible on each asset: labels, plates, symbol captions ("FS", "WILD"), signage, runes. Then:
   - check each word against Engine's restricted social list in `visual_checks.md`, as whole words, case-insensitive, with `-`, `_` and `/` as word breaks, counting inflections ("BUYING") and run-together labels ("AUTOBET", "PAYTABLE"). Any hit is an **Engine [77] risk** unless the game swaps in a social variant when `social=true`. Name the asset and the word.
   - flag lettering that should be runic or decorative but reads as Latin letters (an AI tell), and labels baked onto symbols.
   - check the logo and loading-screen text against the restricted title terms [213].
3. Confirm each style-guide violation from section 5 on the asset or `style_lineup.png` (an outline the script misread on dark art is not a finding). Confirmed ones are the evidence for QB-5 and QB-8, quoted as "guide: 6 px #1b1024, measured: none on `h2.webp`".
4. Open `style_lineup.png`, `readability.png` and `lobby_test.png`. Use the numbers to back the style-consistency verdict, the symbol-readability verdict (at real size, not at full resolution), and the lobby thumbnail verdict.
5. Open at full size: the background(s), logo, loading screen art, any big-win/bonus art, the lobby thumbnail, and any asset a flag pointed at. Zoom on suspect areas (hands, text, edges).
6. Read `index.html` and the main CSS for layout, UI and hierarchy; the rules/paytable text as the player sees it.

## Step 2b: Compare with the quality benchmarks

The repo keeps reference games that show good quality in `_quality-benchmarks/` (stakegames/games root): one folder per game with `NOTES.md` (what makes it good, its flaws, lessons) and `shots/`. `_anti/` holds examples of what not to do.

1. Read `_quality-benchmarks/PATTERNS.md` first (intro screens, the mechanic as a visible object, prize ladders, illustrated buy cards, social wording in practice, board inside the world, focus, low pays, animation), then every benchmark's NOTES.md and every `_anti/*/NOTES.md`. Check the game against each pattern. Pick the 1–2 benchmarks closest to this game (same game type, layout or theme).
2. Put this game's screenshots next to theirs (same screen: idle, big win, bonus, popout) and compare area by area using the NOTES table: focus, symbol hierarchy, colour budget, outlines and shading, frame, UI and bet bar, win plates, layout. Say concretely where this game falls short of the benchmark ("Trash King separates low pays as flat caps; here the low pays are as detailed and saturated as the high pays").
3. Check the game against every `_anti` problem: if it repeats one, say which.
4. When there are capture screenshots, run the metrics and quote any flagged line under QB-8:
   ```bash
   python <this-skill-dir>/scripts/benchmark_metrics.py _quality-benchmarks --game <scratch>/capture-<game>
   ```
   If the benchmarks have no screenshots yet, compare against the NOTES alone and say so under Not assessed.
5. If the user shares screenshots of a game they consider good (or bad), offer to add it as a benchmark (or anti-example) from `_quality-benchmarks/TEMPLATE.md`.

The report's **Benchmark Comparison** section holds the result. Benchmarks give principles, not looks to clone: engine-review [253] fails games that resemble an existing title.

## Step 3: Read the motion code

Using the animation-tech section of the inventory, open the files that drive motion: keyframes in CSS, win presentation, tumble/spin/reel code, character/sprite animators, big-win and bonus sequences. For each important animation record: trigger, duration, easing, what moves (transform only vs. real frames), whether it has anticipation/impact/settle, and sync with audio. A `scale`+`glow` pulse is a basic animation; call it that.

Compare against the **animation references** in `_quality-benchmarks/`: `rune-pulse` (a full base round: drop out, empty beat, staggered drop in, frame/logo/character reacting, wins marked on the symbols, per-win count-up travelling to the meter, about 6.5 s) and `climb-win-banner` (win tiers: one authored plate per tier, flash → build-in → settle on each change, one continuous count-up, the max win as its own event). Read their NOTES timelines and frame sheets. If the game was captured, or the user gives a screen recording, run `python <this-skill-dir>/scripts/video_frames.py <video> <scratch>/sheet.png 0.25` and compare pacing and the moments it shows with the references.

## Step 4: See it running on every screen

Code alone can't show timing, the first impression or the layout per screen, so this always runs (unless `--code-only`). Start the engine-review mock in the background, one port per review (8810+):

```bash
python .claude/skills/engine-review/scripts/mock_rgs.py --math <game>/math --serve <game>/frontend --port <port> --https
```

- Prefer the repo's own launcher: a `.claude/launch.json` entry, an `npm run <game>:serve` script, or the game's dev server. A static frontend can be served with `python -m http.server <port> --directory <game>/frontend`.
- Games that need an RGS may stall on load without one; if the repo has a mock/dev RGS (e.g. `dev_rgs.py`, or the `engine-review` skill's mock), use it. If the game can't get past loading, review from code and assets and list the gap under **Not assessed**.
- **Use the capture script** so every review has the same evidence:

  ```bash
  python <this-skill-dir>/scripts/capture.py --url "<launch url>" --out <scratch>/capture-<game> --force big
  ```

  It closes any intro screen first, then takes the loading screen (0.5 s), idle, a timestamped frame burst after Space (`frames_N.png`), the settled result, the rules/paytable, and **every screen**: Stake's 7 (desktop 1200×675, laptop 1024×576, popout S 400×225, popout L 800×450, mobile L 425×812, M 375×667, S 320×568) plus extra phones, phone landscape and tablet, each with a layout probe, and a forced big win on popout S, mobile S and phone landscape. Its **Flow** section times the spin re-lock after a loss and a win, and catches tap-to-continue prompts (QB-9). Open every screenshot: the probe only sees DOM, not canvas. `--quick` → add `--stake-only --no-relock`. It also writes a **timeline of large overlays**, e.g. "`#celebration` 5.6 s → 9.4 s (3.9 s on screen)". Quote those numbers in Animation Quality instead of reading `setTimeout` values. `--force big|max|win` needs the `engine-review` mock (`mock_rgs.py --math <game>/math --serve <game>/frontend`), which can force the next outcome. Without it, the run shows whatever the round gives. Places up to seven rounds on the mock's fake balance; never starts autoplay.
- Otherwise use whatever browser tool is available (built-in browser pane, gstack `/browse`), and capture at least the same set by hand. Stop the server when done.

`--live` (older flag) changes nothing: running is now the default.

## Step 5: Evaluate and report

Work through every category in [references/criteria.md](references/criteria.md) in order. Detect the game type first: for non-slot games, adapt the asset table per the criteria's "Non-slot games" section (use N/A, don't invent assets).

Write the report exactly in the shape of [references/report-template.md](references/report-template.md). It opens with the **Player Gut Check** (blunt playtester voice, from Step 2.0, every PT red flag marked), then:
- a **Scores** table: every category 1–5 against the anchors in [criteria.md](references/criteria.md#scoring), each with one line of evidence
- exactly one **Visual Verdict** from: Commercially Competitive · Acceptable Indie Quality · Promising Prototype · Clearly Unfinished · Amateur Presentation · Requires Full Visual Redesign. Derive it from the scores with the caps in the criteria; never above what the caps allow, whatever one strong category says
- every asset row gets a verdict and a reason tied to evidence
- **Priority fixes** ordered by visual impact per hour of work, each naming the files/assets and what done looks like, and tagged **[S/M/L · code/art/artist]**:
  - S = under an hour, M = a session, L = several days
  - code = a change in the game's code
  - art = re-render, regrade or edit existing art, or generate new art in the established style
  - artist = needs new drawing a person has to make
  Engine-blocking items (a restricted word in art, a title term) go first, whatever their size
- **Not assessed** lists anything you couldn't see or hear
- **Measured checks** and **Engine visual items** sections filled from Step 1b, including the style-guide violations you confirmed (or "no style guide yet") and the Step 2 transcription. Restricted words found in art are never left as a style note: each one is an Engine [77] line naming the asset, the word and whether a social variant exists. For the full approval pass (RGS, currency, rules text, replay, social strings in code) point to `/engine-review`.
- **Stake Quality Bar**: every item in [references/quality-bar.md](references/quality-bar.md) gets PASS / FAIL / AT RISK with evidence, using that file's "How to check" steps (sound and bet bar included, even though they aren't scored categories). Any FAIL goes into Priority fixes above everything except Engine-blocking items, and the summary says plainly: "Stake has rejected games for QB-n before; this one would be too." If the game clears the threshold in quality-bar.md, the summary says it can't go to Stake until every QB item passes.
- **Since last review** (when Step 0.5 found history): each earlier finding marked **Fixed** (verified in art/code), **Partly fixed**, **Still open**, **Regressed** (was fine, now worse) or **Not checked**, with evidence. Don't re-list a verified fix as a new finding; do call out a fix that introduced a new problem. A finding open across two or more reviews goes to the top of Priority fixes unless it's genuinely blocked (say on what, e.g. "needs an artist").

## Step 6: Known Stake rejections (approval)

Stake has sent back our games for the same approval problems again and again: restricted social words, currency formatting, replay mode, Space bar, scrolling, refresh/bet restore, wins that don't match the rules. They're listed with a test and a fix each as **KR-1…** in `.claude/skills/engine-review/references/stake-dashboard.md` (repo root of stakegames/games). Read it every review.

This is the full engine-review pass, run as part of this command. The review's report includes engine-review's **Dashboard view** (every Stake dashboard line) and the **KR table**.

- **If `.claude/skills/engine-review/scripts/ship_check.py` exists:** run it on the same mock and read its `scorecard.md`. It runs static_scan, math_check, browser_checks (all screens), social_text_check, the replay matrix, refresh, currency, balance and wins-vs-rules checks.
- **Otherwise run the parts yourself** on the mock from Step 4: `static_scan.py <game>/frontend --math <game>/math`, `math_check.py <game> --verify-books 2000`, `browser_checks.py --url <launch url>`, `social_text_check.py` (with `--social --currency XSC` on the mock and `--replay`), and, when present, `replay_matrix.py` and `wins_vs_rules.py`. Do the remaining KR tests by hand using the mock table in engine-review SKILL.md Step 3.
- Every KR gets PASS / FAIL / AT RISK with evidence. Restricted words found in code, on screen **and** in art (Step 2 transcription) all go here, each with its replacement from `social_words.py`.
- Follow engine-review's ground rules for evidence and verdicts; its SKILL.md is the reference for each guideline.

Print the report in chat, append the prediction row to `_quality-benchmarks/SUBMISSION_LOG.md` (date, game, build, predicted ★ and /9, QB FAIL count, KR FAIL count; leave Actual empty), and stop the servers. Save the report to `<game>/CREATIVE_REVIEW.md` only if the user asks. Then offer to start on priority fix #1, or, with `--fix` / `--fix-bar` (or "review and fix"), follow **Fix-to-pass mode** in quality-bar.md: KR FAILs first, then the QB items.

**Learn from new rejections.** If the user reports a Stake rejection that no QB item covers, add it to quality-bar.md as the next QB item (per its "Adding an item" section) before closing.

## Honest language

Say it plainly:
- "This currently looks unfinished."
- "The animation is too basic for a commercial release."
- "These symbols appear to come from different games."
- "The background has insufficient depth."
- "The concept is understandable but not memorable."
- "The AI-generated defects are visible."
- "The bonus presentation lacks impact."
- "This asset should be replaced rather than polished."
- "The game is not visually ready to be shown to a publisher."

Never write "could be better" or "needs polish" without saying exactly what and where. Praise only what the evidence supports.

## Files

- [references/criteria.md](references/criteria.md): full evaluation criteria per category, verdict scales, non-slot adaptation
- [references/report-template.md](references/report-template.md): the required report format
- [references/design-gate.md](references/design-gate.md): the pre-build design gate DG-1…DG-8, GO / FIX FIRST, report shape (`--design`)
- [references/style-guide-template.md](references/style-guide-template.md): the per-game art style guide (STYLE_GUIDE.md + style_guide.json schema) and what `--style-guide` measures
- [references/quality-bar.md](references/quality-bar.md): Stake's quality rejection reasons (QB-1…) as pass/fail checks, the 6/9 star threshold, predicted rating and fix mode
- `games/.claude/skills/engine-review/references/stake-dashboard.md` (stakegames repo): Known approval rejections KR-1… with tests and fixes (Step 6)
- `scripts/asset_inventory.py`: read-only asset catalog, flags (incl. **action animations that barely move**: peak pixel change and silhouette change per atlas), reference check, animation-tech scan, paginated contact sheets and atlas key-frame sheets
- `scripts/visual_checks.py`: style fingerprint per family, **style-guide violations** (`--style-guide`, or `<game>/design/style_guide.json` automatically), readability at real cell size, **symbol scale inside the canvas** (art drawn >20% smaller/larger than the set, or off-centre), colour clashes, lobby test, text sheets, restricted words in art
- `scripts/benchmark_metrics.py`: colourfulness, loud pixels, busyness and board-vs-edge focus for benchmark and game screenshots, with comparisons to the benchmark median (QB-8)
- `_quality-benchmarks/` (stakegames/games root): reference games (NOTES + shots) and `_anti/` examples, used in Step 2b
- `scripts/capture.py` also prints a **Flow** section: spin-button lock after the result and any press/tap-to-continue prompt (QB-9)
- `scripts/capture.py`: standard live screenshots, timestamped frame burst, overlay timeline (big-win timing), all Engine viewports
- `scripts/social_words.py`: the restricted-word list and matcher. **Identical copy** of `engine-review/scripts/social_words.py`; `visual_checks.py` uses the repo copy when it can find it. Edit the canonical one, then copy it here (a test fails if they differ)
- `tests/test_review_game.py`: run `python -m pytest <this-skill-dir>/tests -q` after changing any script. It builds a small synthetic game and checks: runtime-built names, extension mismatch, rig exemption, strip/atlas detection, barely-moving flag, pagination, J/Q colour clash, symbol scale, baked-word leads, style-guide violations (outline, palette, saturation budget, tier order, fonts, banned FX)
