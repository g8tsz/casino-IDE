# Reviewer presentation playbook

Distilled from repeated `request-game-feedback` reviews on Engine Discord. Banter, one-off jokes, and named titles are stripped. These are the notes that actually bounce a game to 1★/2★ even when RGS gates pass.

Use this on every `/audit` and `/audit --stars`. Official creative ranking stays in [quality.md](quality.md) — stars come from **artwork, UI style, and gameplay depth**, not from the approval checklist. This file is **how a player-reviewer watches the video**.

## How to write findings

Same register as a Discord review: short, specific, the fix. Not a compliance spreadsheet.

- Name the beat (`0:15`, “second scatter land”, “buy confirm”).
- Say what it reads as (“same game as yesterday”, “wins unreadable”, “stop sits on a faded spin”).
- Give the change, not a vibe (“dim non-winners”, “count-up in 10s and hold on tier names”).
- No banter, no “this is Claude”, no reviewer drama.
- Default status: **WARN** (design / gameplay axis). Promote to **FAIL** only when it maps to the official checklist (`sufficiently distinct`, shown=paid, missing win display, offensive art).

If you cannot watch play (`--live` or a video), mark the playbook **NEED PLAYTEST**. Do not PASS presentation from static PNG reads.

## Don't submit yet

Any of these → predicted design **≤ 1.33**, headline **≤ 1.67**, and a publish-quality **WARN** (FAIL if it is a 1:1 reskin of another studio title):

1. Board is not centered (preview / desktop / popout).
2. Premiums have no land animation; scatters have no land / idle / hit / feature-won.
3. Wins are unreadable: no dim on non-hits, **or** win value only at spin end on a slow / multi-hit game.
4. Feature intro just appears; scatters have no feature-won beat.
5. Stop control still shows the spin art underneath.
6. Bonus buy is one reused scatter tile, a scrollbar, or art that loads late.
7. Loading tiles / symbol set are the last game with a new coat of paint.
8. SFX sound generated; music is hold-music / doesn't fit the theme.
9. In-game art is aliased, mixed quality, or obviously cheaper than the logo intro.
10. No extra-chance / ante mode (most players bet a few times and leave).

## Hard caps (apply with quality.md)

| Signal | Cap |
|---|---|
| 1:1 reskin of another of our games (same loop, swapped tiles) | gameplay **≤ 1.33**, headline **≤ 1.67**, official **FAIL** on “sufficiently distinct” |
| Little/no animation (static PNGs, pop-only hits) | design **≤ 1.33** |
| Wins unreadable (no dim, no per-hit value) | design **≤ 1.67** |
| Hold-music / code-beep SFX | design **≤ 1.33** |
| Bonus buy: one image for every mode, scrollbar, delayed art | design **≤ 1.67** |
| Board off-center / title covered or missing on load | design **≤ 1.67** |
| Logo intro 10× the slot | design **≤ 1.67** (mismatch, not “more video”) |
| Feature is base game on a higher multi | gameplay **≤ 1.67** |
| 5×2 ways, no tumble, royals+numbers+dead symbols | gameplay **≤ 1.33** |

---

## 1. Originality

- Streamers open the **loading tiles**. If those look like last week’s game, they close the provider.
- Reskins are for learning. Shipping the same mechanic weekly with new tiles trains “never playing that provider again”.
- Mix the **loop**, not only the frontend: pays (ways vs lines vs tumble), feature, buy menu art, loading tiles.
- Keep HUD **branded** across your games. Do not keep the **buy menu and board loop** 1:1.
- If a new system is genuinely different, a new provider identity avoids linking it to the old reskins.

## 2. Layout and HUD

Target the **Terminal** HUD shape (reviewers keep pointing at it):

- Balance **left**, aligned left, near burger / menu.
- Bonus / extra-chance near balance. Info can live in the burger.
- **Win** in the standard win slot (not a random empty corner unless it fills a designed hole).
- Total win stays **bottom-left above balance**. A per-hit WIN can sit in empty board-adjacent space.
- Bet **right**; spin above bet; autoplay + turbo to the right of spin.
- HUD bar **never changes size** when the bet mode changes.
- HUD centered to the **board**. If the board is off-center, the bar looks wrong.
- Do not dump the whole HUD on one side.
- Game title: on the **loaded splash** and on the slot; **never covered**; centered in the gap between viewport edge and reel frame (not left-stuck, not swinging behind the frame).
- Splash after load is expected. Skip = looks unfinished.
- FS / multi meters live in the **HUD bar**, not on the spin button (that’s autoplay count).
- In a feature, grey or remove the bonus-buy control so it doesn’t read as random text.
- Extra-chance cannot be toggled **off mid-spin** / mid-autoplay.
- Buttons need press-down / press-up, not only hover.
- Theme chrome to the slot. Do not ship the sample rounded-rect HUD or a generic BONUS pill.
- Bet chevrons match the other HUD icons (usually white, not a random yellow).
- Disable / ante must be readable when lit. Ante-on should not be an ugly X-circle stamped on the logo.
- Turbo: **off** (bolt with a strike) → one bolt → two bolts. Not spin+stop stacked.
- Stop: **only** the stop icon. Remove the faded spin underneath.
- Prefer a readable round spin button over a themed control nobody recognises as spin.
- Too much on-screen copy (slogans, “live play”, names, spin count as world text) → put it in the HUD or cut it.
- HUD should already be gone when a full-screen splash is up.
- Own the font. Default web-sdk HUD font, mixed fonts, pixelated HUD, or “WordArt” big-win type all read cheap. Win amounts = **bitmap font**. Big-win type matches the game title / feature intro font.

## 3. Loading, logo, tiles, splash

- Loading **game tiles** must not match the last title.
- Loaded screen needs a **readable game title**.
- Logo sting: basic, on-theme, short. A cinematic intro that is 20× the slot makes the game feel worse and wastes MBs.
- Thumbnail / tiles: compare against current featured / Only on Stake art, not against other AI slop.

## 4. Symbols and art

- Hierarchy at a glance: colour + frame tier. Lows = **royals or numbers**, not both. No dead “does nothing” blocker unless it has a job.
- Premiums: chest-and-above in a consistent frame. Full-body characters at cell size are unreadable.
- One art bible. Prop vs character vs logo vs background must survive a zoom test.
- In-game assets 1:1 with source. Fuzzy, aliased, or downsampled vs the file = rejection note.
- Scatter identifiable at first glance (`FS` / `BONUS` text if the art doesn’t scream it).
- Don’t put a Stake S (or any brand mark) on a symbol unless it pays / wilds / does something.
- Destroy FX must match the theme (pixel burst on a painted game is a miss).
- Idle loops must **loop**. Random retriggers and abrupt cancels on tumble read broken.
- Side character: no skipped frames; stand on something; transitions are animated, not a fade/snap.
- Land rotations: **same direction** for the set. Copying a studio’s land without matching direction looks wrong.
- Cell occupancy: symbols start small enough that win/idle protrusion **only just** overlaps neighbours — not half the next cell, not always overhanging.
- Z-order: **bottom → top, right → left**. Bottom-far-right wins overlaps.
- Hitting symbols render **over** the reel frame, not clipped under it.
- After any anim, the symbol returns to its 1:1 rest pose. No leftover scale/rotation.
- Character on desktop: needs a ground plane. On mobile: **torso only** above the frame; mask everything below.

## 5. Land and tumble

- Reel **bounce-back** on stop.
- Symbol land: bounce / squish from the **bottom** of the cell, not dangling from the top.
- Premiums: soft land (bounce, squish, settle) — not the whole PNG popping.
- Land anim ≠ win anim.
- Tumbles bounce in after wins. Values sitting on coins/bombs bounce too.
- Tumble speed: fast enough for an average player. Win reveal can be ~50% shorter and should scale with turbo.
- Burst / destroy at the **largest** pose, then gone. Do not shrink back to rest and vanish. Time the burst to the per-hit value disappearing.
- Per-symbol destroy, not one overlay across cells that aren’t dying.
- Do not constant-shake the board. If the board punches, it punches from **center**, not dragged bottom-left.
- Busy boards: stagger reel stops. All-reels-at-once is noise.
- Spinning blur / spritesheet must sit in the **same** cell rect as the landed symbol.
- Turbo / super-turbo still get correct land sounds (not the long take cut short).
- Don’t hold land anims until scatter anticipation ends unless that is a deliberate tease.

## 6. Win readability

This is the most repeated bounce.

- **Dim** non-winning symbols (or the board except winners). Ways and tumble need this.
- **Win value per hit / per tumble**, not only a total at the end — especially when the sequence is slow.
- Consecutive hits: old value **dies**, new value **spawns**. It must not look like the number slid to the next line.
- Hit duration = length of that win anim (or less if many hits). Long gaps between hits feel broken. Cancels must ease, not pop-cut.
- Highlight **the line that is paying now**, not every paying line at once (that reads as a big win).
- Wilds need a real line-hit (expanding wilds **replay** the hit per line).
- Premiums: the character acts. Drop cheesy cell frames, rainbow outlines, and random extra rotation.
- Lows: pop + shine. Only premiums get a full cycle. Don’t tumble-delete lows in a non-tumble game.
- Multiplier cells dim **only** when that cell is not in the hit. No random dim/undim.
- Cluster / ways popups: bitmap font, themed, not a default text pulse.
- Don’t swap to a huge un-transitioned sprite (spritesheet size bug).
- Merges / collections must be **visible**: suck into the activator → activator pops → cascade continues. A number changing is not a merge.

## 7. Scatters and anticipation

- Anticipation from **2** scatters unless 2 already triggers a mini feature.
- Dim **non-scatters only**. Scatters and bona fide bonus symbols stay lit.
- Board drop / punch per scatter land.
- If a tumble can still bring more scatters, **do not** kill anticipation when the third lands.
- Kill anticipation once the triggering scatter is already in (don’t tease a 4th that has landed).
- Feature-won on scatters is required: flash, glint, pulse. Intro must not just appear.
- Scatters **pop back** to rest on feature-won — they do not vanish.
- Distinct **feature-won** sound vs line-win. Audio-only players should know it was a bonus.
- One feature-won sound, then intro — not the sting stacked three times.
- Scatter land sound on the land, not early.
- First scatter doesn’t replay its land when the second hits.
- Bonus symbols need land life (bounce / glow), not a static drop.

## 8. Feature intro, outro, transition

- Intro **and** outro. Click to continue. FS counter appears **after** continue.
- Outro: **Feature complete + final amount**. No stat dump. **No count-up** — the total is on screen immediately.
- Transition must **cover the board**, then intro, then spins. Don’t drop straight into feature play.
- One intro, not two. Feel of entering (dive, launch, doors) — not a fade.
- Mid-feature upgrade screens wait for a press so the player can read remaining-spin changes.
- Press-anywhere-to-continue is for **max win**, not low wins.
- Most players expect a scatter-drop spin after a buy, not an instant feature.
- Buy menu pops **in and out**. Instant vanish is cheap.
- Base vs feature needs an obvious world change, not a 2% background tweak.
- Music crossfades. Hard cuts on feature entry are a note.
- Don’t skip the 5/5 (or equivalent) hit to show 5/10. Play the beat you advertised.

## 9. Big win and count-ups

- Count in **10s** (or other round steps), not random deltas.
- **Hold** a split second on each named tier so the player sees the handoff.
- WIN amount in the empty designed hole; total win stays bottom-left above balance.
- Bitmap, on-theme type. No WordArt glow soup.
- Multi ladders **double** (4× → 8×), don’t tick +1.
- No cheap colour morphs on digits. No `0.5×5` then a green dissolve into the add.
- Displayed multis should not become `.5` after a halve — keep integer-readable values.
- Values travelling into a collector must stay readable in flight.

## 10. Bonus buy

Two steps:

1. **Grid:** mode image + price + title only. Every tile has its image **immediately** (no late load).
2. **Confirm:** what it is, odds, detailed copy. Then buy.

- Art is designed **per mode**. Same scatter on every tile is a bounce.
- Title, tile, and body must agree (don’t label Mystery on art and a different name in the header with no tell).
- One screen, **no scrollbar**.
- Confirm is readable and uses the **HUD font** for money.
- No constant card glow.
- Save big transitions for **feature entry**, not ante toggle.
- Menu theme matches the HUD. A red buy menu on a blue HUD is a clash.
- Extra-chance close label: **Deactivate**, not Close.

## 11. Audio

- Real SFX, not oscillators. Replace anything that sounds thin or “on hold”.
- Music fits the world.
- Line / land / scatter / feature-won are **four different** tells.
- Reel land can have a small set so it doesn’t machine-gun the same sample.
- Annoying bells belong on **feature-won**, not every land.
- No delay/reverb smear that makes hits late.
- Turbo must not break land stingers.

## 12. Mobile

- Jackpot pills (mini / minor / major / grand) **above** the reel frame; total win below.
- Drop the grid into the environment once jackpots move up.
- Character: torso above frame, mask below.
- UI not clipped off the bottom.
- Title never covered.

## 13. Mechanic tells

Average users do not read rules. If a reviewer can’t parse it in the video, it fails.

- Loading / attract can show **mechanics**, not just “3 bonus modes / max win”.
- When a meter moves, something **flies to it**.
- Lives on wilds: heart tally that dims / drops. A number in the corner is not “lives”.
- Hold & win: auto respins after continue; say what is active; if a full board is not a grand, say what it is; `+1` on the respin counter when a life lands.
- Ways-tumble pays **per tumble**, not line-style at the end.
- Default ways pay **left to right**. RTL is niche — don’t claim both.
- Level-ups / expanding wilds need a readable cause, not a random grow.
- Extra chance is the mode most people actually play.
- Don’t ship a max-win **buy** that is a full intro + dead spin + outro for one outcome — players buy once and never again.

## Path to 3★ (presentation slice)

Ordered with the creative bar in quality.md (art / UI / depth — not checklist cleanup):

1. Art bible + kill sample/AI chrome; then kill the reskin tell (tiles, loop, buy art).
2. Center board + Terminal HUD + title safe.
3. Land / win / scatter-won / dim / per-hit values.
4. Two-step buy; feature intro+outro; no outro count-up.
5. Bitmap wins; stepped big-win with tier holds.
6. Audio bed that belongs to the theme.
7. Then modes / payout variety for session depth (quality.md gameplay axis).
