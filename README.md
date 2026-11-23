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

The left sidebar lists your **projects** (games you created or added); pick one and everything else follows it,
including its own AI chat. The **Preview** button at the top right opens the game in a floating window.

| Part | What it does |
|---|---|
| **Projects sidebar** | Every game you have created with New or added with Add, scrollable. The one you are on is at the top. Other folders in the games folder are not listed. |
| **Overview** | The path for the current game: start, design, maths, publish, frontend, sounds, preview, audit, upload. Shows what is done and the next step. In an empty folder, "Set up this folder" copies the bundled kit and Slot Engine tools in. |
| **Files** | Folder tree, search, and the Monaco code editor (the VS Code editor) with tabs. Ctrl+S saves. |
| **AI chat** | One conversation per project. Claude and ChatGPT in one thread; **Auto** picks the model by the kind of job; second opinion from the other AI. **Agent** mode edits files, runs commands and generates images with your approval for each; **Ask** mode is read-only. Every reply shows its cost. Conversations last until the app is closed. |
| **Maths** | Runs the simulation on this PC with a live bar per mode, then reads the published lookup tables: RTP, max win, hit rate, bonus frequency, swing, **Stake checks**, **fun rules**, and how often each win size is dealt. |
| **Art** | Image generation with OpenAI's GPT image models: symbol sets, backgrounds, logos, characters, with a shared style line and "match this". **Make game-ready** shrinks picked images to WebP in the frontend; **Pack a sheet** makes one sprite sheet plus a JSON of frame positions (needs ffmpeg). |
| **Sounds** | A synth: effects and a 16-step music loop maker, saved as `.ogg` or `.wav`. |
| **Preview** (top right) | The game on the local game server in a floating window you can drag, dock, minimise or maximise. Menus: **Versions**, **Settings** (social mode, language, currency), **Local Testing** (force an outcome, bad `rgs_url`, restart the server), **Screen** (Desktop 1200×675, Laptop 1024×576, Popout S 400×225, Popout L 800×450, Mobile L 425×812, Mobile M 375×667, Mobile S 320×568), **Replay** (any book of any mode by event ID). |
| **Audit** | Engine's approval checklist keyed by guideline ID. **Run the audit** reads code and math. **Run it too** also plays the game in a hidden window through a recording proxy: authenticate, play and end-round calls, Space bar, a zero balance, bet levels rewritten, a bad `rgs_url`, scrolling, outside requests, console errors, and a screenshot at each review size. |
| **Terminal** (bottom bar) | A PowerShell in the project folder. The folder and variables carry over between commands. It is line-based: full-screen programs (editors, interactive prompts) do not work in it. |
| **Skills** | The studio's casino skills, shipped with the app in `skills/`. More folders can be added in Settings. |
| **AI spend** | Cost and use per AI, per model, per kind of job and per game. Monthly budget with a warning. |
| **Settings** | API keys, which model does which job, model and image prices, budget, approvals, fun-rule targets, folders. |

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

## Checks and packaging

```
npm test          # backend: math numbers, path safety, routing, pricing, tool validation
npm run smoke     # opens the desktop window once and checks the page booted
npm run dist      # builds the Windows installer into dist/
```

`kit/` holds a copy of the game kit (`_game-kit`) and the Slot Engine tools (`_slot-engine`, without its packages),
so the app can set up an empty games folder on another PC. `verify_publish.py` also runs the Math SDK's own tests
when a `math-sdk-main` folder sits next to the games folder; without it that one test is reported as failed.

## Limits to know about

- The playing audit can only press Space and click the middle of the screen. If a game needs more than that to place a
  bet, the bet checks stay "at risk" and say so. Text drawn on the canvas cannot be read; the screenshots are for that.
- Fun rules are our own targets for feel, not Stake rules. Change them in Settings.
- The Maths panel shows the dealt numbers. Risk rating and max base bet are not shown: they need Stake's own rules.
- The local game server reads games when it starts: restart it (Preview → Local Testing) after publishing new math or
  adding a game.
- The preview only works on this PC.
