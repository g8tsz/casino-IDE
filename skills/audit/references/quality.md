# Game Quality Rankings

All games deemed suitable for publication on Engine receive a Quality Ranking from 0 to 3 ★‘s, where 0 is the lowest and 3 is the highest.
This ranking determines a game’s visibility and positioning eligibility.

## Stars ≠ checklist (read this first)

**Approval checklist + math critical tests** answer: *can Engine publish this?* → **READY / NOT READY**.

**Star rating** answers: *would a player (and a Discord presentation reviewer) call this studio-quality?* → **Predicted Engine rate**.

Do **not** inflate stars because RGS, RTP, replay, or viewport boxes are green. A clean checklist with generic AI HUD and a one-spin loop is still **1★**. Conversely, do not treat a math WARN as the thing that “costs” a star if the art, UI, and session depth already clear the bar — put math issues in **Blockers / Math critical tests**, not in the creative score.

What actually moves stars:

| Moves stars up | Does not move stars |
|---|---|
| Cohesive original art, themed UI chrome, polished animation | Authenticate / play / end-round correctness |
| Readable, meticulous HUD and at-a-glance clarity | RTP band, LUT match, bookevent lint |
| Session depth: modes, features, payout variety, want another spin | Device viewport matrix, mute, spacebar |
| Theme-fit audio, land/win/scatter presentation | Currency formatters, lang fallback |
| Distinct from last studio title (loop + tiles + buy art) | “All checklist boxes PASS” |

Reference density for 3★: Hacksaw, Massive Studios, Titan Gaming on Stake — match **polish and depth**, not IP.

## Ranking Tiers

| Rank | Description | Promotion & Visibility |
|---|---|---|
| ★★★ | Awarded only to studio-quality games showing exceptional creativity, uniqueness and attention to detail. | Optimal positioning and eligible for prominent display in Burst Games, Stake Exclusives, and/or the featured section of New Releases. |
| ★★ | Given to games that show considerable creativity or originality. While they may lack polish compared to more established studios, they still demonstrate strong development quality and attention to detail. | Can appear in Burst Games or Stake Exclusives if driven by user popularity. Placement in New Releases depends on space and demand. |
| ★ | Games of lower polish that still meet publishing requirements. | Not published. The developer will be asked to resubmit once improvements have been made. |

## Common Issues That Lead to Low Ratings

The following are the most frequent reasons a game receives a 1-star or lower rating and is sent back for improvements:

- Shallow gameplay with limited depth — players typically place only 1–2 bets before losing interest.
- Over-reliance on generic AI-generated assets — standard fonts, gradients, emoji icons, and border effects are not sufficient for a quality release.
- Inconsistent or low-quality visual design — mismatched art styles and poor animation quality significantly impact the player experience.
- Missing engaging features — bonus modes and additional game mechanics significantly enhance player retention and are expected in competitive submissions.

## What Makes a 3-Star Game

A 3-star rating is reserved for games that demonstrate a high standard across all of the following areas:

- Clean animations and art — cohesive visual style with polished, professional execution.
- Polished, meticulous UI — gameplay easy to understand at a glance even with multiple features on screen.
- In-depth, player-focused concepts — depth **and** accessibility; engaging past 1–2 bets. Simple Burst concepts underperform vs Stake Originals; benchmarks like Cut n Crash / Angry Balls / Drop the Boss are about **execution depth**, not checklist length.
- Tested feel on devices — correct layouts, no laggy or low-quality sounds, sensible bundle size (these support polish; they are not a substitute for art and depth).

## Engine support — 3-star clarification (use this to rate and coach)

Engine has said they may not hand-hold individual titles during review backlog, but they did define the 3-star bar as follows. Use this **verbatim** when judging and when writing the Path to 3★:

> To clarify what is generally considered a 3-star game: A 3-star game is engaging, player-focused, and feature-rich. It should include multiple game modes (typically 3–4 or more) and a variety of payout types. While the game can be complex behind the scenes, it must communicate its rules, payouts, and mechanics clearly and intuitively to the player. The UI should be polished and meticulous, making the gameplay easy to understand at a glance, even when multiple features are present. In short, the game should strike a balance between depth and accessibility—offering complexity and multiple features, while remaining straightforward and enjoyable for the player. Following these guidelines helps ensure that a game meets the standard expected for a 3-star rating.
>
> Perhaps the best advice is to look at games that are already on Stake, for example, games from providers such as Hacksaw Gaming, Massive Studios, and Titan Gaming.

### Implied 3★ signals (creative bar — not a compliance checklist)

| Signal | 3★ expectation | Below that |
|---|---|---|
| Artwork / style | One art bible; original tiles; themed destroy/land FX; no AI-slop HUD | Generic gradients, emoji, sample chrome, mismatched styles → design ≤ 1.33 |
| UI polish | Meticulous, readable with several features on screen; Terminal-shape HUD | Busy, sample rounded-rect, title covered, off-center board → design ≤ 1.67 |
| Presentation feel | Land / win dim / scatter-won / feature intro+outro / theme audio | Static PNGs, unreadable wins, hold-music → design ≤ 1.33–1.67 |
| Gameplay depth | Modes + payout variety **felt** as session reasons to stay | 1–2 bets and leave; feature = base×multi → gameplay capped |
| Clarity | Rules/pays/mechanics obvious in play, not only in the info page | Player must hunt → design ≤ 1.67 |
| Reference bar | Hacksaw / Massive / Titan density and polish | Do not copy IP |

Mode count and payout variety matter because they are **depth**, not because they appear on the approval checklist.

## Studio rating (always output)

Engine reviewers each score **design**, **gameplay**, and **math** on `{0, 0.33, 0.67, 1, 1.33, 1.67, 2, 2.33, 2.67, 3}`. Average ≥ 1 → production; **< 1 is not rounded up**. 1★ in the published table can still mean “resubmit / not featured”; treat **2★ as the practical publish floor** for this studio unless the user only wants a technical PASS.

For **this skill’s Predicted Engine rate**, headline stars come from **design + gameplay only** (mean of those two axes, then hard caps). That is what 3★ actually is: artwork / UI style and gameplay depth.

Still **report** a Math axis score for awareness (Engine’s third reviewer axis), but:

- Math score stays in the Quality table as informational.
- Math does **not** enter the headline mean.
- Math critical failures are **FAIL** on the approval checklist / Math critical tests section — they block READY TO SUBMIT; they do not define the creative star.

Give **your** predicted scores. Label them `Predicted Engine rate` — not official.

### Axis rubric

**Design (primary star driver)** — artwork, visual style, UI chrome, animation, HUD, audio, at-a-glance clarity. Presentation detail lives in [reviewer-playbook.md](reviewer-playbook.md).

- 0–0.67: sample-game assets, emoji/gradient chrome, broken layout, laggy / generated audio
- 1–1.67: original but uneven; readable but generic; weak animation
- 2–2.33: cohesive theme, decent FX, solid HUD, popout/mobile work
- 2.67–3: Hacksaw/Massive/Titan polish; meticulous UI with many features still readable

**Gameplay (primary star driver)** — session depth, modes, payout variety, feature communication, “want another spin”.

- 0–0.67: one spin loop; player done in 1–2 bets
- 1–1.67: a bonus exists but thin; 1–2 modes; feature is base×multi
- 2–2.33: 3+ modes **or** one very deep feature loop; mixed pay types; minor clarity gap OK
- 2.67–3: 3–4+ modes, several payout types, complex math *felt* simply; want another spin

**Math (compliance report only — not in headline mean)** — shown=paid, RTP band, hit-rate, max-win obtainable, not misleading. Score it honestly for the table; put blockers in Math critical tests.

- 0–0.67: rules disagree with LUT; RTP/max-win missing or wrong
- 1–1.67: legal band but flat or gap-toothed pays; mystery odds wrong
- 2–2.33: solid book diversity, pays match rules, feature EV readable
- 2.67–3: tight disclosure, interesting distribution, no dead win ranges

### Hard caps (apply to design / gameplay / headline — not “checklist points”)

Creative caps (stack with [reviewer-playbook.md](reviewer-playbook.md)):

- **Generic AI / web-sdk sample art** → design **≤ 1.33**, headline **≤ 1.67**.
- **Little/no animation** (static PNGs, pop-only hits, no scatter feature-won) → design **≤ 1.33**.
- **Wins unreadable** (no dim on non-hits, win value only at spin end on a multi-hit game) → design **≤ 1.67**.
- **Hold-music / code-beep SFX** → design **≤ 1.33**.
- **Board off-center / title covered or missing on load** → design **≤ 1.67**.
- **Rules/pays not understandable at a glance** → design **≤ 1.67**.
- **1:1 reskin** of another studio title (same loop, swapped tiles / loading art / buy menu) → gameplay **≤ 1.33**, headline **≤ 1.67**, and official **FAIL** on “sufficiently distinct” in the checklist (distinctness is both a creative and a compliance gate).
- **< 3 bet/feature modes** → headline **cannot be 3★** (Engine: “typically 3–4 or more”). Keep axis scores honest; cap headline at **2.33**.
- **One payout type only** → gameplay **≤ 1.67**, headline **≤ 2**.
- **Child-like / offensive / Stake-branded / jackpot-or-gamble** → do not rate quality; compliance FAIL first.

Do **not** apply these (they belong on READY / NOT READY, not stars):

- Technical FAIL on RTP / shown=paid / end-round / replay / mute / viewport matrix → checklist FAIL or WARN; leave design/gameplay scores based on what the game *looks and plays like*. Mention math failure in the Math row and Blockers.

Round the **design + gameplay** mean to the nearest allowed step for the headline. State the uncapped mean if a hard cap changed it. Show Math separately.

### Path to 3★ (always write — creative work, not checklist cleanup)

Ordered, game-specific actions. Prefer:

1. **Artwork & style** — one art bible; kill AI/sample chrome; symbols, frames, background, destroy FX match.
2. **UI polish** — Terminal HUD, centered board, title safe, themed controls, bitmap wins.
3. **Presentation feel** — land / win dim / scatter-won / intro+outro / theme audio ([reviewer-playbook.md](reviewer-playbook.md)).
4. Kill the **reskin tell** (loading tiles, loop, buy-menu art) vs the last studio title.
5. **Gameplay depth** — modes until 3–4+; payout-type variety; feature readable in HUD so complexity stays accessible.
6. Device + audio + bundle pass as polish support (not a substitute for 1–5).
7. Compare density to Hacksaw / Massive / Titan — name the *creative* gap (e.g. “HUD is sample chrome”, “bonus is a reskin of base”, “no hold-and-spin collect”).

Do not pad Path to 3★ with “fix currency formatter” or “re-run LUT RTP” — those are checklist items.

Do not recommend jackpots, gamble, continuation, or cashout (stateless Engine ban).

## Review Priority

When a game is submitted for review, it will first receive an initial star rating prior to a comprehensive evaluation. Both new and ongoing reviews are prioritised according to the game’s current star rating.

## Category Placement Guidelines (updated weekly)

### New Releases

All games with a 2+ ★ rating will receive a New Release tag.

- Rank 3: Prioritized placement in featured and top positioning of New Releases.
- Rank 2: May appear in weekly releases if space allows, otherwise placed lower.

### Burst Games

- Priority given to Rank 3 games.
- Rank 2 games may appear in this category if popularity drives demand.

### Stake Exclusives

- Priority given to Rank 3 games.
- Rank 2 games may appear within this section if driven by popularity.

## What Happens After Submission

Once you submit, three independent reviewers will be assigned to your game. Each reviewer rates your game from 0 to 3 stars across design, gameplay, and math compliance. Ratings remain hidden until all three are submitted.

Average ≥ 1 star → Game is approved for production.
Average < 1 star → Game is rejected. Reviewers may provide feedback and you may resubmit after addressing it.

The review process can be as quick as a couple of hours, however submitting an incomplete or non-compliant game blows out that timeline and can take weeks.

## Audit notes

- Always emit the studio rating table: **design / gameplay** (headline drivers), **math** (info only), mean of design+gameplay, headline after caps.
- Always emit a **Presentation review** from [reviewer-playbook.md](reviewer-playbook.md). Don't-submit-yet items are WARN (or FAIL if 1:1 reskin).
- Predicted **≤ 1.67** (rounded 1★ or “resubmit quality”) is **WARN**; if it is clearly sample-game / AI-generic / no features, also call **FAIL** for publish-quality even if RGS gates pass.
- Predicted **2.00–2.33** is submit-viable with a Path to 3★.
- Predicted **2.67–3.00** only when art/UI polish **and** gameplay depth both hold — never inflate to 3★ because the checklist is green.
- Never write Path to 3★ as a list of remaining checklist boxes.
