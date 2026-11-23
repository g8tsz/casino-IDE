---
name: engine-web-sdk-docs
description: Engine's Web SDK (front-end) documentation: the Turborepo file structure (/apps, /packages and what each local package does), the app entry (+layout.svelte with setContext, Authenticate, LoadI18n, Game, loaders), the four Svelte contexts (event emitter, layout, xstate game actor, pixi app), and the example UI packages (components-ui-pixi, components-ui-html), replay UI and social-mode text. Load before building or changing a Svelte + Pixi frontend on the Web SDK.
---

# Web SDK front end (Engine)

Source: Engine's front-end documentation, as supplied by the studio on 2026-11-23. This file covers File structure,
Context and UI. For the RGS calls the front end makes, load `engine-rgs-api`.

One reference file holds the rest; load it with `load_skill` and `ref`:

- `references/events-flow-storybook.md`: what the SDK is and its dependencies, getting started (install, Storybook, dev
  mode, build, upload and publish, testing against the RGS), how a round flows (`playBookEvents`, books, bookEvents,
  `bookEventHandlerMap`, `eventEmitter` and emitterEvents), task breakdown, adding a new bookEvent step by step, and the
  Storybook stories and viewports.

The model in one line: the RGS returns a book → its bookEvents are played **in order** → each handler broadcasts small
emitterEvents → mounted Svelte components react. If every bookEvent's story resolves, the game is finished.

## File structure

A Turborepo monorepo. Games are in `/apps`, shared code in `/packages`.

```
root
  |_apps        cluster, lines, number-picker, price, scatter, ways
  |_packages    config-*, constants-*, state-*, utils-*, components-*, pixi-*, rgs-*, envs, eslint-config-custom
```

### `/apps/<game>`

- `package.json` has the module name. Run one app in dev mode (not Storybook): `pnpm run dev --filter=lines`.
- **Entry: `/apps/lines/src/routes/+layout.svelte`** (`+page.svelte` is empty; the game lives in the layout so the built
  `index.html` works from a static file server). It puts together:
  - `setContext()` (`/apps/lines/src/game/context.ts`): sets every Svelte context the app and packages use. Only child
    components can read a context, so it is set at the entry.
  - `<Authenticate>` (from `components-shared`): calls `/wallet/authenticate` with the `sessionID`, `rgs_url` and `lang`
    query parameters, **or loads a replay when `replay=true`**, before rendering its children.
  - `<LoadI18n {messagesMap}>`: loads translations for `lang`, **falling back to English**.
  - `<Game />` (`/apps/lines/src/components/Game.svelte`): the game.
  - `<LoaderStakeEngine>` and `<LoaderExample>`: the loading animations.

```svelte
<script lang="ts">
  import { type Snippet } from 'svelte';
  import { GlobalStyle } from 'components-ui-html';
  import { Authenticate, LoaderStakeEngine, LoaderExample, LoadI18n } from 'components-shared';
  import Game from '../components/Game.svelte';
  import { setContext } from '../game/context';
  import messagesMap from '../i18n/messagesMap';

  type Props = { children: Snippet };
  const props: Props = $props();
  let showYourLoader = $state(false);
  const loaderUrlStakeEngine = new URL('../../stake-engine-loader.gif', import.meta.url).href;
  const loaderUrl = new URL('../../loader.gif', import.meta.url).href;
  setContext();
</script>

<GlobalStyle>
  <Authenticate>
    <LoadI18n {messagesMap}>
      <Game />
    </LoadI18n>
  </Authenticate>
</GlobalStyle>

<LoaderStakeEngine src={loaderUrlStakeEngine} oncomplete={() => (showYourLoader = true)} />
{#if showYourLoader}
  <LoaderExample src={loaderUrl} />
{/if}
{@render props.children()}
```

> **Approval note.** The sample layout shows `<LoaderStakeEngine>` with `stake-engine-loader.gif`. Engine's approval
> guideline [275] says the old "Powered by Stake Engine" loader must not appear at any point (launch, reload, replay,
> reconnect). Remove `<LoaderStakeEngine>` and its gif from a game you submit and show the studio's own loader only.

- Stories follow the same pattern: `/apps/lines/src/stories/ComponentsGame.stories.svelte`, and
  `Mode<GAME_MODE>Book.stories.svelte` / `Mode<GAME_MODE>BookEvent.stories.svelte`. `<Game />` can render in the app or in
  Storybook, but **the context must be set first**, or any descendant calling `getContext()` throws.

### `/packages`

Local packages are imported directly with `workspace:*` (no npm publish):

```json
{ "name": "lines",
  "devDependencies": { "config-ts": "workspace:*" },
  "dependencies": { "pixi-svelte": "workspace:*", "constants-shared": "workspace:*", "state-shared": "workspace:*", "utils-shared": "workspace:*", "components-shared": "workspace:*" } }
```

Names are `<type>-<special dependency or usage>` (`components-pixi` = components that depend on `pixi-svelte`).

| Package | What it holds |
|---|---|
| `config-lingui`, `config-storybook`, `config-ts`, `config-vite` | Shared configuration for each tool |
| `config-svelte` | Svelte config, including `@sveltejs/adapter-static`, which makes the builds static |
| `pixi-svelte` | Svelte components, functions and types on PixiJS. Creates `stateApp` / `ContextApp`. Also on npm. **Apps use its built `dist`**: after changing it while a dev server runs, rebuild with `pnpm run build --filter=pixi-svelte` |
| `pixi-svelte-storybook` | Storybook for `pixi-svelte` |
| `constants-shared` | Global constants |
| `state-shared` | Global Svelte `$state` |
| `utils-book` | Functions and types for books and book events |
| `utils-fetcher` | Fetch helpers |
| `utils-shared` | General helpers (lodash, lingui only) |
| `utils-slots` | Slot helpers: creating reels, spinning the board |
| `utils-bet` | Bet types built on `rgs-requests` |
| `utils-resize-observer` | Resize observer for HTML elements |
| `utils-sound` | Music and sound effects on howler |
| `utils-event-emitter` | Event-driven core. Creates `eventEmitter` / `ContextEventEmitter` |
| `utils-xstate` | Bet state machine on xstate. Creates `stateXstate`, `stateXstateDerived` / `ContextXstate` |
| `utils-layout` | Pixi layout system. Creates `stateLayout`, `stateLayoutDerived` / `ContextLayout` |
| `components-layout` | Components built on `utils-layout` |
| `components-pixi` | Components built on `pixi-svelte` |
| `components-shared` | HTML Svelte components: `<Authenticate>`, `<LoadI18n>`, the loaders |
| `components-storybook` | Components for stories |
| `components-ui-pixi` | Pixi components for the game UI |
| `components-ui-html` | HTML components for the game UI, such as the modals |
| `rgs-fetcher` | Typed fetcher for the RGS API, generated from its OpenAPI schema |
| `rgs-requests` | The RGS requests games make: `requestAuthenticate`, `requestBet`, `requestEndRound`, `requestReplay` |
| `envs` | Public SvelteKit env vars: `PUBLIC_SITE_MODE`, `PUBLIC_SENTRY_DSN`, `PUBLIC_CHROMATIC` |
| `eslint-config-custom` | Shared ESLint config |

`*-shared` packages keep dependencies minimal so anything can reuse them. `pixi-svelte`, `utils-event-emitter`,
`utils-layout` and `utils-xstate` each create a context; apps and `components-*` packages read it with
`getContext<Name>()` (e.g. `components-layout` uses `getContextLayout()`).

## Context

`setContext()` at the app entry sets four contexts:

```ts
export const setContext = () => {
  setContextEventEmitter<EmitterEvent>({ eventEmitter });
  setContextXstate({ stateXstate, stateXstateDerived });
  setContextLayout({ stateLayout, stateLayoutDerived });
  setContextApp({ stateApp });
};
```

### ContextEventEmitter

`eventEmitter` from `/packages/utils-event-emitter/src/createEventEmitter.ts`: the event-driven backbone (see the
Flowchart page).

### ContextLayout

`stateLayout` and `stateLayoutDerived` from `/packages/utils-layout/src/createLayout.svelte.ts`. pixi-svelte creates the
PIXI application with `resizeTo: window`, so the window size is `canvasSizes`.

```ts
const stateLayout = $state({ showLoadingScreen: true });
const stateLayoutDerived = { canvasSizes, canvasRatio, canvasRatioType, canvasSizeType, layoutType, isStacked,
  mainLayout, mainLayoutStandard, normalBackgroundLayout, portraitBackgroundLayout };
```

In a canvas nothing flows automatically: positions are set by hand, so the layout context supplies the boundaries and
the device type.

- Left edge: `<Component x={0} />`
- Right edge: `<Component x={context.stateLayoutDerived.canvasSizes().width} anchor={{ x: 1, y: 0 }} />` (when `<App />`
  is the parent; otherwise the parent `<Container />` decides). `anchor` is needed because Pixi draws from top-left.

### ContextXstate

`stateXstate` and `stateXstateDerived` from `/packages/utils-xstate/src/createXstateUtils.svelte.ts`, over the
`gameActor` finite state machine from `/packages/utils-xstate/src/createGameActor.ts`.

```ts
const stateXstateDerived = {
  matchesXstate,
  isRendering: () => matchesXstate(STATE_RENDERING),
  isIdle: () => matchesXstate(STATE_IDLE),
  isBetting: () => matchesXstate(STATE_BET),
  isAutoBetting: () => matchesXstate(STATE_AUTOBET),
  isResumingBet: () => matchesXstate(STATE_RESUME_BET),
  isPlaying: () => !matchesXstate(STATE_RENDERING) && !matchesXstate(STATE_IDLE),
};

const gameMachine = setup({
  actors: { bet: intermediateMachines.bet, autoBet: intermediateMachines.autoBet, resumeBet: intermediateMachines.resumeBet },
}).createMachine({
  context, initial: 'rendering',
  states: { [STATE_RENDERING]: stateRendering, [STATE_IDLE]: stateIdle, [STATE_BET]: stateBet, [STATE_AUTOBET]: stateAutoBet, [STATE_RESUME_BET]: stateResumeBet },
});
const gameActor = createActor(gameMachine);
```

Three built-in mechanics: a one-off **bet**, **autoBet** with a countdown, and **resumeBet** to continue an unfinished
round. Use the state to drive the UI instead of if-else chains, for example disabling a bet button while playing:

```svelte
<script lang="ts">
  import UiButton from './UiButton.svelte';
  import { getContext } from '../context';
  const context = getContext();
  const disabled = $derived(!context.stateXstateDerived.isIdle() || stateBet.betAmount === biggest);
</script>
<UiButton {...props} {sizes} {onpress} {disabled} icon="increase" />
```

### ContextApp

`stateApp` from `/packages/pixi-svelte/src/lib/createApp.svelte.ts`. `loadedAssets` holds the images, animations and
sounds that `PIXI.Assets.load` produced from `stateApp.assets`; pixi-svelte components such as `<Sprite />` use it directly.

```ts
const stateApp = $state({ reset, assets, loaded: false, loadingProgress: 0, loadedAssets: {} as LoadedAssets,
  pixiApplication: undefined as PIXI.Application | undefined });
```

## UI packages

`/packages/components-ui-pixi` and `/packages/components-ui-html` are working but deliberately plain: autoplay, turbo,
a buy-bonus button, responsiveness. `/apps/lines/src/components/Game.svelte`:

```svelte
<script lang="ts">
  import { App, Text, REM } from 'pixi-svelte';
  import { UI, UiGameName } from 'components-ui-pixi';
  import { GameVersion, Modals } from 'components-ui-html';
</script>

<App>
  <UI>
    {#snippet gameName()}
      <UiGameName name="LINES GAME" />
    {/snippet}
    {#snippet logo()}
      <Text anchor={{ x: 1, y: 0 }} text="ADD YOUR LOGO"
        style={{ fontFamily: 'proxima-nova', fontSize: REM * 1.5, fontWeight: '600', lineHeight: REM * 2, fill: 0xffffff }} />
    {/snippet}
  </UI>
</App>

<Modals>
  {#snippet version()}
    <GameVersion version="0.0.0" />
  {/snippet}
</Modals>
```

- `<UI>` renders the default UI, **or a replay UI when the game is opened with `replay=true`** (`stateUi.config.mode` is
  set by `<Authenticate>`). Engine opens replays with `replay=true` plus `game`, `version`, `mode`, `event` and `amount`.
- `<Modals>` renders the HTML modals: buy bonus, game rules, settings.
- Treat both packages as **examples to restyle**, not a finished UI; building your own from scratch is fine.
- **Social mode**: with `social=true` the UI needs a different set of text ("SPIN" instead of "BET"). Example:
  `/packages/components-ui-pixi/src/i18n/i18nDerived.ts`.
