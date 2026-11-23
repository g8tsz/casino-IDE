# Stake quality bar (known rejection reasons)

Stake has rejected our games for each of these. Every review checks every QB item and gives each one **PASS**, **FAIL** or **AT RISK**, with evidence. Never mark one PASS from the code alone when the item is about how it looks, sounds or feels. If you couldn't see or hear it, mark it **AT RISK** and say what is missing.

**Rule:** a game the studio is taking forward (one that clears the triage threshold in [Threshold](#threshold)) must have **every item PASS** before it goes to Stake. A FAIL here is a rejection we've already had once.

When Stake rejects a game for a new reason, add it here as QB-7, QB-8… with the game it came from (see [Adding an item](#adding-an-item)).

---

## QB-1 Animation polish

> Stake: "Animations feel janky, are missing in key moments or fall short of expected polish."

**Key moments that must have a real animation** (not a cut, not just a scale-and-glow on one drawing):
spin start · reel stop / tumble drop (with a landing settle) · every win (cell highlight + symbol reaction) · win counter roll-up · big / mega / epic win · feature trigger (scatters landing, anticipation on the last reels) · feature intro · each feature step (multiplier up, sticky, expand) · feature summary · return to base game · button presses.

**How to check**
- `asset_inventory.py`: the atlas table and **barely-moving** flag. A win atlas whose peak frame hardly differs from frame 0 is a FAIL for that symbol.
- `capture.py`: frame burst and overlay timeline. Look for frames where something jumps (position or opacity change with no in-between frames), overlays that pop in or out with no transition, and dead frames in the middle of a sequence.
- Motion code: each key moment has easing (no `linear` on anything that moves into place), anticipation or overshoot where it lands, and runs through one timing system for normal, turbo and skip.
- Jank: layout-triggering properties animated (`top`/`left`/`width`/`height`/`box-shadow` keyframes), `setInterval` stepping, per-frame DOM rebuilds, visible stutter in the frame burst.

**PASS:** every key moment above has a designed sequence (anticipation, action, impact, settle), no visible jumps or flicker, turbo and skip finish cleanly.
**FAIL:** any key moment missing or cut, a win plays as a transform-only pulse on a static drawing, flicker or snapping seen in captures.

**References:** `_quality-benchmarks/rune-pulse` (how a base round should move) and `_quality-benchmarks/climb-win-banner` (how win tiers should escalate). Each NOTES.md has a measured timeline and frame sheets.

Past cases: brimstone-baron respins showed flickering placeholders until replaced by scrolling strips. wizard-tumble intro headings looked doubled from `-webkit-text-stroke`.

---

## QB-2 Bet control bar

> Stake: "The bet control bar is unclear, hard to use or doesn't conform to expected UX standards."

**Studio standard:** the approved compact charcoal bet bar from `_game-kit` (see `_game-kit/burst/base/frontend/README.md`). It is one row: menu · balance and win readouts · bet amount with stacked up/down arrows · round spin button · stacked turbo and autoplay. Feature or bonus controls sit outside the bar. Sound and rules live in the menu.

**How to check** (screenshots at all four Engine viewports from `capture.py`)
- The layout matches the standard. No multi-row or multi-section toolbar, no text or Unicode glyphs standing in for icons.
- Balance, win and bet are readable at popout S (400×225) and mobile (425×812). Large amounts (e.g. 1,000,000.00) and every currency fit without clipping or overlap.
- Every control has a clear state: disabled while a round runs where it should be, pressed or on for turbo and autoplay, and an obvious stop for autoplay.
- Bet steps follow `betLevels` from authenticate (engine-review [242]). The bet shown is the bet charged, including the mode cost.
- Touch targets are at least 40 px on mobile. Nothing in the bar overlaps the board.

**PASS:** standard layout, readable and usable at all four sizes, clear states. **FAIL:** non-standard or cluttered bar, unreadable or clipped amounts, unclear controls.

Past cases: brimstone-baron had a multi-section toolbar and text controls, replaced by the standard bar.

---

## QB-3 Original art, fonts and icons

> Stake: "Heavy reliance on generic or AI art, standard fonts, emoji icons or gradient fills that don't meet visual quality standards."

**How to check**
- **Fonts:** the inventory's font list and the CSS `font-family` stacks. Player-facing titles, win amounts, plates and buttons must use a themed display font or bitmap lettering. A system or generic font (Arial, Helvetica, Segoe UI, system-ui, sans-serif, Roboto, Inter) is acceptable only for small body text in the rules. A themed font borrowed from a famous IP (e.g. a Mario-style font) is a FAIL.
- **Emoji:** grep the frontend for emoji code points (`[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]`) and HTML entities in player-facing text, buttons and the rules. Any emoji or Unicode symbol used as an icon (★ ⚡ 🔊 ⚙ ▶) is a FAIL. Icons must be drawn SVG or art.
- **Border effects:** Stake lists "border effects" with gradients as not enough: glowing CSS borders, `box-shadow` outlines or neon rims standing in for a drawn frame, panel or button.
- **Gradient fills:** CSS `linear-gradient` / `radial-gradient` used *as the art* (backgrounds, frames, floors, buttons, plates) instead of painted art. Gradients for lighting or vignettes over real art are fine.
- **Generic or AI art:** AI-Asset Control and the Originality category in [criteria.md](criteria.md). Stock-looking symbols, inconsistent AI sets, fake lettering.

**PASS:** themed fonts on every prominent text, no emoji or Unicode icons, gradients only as lighting, AI-Asset Control ≥ 4. **FAIL:** any of the four found on a player-facing element.

Past cases: brimstone-baron used a Mario-themed UI font. The kit's BONUS button used to be an emoji and is now pixel-font text (`_game-kit/CHECKLIST.md`). wizard-tumble's floor strip was a plain gradient.

---

## QB-4 Sound and music

> Stake: "Sound effects or music are low quality, repetitive, looping incorrectly or missing in key moments."

**Key moments that need a sound:** spin start · reel stop or each tumble landing · each win (scaled by size) · counter roll-up · big / mega / epic win · scatter landing (rising per scatter) · feature trigger · feature intro · feature steps · feature summary · button clicks · autoplay start and stop. There should be base-game music and separate feature music.

**How to check**
- The inventory's audio list against the moments above. Map each sound to its trigger in code (`play('…')` calls). A moment with no call is missing.
- **Synthesized-only audio** (WebAudio oscillators with no recorded or produced files) is AT RISK at best and usually a FAIL.
- **Repetition:** one file for every win size, or a single short music loop (under ~30 s) is a FAIL. Check for random variants or pitch variation on frequent sounds (tumble landing, clicks).
- **Looping:** music files must loop without a gap or click. Check `loop` handling: a gap from `ended` → `play()` restarts, or MP3 encoder padding on a looped `<audio>` (use OGG/WebM or WebAudio buffers for loops). Listen to the loop point if the game can be run.
- **Mix:** overlapping wins clipping (no compressor or limiter bus), music too loud against effects, sounds that keep playing after mute.
- Mute must silence everything at once (engine-review [107]).

**PASS:** every key moment has a fitting produced sound, variants on frequent sounds, clean loops, separate feature music, no clipping. **FAIL:** a missing moment, repetitive or synthesized-only sound set, audible loop gap.
If audio couldn't be heard, mark **AT RISK** and list it under Not assessed. Never PASS audio from file names.

Past cases: brimstone-baron's sound was synthesized only. wizard-tumble still had cues from an old pack mixed with the new one.

---

## QB-5 Visual consistency

> Stake: "Mismatched visual elements, clashing themes or varying asset quality across the game."

**How to check:** `visual_checks.py` style line-up and drift table (outline, saturation, flat fill, colour count per family), the readability sheet and the contact sheets. Compare symbols vs. background vs. UI vs. win plates vs. feature screens vs. logo vs. loading screen vs. rules art.
- Every family must come from one art direction: same outline weight, lighting direction, palette and rendering style.
- No family at a visibly lower resolution or detail than the rest.
- Feature and bonus screens use the same world as the base game (a re-theme is fine if it is intentional and equally finished).
- Leftovers from a template or another game (kit art, old palette, placeholder plates) are a FAIL.
- **UI colours match the slot.** Stake: *"Please better align the colors of the UI and slot to create a more cohesive, polished look."* Sample the game's palette (background, frame, symbols) and compare it with the bet bar, buttons, menus, popups, rules screens and win labels. A generic charcoal/grey or a template colour that doesn't appear anywhere in the game art is a FAIL. The studio bar's *layout* is fixed (QB-2); its *colours* are themed per game. Keep readable contrast.

**PASS:** no family flagged as drifting that you confirm by eye; one theme throughout, UI included. **FAIL:** any confirmed off-style family, clashing theme, or a clearly lower-quality asset in view during normal play.

Past cases: wizard-tumble's EPIC plate was a hue-rotated MEGA plate before v69.

---

## QB-6 Engagement depth

> Stake: "Players exhaust the experience quickly — few mechanics or meaningful decisions to sustain engagement."

**How to check** (from the rules, the math modes and the code):
- Count distinct mechanics a player sees in the first 50 base rounds: e.g. cascades, multipliers, sticky or expanding symbols, collect meters, near-miss anticipation, mystery reveals.
- Features: at least one bonus with its own rules and look, plus some variety inside it (retriggers, progressing multipliers, upgrades, levels, choices).
- Progression: something that builds within a session (meter, ladder, collection, upgraded state) or a reason to keep spinning beyond the next result.
- Player choices: bet modes, feature buys with different volatility, choices inside bonuses (pick, path, risk).
- Burst or instant games: more than one outcome type, escalation within a round, and a choice or risk step. Stake says simple Burst concepts do poorly: players wanting simple play Stake Originals. Their benchmarks for depth are Cut n Crash, Angry Balls and Drop the Boss.
- Stake's wording for a low rating: "players typically place only 1–2 bets before losing interest", and "bonus modes and additional game mechanics… are expected in competitive submissions". A game with no bonus mode fails this item.
- Read `math_check.py` hit rate and how often the feature triggers: a feature that triggers less than about 1 in 300 base rounds, with nothing else going on, makes the base game feel empty.

**PASS:** at least three distinct mechanics in base play, a feature with internal progression, and at least one meaningful player choice. **FAIL:** the base game is one mechanic and the feature is "the same with a multiplier", or there is nothing to do but press spin.
Engagement is partly a design call: give the evidence and a concrete addition (which mechanic, where it fits the theme), not just "add depth".

---

## QB-7 Load size and device performance

> Stake (3-star criteria): "Optimised bundle size — avoid large assets; games that take a long time to load create poor experiences." · "Tested on a range of devices — renders correctly across screen sizes with no laggy or low-quality sounds."

**How to check**
- Total size of the shipped frontend and of what loads before the first spin (the inventory's per-folder totals and heavy-file flags). Over ~15 MB before first spin is AT RISK, over ~30 MB a FAIL. Look for PNGs that should be WebP, audio as WAV, uncompressed sprite sheets, unused assets shipped (the inventory's unreferenced list), music loaded up front.
- Frame rate in the capture burst (frames dropped during tumbles or big wins), and textures over 4096 px.
- Sound: crackle, clipping or delay on mobile (audio decoded on first play instead of preloaded).

**PASS:** small first load, no dead weight, smooth on the mobile capture. **FAIL:** heavy first load or visible lag.

---

## QB-8 Visual hierarchy and focus

> Playtesters: "Its so overloaded in visual language. No real attention points. Only vibrant colors." · "colour distinction & symbol hierarchy is confusing"

**How to check**
- **Attention points:** in the idle and settled screenshots, blur them (or view at 25%) and name the 2–3 things the eye goes to first. They should be: the board, the win, the spin button. If everything is equally bright and saturated, or the background competes with the board, FAIL.
- **Saturation budget:** background and frame quieter (lower saturation and contrast) than symbols; the highest saturation and brightest highlights reserved for high-pays, wilds, scatters and wins. `visual_checks.py` style table: background saturation close to or above the symbols' is a lead.
- **Symbol hierarchy:** a new player can rank the pays without reading the paytable: high-pays bigger, more detailed, richer; low-pays simpler and quieter; specials (wild, scatter, bonus) unmistakable by shape and colour, not just a label. Every pair of symbols distinguishable by colour *and* silhouette (readability sheet, greyscale row).
- **Effects discipline:** constant idle glow, particles or flashing everywhere = no focus. Movement should mark what matters right now.

**PASS:** clear focal points, quiet background, readable pay ranking, distinct symbols. **FAIL:** overloaded screen, no focal point, or confusable symbols.

---

## QB-9 Game flow and responsiveness

> Playtesters: "remove the press anywhere to continue from small wins" · "Sometimes the spin button takes a while to let you click again for the next spin"

**How to check** (`capture.py` "Flow" section, plus a few spins by hand)
- **No blocking on small wins:** a win below the big-win threshold must never wait for a click ("press anywhere to continue", "tap to collect"). It shows, counts up, and the next spin is available. Prompts are fine only on big wins and above and on feature ends, and even then they auto-continue after a few seconds and in autoplay.
- **Spin lock:** the spin button is usable within ~0.5 s of the result finishing (last overlay gone, end-round sent). capture.py prints the measured lag. Pressing spin during a win presentation should skip to the result and be ready, not be ignored.
- **Turbo / quick stop:** turbo shortens the whole round, and a second press stops the reels or tumble quickly.
- **Bonus pacing:** a click speeds up the current step, never skips the whole bonus (engine-review KR-19).

**PASS:** no click needed on small wins, lag ≤ 0.5 s, turbo and quick stop work. **FAIL:** any blocking prompt on a small win, or a noticeable lock between spins.

---

## QB-10 Best layout on every screen (mobile first)

> Stake tests every size in its Screen menu (Desktop 1200×675, Laptop 1024×576, Popout S 400×225, Popout L 800×450, Mobile L 425×812, Mobile M 375×667, Mobile S 320×568). Most players are on phones.

Each screen gets a layout **chosen for it**, not the desktop layout scaled down. `capture.py` and engine-review `browser_checks.py` screenshot all 7 Stake sizes plus extra phones (390×844, 360×800, 430×932), phone landscape (844×390) and tablet, and run a layout probe on each. Open **every** screenshot.

**Rules per screen**
- **Portrait phones (Mobile S/M/L and the extra phones):** the board is as wide as the screen allows and covers at least ~40% of it (the probe flags less); no big empty bands. Logo and character above or below the board, never squeezing it. Bet bar at the bottom within thumb reach; spin is the biggest control, bottom centre or right. Text at least 11 px, touch targets at least 40 px (44 ideal), nothing off-screen or overlapping.
- **Mobile S (320×568) is the hardest:** check it hardest. Everything still fits, amounts don't clip, the big-win plate fits (capture forces one here).
- **Phone landscape and Popout L:** side layout. Board centred at full height; logo, character, meters and controls in the side columns (Trash King's popout does this).
- **Popout S (400×225):** only what's needed: board fully visible, balance, bet, win and spin. Text at least 8 px. Win labels and plates must not hide symbols (KR-11). The big-win plate is captured here too.
- **Desktop / laptop:** use the width: scene and side panels (win list, meters) beside a centred board (Need Fuel). Nothing tiny in a sea of background.
- **Every screen:** the same game state is readable; the bonus and big win are captured on the smallest screens; no scroll (KR-10).

**PASS:** every screen has its own sensible layout, the probe shows no off-screen, overlapping, tiny-text or small-target problems (or each one is explained), and the board is big on phones. **FAIL:** a scaled-down desktop layout on phones, a small board with empty space, unreadable text, controls too small to tap, or anything clipped at Mobile S or Popout S.

---

## Playtester red flags (first-glance test)

Real comments from people playing our slots. Every review runs this list **first**, from the idle and settled screenshots and one big win, before the detailed categories: it's what a player notices in 10 seconds. Each red flag found is a FAIL on the QB item named, and goes in the report's **Player Gut Check** in plain words.

| PT | Red flag (what playtesters said) | Look for | QB |
|---|---|---|---|
| PT-1 | "Seems way too AI… something you can point out at first glance: the outlines, shading" | inconsistent or wobbly outlines, airbrushed AI shading, plastic highlights, mushy details, the same "AI glossy" look on every symbol | QB-3 |
| PT-2 | "colour distinction & symbol hierarchy is confusing" | symbols sharing colours, pays you can't rank at a glance | QB-8 |
| PT-3 | "overloaded in visual language, no real attention points, only vibrant colors" | everything saturated and glowing, no focal point | QB-8 |
| PT-4 | "remove the press anywhere to continue from small wins" | any click-to-continue below big win | QB-9 |
| PT-5 | "the spin button takes a while to let you click again" | lock after the result (capture.py lag) | QB-9 |
| PT-6 | "the rays are coming in front of the text" | layering bugs: rays, particles or glows drawn over titles, amounts or buttons; check every popup's z-order | QB-1 |
| PT-7 | "this seems like default font and gradient" | system fonts or CSS gradients on titles, plates, amounts, buttons | QB-3 |
| PT-8 | "they seem pretty static when landing" | symbols land with no bounce, squash, settle or dust; reels stop dead | QB-1 |
| PT-9 | "The symbols have no life to them. Just images." | no idle life (breathing, blink, shimmer) on high-pays/specials; wins are only scale + glow | QB-1 |
| PT-10 | "You can see a border around the bonus. Different color from the background" | visible seams, boxes, halos or mismatched panel edges where art meets art (bonus frame, popups, board edge) | QB-5 |
| PT-11 | "There should be animations in the pop up and not just images" | popups (win tiers, feature intro, summary) that fade a static plate in and out | QB-1 |
| PT-12 | "those sunburst effects in those pop ups are Claude coded" | procedural CSS/canvas sunbursts, conic-gradient rays, generic particle bursts: code-drawn effects that look templated. Use painted or authored FX (sprite sheets, Spine, hand-made ray art) in the game's style | QB-3 |

**What playtesters liked** (keep doing it): themed window screens with real animation, and sound design on those screens. A good popup is animated in layers (plate builds in, title lands, amount counts, FX authored for the theme) with its own sound.

When playtesters give new feedback, add it as PT-13, PT-14… with their words, what to look for and the QB item.

---

## Threshold

Stake's three reviewers each give 0–3 stars; the total out of 9 must be **6 or more** (2-star average) to publish, and only **3★** games reach New Releases, Slots and Burst Games. A game below 6 has its thread locked for 3 days.

Every review gives a **predicted Stake rating** (0–3 stars, thirds allowed, and the 9-point total) from the scores and the QB table, with one line on why. Rough guide: any QB FAIL → 2★ at best; Commercially Competitive with every QB PASS → 3★; Promising Prototype or lower → under 2★ (won't publish).

Once a game is predicted at 6/9 or more, the approval problems in `engine-review`'s **Known rejections** (KR-1…) are what Stake sends back next, so the review also runs those (SKILL.md Step 6).

## Fix-to-pass mode

When the user asks to "review and fix" (or `/review-game <game> --fix`; `--fix-bar` is the same), after the report:
1. Fix in order: engine-review **KR** FAILs first (restricted words, currency, replay and the rest: they block approval outright), then QB-9 flow (tap-to-continue, spin lock: small code changes players feel at once), QB-10 per-screen layout (mobile first), QB-2 bet bar, QB-3 fonts, emoji, gradients, borders and code-drawn FX, QB-5 consistency and UI colours, QB-8 hierarchy, QB-1 animation, QB-7 load size, QB-4 sound, QB-6 engagement. The early ones are mostly code and quick; the later ones need art, audio or design.
2. One item at a time. Re-run the relevant script or capture after each, and show before and after.
3. Items that need an artist, a sound designer or a math change are listed with a brief, not faked: no new synthesized audio passed off as produced, no gradient standing in for missing art.
4. Finish with the QB table again: every item PASS, or the remaining ones with what they're blocked on.

## Adding an item

When Stake rejects a game for something not covered here:
1. Add `QB-n <short name>` with Stake's exact wording as the quote, **How to check**, **PASS / FAIL**, and **Past cases** naming the game and build.
2. If a script could catch it, add the check to `asset_inventory.py` or `visual_checks.py` and a case to `tests/test_review_game.py`.
3. Add a line to `_game-kit/CHECKLIST.md` so new games start without it.
