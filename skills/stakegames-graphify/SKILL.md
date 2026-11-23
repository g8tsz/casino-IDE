---
name: stakegames-graphify
description: >-
  Routes all Stake Games / stakegames codebase work through the Graphify
  knowledge graph at graphify-out/ instead of re-reading the monorepo. Use when
  working on stakegames, Stake Games, stake engine games, cactus-run,
  cult-tumble, cowboy-land, halloween-town, zombie-land, lucky-keyboard,
  DOGHOUSE, web-sdk-main, publishes, RGS, or any game in this repo —
  architecture questions, dependency paths, refactors, or code exploration.
---

# Stakegames → Graphify (do not re-read the monorepo)

## Repo + graph

| Item | Path |
|------|------|
| Repo root | repo root (this project) |
| Merged graph | `graphify-out/graph.json` |
| Report | `graphify-out/GRAPH_REPORT.md` |
| HTML | `graphify-out/graph.html` |

Covered corpora (code-only merge): `games/`, `web-sdk-main/`, `publishes/`.

## Mandatory workflow

Before any exploratory `Read` / `Grep` / `Glob` / broad directory listing:

1. Orient with Graphify:
   - `graphify query "<question>"`
   - `graphify path "A" "B"`
   - `graphify explain "Symbol"`
   - `graphify god-nodes` for hubs
2. Only then open **specific files/lines** the graph cited (`source_file` / `source_location`).
3. Pass this rule to every subagent that explores this repo.

**Do not** re-scan `games/`, `publishes/`, `web-sdk-main/`, or temp dirs to “understand the codebase.” The graph is the map.

## Source-of-truth hierarchy

1. **Canonical:** `games/<title>/` and `web-sdk-main/`
2. **Not source of truth:** `publishes/`, `**/frontend/scratch/`, nested dupes like `lucky-keyboard/lucky-keyboard/`
3. **Ignore for understanding:** `**/_app/immutable/bundle.*.js`, `_temp_*`, `_tmp_*`, `_zip_extract/`

If graph edges point into minified bundles or publish copies, say so and prefer the matching path under `games/` or `web-sdk-main/`.

## After code changes

```bash
graphify update ./games
# or ./web-sdk-main / ./publishes for the tree you changed
graphify merge-graphs ./games/graphify-out/graph.json ./web-sdk-main/graphify-out/graph.json ./publishes/graphify-out/graph.json --out graphify-out/graph.json
```

If `graphify-out/graph.json` is missing, rebuild with `graphify extract <dir> --code-only --out <dir>` for each of `games`, `web-sdk-main`, `publishes`, then `merge-graphs` + `cluster-only . --graph graphify-out/graph.json --no-label`.

## Known graph gotchas

- God nodes like `ae()` / `te()` / `E()` are usually **minified bundle** noise.
- `err()` in `DOGHOUSE/math/rgs/server.mjs` is a real shared RGS error sink.
- Many `indirect_call` edges are INFERRED — verify before refactoring on them.
- Duplicate symbols (`createRgsClient`, `initRgs`, `rgsClient.js`) mean forked copies.

## Exceptions

- User pasted an exact file path / stack frame
- Graphify already oriented you this turn and you need cited lines to edit
- Graph missing and you are rebuilding it
