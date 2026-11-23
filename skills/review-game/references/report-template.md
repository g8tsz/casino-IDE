# Creative Review: [Game Name]

_Reviewed [date] · Build [current build/version] · Evidence: [code + asset contact sheets | code + sheets + live screenshots] · Game type: [reel slot / tumble / instant / ...] · History: [first review | previous: <source file>, build <n>]_

## Player Gut Check
_Written like a playtester in a Discord channel: short, blunt, first-person, no jargon. 4–8 lines. What a player would say after 30 seconds, then after a bonus. Point at the exact thing ("the rays go over the WIN text", "symbols just drop and stop"). Say "would I keep playing?" and why. Include what's good too ("the bonus intro and its sound are great")._

> [e.g. "Looks AI at first glance: same glossy shading and wobbly outlines on every symbol." · "Can't tell the high pays from the low pays, they're all the same bright colours." · "Small wins make me tap to continue, annoying." · "Would I play it? No: too busy, nothing to look at first."]

| PT | Red flag | Seen? | Where |
|---|---|---|---|
| PT-1 | Looks AI at first glance (outlines, shading) | yes / no / not checked | [asset or screenshot] |
| ... | (every PT in quality-bar.md, in order) | ... | ... |

## Screens
_All 7 Stake sizes + extra phones, landscape, tablet (capture.py). One line each: verdict + the main problem._

| Screen | Size | Layout verdict | Problem (probe + screenshot) |
|---|---|---|---|
| Desktop | 1200×675 | | |
| Laptop | 1024×576 | | |
| Popout S | 400×225 | | |
| Popout L | 800×450 | | |
| Mobile L | 425×812 | | |
| Mobile M | 375×667 | | |
| Mobile S | 320×568 | | |
| Phones (390×844, 360×800, 430×932) | | | |
| Phone landscape | 844×390 | | |
| Tablet | 768×1024 | | |

## Benchmark Comparison
_Compared with: [benchmark 1, benchmark 2] from `_quality-benchmarks/` · Evidence: [side-by-side screenshots | NOTES only]_

| Area | Benchmark does | This game does | Gap |
|---|---|---|---|
| Focus / first glance | | | |
| Symbol hierarchy | | | |
| Colour budget | | | |
| Outlines and shading | | | |
| UI and bet bar | | | |
| Win plates and popups | | | |
| Layout (popout / mobile / desktop) | | | |

**Metrics** (benchmark_metrics.py): [flagged lines, or "none flagged", or "no benchmark screenshots yet"]
**Anti-examples repeated:** [which `_anti` problems this game has, or "none"]

## Visual Verdict: [one of the six verdicts]

[One paragraph explaining why. Name the two or three things that decided it. On a repeat review, say whether the verdict moved and why.]

| Category | Score (1–5) | Evidence (one line) |
|---|---|---|
| Visual Quality | | |
| AI-Asset Control | | |
| Animation | | |
| Concept | | |
| Originality | | |
| Commercial Presentation | | |
| Win & Bonus Presentation | | |
| Readability | | |

_Cap applied: [which rule from criteria.md#scoring limits the verdict, or "none"]._

## Stake Quality Bar
_Known rejection reasons from [quality-bar.md](quality-bar.md). Taking this game forward: [yes, clears threshold / no]. Every item must PASS before submission._

| ID | Rejection reason | Verdict | Evidence |
|---|---|---|---|
| QB-1 | Animation polish (janky / missing key moments) | PASS / FAIL / AT RISK | [moment: what happens now; capture or `file:line`] |
| QB-2 | Bet control bar UX | ... | [screenshots at 4 viewports; deviations from the studio bar] |
| QB-3 | Generic/AI art, standard fonts, emoji icons, gradient fills | ... | [font stacks, emoji hits, gradient-as-art, AI-asset score] |
| QB-4 | Sound and music | ... | [missing moments, synthesized-only, repeats, loop gap, heard or not] |
| QB-5 | Visual consistency | ... | [drifting family from style line-up, confirmed by eye] |
| QB-6 | Engagement depth | ... | [mechanics count, feature progression, player choices] |
| QB-7 | Load size and device performance | ... | [MB before first spin, dead assets, dropped frames] |
| QB-8 | Visual hierarchy and focus | ... | [focal points in blurred screenshot, saturation budget, pay ranking] |
| QB-9 | Game flow and responsiveness | ... | [tap-to-continue on small wins, spin lock lag from capture.md] |
| QB-10 | Best layout on every screen | ... | [per screen: probe line + what the screenshot shows; Mobile S and Popout S first] |

**Predicted Stake rating:** [n]★ ([x]/9 points) — [one line why]. [Publishes (≥ 6/9) / Won't publish (< 6/9)]; [3★ placement: yes/no].

## Stake Dashboard View (approval)
_engine-review's dashboard table, in Stake's order and wording ([stake-dashboard.md]). Source: [ship_check scorecard path | individual scripts]. Summary: [n PASS · n FAIL · n AT RISK · n NEEDS A HUMAN · n N/A]._

| Dashboard line | ID | Verdict | Evidence |
|---|---|---|---|
| Game authenticates with RGS on launch | 181 | | |
| ... | (every line, ⚠ on lines in Known rejections) | | |

**Replay event IDs per mode** (Stake asks for these): [mode: normal win, big win, max win, loss, bonus]

## Known Stake Rejections (approval)
_From engine-review's stake-dashboard.md. Runtime tests: [run on mock / code only (AT RISK where a runtime test is needed)]._

| KR | Issue | Verdict | Evidence |
|---|---|---|---|
| KR-1 | Space bar only spins | PASS / FAIL / AT RISK | ... |
| ... | (every KR in the file, in order) | ... | ... |

**Restricted words (social):** [each word → replacement, where: code `file:line` / art asset / replay / mode name; or "none found"]

---

## Since last review
_Omit this section on a first review._

| Earlier finding | Source | Status | Evidence |
|---|---|---|---|
| [finding, short] | [`IMPROVEMENTS.md` build 56 / `CREATIVE_REVIEW.md` §…] | Fixed / Partly fixed / Still open / Regressed / Not checked | [asset path, `file:line`, or screenshot] |

[One line on the trend: what the last pass actually improved, and what keeps getting deferred.]

---

## Visual Quality
[Findings with specific callouts: `file` or screenshot name + what is wrong.]

## AI-Generated Asset Detection
[Each suspect asset: what looks generated, why it hurts, repair or redraw, how to make the set consistent. Say "none visible" if so.]

## Animation Quality
[Animation-by-animation: name (keyframe / function / file), what it does now, verdict, and for weak ones the better sequence: anticipation, main action, impact, secondary motion, overshoot, settle, idle.]

## Measured Checks
_From visual_checks.md; quote numbers, then what the sheet shows._
- **Style families:** [table excerpt: family vs symbols on flat fill / saturation / outline / colour count, and the verdict it supports]
- **Readability at [N] px cell:** [symbols that blur or vanish; colour-sharing pairs; greyscale twins]
- **Lobby test (100 px, navy):** [logo/thumbnail legible? what breaks]
- **Text on art:** [every asset with text: transcription, then: baked label / fake glyphs / restricted word]

## Engine Visual Items
| ID | Guideline | Verdict | Evidence |
|---|---|---|---|
| 213 | Title & restricted terms | PASS / FAIL / AT RISK / NEEDS A HUMAN | [title text, logo text] |
| 217 | Offensive content / minors | ... | ... |
| 253 | Distinct from existing titles | ... | ... |
| 275 | No Stake Engine loader | ... | ... |
| 77 / 225 | Restricted words in art (social mode) | ... | [asset: WORD, social variant yes/no] |
| 193–195 | Art at laptop / popout / mobile | ... | [screenshots, or NEEDS A HUMAN] |

_Full approval check (RGS, currency, rules, replay, social strings in code): run `/engine-review`._

## Concept Strength
[One-sentence pitch as it stands. Memorable? Mechanic reinforces theme? Enough material? Improve / partially redesign / re-theme / abandon.]

## Originality and Provider Comparison
[Derivative elements and what they resemble. Concrete ways to differentiate.]

## Commercial Presentation Test
[Lobby thumbnail, loading screen, logo, symbols, reels/board, background, UI, animations, bonus, win screens, big win, audio, overall polish.]

## Brutal First-Impression Test
### First 5 seconds
[What attracts, what looks weak]

### First 30 seconds
[Confusion points, cheap spots, professional moments]

### First 5 minutes
[Would a player continue? Why or why not?]

---

## Asset-by-Asset Review

| Asset | Verdict | Reason |
|-------|---------|--------|
| Game logo | Keep / Improve / Redesign / Replace / N/A | ... |
| Background | ... | ... |
| Reel frame | ... | ... |
| High-pay symbols | ... | ... |
| Low-pay symbols | ... | ... |
| Wild | ... | ... |
| Scatter | ... | ... |
| Bonus symbols | ... | ... |
| Multipliers | ... | ... |
| Buttons | ... | ... |
| Paytable | ... | ... |
| Loading screen | ... | ... |
| Win effects | ... | ... |
| Big-win presentation | ... | ... |
| Bonus environment | ... | ... |

---

## Summary

[2-3 sentence overall assessment]

**Priority fixes:**
1. [S/M/L · code/art/artist] [Highest-impact fix: what, which files/assets, what "done" looks like]
2. [S/M/L · code/art/artist] ...
3. [S/M/L · code/art/artist] ...

**Not assessed:** [anything you could not see, e.g. audio not heard, bonus not triggered live, no lobby thumbnail found]
