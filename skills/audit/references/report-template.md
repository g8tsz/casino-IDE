# /audit report template

```markdown
# Approval audit — <game title / id>

**Verdict:** READY TO SUBMIT | NOT READY | READY TO SUBMIT + STUDIO HOLD
**Predicted Engine rate:** <step 0–3> (headline stars: 1★ / 2★ / 3★) — studio prediction from art / UI / gameplay depth, not Engine’s official score
**Roots:** frontend `…` · math `…` · stack `slot-engine | python | mixed`

> Stars = artwork + UI polish + session depth. Checklist / math = READY only. Do not raise stars because boxes are green.

## Quality score
| Axis | Score (0–3 step) | Evidence |
|---|---|---|
| Design | | art bible, UI chrome, animation, HUD, audio, clarity — creative only |
| Gameplay | | session depth, modes, payout types, feature feel — creative only |
| Math *(info — not in headline)* | | shown=paid, RTP, hit-rate; blockers go under Math critical / FAIL |
| **Mean (design + gameplay)** | | |
| **Headline (after creative caps)** | | cap reasons if any |

**3★ bar check:** exceptional art & meticulous UI · engaging depth (modes + payout variety) · clear at a glance · want another spin. Reference density: Hacksaw, Massive Studios, Titan Gaming. Not “all checklist PASS”.

## Path to 3★
Creative work only (art → UI → presentation → originality → depth). No checklist leftovers.
1. …
2. …

## Presentation review
Discord-reviewer register (short, specific, the fix). Score from `references/reviewer-playbook.md`. Default WARN; FAIL only if it maps to official distinctness / shown=paid / missing win display.

**Don't submit yet:** pass / fail — list any of the 10 gates that trip.

| Beat | Result | Note |
|---|---|---|
| Originality vs last title (tiles / loop / buy art) | | |
| Board centered + title safe + Terminal HUD | | |
| Stop is only Stop; turbo states; extra-chance lock mid-spin | | |
| Land / bounce-from-bottom / tumble speed | | |
| Dim non-winners + win value per hit | | |
| Scatter: tease from 2, dim others, feature-won, distinct SFX | | |
| Feature intro + outro (amount only, no count-up) | | |
| Big win: stepped count-up, tier holds, bitmap / on-theme type | | |
| Bonus buy: image+price+title then confirm; per-mode art | | |
| Audio fits theme; four tells (line / land / scatter / feature-won) | | |
| Mobile jackpots above frame; character torso-masked | | |

Findings:
- …

## Blockers (FAIL)
- …

## Playtest gaps (NEED PLAYTEST)
- …

## Warnings (WARN)
- …

## Math critical tests
| Test | Result | Evidence |
|---|---|---|
| Base 1.0× cheapest | | |
| Base stdev ≥ 0.6 | | |
| RTP 90.0–96.7% | | |
| Cross-mode ≤ 0.5% | | |
| Max win ≤ 500,000× | | |
| Cost ≤ 2,000× | | |
| Hit rate ≥ 1/50 | | |
| Viable template | | |

## Checklist
Copy every box from references/checklist.md with PASS / FAIL / WARN / NEED PLAYTEST / N/A and a one-line cite.
(This section is approval readiness only — it does not set the star rate.)

## Device viewport matrix (`--live`)
| Metric | Result |
|---|---|
| Mode | phone-top-100 / quick-17 |
| PASS / WARN / FAIL | |
| Unique viewports | |
| Report | `audit-device-viewports.json` |

## Replay event IDs to collect (per mode)
- Normal win / big win / win cap / loss / bonus trigger

## Suggested blurb (if missing)
One short theme + mechanics paragraph for the approval request.
```
