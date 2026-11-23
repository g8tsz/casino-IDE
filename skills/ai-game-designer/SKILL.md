---
name: ai-game-designer
description: Design and validate AI-assisted game design specifications from concept to implementation handoff, and map them onto XGENIA core nodes. Use when defining core loops, progression systems, economy sinks/sources, feature specs, risk constraints, telemetry, or quality gates for translating design docs into engineering-ready contracts, and when a design must become an XGENIA node-canvas build plan. Works in Claude Code, Codex and ChatGPT (see chatgpt/README.md).
---

# AI Game Designer

Produce coherent, constraint-aware game design specs with explicit implementation contracts, and
(when the target is XGENIA) a node-by-node build plan. One spec file, `game_design_spec.json`,
is the contract; two scripts check and translate it. No third-party Python packages are needed.

## Workflow

1. Vision and constraints.
- Capture target audience, session length, progression horizon, platform (grid, lines, engine, editor version).
- Document hard constraints: RTP band (Stake: 0.90-0.98), max win, max session minutes, max daily reward, compliance, accessibility.
- Pick the implementation target: `xgenia`, `stake-engine`, or `both`. For `both`, outcomes come from RGS books and XGENIA only renders (`rng: "rgs-books"`).

2. Model loops and systems.
- Define core, progression and retention loops with explicit inputs/outputs and a horizon or target length.
- Define features (snake_case ids), the loop each belongs to, an acyclic `dependsOn` graph, trigger, mechanic, acceptance.

3. Economy and progression contract.
- Sources (each `from` a feature id) and balancing sinks; a written economy invariant.
- Progression gates with `id`, `unlockCondition`, `grants`; pacing target.
- Anti-exploit rules for every repeatable action (retriggers, respin resets, autoplay, client authority).
- Telemetry events (one per feature state change) and metrics (RTP, hit rate, volatility, gate drop-off, source/sink deltas).

4. XGENIA node mapping (when target includes XGENIA).
- Read `references/xgenia-node-mapping.md` and look node names up in `references/xgenia-nodes.json` (286 core nodes, exact names).
- Fill `implementation.xgenia`: `rng`, `features.<id>.nodes`, `fairness.nodes`, `constraints.nodes`, `progression.nodes`, `telemetry.nodes`, `presentation.nodes`; `customCode[]` only with a `reason`; module nodes in `moduleNodes`.
- Every feature's node list ends with `Telemetry Event`; `maxSessionMinutes` implies `Session Limits` / `Reality Check`; the RNG mode dictates the fairness nodes.

5. Validate spec integrity.
- Run the validator; fix every error and re-run until it passes. Warnings must be answered in the handoff.
- Missing constraints, contradictory gates, dependency cycles, unknown nodes and uncovered RNG requirements are blockers.

6. Engineering handoff.
- Generate the XGENIA build plan (dependency-ordered features, nodes grouped by colour with doc links, wiring order trigger -> logic -> economy -> telemetry -> presentation, acceptance checklist).
- Provide design-to-implementation mapping, patch plan targets, measurable acceptance criteria and residual risks (`references/signoff-template.md`).

## Commands

```bash
# validate (JSON; exit 1 on errors, 2 on unreadable input)
python scripts/validate_game_design_spec.py --input <path/to/game_design_spec.json>

# human-readable report, warnings fatal, XGENIA block mandatory
python scripts/validate_game_design_spec.py --input <spec> --format md --warnings-as-errors --require-xgenia

# node-by-node XGENIA build plan from a passing spec
python scripts/generate_xgenia_build_plan.py --input <spec> --output <dir>/build_plan.md
```

Both scripts find `references/xgenia-nodes.json` relative to themselves; pass `--catalog <path>` when
they are copied elsewhere (ChatGPT sandbox: `/mnt/data/xgenia-nodes.json`). Use `python3` where
`python` is not on PATH. Treat non-zero exits as blocker findings.

## Output Contract

Return:

1. `Design Map`: loops, systems, features, constraints, and (XGENIA) the node mapping per feature.
2. `Validation Findings`: validator output, pass/fail per check, each error with the fix applied.
3. `Patch Plan`: docs/files that must change before implementation.
4. `Verification`: command outputs and acceptance criteria; attach `build_plan.md` when XGENIA is targeted.
5. `Residual Risks`: unresolved economy, progression, fairness or platform risks.

## References

- `references/workflow.md`: design-to-handoff process.
- `references/design-rules.md`: loop/economy/progression guardrails.
- `references/signoff-template.md`: release handoff template.
- `references/xgenia-node-mapping.md`: design concept -> XGENIA node tables, validator rules, anti-patterns.
- `references/xgenia-nodes.json`: XGENIA core node catalog (name, category, colour, docs URL).
- `schema/game_design_spec.schema.json`: JSON Schema (draft-07) for the spec; use for editors and OpenAI Structured Outputs.
- `examples/game_design_spec.example.json`: passing example with a full XGENIA mapping.
- `chatgpt/README.md` and `chatgpt/CUSTOM_GPT_INSTRUCTIONS.md`: running the skill in ChatGPT (Custom GPT / Project) and Codex.

## Running outside Claude Code

- Codex: copy this folder to `~/.codex/skills/ai-game-designer/`; `agents/openai.yaml` declares the interface and tool commands; invoke with `$ai-game-designer`.
- ChatGPT: paste `chatgpt/CUSTOM_GPT_INSTRUCTIONS.md` as the GPT or Project instructions, upload the schema, catalog, mapping reference and both scripts, enable code execution. Without code execution the instructions carry a manual checklist.
- XGENIA editor: the build plan can be pasted into XGENIA's AI chat panel, or executed by Claude Code / Codex driving XGENIA over MCP (`MCP Tool`, xgenia-mcp skill).

## Execution Rules

- Keep design constraints explicit and measurable.
- Keep loop/economy dependencies internally consistent; no cycles, no orphan sources.
- Flag exploitable or contradictory progression paths as blockers.
- Require telemetry hooks for key balance assumptions.
- Never invent XGENIA node names; unknown names fail validation (the validator suggests the nearest match).
- On Stake Engine targets the RGS book's `payoutMultiplier` is authoritative; no client node or custom code may change a payout.
- Prefer core nodes over custom code; more than four custom-code nodes is a warning that must be justified.
