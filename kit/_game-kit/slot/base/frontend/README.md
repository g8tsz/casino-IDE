# Cosmic Abduction — frontend

`index.html` is the whole game: a single-file HTML5 canvas that fills the whole screen (a 256×144 pixel core holding the board and mascot, with the sky and moon extending past it to every screen edge, drawn at the screen's real resolution), synthesised sound and music, no build step. `nexus_intro.mp4` / `nexus_intro.webm` are the Nexus Studio intro. It holds **no math**: every board, tumble, wild and win comes from the RGS book (see `../math/README.md` for the events) and the frontend only animates it.

## The scene
- **Grid:** 7 reels × 5 rows in a riveted metal frame with cyan and magenta neon trim, 20 px cells, a COSMIC ABDUCTION name plate on top and a WIN plaque underneath. During free spins the top plaque counts FREE SPINS n/total.
- **Symbols** (hand-built pixel sprites, 4 frames each): Moon, Ringed Planet, Comet, Alien Crystal (lows); Rocket, Robot, Space Cow, Alien Boss (highs); the UFO WILD; and the FS Orb scatter, which does a full spin to its back and round again. Every symbol animates on wins and in random idle flourishes.
- **Mascot:** a big-eyed green alien in a glass-domed UFO hovering on the left. Its saucer has chasing lights, its antennae wobble, its eyes follow the play, and a tractor beam glows under it. Every few seconds it abducts something lying on the moon up its beam: a cow, a robot, a rocket, a crystal, a rock or a lost satellite.
  - *idle*: bobbing, looking around, blinking; the occasional cow abduction.
  - *watch*: eyes on the grid while symbols drop.
  - *grin*: small wins and charging wilds.
  - *throw*: it shoots each wild out of its tractor beam: the beam reaches across to the wild's cell and the wild slides down it and lands.
  - *cheer*: scatter trigger, retriggers, free-spins total: arms up, open mouth, bouncing.
  - *win* (BIG / MEGA / EPIC / MAX): the saucer spins, the lights flash rainbow and its eyes turn to stars.
  - *grump*: on a dead spin it frowns, shakes and puffs smoke.
  - *zap*: on the 5th cascade of a spin the UFO charges up and fires a laser onto the board, with sparks and a screen shake.
- **Background:** a nebula sky with a ringed gas giant, a small moon, stars, a distant ridge and a cratered alien moon dotted with glowing crystals. Stars twinkle, shooting stars streak by, a satellite drifts over, and asteroids tumble past. Free spins turn it to red alert with a meteor shower.

## Features
- **Double Chance:** the DOUBLE CHANCE button next to BONUS switches every spin to the `ante` mode (1.5× bet, free spins twice as often).
- **Bonus games:** BONUS opens four cards. Tractor Beam (100×) lands 3 FS orbs for 10 spins; Warp Storm (300×, x5 to x50 wilds) lands 5 for 12 spins; Mothership (600×, x10 to x100 wilds) lands 6 for 15 spins; Max Win Hunt (500×) gives 4 spins with no FS orbs and 1 to 3 big sticky wilds (x15 to x200) every spin.
- **Bonus intros:** tractor beams sweep the board (Tractor Beam), the stars stretch into warp streaks (Warp Storm), the mothership blots out the sky and fires beams (Mothership), a radar scope sweeps and locks on (Max Win Hunt).
- **Anticipation:** when two FS orbs have landed and one more would open free spins, the remaining reels glow and drop slowly under a drumroll.
- **UFO wilds:** each wild is shot down the UFO's tractor beam onto its cell and lands with a burst of green goo. Sticky wilds carry a ×N badge and a cyan border; the badge pops when they charge.
- **WILDS panel:** in free spins a holographic panel beside the board shows the total of the sticky wild multipliers.
- **Max win:** the UFO fills the board with 35 x50 wilds, then MAX WIN counts up as an energy flood rises. In free spins, FREE SPINS COMPLETE shows after the max win.
- **Bets:** 0.10 to 1,000 per spin; RGS bet levels above 1,000 are dropped.
- **Settings:** SETTINGS (⚙ on small screens) has MUSIC and SOUND EFFECTS volume sliders (remembered between sessions), on/off buttons, a TURBO switch and the GAME INFO & PAYTABLE page.

## Fun pack
- **Crop Circle (base game, math):** the UFO sweeps its beam over a patch of 3–9 cells, burns glowing rings into it, and every cell flips to the same symbol before the board pays.
- **Cow Collector (free spins, math):** every Space Cow that lands is copied up to a COWS n/15 counter under the WILDS panel. Every 15 cows: a COW BONUS banner, +1 spin, and every sticky wild charges +1x (the Max Win Hunt gets the +1x only).
- **Wild Walk (Warp Storm, math):** before each spin the sticky wilds slide one cell with a warp-spark trail.
- **Mothership Finale (math):** when a bonus is running cold on its last spin, the mothership descends over the board and beams 2–4 extra wilds straight down.
- **Beam-up wins:** winning symbols are pulled up out of the grid and into the UFO along thin beams instead of just bursting.
- **Wild shockwave and halos:** every wild lands with a shockwave ring that knocks its neighbours; wilds at x10+ glow cyan, x25+ magenta and x50+ gold, with orbiting arcs and sparks.
- **Cascade build-up:** from the 3rd cascade in a spin a CASCADE xN tag pops over the board, the screen tints (cyan, then magenta at 6+), a riser climbs higher each step, and the alien cheers.
- **Alien Boss cameo:** on BIG, MEGA and EPIC wins the Alien Boss rises up on the right, three times its normal size, and laughs.
- **Near misses:** the alien's antennae flash during the reel tease; a spin that ends with exactly two FS orbs lights them up with a SO CLOSE! tag.
- **Counting wins:** each cluster's win counts up from zero as it pops, with a tick pitched to the symbol.
- **Max-win freeze:** once the board is full of x50 wilds the game freezes for a beat with a white flash before the count-up.

## Sound
- **Music:** an original synth theme in A minor: a detuned saw lead with an echo, an arpeggiator, pads, a pulse bass and a soft drum machine. Free spins switch to a faster driving version.
- **Effects:** an alien warble when it beams wilds, laser pews and zaps, a mothership hum, and a sound for each symbol: moon glow, planet shimmer, comet swoosh, crystal chime, rocket blast, robot beeps, a space-cow moo and the alien boss's laugh.

## Controls and platform
Stake RGS wallet flow (authenticate / play / end-round, resume, replay mode), bet − / +, SPIN (SPACE, again to speed up), TURBO, AUTO (10/25/50/100/∞ with stop on free spins, single-win and loss limits; ∞ needs a loss limit), BONUS (two taps), social mode (`?social=true`), the full-screen fit at every Stake preview size, and the Nexus intro.

## Running it
- **Locally:** `cd ../math/out && python dev_rgs.py`, then open the printed URL (the dev RGS serves this folder).
- **On Stake:** upload this folder (index.html, assets/, nexus_intro.mp4, nexus_intro.webm, README.md) as the front end.

## Cockpit and motion update
See POLISH_NOTES.md. Keep the assets/ folder with the frontend: it contains the supplied local pixel fonts and the custom UFO nameplate.
