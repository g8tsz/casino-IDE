# Design gate (before any art or code)

Most of our low Stake ratings were decided before a single asset existed: a game with one mechanic, symbols with no plan for hierarchy, a loud background, popups planned as "a plate that fades in". Those can't be fixed with polish later. The design gate checks the concept or design doc **before** art is ordered or code is written, and turns the art direction into a **style guide** the later reviews measure against.

Run it with `/review-game <game> --design` (SKILL.md, **Design gate mode**). It is the same bar as the full review, moved earlier: every DG item below points at the QB / PT item it prevents.

**Verdict:** **GO** only when every DG item is PASS. Anything else is **FIX FIRST**, with a list of exactly what the doc must add or change. Missing information is FIX FIRST, never a guess: a doc that doesn't say how the low pays look hasn't decided it, and an artist (or an image model) will decide it for us.

---

## Inputs

Look in this order and read everything found:
1. `<game>/design/` (`*.md`, `game_design_spec.json`, `ui_production_plan.md`, any `CONCEPT*`, `GDD*`, `PITCH*`)
2. `<game>/README.md`, `<game>/CLAUDE.md`
3. Math config if it exists (`math/game_config.py`, `index.json` modes, `library/publish_files/index.json`): mode names, costs, which features each mode reaches
4. Mood boards or reference images the user points at (open them; they are evidence for DG-3 and DG-7)
5. All of `_quality-benchmarks/*/NOTES.md` and `_quality-benchmarks/_anti/*/NOTES.md`

If the game is already built, the gate still runs on the doc, but say "doc written after the build" in the header and check the doc against what shipped (a doc that describes a game we don't have is itself a finding).

Separate **as-built** from **proposed** everywhere: a feature marked "proposed" counts as missing for the verdict until it has math and a delivery plan.

---

## DG-1 Mechanics count and bonus depth (prevents QB-6)

> Stake: "players typically place only 1–2 bets before losing interest" · "bonus modes and additional game mechanics… are expected in competitive submissions" · simple Burst concepts do poorly: players wanting simple play pick Stake Originals.

The doc must state:
- the one-sentence pitch and the **one memorable feature** (criteria.md, Concept Strength)
- each distinct mechanic a player sees in the first 50 base rounds (cascades, multipliers, sticky/expanding, collect meter, mystery reveal, near-miss anticipation…)
- each bonus: trigger, its own rules and look, and what progresses inside it (retriggers, a climbing multiplier, upgrades, levels)
- the player choices (bet modes, feature buys with different volatility, a choice or risk step inside a bonus)
- target feature trigger rate (1 in N base rounds) and base hit rate
- **burst / instant games:** the outcome types, how a round escalates, and the choice or risk step; compare against Stake's depth benchmarks (Cut n Crash, Angry Balls, Drop the Boss)

**PASS:** at least 3 distinct base mechanics, at least one bonus with internal progression, at least one meaningful choice, feature roughly 1 in 300 base rounds or more often (or something else that keeps the base game alive), and the pitch fits in one sentence.
**FIX FIRST:** one mechanic; the bonus is "the base game with a multiplier"; several buy modes that are **the same feature at different prices** (that is one bonus, not three); a burst game with a single outcome type and no decision.

Give a concrete addition when it fails (which mechanic, where it fits the theme), not "add depth".

## DG-2 Symbol hierarchy plan (prevents QB-8, PT-2)

The doc must have a **symbol table**: id, pay tier (low / high / special), what it is, base shape or silhouette, main colour (a hex or a named colour family), and how it animates on a win.

Rules it must satisfy (from Trash King and Need Fuel):
- **Low pays are one family:** same base shape (caps, gems, stones, tools), one flat colour each, simpler and less saturated than any high pay. Letters or numbers on a shared shape are fine; letters floating alone are not.
- **High pays are detailed objects** from the theme, visibly richer (more colours, more detail) than the low pays, ranked by size and richness.
- **Specials (wild, scatter, bonus, coins) have their own silhouette** and a reserved colour no pay symbol uses. A label alone ("WILD") doesn't make a special.
- **No two symbols share a colour family** (same hue within ~15°, both saturated) unless their silhouettes are clearly different. Two high pays never share one (Need Fuel's engine and brake disc).
- The ranking still reads in **greyscale** (brightness or silhouette differs between tiers).
- One art method for every symbol: no mix of painted premiums and code-drawn SVG royals.

**PASS:** a complete symbol table that meets every rule. **FIX FIRST:** no table, low pays as detailed as high pays, a special identified only by text, two symbols in one colour family, mixed art methods.

## DG-3 Colour budget (prevents QB-8, PT-3)

The doc must give the palette as hex values for **background, board/cells, symbols (per tier), UI, FX**, and a saturation budget:
- background mean saturation at least **0.15 below** the symbols' median (Trash King: dusk purple behind saturated symbols)
- board cells darker and quieter than the symbols (Need Fuel: near-black cells)
- the highest saturation and brightest highlights reserved for specials and wins

**PASS:** palette and budget given and consistent with the rules. **FIX FIRST:** no palette, "vibrant / colourful everything", or a background planned as bright and saturated as the symbols.

## DG-4 Focal points per screen (prevents QB-8, PT-3)

For each screen, list the **2–3 things the eye should go to, in order**: idle, small win, big win, feature intro, inside the feature, feature summary, buy confirm, and popout S (400×225).
- idle and wins: the board, the win, the spin button. A character, logo or meter may be one of the three, never more than one of them at once.
- where idle motion is allowed (high pays, specials, the character) and where it is not (background ambience stays slow and low contrast; no constant glow on everything)

**PASS:** every screen listed with at most 3 focal points, in order, and an idle-motion rule. **FIX FIRST:** missing screens, more than 3 "highlights", or effects planned everywhere.

## DG-5 Popup and win-plate plan (prevents QB-1, PT-6, PT-11, PT-12, PT-4)

For every popup: win tiers (big / mega / epic), feature intro, feature summary, buy confirmation, any mode modal. Each needs:
- **layers and order:** plate builds in, title lands, amount counts up, FX play, settle; durations for normal and turbo
- **built from the game's materials** (frame, lettering, palette; Trash King's dumpster-lid plate), with outlined display lettering and the currency on the amount
- **authored FX** named per popup (sprite sheet, Spine, hand-painted rays) in the style guide's FX rules. **No code-drawn sunbursts, conic-gradient rays or generic particle bursts.**
- **z-order:** rays and particles always behind the title and the amount
- its sound cue
- continue rule: small wins never wait for a click; big-win and feature-end prompts auto-continue after a few seconds and in autoplay; a click speeds up, never skips a whole bonus

**PASS:** every popup planned with layers, materials, authored FX, z-order, sound and continue rule. **FIX FIRST:** any popup planned as one static image that fades in and out, any procedural sunburst, any tap-to-continue on a small win, or popups not listed.

## DG-6 UI palette and fonts (prevents QB-2, QB-3, QB-5, PT-7, KR-21)

- The studio bet bar layout (QB-2) with **colours taken from the game palette** (hex values from DG-3), not generic charcoal: bar, buttons, menus, modals, rules screens, win labels.
- Fonts: a themed display font (or bitmap lettering) for titles, amounts, plates and buttons; a readable UI font. System fonts only for small rules body text. No font borrowed from a famous IP. Licence noted (OFL or bought).
- Icons drawn (SVG or art). No emoji or Unicode glyphs as icons. No CSS gradient or glowing border standing in for a frame or button.

**PASS:** UI colours and fonts named and consistent with DG-3. **FIX FIRST:** default UI colours, system fonts on prominent text, emoji icons, gradient frames.

## DG-7 Closest benchmark and how it differs (prevents engine-review [253], QB-5)

- Name the closest `_quality-benchmarks/` entry (or entries) and the **closest released titles** (any provider) with the same theme or core mechanic.
- Take **principles** from the benchmark: which of its "Lessons for our games" this game applies, item by item.
- Fill the [253] table: for each of **title, logo, main character, symbols, theme/art style, core mechanic, presentation**, say how this game differs from the closest released title. engine-review [253] fails a game that closely resembles one existing title on two or more of these.
- Check the plan against every `_anti/` problem.

**PASS:** benchmark and closest titles named, lessons applied, similar on at most one [253] axis, no `_anti` problem repeated. **FIX FIRST:** no comparison done, two or more close axes, or an anti-example repeated (generic modal, mixed-style badge set, "$" amounts).

## DG-8 Load-size budget (prevents QB-7)

A budget table: MB per family (symbols, backgrounds, character, plates and FX atlases, UI, fonts, audio) and the total **before the first spin**.
- First load target **≤ 15 MB** (AT RISK above, FAIL above ~30 MB in QB-7)
- formats: WebP (or AVIF) for art, OGG/WebM for audio; no WAV, no PNG backgrounds
- textures ≤ 4096 px; sprite sheets packed; feature music and feature-only art load after the first spin
- the number of frames planned for each animated symbol and plate (frames are where the megabytes go)

**PASS:** a budget table with a first-load total ≤ 15 MB and the format rules. **FIX FIRST:** no budget, or a plan that can't fit (e.g. 30-frame full-size atlases for every symbol loaded up front).

---

## Output

Print in chat, in this shape:

```markdown
# Design Gate: <Game> — GO | FIX FIRST

_Reviewed <date> · Doc(s): <paths> · Status: <concept only | doc written after the build> · Game type: <reel / tumble / burst / instant>_

**Pitch:** <one sentence> · **Memorable feature:** <one> · **Closest benchmark:** <name> · **Closest released title:** <name>

| DG | Check | Verdict | Evidence (doc + section) | What the doc must add or change |
|---|---|---|---|---|
| DG-1 | Mechanics and bonus depth | PASS / FIX FIRST | | |
| DG-2 | Symbol hierarchy plan | | | |
| DG-3 | Colour budget | | | |
| DG-4 | Focal points per screen | | | |
| DG-5 | Popups and win plates | | | |
| DG-6 | UI palette and fonts | | | |
| DG-7 | Benchmark and [253] difference | | | |
| DG-8 | Load-size budget | | | |

## [253] resemblance
| Axis | Closest title does | This game does | Close? |
|---|---|---|---|
| Title · Logo · Main character · Symbols · Theme/art style · Core mechanic · Presentation | | | |

## Fix first (in order)
1. <item>: <exactly what to write or decide>, owner (design / art / math)

## Style guide
<filled STYLE_GUIDE.md, or the path it was written to>. Values the doc didn't give are marked **PROPOSED** and need sign-off.
```

Order of **Fix first**: DG-1 (a mechanic change moves the math and everything after it), DG-7 (a resemblance problem can change the theme), DG-2, DG-3, DG-5, DG-4, DG-6, DG-8.

### The style guide

Every gate run, GO or FIX FIRST, ends with a filled style guide from [style-guide-template.md](style-guide-template.md): `<game>/design/STYLE_GUIDE.md` (for people) and `<game>/design/style_guide.json` (for `visual_checks.py --style-guide`).
- Take every value the doc gives. Where the doc is silent, propose one from the benchmarks and mark it **PROPOSED** (in the JSON: `"status": "proposed"` and the field name in `"proposed"`).
- Write the two files only in design mode, and ask before overwriting existing ones. Show the diff.
- Once the team agrees it, set `"status": "agreed"`. From then on every `/review-game` measures the art against it, and changing it is a design decision, not a fix.

### After GO

- Give the art brief the style guide, not just the concept. An image model or an artist works from the outline, shading, light and palette rules.
- Run the measured check on the first approved symbols before the full set is made: `visual_checks.py <game>/frontend --style-guide <game>/design/style_guide.json` (SKILL.md Step 1b). Fixing the outline rule on 3 symbols is cheaper than on 13.

### Learn from rejections

When Stake or playtesters raise something a design doc could have prevented, add it to the matching DG item (or a new DG-9) with the QB / PT id it comes from.
