# Games made in this project

Only these games feed the kit. Other folders in `games/` were made elsewhere and are not used as references.

| Game | Folder | Family | Built from | What to borrow from it |
|---|---|---|---|---|
| Loot Goblin | `loot-goblin` | burst (engine origin) | — | **Do not edit.** The burst engine: RGS wallet, bet bar, autoplay, replay, book player, rules logic. Its frontend is the burst base (`burst/base/frontend`). |
| Cove Raider | `cove-raider` | burst | Loot Goblin | First re-theme of the engine (pirates); separate CSS/JS files layout. |
| Koi Pond Catch | `koi-pond-catch` | burst | Loot Goblin | The build-script pattern (`koi_a/c/x.js` + `build_koi.py` + `v8c_patch.py`), the collection journal, rails, catch cards, seasons. |
| Claw Machine Frenzy | `claw-machine-frenzy` | burst | Loot Goblin (via Koi) | **The burst template.** Pile-target aiming, grip tween, constant sprite sizes, the synth SFX toolkit with motor hum, lobby thumbnails from the game's own art. `kit_build.py` reproduced its frontend byte for byte until the Stake compliance modules (`shared/`) went into the base on 26 Oct 2026; it now builds Claw on the compliant base. |
| Stack Up | `stack-up` | burst | Claw (kit) | In progress: tower, crane and altitude camera. First game started on the kit. |
| Gumdrop Trail | `gumdrop-trail` | burst | Claw (kit) | **The 3D template.** A real Three.js world under the 2D overlay (`draw_3d.js`), card types (15 base modes + 5 buys), a million books per base mode with streamed output and parallel builds, rendered bonus-menu cards, logo and lobby art from the live world. |
| Block Blitz | `block-blitz` | burst | Claw (kit) | A Block Blast style 8×8 board: the board is dealt from the book's seed so the pieces clear exactly the lines the book pays (`dealBoard` in `drop_c.js`). 96.00% RTP and a 10,000× max win (the kit builder now reads both from `game_config.json`). |
| Cosmic Abduction | `cosmic-abduction` | slot (framework origin) | — | **Do not edit.** The 7×5 cluster tumble framework (`game.py`, `run.py`, frontend). Its copy in `blood-moon-ball/_base` is the slot base. |
| Kraken's Plunder | `krakens-plunder` | slot | Cosmic | Ocean re-theme; `build.py` + `core.js` approach. |
| Sushi Conveyor | `sushi-conveyor` | slot | Cosmic | A bottom row that rides a conveyor (a rule change on the same engine). |
| Retro Racer | `retro-racer` | slot | Cosmic | 6×4, 4,096-ways variant with tumbles. |
| Blood Moon Ball | `blood-moon-ball` | slot | Cosmic | **The slot template.** `reskin.py` + `art_scene.js` / `art_symbols.js` / `art_cards.js` reproduced its frontend byte for byte until the Stake compliance modules (`shared/`) went into the base on 26 Oct 2026. |
| Spore Kingdom | `spore-kingdom` | slot-engine | Cosmic (theme only) | 8×8 cluster tumble on Slot Engine 0.4 with growing multiplier spots that stay through free spins (`math/src/flow.ts`); painted canvas art and synth audio with no image or sound files (`frontend/js/art.js`, `sound.js`); `math/tools/stake_checks.py` (Stake 2-star limits) and `repack_books.py` (fixes Slot Engine's empty zstd frames for Node). 96.70%, 50,000×. |

## Shared numbers

| | burst | slot |
|---|---|---|
| RTP | 96.70% every mode (Claw, Koi, Stack); 96.00% (Block Blitz) | 96.x% per mode, see each MATH_REPORT |
| Max win | 25,000× (10,000× for Block Blitz: `wincap` in the config, the builder follows it) | 25,000× |
| Modes | `<unit>`, `<unit>_2/3/5/10`, `<unit>_boost` (1.25×), 4 buys (50/100/150/200×) | `base`, `ante` (1.5×), `bonus` (100×), `bonus_fury` (300×), `bonus_wrath` (600×), `hunt` (500×) |
| Event contract | `heistStart`, `trap`, `loot`, `raidStart`, `raidGrabs`, `heistEnd` | `reveal`, `clusterWin`, `tumble`, `setWin`, `fsTrigger`, `fsSpin`, … |
| Verify | `verify_math.py` (20M draws) + reproducibility diff | `run.py` gates + `MATH_REPORT.md` |
