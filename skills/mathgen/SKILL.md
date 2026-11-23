---
name: mathgen
description: >-
  Slash parser and shown=paid audit for slot math: /mathgen (RTP) (maxwin).
  In stakegames or math-slot-engine, immediately read the slot-engine skill
  and generate with @slot-engine/core (do not use this file as the generator).
  Use src/cli.ts only inside oneshot-math. Not Python Math SDK.
---

# mathgen

Slash + audit. **Generator lives in slot-engine** unless this workspace is oneshot-math.

```
/math gen (RTP) (maxwin)
/mathgen (96.7) (25,000)
```

`96.7` = 96.7% RTP. `25,000` = 25000×. Bare two numbers = RTP then maxwin. If either is missing after detect, **ask**.

## Route

| Workspace | Generator |
|---|---|
| `games/`, `math-slot-engine`, user said Slot Engine | **`../slot-engine/SKILL.md` only** — run `scripts/run.mjs detect`, then that pipeline |
| oneshot-math (`src/cli.ts` / `ONESHOT_MATH_ROOT` / `~/oneshot-math`) | `npx tsx src/cli.ts mathgen …` below |
| Unclear | Ask. Never mix Python + Slot Engine + oneshot in one publish |

Game files must not advertise competing math libraries.

## Always

1. Parse RTP/max-win.
2. `node …/slot-engine/scripts/run.mjs detect <gameRoot>` when in a game repo.
3. Shown=paid: [audit.md](audit.md). Win table stays this game. Write slash RTP/max-win onto **this** info page.
4. Fail closed. No book/LUT hand-edits. Turbo ≠ math. Event `index` = array position for the whole round. Book `id` from 1 per mode.

## Oneshot-math only

```bash
npx tsx src/cli.ts mathgen 96.7 25000
npx tsx src/cli.ts verify --dir out/mathgen-96.7-25000/publish_files
npx tsx src/cli.ts audit --game games/<game>/game.ts --rtp 96.7 --maxwin 25000
```

Flags: `--game` `--out` `--mode` `--info` `--frontend`. Failures: [diagnose.md](diagnose.md). Report `math.json` targets / illegal highs (must be 0).
