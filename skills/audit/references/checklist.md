# Approval Requirements — reviewer checklist

The checklist below is the criteria applied to a new team. Requirements may vary once your team builds a track record, so your own review checklist can differ slightly.

Score every box. Do not drop items.

## PreChecks

- [ ] Game authenticates with RGS sucessfully on game launch
- [ ] Game authentication fails correctly with an invalid rgs_url
- [ ] Clicking on the bet button sends a successful play request to RGS
- [ ] Game should not contain the Stake Engine Loader

## Compliance Checks

- [ ] Game title is unique and does not use restricted terms
- [ ] Game assets and imagery do not contain offensive or inappropriate content
- [ ] Game is sufficiently distinct from existing titles and series

## Game Thumbnail

- [ ] Game thumbnail meets Stake artwork guidelines

## RGS Requirements

### Bet Levels

- [ ] Game dynamically uses all betting parameters from the authenticate response
- [ ] Active rounds restore the bet amount from the authenticate response

### Currency Support

- [ ] Game supports and displays currencies correctly
- [ ] Game displays sub-cent payouts correctly

### RGS requests

- [ ] Zero-win bets do not send an end-round request to the RGS
- [ ] Insufficient balance bets do not send a play request to the RGS

## Frontend Requirements

- [ ] Space bar should be bound to the bet button
- [ ] Main game frame should not be scrollable

## Game Rules

- [ ] RTP and Max Win are clearly stated within the game rules
- [ ] Payout information per symbol must be clearly communicated
- [ ] Win combinations are displayed in the game rules
- [ ] Game modes include description and cost information
- [ ] Free game and re-trigger conditions are clearly displayed in the game rules
- [ ] General disclaimer is included in the game information

## Responsive Checks

- [ ] Game functions correctly on Desktop/Laptop
- [ ] Game functions correctly on Popout S/L
- [ ] Game functions correctly on Mobile
- [ ] Double tap to zoom is disabled on mobile

## Auto Play

- [ ] Auto-bet requires a confirmation step before starting
- [ ] High cost bet modes require confirmation before activation
- [ ] User interaction guide is included in the game information

## Sounds / Music

- [ ] Game provides an option to disable sounds

## Multiple Language Support

- [ ] Game supports English language
- [ ] Invalid language parameters do not break game display
- [ ] Check 5 wins for each game mode against the Game Rules
- [ ] If Mystery Mode is present in the game, any numerical values representing chances or probabilities are accurate

## Jurisdiction Requirements

### Stake.US

- [ ] Is the game compliant with the required translations for a social game?
- [ ] Game supports SC and GC currencies & values do not display a "$" prefix
- [ ] Game mode naming follows Social Mode terminology guidelines
- [ ] Replay window does not contain restricted words
- [ ] English is the only supported language in Social Mode

## Replay Support

- [ ] Supports replay urls, loads and plays desired event
- [ ] Supports all optional parameters like, currency, language, amount
- [ ] Replay allows replaying the event again after completion
- [ ] UI clearly displays bet cost and applied multiplier
- [ ] Supports Replays in Popout S view

## Final approval checklist

- [ ] Game has bet-level templates applied
- [ ] Provably Fair and Replay are enabled
- [ ] Front and Math requests are approved
- [ ] Game is posted in the stake-engine-game-approved channel
- [ ] Game works correctly on older mobile devices (Android and IOS)
- [ ] Approval requests is closed after the game is live & emoji's are added to slack notification
- [ ] Game Released
