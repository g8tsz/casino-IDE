# XGENIA Node Mapping

XGENIA (docsapp.xgenia.com) builds games from a node canvas. Every node is colour coded:
**visual** (UI, Pixi, charts), **data** (variables, math, RNG, ML, cloud records),
**custom code** (Expression, Function, Script, Simple JavaScript, CSS Definition),
**logic** (events, conditions, slot features, navigation, components) and
**connection** (REST, cloud functions, MCP). The full catalog with doc links is in
`xgenia-nodes.json` (286 core nodes). Modules can add more nodes; list any module node
under `implementation.xgenia.moduleNodes` so the validator accepts it.

A design spec targets XGENIA by adding an `implementation.xgenia` block (schema in
`../schema/game_design_spec.schema.json`). The rule is simple: **every feature, constraint
and telemetry signal in the spec names the core nodes that realise it**, and custom code is
the exception that needs a written reason.

## Design concept -> recommended nodes

### Core loop (spin / round)

| Design element | Primary nodes | Supporting nodes |
|---|---|---|
| Spin orchestration | `SlotMainEngine`, `Slot Spin`, `Spin Calculate`, `Spin Result` | `Pixi Game Loop`, `Reel Controller`, `Reel Column`, `Reel Cell`, `Reel Stop Watcher` |
| Line / ways evaluation | `Check Wins`, `Calculate Winnings` or `Reel Ways Check Wins`, `Reel Ways Calculate Winnings` | `Get Paytable`, `Paytable Rows`, `Render Paylines (Pixi)` |
| Cluster / tumble | `Cluster Pays`, `Cascade The Reels`, `Directional Cascade` | `Symbol Upgrade`, `Pixi Cell Overlay` |
| Reel math | `Weighted Reels`, `Generate Reel Strips`, `Reel Strips Generator`, `Generate Symbol Weights` | `Reel Visualizer`, `Symbol Frequency Tracker` |
| Bet / stake selection | `Bet Mode`, `Variant Selector` | `Dropdown`, `Slider`, `Button` |
| Win presentation | `Win Rollup`, `Animate To Value` | `Pixi Particle Emitter`, `Pixi Spine`, `Audio Mixer`, `Volume Ramp`, `Sound` |

### Feature mechanics

| Design element | Primary nodes | Notes |
|---|---|---|
| Any trigger (scatter count, symbol count, meter full) | `Feature Trigger` | One per distinct trigger condition. Pair with `Counter` / `Equal` for custom counts. |
| Free spins | `Init Free Spins`, `Calculate Free Spins States` | Retrigger cap is a design constraint; enforce with `Counter` + `Less Than`. |
| Multiplier ladder / progressive multiplier | `Multiplier Ladder` | Ladder step bounds must match the spec's reward curve. |
| Hold and win / respin | `Hold And Win Grid`, `Sticky Symbols`, `Locked Reels` | Respin reset count must be bounded (anti-loop). |
| Coin / value collect | `Coin Collector`, `Symbol Value Grid` | |
| Pick bonus | `Pick Bonus` | Poison / end-pick weights live in the spec's economy section. |
| Wheel bonus | `Wheel Spin`, `Pixi Wheel` | |
| Expanding / sticky wilds | `Expand Symbols`, `Sticky Symbols` | |
| Jackpots | `Jackpot Tiers`, `Check Jackpot`, `RGS Jackpot Pools` | Pooled jackpots need `RGS Jackpot Pools` + a fairness note. |
| Paytable changes mid-feature | `Paytable Modifier` | |
| Branching feature narrative | `Chapter Branch` | Branches map to progression gates. |
| Wide / expanding grid | `Wide Grid Bridge`, `Column Spin Router` | |

### Progression and retention loops

| Design element | Primary nodes | Notes |
|---|---|---|
| Persistent meter / collection progress | `Progressive Meter`, `Player Progress` | Server-authoritative progress: persist with `Save Game Session` / `Load Game Session`. |
| Gate unlock conditions | `Condition`, `If`, `Equal`, `Less Than Or Equal`, `Switch` | Each `systems.progression.gates[]` entry must name its logic nodes. |
| Player profile / tiers | `Player Progress`, `Get Player`, `Update Player`, `User`, `Set User Properties` | |
| Leaderboards / social hooks | `RGS Leaderboard` | |
| Daily / timed return hooks | `Timestamp`, `Advanced Timer`, `Date To String` | |
| Retention analytics | `Client Retention Analyzer`, `Retention Action Engine` | ML nodes read telemetry; declare the telemetry events they consume. |

### Economy

| Design element | Primary nodes | Notes |
|---|---|---|
| Sources (wins, awards) | `Calculate Winnings`, `Win Rollup`, `Coin Collector`, `Jackpot Tiers` | Every source in `systems.economy.sources` maps to a feature that already has nodes. |
| Sinks (bet, buy cost) | `Bet Mode`, `Withdraw Balance`, `Deposit Balance`, `Get Balance by Player ID` | Wallet nodes only when XGENIA Cloud is the wallet; on Stake RGS the wallet is remote (`REST`). |
| Balance / session state | `State Manager`, `Number Variable`, `Save Game Session` | |

### RNG and fairness

| `implementation.xgenia.rng` | Required nodes | Notes |
|---|---|---|
| `server-seeded` (provably fair) | `Server Seed Generator`, `Calculate Roll` or `Calculate PF Array Draw`, `Verify Commitment`, `Verify Fairness` | Commitment published before the round; `Validate Outcome` before payout. |
| `isaac` | `ISAAC RNG` or `ISAAC RNG Array` | Seed handling must be documented in constraints. |
| `trng` | `TRNG` or `TRNG Array` | |
| `rgs-books` (Stake Engine) | `REST` or `REST Node` or `Request` | Outcomes come from pre-generated books via the RGS; XGENIA only renders. No client RNG may change payout. |

### Constraints and compliance

| Spec constraint | Required nodes |
|---|---|
| `constraints.maxSessionMinutes` | `Session Limits` and/or `Reality Check` |
| `constraints.maxDailyReward` | `Session Limits` (loss/win limits) |
| Jurisdiction rules (autoplay limits, turbo bans) | `Jurisdiction Rules`, `Autoplay` |
| Accessibility | `Accessibility Settings`, `Screen Reader Announce` |
| Performance | `Performance Budget`, `Asset Preloader`, `Pixi UI Scaler` |
| Localisation | `RGS Translations`, `Languages Dictionary` |

### Telemetry

| Spec item | Required nodes |
|---|---|
| `telemetry.events[]` | `Telemetry Event` (one emitter per event name; group with `Send Event` / `Receive Event`) |
| `telemetry.metrics[]` containing rtp / hit rate / volatility | `RTP Monitor`, `Hit Frequency Monitor`, `Volatility Monitor` |
| Balance validation during design | `Slot Simulation`, `Volatility Estimator`, `Distribution Chart`, `Histogram Chart`, `Line Chart` |
| Autoplay strategy abuse | `Auto Bet Strategy Evaluator` |

## Rules the validator enforces

1. Every `features[].id` has an `implementation.xgenia.features.<id>.nodes` list with at least one node.
2. Every node name exists in `xgenia-nodes.json` or in `implementation.xgenia.moduleNodes`. Names are exact (case and spacing).
3. `implementation.xgenia.telemetry.nodes` includes `Telemetry Event`.
4. `constraints.maxSessionMinutes` present means `implementation.xgenia.constraints.nodes` includes `Session Limits` or `Reality Check`.
5. `implementation.xgenia.rng` is one of `server-seeded`, `isaac`, `trng`, `rgs-books`, and `implementation.xgenia.fairness.nodes` contains that mode's required nodes (table above).
6. Every `customCode[]` entry names a custom-code node and gives a `reason`.
7. Every key under `implementation.xgenia.features` is a known feature id (no orphans).

Warnings (do not fail, but must be answered in the handoff): features without a `Telemetry Event`,
progression gates with no progress node (`Player Progress`, `Progressive Meter`, `Counter`),
rtp / hit-rate / volatility metrics without the matching monitor node, and more than four
custom-code nodes in total.

## Anti-patterns

- **Client-side payout authority.** On Stake Engine the book is the outcome. XGENIA nodes may never recompute or alter `payoutMultiplier`; `Calculate Winnings` is presentation-only in `rgs-books` mode.
- **Custom code for things a core node does.** `Function`/`Script` for a counter, timer, meter or trigger is a smell; use `Counter`, `Advanced Timer`, `Progressive Meter`, `Feature Trigger`.
- **Unbounded loops.** `Loop`, respin resets and retriggers all need a `Counter` + `Less Than` guard that matches `constraints.antiExploitRules`.
- **Meter progress in a client variable.** Persistent progression goes through `Save Game Session` / `Player Progress`, not a `Number Variable` that resets on reload.
- **Telemetry as an afterthought.** Each feature's node list ends with its `Telemetry Event`.

## Build-plan generation

`scripts/generate_xgenia_build_plan.py --input spec.json --output build_plan.md` turns a passing spec
into a per-feature node checklist (nodes grouped by colour, doc links, suggested wiring order:
trigger -> logic -> economy -> telemetry -> presentation) that an XGENIA builder, the XGENIA AI
chat panel, or Claude Code driving XGENIA over MCP can follow.
