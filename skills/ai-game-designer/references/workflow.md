# Workflow

## 1. Vision And Constraints

- Define audience, session goals, and platform envelope (grid, lines, engine, editor version).
- Define hard constraints (economy/fairness/compliance): RTP band, max win, session limits, daily reward cap.
- Pick the implementation target: `xgenia`, `stake-engine`, or `both`.

## 2. Loop Architecture

- Define core gameplay loop.
- Define progression/meta loop.
- Define retention loop and cadence.

## 3. System Specs

- Define resources, sources/sinks, and progression gates.
- Define feature list and dependency graph (acyclic).
- Define anti-exploit rules and telemetry events/metrics.

## 4. XGENIA Node Mapping (when targeted)

- Map each feature, constraint, telemetry signal and the RNG mode to core nodes using `xgenia-node-mapping.md` and `xgenia-nodes.json`.
- Declare module nodes in `moduleNodes`; justify every custom-code node.

## 5. Integrity Validation

- Run `scripts/validate_game_design_spec.py`; fix until exit 0.
- Validate required sections and references, economy/progression coherence, dependency cycles.
- Validate risk constraints, telemetry coverage and node coverage.

## 6. Handoff

- Run `scripts/generate_xgenia_build_plan.py` for the node-by-node build plan.
- Produce implementation-ready mapping and acceptance checks (`signoff-template.md`).
- Include unresolved risks and follow-up recommendations.
