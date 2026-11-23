/* {{GAME_NAME}}: everything the frontend says about the game.
   EDIT THIS FILE FIRST when the math changes. Every number here must equal the published math
   (math/index.ts: TARGET_RTP, MAX_WIN_X, BONUS_COST, symbols and pays; math/src/flow.ts: FREESPINS_BY_SCATTERS).
   The rules page, the bonus confirmation and the balance check all read from here. */
(function () {
  // RTP and max win per mode, as shown on the rules page. Take them from `npm run publish` (it prints RTP and max per mode).
  const RTP = { base: '96.70%', bonus: '96.70%' };
  const MAX_WIN = { base: 10000, bonus: 10000 };            // x the bet

  // Cluster pays by size 5..15+ (x the bet): the same formula as math/index.ts pays().
  const PAY_SIZES = [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
  const PAY_SHAPE = [1, 1.25, 1.5, 2, 2.5, 4, 6, 10, 20, 40, 80];
  const pays = base => PAY_SHAPE.map(m => Math.round(base * m * 10) / 10 || 0.1);

  window.GAME_CONFIG = {
    name: document.title,                                   // the game name: <title> in index.html
    id: '{{GAME_ID}}',
    reels: 7,
    rows: 5,
    minCluster: 5,
    RTP,
    MAX_WIN,
    // Modes exactly as in upload/Math/index.json: name -> cost (x the bet). `label` / `socialLabel` are what the player reads.
    modes: {
      base: { cost: 1, label: 'Base game', socialLabel: 'Base game' },
      bonus: { cost: 100, label: 'Bonus buy', socialLabel: 'Bonus feature', buy: true },   // 100x: goes straight to free spins
    },
    defaultMode: 'base',
    // Tiles: plain colour + letters until the game has art. `text` is drawn on the tile, `name` is used in the rules.
    symbols: {
      H1: { text: 'H1', name: 'H1', color: '#e5484d', pays: pays(1.0) },
      H2: { text: 'H2', name: 'H2', color: '#f08c2e', pays: pays(0.8) },
      H3: { text: 'H3', name: 'H3', color: '#b25fe8', pays: pays(0.6) },
      H4: { text: 'H4', name: 'H4', color: '#3f8cf0', pays: pays(0.5) },
      L1: { text: 'L1', name: 'L1', color: '#2f9e6b', pays: pays(0.4) },
      L2: { text: 'L2', name: 'L2', color: '#2a93a8', pays: pays(0.3) },
      L3: { text: 'L3', name: 'L3', color: '#5f6f8f', pays: pays(0.25) },
      L4: { text: 'L4', name: 'L4', color: '#8a6a4f', pays: pays(0.2) },
      W: { text: 'W', name: 'WILD', color: '#f2c230', dark: true, wild: true },
      S: { text: 'FS', name: 'SCATTER', color: '#f4f1ea', dark: true, scatter: true },
    },
    PAY_SIZES,
    // scatters -> free spins (math/src/flow.ts FREESPINS_BY_SCATTERS). The last entry also covers more scatters.
    freeSpins: { 4: 10, 5: 12, 6: 15 },
    retrigger: { 4: 5, 5: 5, 6: 5 },
    autoplayCounts: [10, 25, 50, 100],
    // Animation times in ms at normal speed.
    time: { drop: 320, stagger: 45, win: 750, remove: 220, fall: 300, banner: 1400, between: 250 },
    turboSpeed: 2.5,
  };
})();
