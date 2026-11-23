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
| **Projects sidebar** | Every game you have created with New or added with Add, scrollable, each with a status dot (red: audit failures, amber: a step missing, green: published, frontend in place and no audit failures). Search filters projects and searches inside the open one. Panel edges drag to resize; sizes, the last view and each project's open tabs are remembered. |
| **Overview** | The path for the current game: start, design, maths, publish, frontend, sounds, preview, audit, upload. Shows what is done and the next step. In an empty folder, "Set up this folder" copies the bundled kit and Slot Engine tools in. |
| **Files** | Folder tree, search, and the Monaco code editor (the VS Code editor) with tabs. Ctrl+S saves. |
| **AI chat** | One saved conversation per project. Type `@name` to attach a file. **Notes** opens `STUDIO_NOTES.md`, which the AI reads when a conversation starts and again whenever it changes. Before the AI changes anything it says why and shows a diff you can accept, edit or send back. The header shows how many tokens the conversation carries; **Compact** replaces the history with a short summary. Claude and ChatGPT in one thread; **Auto** picks the model by the kind of job; second opinion from the other AI. **Agent** mode edits files, runs commands and generates images with your approval for each; **Ask** mode is read-only. Every reply shows its cost. Conversations last until the app is closed. |
| **Design** | Plan a game's math from presets before building it. Slot or burst game; RTP (Engine's 96.0-96.7% band), max win and volatility; 33 base-game mechanics (pays, reels, modifiers, features) with how each works, math and screen notes and rules text; nine whole-game recipes; a **bonus mode adder** with 21 bonus types, each in six sizes (mini, normal, medium, extreme, hidden, max potential) with an editable cost; extra modes (ante, feature spins, bonus-only modes); 18 burst games (crash, limbo, peg drop, mines, keno, hi-lo, 21, dice, wheel, tower, fishing and more) with their modes and depth ideas. Every choice is checked against Engine's limits as you go (20 modes, cheapest 1x, cost and max-win caps, mode names without social-mode words). **Build the math with AI** sends the spec to the chat; the design is saved as `studio.design.json` in the game. Presets are in `data/presets.json` and describe mechanics in general terms, not any one studio's game. |
| **Maths** | Runs the simulation on this PC with a live bar per mode, then reads the published lookup tables: RTP, max win, hit rate, bonus frequency, swing, **Stake checks** (Engine's critical tests), **operator risk** (the six risk classes: tail chances, CVaR, expected tail liability, max payout, max cost, std dev; the exposure and bet caps they give and the largest bet template that fits), **fun rules**, and how often each win size is dealt. |
| **Build** | The game's look one layer at a time, in order: moving background (far/middle/near layers with drift, zoom, sway, pointer parallax, particles, light rays, or a looping video), symbol board, symbols with idle/land/win animations, fonts, music, win celebrations (big, huge, mega, max, with count-up and their own text colours), text colours (with a contrast check) and sounds. Drag and drop a file onto any slot, or have the AI draw it. A live preview at phone, small, popout and desktop sizes plays spins, each win tier and the music. Everything is kept in `frontend/layers/` (`layers.json` plus a `layers.js` the game loads); one line in `index.html` connects it, shown before it is added. The frontend size is shown against Stake's 15 MB. |
| **Art** | Image generation with OpenAI's GPT image models: symbol sets, backgrounds, logos, characters, with a shared style line and "match this". **Make game-ready** shrinks picked images to WebP in the frontend; **Pack a sheet** makes one sprite sheet plus a JSON of frame positions (needs ffmpeg). |
| **Sounds** | A synth: effects and a 16-step music loop maker, saved as `.ogg` or `.wav`. |
| **Preview** (top right) | The game on the local game server in a floating window you can drag, dock, minimise or maximise. Menus: **Versions**, **Settings** (social mode, language, currency), **Local Testing** (make the next round a max win, a big win or any recorded outcome by name; force a book id or payout; bad `rgs_url`; restart the server), **Screen** (Stake's review sizes, plus 20 popular phones and tablets in portrait and landscape: iPhone SE to Pro Max, Galaxy S/A/Fold, Pixel, iPad mini/Air), **Replay** (any book of any mode by event ID, or picked by outcome). The game server loads only your projects, so it starts in seconds. |
| **Audit** | Engine's approval checklist keyed by guideline ID. **Run the audit** reads code and math. **Run it too** also plays the game in a hidden window through a recording proxy: authenticate, play and end-round calls, Space bar, a zero balance, bet levels rewritten, a bad `rgs_url`, a replay (fetched, no wallet calls, fits at 400×225), scrolling, outside requests, console errors, a screenshot at each review size, and **every popular phone**: each of 20 phone, tablet and popout sizes is loaded as a real phone (touch, pixel ratio, phone browser) and checked for text or numbers cut off or clipped, controls overlapping, text too small, buttons too small to tap, a stretched game, page scroll, and controls that vanish on some phones. **Driver notes** (`studio.audit.json` in the game) tell it how to leave the intro, how to bet and where the autoplay and bonus buttons are; with those it also checks that one press of either places no bet. Every event type in the books is checked against the frontend code. |
| **Shortcuts** | Ctrl+P opens a file by name, Ctrl+K runs a command, Ctrl+Shift+F searches the project, Ctrl+S saves, Esc closes dialogs. |
| **Terminal** (bottom bar) | A PowerShell in the project folder. The folder and variables carry over between commands. It is line-based: full-screen programs (editors, interactive prompts) do not work in it. |
| **Wiki** | The studio's shared knowledge as plain Markdown in `_studio-wiki` inside the games folder, laid out as an Obsidian vault (`inbox/`, `wiki/concepts`, `entities`, `sources`, `questions`, plus `index.md`, `log.md`, `hot.md`). Browse, search, add pages, check for dead links and orphans, and have the AI ingest what is in the inbox. The AI searches it (`wiki_search`) and saves lasting lessons (`wiki_save`, with a diff to approve); recent context is given to it when a conversation starts. |
| **Status strip** | Under every chat: `[model] │ project git:(branch*)`, a context bar (green, yellow, red) with Compact, month spend against the budget, and what the AI is doing now plus what it has done this turn (`◐ Edit a.ts | ✓ read_file ×3`). |
| **Watch a video** | The AI can watch a video file in the project or a web address (`watch_video`, or the card at the bottom of Art): evenly spread frames with timestamps plus captions when present. Needs ffmpeg; web addresses also need yt-dlp. No speech-to-text: a video without captions gives frames only. |
| **Skills** | The studio's casino skills, shipped with the app in `skills/`. More folders can be added in Settings. |
| **AI spend** | Pick a period (today, 7 or 30 days, this month, last month, all time). Tiles for the period, today, the month at its current pace, what the prompt cache saved and the average request; the last 30 days as a chart (Claude and ChatGPT stacked); tables by AI, model, kind of job and project with each one's share; tips worked out from the numbers; the latest requests, filtered by clicking any row. Monthly budget bar with a pace marker. **Export CSV** gives every request. |
| **Settings** | API keys, which model does which job, model and image prices, budget, approvals, fun-rule targets, folders. |

## Keeping token use down

- The system prompt is short (about 1,900 tokens) and identical on every request, so it is read from the prompt cache.
- Tool results are compact: `math_stats` and `run_audit` return only what failed plus counts; `read_file` stops at 400
  lines unless a range is asked for; command output drops progress bars and keeps the tail.
- Project notes are sent when a conversation starts and when the file changes, not with every message.
- Claude's thinking effort defaults to `medium` (Settings); raise it for hard problems.
- Auto sends quick questions to the cheapest model. **Compact** in the chat header shrinks a long conversation.
- **Prompt optimizer.** Free hints under the chat box as you type (vague words, no file named, no way to tell it is
  done). **Improve** sends the message to a small model (Haiku 5.5 by default) that makes it clearer and shorter, and
  shows yours and the rewrite side by side: Send this, Send mine, or Back to the box. Settings → Prompt optimizer can
  turn it off or rewrite every message before sending. Start a message with `*` to send it exactly as typed. Each
  rewrite is one small request and shows in AI spend as "prompt optimizer".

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

## Credits

Four features follow the approach of open-source Claude Code plugins (all MIT); the code here is our own, written for
this app: video watching after bradautomates/claude-video, the status strip after jarrodwatts/claude-hud, the wiki
layout after AgriciDaniel/claude-obsidian (itself after Andrej Karpathy's LLM wiki pattern), and the prompt optimizer
after Hocine-Bourouih/claude-prompt-optimizer.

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
- The operator-risk numbers follow Engine's published risk classes and penalty table; Stake's own review is the final word.
- Preset figures (typical max win, hit rate, bonus costs) are rough starting points, not measured from any game. The
  hidden and max-potential sizes of a bonus the research gave no figures for are derived from its extreme size.
- The phone check reads the page: text drawn on a canvas cannot be checked for clipping, so a canvas-only game gets
  "needs a human" with a screenshot per phone.
- The local game server reads games when it starts. The preview restarts it by itself when the open project is not
  loaded; restart it by hand (Preview → Local Testing) after publishing new math.
- Not included: a signed installer and auto-update (they need a code-signing certificate and a release channel), and
  swapping between the Math SDK optimizer's candidate tables from the Maths panel.
- The preview only works on this PC.
