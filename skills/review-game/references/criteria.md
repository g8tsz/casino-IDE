# Creative Quality Evaluation Criteria

Evaluate the game as if it were being submitted to a major casino platform, publisher, investor, or experienced slot provider.

Do not soften criticism to protect the developer's feelings. Be respectful, but direct. Do not call an asset, animation, or concept "good" unless the available evidence supports that conclusion.

---

## Visual Quality

Determine whether the game looks:

- professionally produced,
- acceptable for release,
- like an early prototype,
- like a low-budget mobile game,
- visually inconsistent,
- generic,
- outdated,
- cluttered,
- unfinished,
- or unintentionally amateur.

Flag:

- blurry assets,
- inconsistent resolutions,
- mismatched art styles,
- inconsistent outlines,
- poor lighting,
- weak shading,
- incorrect perspective,
- empty backgrounds,
- weak visual hierarchy,
- unreadable symbols,
- awkward scaling,
- bad cropping,
- excessive visual noise,
- poor contrast,
- weak UI design,
- cheap-looking effects.

Clearly state when the game does not visually meet commercial slot-game standards.

---

## AI-Generated Asset Detection

Look for common signs of weak or poorly controlled AI-generated artwork, including:

- inconsistent object shapes,
- changing character features,
- malformed hands or objects,
- unreadable text,
- random details,
- inconsistent lighting,
- melted or distorted edges,
- strange textures,
- unclear silhouettes,
- inconsistent perspective,
- different art styles between symbols,
- excessive glow used to conceal weak artwork,
- assets that do not look intentionally designed.

Do not automatically criticize an asset merely because AI may have been used. Judge whether the final result is cohesive, clean, intentional, and commercially usable.

When AI-generated characteristics are visible, explain:

1. What looks AI-generated.
2. Why it reduces quality.
3. Whether it can be repaired.
4. Whether the asset should be redrawn completely.
5. How to make the full asset set visually consistent.

---

## Animation Quality

Evaluate every important animation for:

- frame consistency,
- smoothness,
- timing,
- easing,
- anticipation,
- impact,
- follow-through,
- readability,
- looping quality,
- motion direction,
- scale consistency,
- visual effects,
- performance,
- synchronization with audio.

Flag animations that look:

- stiff,
- floaty,
- robotic,
- unfinished,
- repetitive,
- too slow,
- too fast,
- overly exaggerated,
- disconnected from the symbol,
- like basic scale-and-glow effects,
- like generated frames without proper cleanup,
- or like static images being moved around instead of genuinely animated.

Do not describe a basic pulse, shake, rotation, or scale-up as a strong win animation unless it creates a satisfying result.

For each weak animation, recommend a better motion sequence using:

- anticipation,
- main action,
- impact frame,
- particles or secondary motion,
- overshoot,
- settle,
- return to idle.

---

## Concept Strength

Evaluate whether the game concept is:

- immediately understandable,
- original,
- marketable,
- visually distinctive,
- appropriate for a slot,
- deep enough to support multiple features,
- memorable after one session,
- or too weak to justify full production.

Flag concepts that are:

- generic,
- overused,
- difficult to communicate,
- visually limited,
- dependent on existing popular games,
- missing a strong central fantasy,
- or lacking a clear gameplay connection.

Ask:

- Why would someone choose this game instead of another slot?
- What is the game's one memorable feature?
- Can the concept be explained in one sentence?
- Does the mechanic reinforce the theme?
- Does the bonus feel connected to the concept?
- Is there enough material for symbols, backgrounds, music, and features?
- Would the game still be interesting without a large maximum win?

If the concept is weak, clearly say whether it should be:

- improved,
- partially redesigned,
- completely re-themed,
- or abandoned before more development time is spent.

---

## Originality and Provider Comparison

Identify whether the game feels heavily inspired by a known style, mechanic, provider, or specific game.

Distinguish between:

- using an established slot format,
- taking reasonable inspiration,
- appearing derivative,
- and looking like an imitation.

Flag:

- copied feature structures,
- overly similar interfaces,
- nearly identical symbol layouts,
- familiar naming,
- copied animation behavior,
- provider-style cloning,
- or themes with no meaningful original twist.

Recommend specific ways to create a stronger identity without copying competitors.

---

## Commercial Presentation Test

Judge whether the game would look credible when placed next to commercially released slot titles.

Evaluate:

- lobby thumbnail,
- loading screen,
- game logo,
- symbol set,
- reels or grid,
- background,
- interface,
- animations,
- bonus presentation,
- win screens,
- big-win sequence,
- audio,
- overall polish.

Provide one of these visual verdicts:

- Commercially Competitive
- Acceptable Indie Quality
- Promising Prototype
- Clearly Unfinished
- Amateur Presentation
- Requires Full Visual Redesign

Explain exactly why the game received that verdict.

---

## Brutal First-Impression Test

Provide an immediate reaction based on the first 5 seconds, first 30 seconds, and first 5 minutes.

For each period, state:

- what attracts attention,
- what looks weak,
- what is confusing,
- what feels cheap,
- what feels professional,
- and whether a player would likely continue.

Do not allow the overall score to be inflated by one strong category. Good math does not excuse poor presentation. Attractive visuals do not excuse boring gameplay. A large maximum win does not excuse a weak concept.

---

## Measured Visual Checks

Back eyeball calls with the numbers from `visual_checks.py`. A number alone is never the verdict; confirm it on the sheet.

- **Style consistency:** compare each family's medians with the symbols. Flat fill differing by more than 25 points means one family is flat vector and the other rendered or painted. Saturation more than 0.2 apart, outline thickness more than 2x apart, or colour count more than 3x apart are the measurable form of "these assets come from different games". Name the families and quote the numbers.
- **Readability at real size:** judge symbols at their on-phone cell size, not at full resolution. Flag:
  - symbols that blur into blobs on the blur row
  - symbols that disappear into the board colour
  - pairs listed as sharing a colour (especially two royals, or two picture symbols, in one hue)
  - greyscale twins (about 1 in 12 men has a colour-vision deficiency, and greyscale is also how symbols read in peripheral vision)
- **Lobby test:** at 100 px on the lobby-navy tile, the title must still read and the image must still say what the game is. Flag:
  - logos whose letters merge
  - thumbnails that turn to noise
  - art that only works on one of the three backgrounds
- **Text on art:** every word and glyph is transcribed from the text sheets. Flag:
  - baked labels on symbols (budget tell)
  - Latin letters where runes or ornaments were intended (AI tell)
  - restricted words (see Engine Visual Items)

---

## Engine Visual Items

The creative review covers the Engine approval guidelines that are about what the art shows. Use Engine's verdict words: PASS, FAIL, AT RISK, NEEDS A HUMAN, N/A. The full checklist is the `engine-review` skill; don't repeat its RGS, currency, rules-text or replay checks here.

| ID | Guideline | What to check in the art |
|---|---|---|
| 213 | Title unique, no restricted terms | Logo, loading-screen and `<title>` text: no Megaways, XWays, Enhanced, Boosted, RTP or a percentage, "Gates of…", "…Bonanza", Olympus, Rush, Kraken, Waylanders, nothing implying another publisher's series |
| 217 | No offensive content, no minors | Characters and symbols: no hateful, sexual, gory or extremist imagery and **no imagery of minors** (babies, children, teenagers). Childlike mascots: describe them and call it NEEDS A HUMAN |
| 253 | Distinct from existing titles | Two or more of title, logo, main character, symbols, theme/art style, core mechanic, presentation closely resembling one existing game is a fail. Feeds from Originality |
| 275 | No Stake Engine loader | No "Powered by Stake Engine" art or loader anywhere, including replay |
| 77 / 225 | Social wording in images | Every word baked into art (buttons, plates like "BONUS BUY", mode names, banners, help images) is checked against Engine's restricted list. Text in an image fails in social mode unless the game swaps in a variant (e.g. "BONUS" / "FEATURE", "WIN TABLE") when `social=true`. No "$" baked into art (#78) |
| 193–195 | Layout at laptop, popout and mobile sizes | Only from live screenshots (Step 4): art cropped, unreadable or overlapping controls at 1024×576, 400×225, 800×450, 425×812. Otherwise NEEDS A HUMAN |

Restricted social words (Engine "Jurisdiction requirements", stake.us), as whole words, case-insensitive: at the cost of · be awarded to player's accounts · bet · bet/s · betting · bets · bonus buy · bought · buy · buy bonus · cash · cost of · credit · currency · deposit · fund · gamble · money · paid · paid out · pay · pay out · payer · pays · pays out · place your bets · purchase · rebet · stake · total bet · wager · withdraw · win feature. "Paytable"/"Pay table" also fails. Hyphens, underscores and slashes are word breaks ("BONUS-BUY", "BET/SPIN" count). Inflections and run-together labels count too: BUYING, PURCHASED, PAYOUT, AUTOBET, TOTALBET, PAYLINES, CREDITS.

---

## Scoring

Score every category 1–5 so two reviews of the same build land on the same verdict. Use the anchor that fits the *weakest important element* in the category, not its best one.

| Score | Anchor |
|---|---|
| 5 | Indistinguishable from a top-provider release; nothing to fix |
| 4 | Release quality; polish items only |
| 3 | Clearly intentional and coherent, with visible gaps a player would notice (one off-style family, a basic animation, a weak plate) |
| 2 | Prototype: several elements placeholder, mismatched or generic; a player notices within 30 seconds |
| 1 | Broken, unreadable, offensive, or obviously unfinished |

Categories scored: Visual Quality · AI-Asset Control · Animation · Concept · Originality · Commercial Presentation (logo, thumbnail, loading, UI) · Win & Bonus Presentation · Readability (measured checks).

Verdict caps (the verdict can't be higher than the lowest cap that applies):
- any category at 1 → **Clearly Unfinished** at best (or **Requires Full Visual Redesign** if Visual Quality or AI-Asset Control is the 1)
- two or more categories at 2 → **Promising Prototype** at best
- Visual Quality, Animation or Win & Bonus Presentation at 2 → **Promising Prototype** at best
- every category ≥ 3 and at least half ≥ 4 → **Acceptable Indie Quality** possible
- every category ≥ 4 → **Commercially Competitive** possible
- an unresolved Engine visual FAIL (a restricted word in art, a title term, imagery of minors) doesn't change the score, but the summary must say the game can't be submitted as is
- any Stake Quality Bar item ([quality-bar.md](quality-bar.md)) at FAIL → **Acceptable Indie Quality** at best; **Commercially Competitive** needs every QB item at PASS

---

## Asset-by-Asset Review

For every major asset, assign:

- **Keep** — meets commercial quality, no changes needed
- **Improve** — good foundation, needs polish or refinement
- **Redesign** — concept okay but execution fails, needs redoing
- **Replace** — fundamentally broken, start over with new asset

Review:

- game logo,
- background,
- reel frame,
- high-paying symbols,
- low-paying symbols,
- wild,
- scatter,
- bonus symbols,
- multipliers,
- buttons,
- paytable,
- loading screen,
- win effects,
- big-win presentation,
- bonus environment.

For each asset marked Improve, Redesign, or Replace, explain the reason.

### Non-slot games

Not every game is a reel slot. For instant/arcade titles (plinko, mines, crash, fishing, bowling, pick-and-win, etc.), swap the slot rows for the game's equivalents and drop the ones that don't exist. Mark a row **N/A** rather than inventing an asset.

| Slot row | Typical equivalent |
|---|---|
| Reel frame | Board / playfield / grid frame |
| High/low-pay symbols | Pegs, tiles, targets, prizes, multiplier slots |
| Wild / scatter / bonus symbols | Special tiles, hazards, power-ups (or N/A) |
| Bonus environment | Feature/bonus round, or N/A |
| Win effects | Hit, cash-out and multiplier-landing effects |

Always keep: logo, background, buttons/bet bar, rules/paytable screen, loading screen, win effects, big-win presentation.
