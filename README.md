# Casino Studio

A desktop IDE for building Stake Engine games (slot games and burst games) from an idea to a finished upload.

```
npm install --cache "%TEMP%\npm-cache-studio"     # first time only
npm start                                         # opens the desktop app
```

Or double-click `Casino Studio.cmd`. `npm run server` runs the same app in a browser at http://127.0.0.1:7795.

The app lives in its own repo, outside the games repo. On first run, set **Settings → Folders → Games folder** to the
studio's `games` folder (the one with `_game-kit` and `_slot-engine`), or set `CASINO_STUDIO_WORKSPACE`. The Overview
warns until it points at one.

The app lists only the games you create with **New game** or add with **Game → Add an existing game…**. Other folders in
the games folder are left alone and not shown.

## What is in it

| Panel | What it does |
|---|---|
| **Overview** | The path for the current game: start, design, maths, publish, frontend, sounds, play, audit, upload. Shows what is done and the next step. |
| **Files** | Folder tree, search, and the Monaco code editor (the VS Code editor) with tabs. Ctrl+S saves. |
| **AI chat** | Claude and ChatGPT in one thread. **Auto** picks the model by the kind of job (math, audit, code, wording, quick question); you can pick one by hand or ask the other for a second opinion. **Agent** mode reads, edits files and runs commands with your approval for each; **Ask** mode is read-only. Every reply shows its cost. |
| **Maths** | Runs the simulation on this PC (Slot Engine `quick` / `math` / `publish`, or `run.py` for burst math), then reads the published lookup tables: RTP, max win, hit rate, swing per mode, **Stake checks**, **fun rules**, and how often each win size is dealt. "Full Stake verify" runs `_slot-engine/verify_publish.py`. |
| **Art** | Image generation with OpenAI's GPT image models (the ChatGPT image generator): symbol sets, backgrounds, logos, characters. One shared style line, one file per image, transparent backgrounds, "match this" to keep a set consistent. Saved to `art/generated` or the frontend. The chat can do the same through its `generate_image` tool ("gen me some symbols"); each image asks for your OK and is counted in AI spend. Model and image prices are in Settings (prices are not pre-filled). |
| **Sounds** | A synth: effects (two oscillators, FM, noise, filter sweep, envelope, note runs, echo, drive) and a 16-step music loop maker. Rendered locally, saved into the game as `.ogg` (ffmpeg) or `.wav`. Nothing sampled, nothing to license. |
| **Play** | The game on the shared local game server (`_slot-engine`, real books) at the review sizes: 1024×576, 400×225, 800×450, 425×812. Social mode, language, a bad `rgs_url`, and forced outcomes. |
| **Audit** | Engine's approval checklist as code checks, keyed by guideline ID, with `file:line` evidence that opens in the editor. Verdicts: PASS, FAIL, AT RISK, NEEDS A HUMAN, N/A. "Fix with AI" per finding; "Deep review with AI" runs Engine's full self-check prompt (`server/audit/engine-review-prompt.md`). |
| **Skills** | The studio's casino skills, shipped with the app in `skills/` (64 of them: math, mechanics, audit, audio, UI, rules text, the kit guides). More folders can be added in Settings. The AI sees the list on each message and loads the one that fits; attach one to force it. |
| **AI spend** | Cost and use per AI, per model, per kind of job and per game, from a local ledger of every request. Monthly budget with a warning. |
| **Settings** | API keys, which model does which job, model prices, budget, approvals, fun-rule targets, folders. |

## Connecting the AIs

Settings → paste an Anthropic API key and an OpenAI API key. In the desktop app the keys are encrypted with your Windows
account (Electron safeStorage); nothing is written into the repo. `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` environment
variables also work.

Spend = tokens the provider reports × the prices in Settings. Claude prices are Anthropic's list prices (cached
2026-11-03). **The ChatGPT rows are starting values**: check them against OpenAI's price page and add the models you use.
The provider's bill is the final word.

Claude requests follow the repo rule: prompt caching on every request (stable system prompt and tool list first, cache
breakpoint on the system block, automatic caching on the conversation). Each reply shows the share of input read from
cache.

## How it is built

- `electron/main.cjs`: the window. Starts the backend on a random local port with a session token.
- `server/`: one local HTTP server (127.0.0.1 only). `workspace.mjs` (files, confined to the games folder),
  `proc.mjs` (runs commands, streams output), `mathstats.mjs` (lookup-table numbers, Stake checks, fun rules),
  `audit.mjs` (the checklist), `skills.mjs`, `ledger.mjs` (spend), `ai/` (Claude and OpenAI turns, tools, routing).
- `app/`: the page. Plain JavaScript modules, no build step.
- Data that is yours and not the repo's (settings, keys, spend ledger, audit results) lives in `%USERPROFILE%\.casino-studio`.

## Checks

```
npm test          # backend: math numbers, path safety, routing, pricing, tool validation
npm run smoke     # opens the desktop window once and checks the page booted
```

## Limits to know about

- The audit reads code and math files. It does not run the game: anything only a run or a person can settle is marked
  AT RISK or NEEDS A HUMAN with what to do. Use Play for those.
- Fun rules are our own targets for feel, not Stake rules. Change them in Settings.
- The Maths panel reads what is published. "As the reels make it" (before balancing) numbers are not shown.
- The local game server reads games when it starts: restart it (Play → Restart server) after publishing new math.
