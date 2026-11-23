---
name: kit-stake-compliance
description: Shared Stake compliance modules (stake-kit.js): currency, Space, resume, replay, social wording.
---

# Stake compliance modules (`shared/`)

Plain-JS modules that fix the rejections Stake has sent us (KR-n in `.claude/skills/engine-review/references/stake-dashboard.md`).
Both base frontends (`burst/base`, `slot/base`) use them, so a game made with `new_game.py` starts with them.

```
kit/            the modules (source of truth; each works in the browser and under Node)
test/           node --test "_game-kit/shared/test/*.test.js"      (no dependencies)
make_sweeps.py  rebuilds kit/sweeps_en.js from engine-review's social_words.py
sync_kit.py     bundles kit/*.js into <frontend>/kit/stake-kit.js (+ sweeps_en.json)
```

In a game the bundle is `frontend/kit/stake-kit.js`, loaded before the game script; everything is on `window.StakeKit`.
`new_game.py` copies it into `_base/frontend` and `frontend`; `kit_build.py` / `reskin.py` refresh `frontend/kit` on every
build while the game sits next to `_game-kit`. To update an older kit game: `python _game-kit/shared/sync_kit.py games/<game>/frontend`.

| Module | KR | What the game calls |
|---|---|---|
| `currency.js` | 2, 3, 4 | `formatBalance` / `formatBet` (always 2 decimals), `formatWin` (exact to 4, at least 2), `currencyLabel`, `normalizeCurrency`, `isSocialCurrency`. XSC/XEC → SC, XGC → GC, never `$` in social, unknown codes show the code. |
| `space.js` | 1 | `installSpaceHandler({spin, canSpin})`: one capture-phase handler; Space never presses a focused button; text fields keep Space; clicked buttons lose focus. |
| `bet.js` | 6, 8 | `betLevels(config)`, `restoreBet(auth, levels)` (round.amount if a round is open, else defaultBetLevel; never localStorage), `canAfford(balance, amount, modeCost)`, `makeBalanceGuard(...)`. |
| `resume.js` | 7 | `resumeRound({round, play, showFinal, endRound, ...})`: Resume / Skip dialog, end-round after. |
| `replay.js` | 12 | `parseReplayParams`, `fetchReplay`, `replaySummary`, `createReplay({...})`: start modal with PLAY (mode, bet, feature multiplier, real cost), end modal with PLAY AGAIN (final multiplier, win), defaults for bad params, bet UI hidden, wallet calls blocked, 404 message, Popout S fit, social wording. |
| `social.js` + `sweeps_en.js` | 5 | `socialText`, `addSocialPhrases` (game sentences first), `enableSocialDom` (rewrites the page as it changes), `isSocialLaunch`. |
| `rules.js` | 16, 17 | `DISCLAIMER` / `disclaimerHtml()` (Engine's text, every point), `controlsGuide({drop, replace, add})`. |
| `bonus_click.js` | 19 | `createStepSkip()`: a press during a bonus speeds the current step only; `stepBoundary()` at each free spin / grab. |
| `modal.js` | 21 | the dialog the resume and replay modules use; colours from `--kit-*` CSS variables set by the game. |

Not covered here (still per game): KR-9 ante vs buys, KR-10/11 layout and scrolling, KR-13/14/15 rules vs math,
KR-18 tile art, KR-20 console noise (a new game 404s on `assets/game-logo.png` until make_logo.py runs), KR-21 palette choice.
