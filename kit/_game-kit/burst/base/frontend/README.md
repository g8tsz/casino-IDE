# Goblin Vault Caper — frontend

Technical game ID: loot_goblin. The new display name and custom logo address the earlier title collision; confirm the final name in Engine Studio before submission. Math mode IDs, RTP, payout books, prices and max win were preserved.

The playing screen has no top logo/header, as requested. Logo artwork remains on the loading screen.

Static HTML5 canvas game: index.html, local licensed fonts, Nexus Studio intro videos and assets/game-logo.png. No frontend build or package installation is required.

## Controls

The approved compact charcoal betbar stays in one row: menu, balance/win readouts, base amount and stacked arrows, black circular spin, stacked turbo/autoplay icons. The illustrated scene has a goblin/mode selector, accurate total cost and a graphical bonus-chest control.

Menu opens Game Info, Music and Sound. Info includes a Controls section covering every production control, keyboard action, dialog and replay. Space on the board spins; focused controls keep native keyboard behavior. Autoplay requires an explicit start and both stop icons end future plays, including during the current round.

## Integration and recovery

Use sessionID and rgs_url from an isolated or production platform launch. Wallet requests use the documented session/amount/mode fields; amounts are API micro-units. Server betting levels, bounds, default and mode availability drive selection. Active-round wager/mode are restored and retained; obsolete levels require an explicit permitted selection. Failed/uncertain play or settlement locks wagering until reload performs authoritative recovery.

Currency metadata drives symbols and precision. Wallet displays use exact encoded server amounts; sub-cent payouts retain extra digits. URL and server-jurisdiction Social Mode apply to labels, rules, confirmations and accessibility.

Sessionless replay uses replay=true, game, version, mode, event and rgs_url, plus optional currency/amount/lang. It never calls wallet APIs. Start Replay/Play Again reproduce the same book, with betting controls locked.

## Local upload package

Prepared frontend: Z:/projects/Desktop/stakegames/publishes/loot-goblin/frontend. Its 9 files include the fonts/licenses and PNG logo; BUILD_ID.txt identifies the local version. This package has not been uploaded or published. Math remains in ../math; use its existing upload manifest and do not regenerate math for a presentation change.

## Repair record — October 8, 2026

Fixed unintended keyboard wagers, restored stake/mode, stale completed-bonus price, currency/Social formatting, server-forced Social Mode, insufficient-balance explanation and missing help controls. Replaced the text logo/controls and old multilevel toolbar with artwork and the saved betbar hierarchy. Added protected uncertain-play/settlement recovery and server-disabled mode/bet-step states.

Local verification covers 45 winning books across nine modes, currency/restore/keyboard/mute/error paths, desktop/popout/portrait/landscape layouts, large exact amounts, repeat replay and max-win labels. Test fixtures and helper scripts are outside this repository. Current evidence and remaining external checks are in the Codex repair report.

Pending external verification: isolated real Studio/RGS acceptance, final catalog/name approval, older physical Android/iOS, human originality/content assessment and platform approval/release records. No approval or release is implied by local tests.
