---
name: audit
description: >-
  Audits a Stake Engine game against Engine Approval Requirements via /audit.
  Covers PreChecks, compliance, thumbnail, RGS (bet levels, currency, requests),
  frontend, rules, responsive, autoplay, sound, languages, jurisdiction (Stake.US
  social), replay, math critical/non-critical tests, quality ranking, XSS/CDN,
  and final approval checklist. Also rates predicted Engine quality stars
  (0–3) from artwork, UI style/polish, and gameplay depth — not from the
  approval checklist or math gates — runs a request-game-feedback
  presentation review (HUD, animation, scatters, buy menu, count-ups,
  originality vs reskins), and lists what would lift the game to 3★.
  Use when the user runs /audit, asks for an approval audit, star rating,
  3-star gap analysis, presentation review, feel/animation review,
  preflight, checkgame, social-mode wording review, replay compliance,
  or whether a game is ready to submit.
---

# /audit — Stake Engine Approval Requirements

Run this skill when the user types `/audit`, `/audit <game>`, or asks if a game is approval-ready.

```
/audit
/audit cactus-run
/audit games/derby-dash
/audit <game> --social
/audit <game> --live
/audit <game> --stars
```

`--social` = extra Stake.US / `social=true` pass. `--live` = browser/network playtest (do not skip if a frontend is serveable). `--stars` = creative quality rating (art / UI / gameplay depth) + presentation review + 3★ gap plan (read [references/quality.md](references/quality.md) and [references/reviewer-playbook.md](references/reviewer-playbook.md)); default `/audit` always includes both. Checklist PASS ≠ stars.

If no game is named, detect from the open file / workspace folder. If still ambiguous, **ask**.

## Verdict rules

Every checklist item is one of:

| Status | Meaning |
|---|---|
| **PASS** | Verified in code, math artifacts, or live play |
| **FAIL** | Blocker — do not submit |
| **WARN** | Quality / non-critical math / star-risk — submit only if user accepts |
| **NEED PLAYTEST** | Cannot prove from static files |
| **N/A** | Feature not present (say why) |

**READY TO SUBMIT** only if there are **zero FAIL** and **zero NEED PLAYTEST** on items Engine will actually test (PreChecks, RGS, replay, rules, autoplay, spacebar, mute, responsive, social if targeting US). Otherwise **NOT READY**.

If Engine-ready but the playbook **Don't submit yet** list trips, keep the Engine verdict and add **STUDIO HOLD** — RGS-clean is not the same as “this survives request-game-feedback”.

Do not mark PASS from wishful reading. Cite file:line or a network observation.

Prefer live Engine docs (`stake-engine-docs` MCP `search_docs` / `get_page`) over this skill if they disagree. This skill’s numbers match the pasted **Approval Requirements** in `references/`.

**RTP for this audit:** every mode **90.0%–96.7%**, spread **≤ 0.5%**. Local repo notes that say 90–98% / 97.5% are **not** this checklist — flag 97.5% as **FAIL** against current Engine critical tests.

## Workflow (do in order)

### 1. Resolve roots

Identify `gameRoot` (`games/<title>/` or equivalent), `frontend/`, `math/` (or `math-sdk/`).

Stakegames Graphify routing: before exploring with Read/Grep/Glob, run Graphify (`graphify query`, `graphify path`, `graphify explain`) then open only cited files. Canonical source: `games/` and `web-sdk-main/`. Treat `publishes/` as secondary.

```bash
graphify query "<game> RGS authenticate play end-round replay rules mute autoplay"
```

### 2. Static scan

Run the bundled scanner from the **stakegames repo** (or this skill copy):

```bash
node .cursor/skills/audit/scripts/static-scan.mjs <gameRoot>
```

If that path is missing, use `~/.cursor/skills/audit/scripts/static-scan.mjs`.

### 3. Math + publish tools (Nexus MCP `user-nexus`)

Call (with `gameRoot`):

- `detect_math_stack` — mixed Python + Slot Engine is **FAIL**
- `list_betmodes`
- `inspect_lut_rtp`
- `assert_publish_ready`
- `run_bookevent_check`
- `approval_gates` + `run_preflight_hint` + `paytable_ladder_audit` (hints)
- `lint_social_file` on rules / UI copy / `sweeps_*` files (`--social` or any `social=` handling)

Do **not** hand-edit books or LUT. If math is Slot Engine, follow `slot-engine` skill; do not invent RTP.

Read [references/math.md](references/math.md) and apply **Critical Tests** as FAIL, **Non-Critical Tests** as WARN (template / exposure risk).

### 4. Code audit (frontend + rules)

Read only files Graphify / the scanner pointed at. Score every item in [references/checklist.md](references/checklist.md).

Must-prove from code when possible:

- `rgs_url` + `sessionID` from query; no hardcoded RGS host
- authenticate → play → **end-round only if round.active / non-zero win**
- no play when balance < cost
- all authenticate bet levels + min/max/step
- restore bet from authenticate on active round
- `replay=true` → `GET {rgs_url}/bet/replay/{game}/{version}/{mode}/{event}` with **no session wallet calls**
- spacebar → bet; mute; autoplay confirm; high-cost mode confirm
- no Stake Engine Loader; static assets only (no Google Fonts / remote CDNs)
- currency formatters (incl. XGC/XSC, no `$` in social); invalid `lang` does not break
- rules: RTP, max win, symbol pays, combinations, mode cost, free-game / re-trigger, general disclaimer, UI guide
- shown = paid vs LUT / paytable (use mathgen `audit.md` idea: this game’s table only)

Replay contract: [references/replay.md](references/replay.md).  
RGS / XSS / currencies / languages: [references/rgs-frontend.md](references/rgs-frontend.md).  
Social terms: [references/jurisdiction.md](references/jurisdiction.md).  
Quality stars (required): [references/quality.md](references/quality.md) plus presentation: [references/reviewer-playbook.md](references/reviewer-playbook.md) — give **your** predicted Engine rate, not a vague band.  
Restrictions / disclaimer / post-release: [references/general.md](references/general.md).

### 5. Live playtest (`--live` or when frontend can be served)

Exercise as a player. A screenshot is not enough.

Minimum:

- Auth success; invalid `rgs_url` fails cleanly
- Bet → play; zero-win → **no** end-round; insufficient balance → **no** play
- Desktop + popout S/L + mobile; no page scroll on main frame; no double-tap zoom
- Five wins per mode vs rules; Mystery Mode odds if present
- Replay URL: load, Play, full animation, Play Again; optional `currency`, `lang`, `amount`; popout S
- Social: `social=true`, SC/GC, no `$`, no restricted words in replay UI, English only
- **Presentation beats** (score with [references/reviewer-playbook.md](references/reviewer-playbook.md)): loading tiles vs last studio game; board/title/HUD; one multi-hit win (dim + per-hit value); scatter tease from 2; stop vs spin; bonus buy grid then confirm; feature intro/outro; big-win count-up if it happens

**Device resolution matrix (required for `--live`):** serve the static `frontend/` build, then run:

```bash
node .cursor/skills/audit/scripts/device-viewport-audit.mjs <gameRoot> --url http://127.0.0.1:5176/
```

- Default: **top 100 phone CSS viewports** from `scripts/phone-resolutions.json` (named devices + coverage grid).
- `--quick`: 17 canonical viewports (Nexus `viewport_checklist` + popout S).
- Writes `audit-device-viewports.json` under `<gameRoot>`.
- **PASS** when zero FAIL rows; WARN on small tap targets or slow canvas mount; FAIL on page scroll, clipped spin/bonus bar, or missing board.
- Requires Playwright at repo root (`npm i` in stakegames monorepo).

If you cannot playtest, leave those items **NEED PLAYTEST** — never PASS.

### 6. Quality rating (always) — art / UI / depth, not the checklist

After the compliance pass, score the game with [references/quality.md](references/quality.md) and walk [references/reviewer-playbook.md](references/reviewer-playbook.md).

**Stars are creative quality.** Artwork, UI style/polish, animation feel, and gameplay depth decide the rate. A green checklist / clean math does **not** raise stars. Checklist + math critical tests decide **READY / NOT READY** only.

- Output **Predicted Engine rate** as a number on the reviewer scale (`0`, `0.33`, `0.67`, `1`, `1.33`, `1.67`, `2`, `2.33`, `2.67`, `3`) plus the rounded star (`1★` / `2★` / `3★`).
- Score **design** and **gameplay** as the headline drivers; mean those two, then apply playbook / quality hard caps. Report **math** in the table for awareness — it does **not** enter the headline mean.
- Rate design from art cohesion, themed UI chrome, animation, HUD, audio, at-a-glance clarity — not from “mute works” or “viewport PASS”.
- Rate gameplay from session depth, modes, payout variety, feature communication — not from RTP band or bookevent lint.
- If the mean would be 3★ but a **creative hard cap** applies (e.g. fewer than 3 modes, 1:1 reskin, no animations, AI HUD), cap it and say why.
- Always add a **Path to 3★**: art bible, UI polish, presentation feel, originality, then depth/modes. Do **not** pad it with remaining checklist boxes. Point at Hacksaw / Massive / Titan as the bar, not as assets to copy.
- Emit a **Presentation review** in Discord-reviewer register: short, specific, the fix. Timestamp if you watched a video. Playbook misses are **WARN** unless they map to official FAIL (`sufficiently distinct`, shown=paid, missing win display).
- This is **your studio rating for the team**, not Engine’s official score. Say that once.

Technical FAIL does not hide a low star score. A game can be NOT READY and 2.33, or READY and 1.67. A game can be RGS-clean and still **Don't submit yet** on the playbook.

### 7. Report

Use [references/report-template.md](references/report-template.md). Lead with **READY / NOT READY** and **Predicted Engine rate**, then FAIL list, Presentation review, Path to 3★, then the full checkbox mirror of [references/checklist.md](references/checklist.md).

## Graphify after code edits

If this audit **changes** game code, `graphify update <changed-dir>` and remake `graphify-out/graph.json`. Do not update the graph for skill-only edits.

## Out of scope

- Do not submit to Engine, Slack, or close approval tickets unless the user asks.
- Do not generate math; if math fails, point at `slot-engine` / `/mathgen`.
- Final-approval items (bet-level templates applied, FE/math requests approved, Slack emoji, “Game Released”) are **process** — mark N/A unless the user is in a live Engine ticket.
