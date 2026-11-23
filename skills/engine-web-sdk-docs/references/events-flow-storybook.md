# Web SDK: getting started, how a round flows, task breakdown, adding events, Storybook

Source: Engine's front-end documentation, as supplied by the studio on 2026-11-23.

## What the Web SDK is

A Svelte 5 + PixiJS 8 monorepo built with Turborepo, for building games declaratively. Sample games (lines, ways,
cluster, scatter, price, number-picker) consume the Math SDK's outputs. **Using it is optional**: Engine serves the
front end as a static site, so any framework works as long as the build has an `index.html` at its root. The SDK is the
quickest route because RGS integration, UI and tooling are set up. Packages are MIT licensed: start from it and change
what you need.

### Dependencies (major versions the repo uses)

`pixi.js` 8, `svelte` 5, `turbo` 2, `pixi-svelte` (in-house, source in `/packages/pixi-svelte`; the samples use the local
copy), `@sveltejs/kit` 2, `storybook` 9, `xstate` 5, `@lingui/core` 5, `typescript`, `pnpm` 10.

## Getting started

Install **Node.js 22.16.0 or later** and **pnpm 10.5.0**:

```
npm install pnpm@10.5.0 -g
git clone https://github.com/engineio/web-sdk.git
cd web-sdk
pnpm install
```

### Storybook

```
pnpm run storybook --filter=lines        # <MODULE_NAME> is "name" in the app's package.json
```

- **Windows**: the app's script `PUBLIC_CHROMATIC=true storybook dev -p 6001 public` sets an env var in a way cmd and
  PowerShell do not support. Change it to `"storybook": "cross-env PUBLIC_CHROMATIC=true storybook dev -p 6001 public"`.
- On Windows the first Storybook load can be very slow (reported up to 15 minutes); after that it is quick.
- Open `MODE_BASE/book/random`, click the `Action` button, and a base game plays.

### Dev mode

```
pnpm run dev --filter=lines              # serves on port 3001
```

It shows an **error screen at first, which is expected**: the game authenticates on load
(`/packages/components-shared/src/components/Authenticate.svelte`) and needs the `sessionID` and `rgs_url` query
parameters that Engine adds on launch.

### Build

```
pnpm run build --filter=lines            # static site in apps/lines/build
```

```
build
  |-index.html
  |-_app
  |-assets
  |-favicon.svg
  |-loader.gif
  |-stake-engine-loader.gif
```

That folder is the front end. Engine requires a **non-empty `index.html` at its root**.

### Upload and publish

- Game → `Files` → `Import files` → `Front end` → select the whole `build` folder. Its contents **replace** the front-end
  files on the server. Folder upload needs a Chromium browser (Chrome, Edge).
- `Publish new version` → `Front end` → `Publish`. **Math and front end publish separately**; each publish freezes the
  files into a new version.
- Each front-end version is served from its own versioned path, so **reference assets with relative URLs**.

### Test against the RGS

- `Play Game` in the game's sidebar launches the published front end with `sessionID`, `rgs_url`, `lang`, `currency`,
  `device`, `social`, `demo`.
- To play a **local dev build against the RGS**: in the player's menu bar open `Local Testing` and set `Redirect URL` to
  the dev server (e.g. `http://localhost:3001`). The player launches that URL with the same query string.

## How a round flows

RGS response → `round.state` (the bookEvents) → `playBet()` (`/apps/lines/src/game/utils.ts`) → `playBookEvents()` →
each bookEvent's handler → emitterEvents → Svelte components.

### `playBookEvents()` (`packages/utils-book/src/createPlayBookUtils.ts`)

Goes through the bookEvents **one after another, in array order**, with `sequence()`
(`/packages/utils-shared/sequence.ts`), not `Promise.all()`. **The order of bookEvents in the book decides how the game
behaves** ("win" must come after "spin"). `playBookEvent()` finds the handler by `bookEvent.type` in
`bookEventHandlerMap`.

### book and bookEvent

```ts
{ id: 1, payoutMultiplier: 0.0,
  events: [
    { index: 0, type: 'reveal',
      board: [ [{ name: 'L2' }, { name: 'L1' }, { name: 'L4' }, { name: 'H2' }, { name: 'L1' }], /* one array per reel */ ],
      paddingPositions: [216, 205, 195, 16, 65], gameType: 'basegame', anticipation: [0, 0, 0, 0, 0] },
    { index: 1, type: 'setTotalWin', amount: 0 },
    { index: 2, type: 'finalWin', amount: 0 } ],
  criteria: '0', baseGameWins: 0.0, freeGameWins: 0.0 }
```

A book is one round; a bookEvent is one element of `book.events`. Different combinations of bookEvents make a win or a
loss, a base or a bonus game, 1 or 15 spins.

### `bookEventHandlerMap` (`/apps/lines/src/game/bookEventHandlerMap.ts`)

Keys are `bookEvent.type`; values are async handlers that usually broadcast emitterEvents.

```ts
export const bookEventHandlerMap: BookEventHandlerMap<BookEvent, BookEventContext> = {
  updateFreeSpin: async (bookEvent: BookEventOfType<'updateFreeSpin'>) => {
    eventEmitter.broadcast({ type: 'freeSpinCounterShow' });
    stateUi.freeSpinCounterShow = true;
    eventEmitter.broadcast({ type: 'freeSpinCounterUpdate', current: bookEvent.amount + 1, total: bookEvent.total });
    stateUi.freeSpinCounterCurrent = bookEvent.amount + 1;
    stateUi.freeSpinCounterTotal = bookEvent.total;
  },
}
```

### `eventEmitter` and emitterEvents

Event-driven: handlers in plain TypeScript talk to Svelte components through emitterEvents instead of props.

- `eventEmitter.broadcast(emitterEvent)`: fire and continue (show/hide, update a number).
- `await eventEmitter.broadcastAsync(emitterEvent)`: wait for the component to finish (an animation, a fade, a count-up).
- `eventEmitter.subscribeOnMount(emitterEventHandlerMap)`: a component subscribes. **A component only receives
  emitterEvents while it is mounted.**

```ts
// broadcast (sync)
eventEmitter.broadcast({ type: 'freeSpinCounterUpdate', current: undefined, total: bookEvent.totalFs });
// FreeSpinCounter.svelte
context.eventEmitter.subscribeOnMount({
  freeSpinCounterShow: () => (show = true),
  freeSpinCounterHide: () => (show = false),
  freeSpinCounterUpdate: (emitterEvent) => {
    if (emitterEvent.current !== undefined) current = emitterEvent.current;
    if (emitterEvent.total !== undefined) total = emitterEvent.total;
  },
});

// broadcastAsync
await eventEmitter.broadcastAsync({ type: 'freeSpinIntroUpdate', totalFreeSpins: bookEvent.totalFs });
// FreeSpinIntro.svelte
context.eventEmitter.subscribeOnMount({
  freeSpinIntroUpdate: async (emitterEvent) => {
    freeSpinsFromEvent = emitterEvent.totalFreeSpins;
    await waitForResolve((resolve) => (oncomplete = resolve));
  },
});
```

Each component declares its emitterEvent types in a module script and keeps each handler to the single job its name
says (`freeSpinCounterShow` only shows):

```svelte
<script lang="ts" module>
  export type EmitterEventFreeSpinCounter =
    | { type: 'freeSpinCounterShow' }
    | { type: 'freeSpinCounterHide' }
    | { type: 'freeSpinCounterUpdate'; current?: number; total?: number };
</script>
```

One bookEvent is made of emitterEvents that can come from **several components**, which is how timing between
components is controlled for the same bookEvent.

## Task breakdown

The one idea used everywhere: if a handler does too much, split it into smaller emitterEvents, each testable in its own
story (e.g. `COMPONENTS/<Game>/emitterEvent: boardHide`). The cluster game's `tumbleBoard`:

```ts
tumbleBoard: async (bookEvent: BookEventOfType<'tumbleBoard'>) => {
  eventEmitter.broadcast({ type: 'boardHide' });
  eventEmitter.broadcast({ type: 'tumbleBoardShow' });
  eventEmitter.broadcast({ type: 'tumbleBoardInit', addingBoard: bookEvent.newSymbols });
  eventEmitter.broadcast({ type: 'soundOnce', name: 'sfx_multiplier_explosion_b' });
  await eventEmitter.broadcastAsync({ type: 'tumbleBoardExplode', explodingPositions: bookEvent.explodingSymbols });
  eventEmitter.broadcast({ type: 'tumbleBoardRemoveExploded' });
  await eventEmitter.broadcastAsync({ type: 'tumbleBoardSlideDown' });
  eventEmitter.broadcast({ type: 'boardSettle',
    board: stateGameDerived.tumbleBoardCombined().map((tumbleReel) => tumbleReel.map((tumbleSymbol) => tumbleSymbol.rawSymbol)) });
  eventEmitter.broadcast({ type: 'tumbleBoardReset' });
  eventEmitter.broadcast({ type: 'tumbleBoardHide' });
  eventEmitter.broadcast({ type: 'boardShow' });
},
```

- **Stateless games**: one RGS request plays the whole round (slots).
- **Stateful games**: several requests are needed to finish (a mines game).

## Adding a new bookEvent (worked example: `updateGlobalMult` in the bonus mode of `/apps/lines`)

`/apps/lines/src/components/GlobalMultiplier.svelte` already exists in the repo (not rendered by `Game.svelte`) to compare with.

1. **Story data**: add the event to `/apps/lines/src/stories/data/bonus_books.ts` (books the `MODE_BONUS/book/random`
   story picks from) and to `/apps/lines/src/stories/data/bonus_events.ts`
   (`updateGlobalMult: { type: 'updateGlobalMult', globalMult: 3 }`). Copy the data from the new math output.
2. **Story**: in `/apps/lines/src/stories/ModeBonusBookEvent.stories.svelte`:
   ```svelte
   <Story name="updateGlobalMult"
     args={templateArgs({ skipLoadingScreen: true, data: events.updateGlobalMult,
       action: async (data) => await playBookEvent(data, { bookEvents: [] }) })}
     {template} />
   ```
   The story now exists with an `Action` button that does nothing yet: the test bench comes first.
3. **bookEvent type**: `/apps/lines/src/game/typesBookEvent.ts`
   ```ts
   type BookEventUpdateGlobalMult = { index: number; type: 'updateGlobalMult'; globalMult: number };
   export type BookEvent = | ... | BookEventUpdateGlobalMult;
   ```
4. **Handler**: add `updateGlobalMult` to `/apps/lines/src/game/bookEventHandlerMap.ts`, broadcasting the emitterEvents below.
5. **emitterEvent types**: in the component's module script, then add them to the game's union in
   `/apps/lines/src/game/typesEmitterEvent.ts` (`EmitterEventGame`), which `/apps/lines/src/game/eventEmitter.ts` combines:
   ```ts
   export type EmitterEvent = EmitterEventHotKey | EmitterEventUi | EmitterEventModal | EmitterEventGame;
   export const { eventEmitter } = createEventEmitter<EmitterEvent>();
   ```
6. **Component**: `GlobalMultiplier.svelte`
   ```svelte
   <script lang="ts" module>
     export type EmitterEventGlobalMultiplier =
       | { type: 'globalMultiplierShow' } | { type: 'globalMultiplierHide' } | { type: 'globalMultiplierUpdate'; multiplier: number };
   </script>
   <script lang="ts">
     context.eventEmitter.subscribeOnMount({
       globalMultiplierShow: () => (show = true),
       globalMultiplierHide: () => (show = false),
       globalMultiplierUpdate: async (emitterEvent) => { /* animate to emitterEvent.multiplier */ },
     });
   </script>
   <SpineProvider key="globalMultiplier" width={PANEL_WIDTH}>
     <SpineTrack trackIndex={0} {animationName} />
   </SpineProvider>
   ```
7. **Mount it**: render `<GlobalMultiplier />` inside `<App>` in `/apps/lines/src/components/Game.svelte`. Unmounted
   components get no events.
8. **Test alone**: `MODE_BONUS/bookEvent/updateGlobalMult` → `Action` → the component animates and "Action is resolved ✅"
   shows. If it is hard to debug, make a props-only component (`<GlobalMultiplierSpine />`) with its own story and controls.
9. **Test in a book**: `MODE_BONUS/book/random`, pressing `Action` until a book with the event comes up.

## Storybook stories (for `/apps/lines`)

- `COMPONENTS/<Game>/component (loadingScreen)`, `COMPONENTS/<Game>/preSpin`, `COMPONENTS/<Game>/emitterEvent: boardHide`
- `COMPONENTS/<Symbol>/component` (with controls), `COMPONENTS/<Symbol>/symbols` (every symbol in every state)
- `MODE_BASE/book/random`, `MODE_BASE/bookEvent/reveal`, `MODE_BONUS/book/random`, `MODE_BONUS/bookEvent/reveal`, …

You can test the whole game, an intermediate component or an atomic one, with a full book, a sequence of bookEvents or
a single bookEvent. **If every bookEvent is implemented with emitterEvents and its story resolves, the game is technically
finished.**

Viewports (`/packages/config-storybook/src/preview.ts`): `stake iframe` **1200 × 675** (default), `stake mini player`
**400 × 225**, `stake mini player (expanded)` **800 × 450**. Check the game at all three.
