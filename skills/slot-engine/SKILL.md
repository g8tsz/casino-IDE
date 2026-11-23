---
name: slot-engine
description: >-
  Generates Stake slot math with @slot-engine/core 0.3.2 after detect-game.mjs
  reads this title's info. Use for math-slot-engine, "use slot engine to gen
  the math", books/LUT from a frontend spec. Pair with mathgen only for slash
  RTP/maxwin parse. Not Python run.py (stake-math-sdk) and not Web SDK UI.
---

# Slot Engine + mathgen

**understand this game → ask ≤5 gaps → Slot Engine books.**

Docs: [slot-engine.dev](https://slot-engine.dev/docs/core). Not affiliated with Stake.

When the user gens math here: **execute**. Do not stop at a stub. DoD: [book-gen.md](book-gen.md).

`mathgen` / `math-gen` are slash + audit only — **this** skill is the generator in stakegames. Do not copy their loop into new files.

## First command

```bash
node <skill>/scripts/run.mjs detect <games/title>
```

Resolve `<skill>` with `scripts/skill-dir.mjs` (USERPROFILE `\.cursor\skills\slot-engine` or repo `.cursor/skills/slot-engine`). Then `harvest` → `book-events.txt`.

Ask **at most these five** if `gaps`/`ask` still lists them after detect: **mechanic**, **RTP**, **max-win**, **modes/costs**, **event names**. Do not re-ask filled fields. Do not invent pays.

## Then generate

[gen-math.md](gen-math.md): pin `@slot-engine/core` **0.3.2**. One FE pay module. Smoke (`SIM_RUNS=2000`) ≠ publish (default **≥100k**/mode). Copy `scripts/books_io.mjs` + `verify_books.template.mjs`. Replay must import FE rules.

```bash
npx tsx ./index.ts --slot-engine-run
node <skill>/scripts/run.mjs probe <publish_files_dir>
```

Never say **publish-ready** unless replay, probe, and publish-count sims all passed.

**100k zstd:** `run.mjs probe` must use `scripts/books_io.mjs` `iterateBooksZst` (merge false magic `28 b5 2f fd` until every JSONL line parses) and slim each book to id / payout / event types. Loading full event graphs OOMs. Kit `iterateBooksZst` is a different file — patch this skill too. Crowns of Kemet leftover probes: exit 134 heap, then `Unterminated string` on `bonus_super`.

Python mixed stack → stop. Turbo ≠ math. No hand-edits of books/LUT.
