/* {{GAME_NAME}}: starter frontend for the Slot Engine template (7x5 cluster game, cascades, free spins with sticky
   wilds, base mode and bonus buy). No build step, no dependencies: index.html + style.css + config.js + this file,
   plus the kit's compliance bundle kit/stake-kit.js (window.StakeKit: currency, bet levels, balance guard, Space,
   resume, replay, social wording, rules boilerplate).

   It plays the book events of math/src/flow.ts, in order (amounts are x the bet):
     reveal {board[reel][row], padTop, anticipation, spinType}     sticky {positions:[[row, reel]]}
     clusterWin {wins:[{symbol, size, positions:[[reel,row]], win}], win, spinWin}
     tumble {removed:[[reel,row]], fill:{reel:[symbols, topmost first]}}     spinWin {amount}
     fsTrigger {spins, scatters}   fsSpin {spin, of}   fsRetrigger {add}   fsEnd {total}   finalWin {amount}
   A new event type in the math needs a handler in EVENTS below; unknown types are skipped.

   RGS flow: authenticate on load -> play {sessionID, amount, mode} -> play round.state -> end-round only when the
   play response says round.active (a win). Nothing is sent when the balance is too low. */
(function () {
  'use strict';
  const K = window.StakeKit, G = window.GAME_CONFIG;
  const root = document.documentElement;
  const $ = id => document.getElementById(id);
  const Q = new URLSearchParams(location.search);
  const qp = k => (Q.get(k) || '').trim();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

  /* ---------------- launch parameters (never a hardcoded server) ---------------- */
  const LANGS = ['en'];                                   // add a code here when its texts exist
  const rawLang = qp('lang').toLowerCase();
  const P = {
    sessionID: qp('sessionID'),
    rgsUrl: qp('rgs_url'),                                // bare host from Stake: the kit adds https:// (http only for localhost)
    lang: LANGS.includes(rawLang) ? rawLang : 'en',       // unknown or missing language: English
    currency: K.normalizeCurrency(qp('currency')),
    device: qp('device').toLowerCase(),
    social: qp('social').toLowerCase() === 'true',
    demo: qp('demo').toLowerCase() === 'true',
  };

  const S = {
    rgs: '', social: false, currency: P.currency, balance: null, bet: null, levels: [],
    ready: false, busy: false, inFs: false, auto: 0, turbo: false, soundOn: true,
    replay: null, net: 0, winUnits: null, startedAt: Date.now(),
    jur: { minimumRoundDuration: 0 },
  };

  /* ---------------- words: [normal, social]. Social mode never shows the restricted words. ---------------- */
  const TEXT = {
    balance: 'BALANCE', win: 'WIN', bet: ['BET', 'PLAY AMOUNT'], spin: 'SPIN', turbo: 'TURBO', auto: 'AUTO', stop: 'STOP',
    buy: ['BUY BONUS', 'GET BONUS'], confirm: 'CONFIRM', cancel: 'CANCEL', start: 'START', ok: 'OK', reload: 'RELOAD', close: 'Close',
    loading: 'Loading…', sound: 'Sound', info: 'Game info', fullscreen: 'Fullscreen',
    betDown: ['Lower bet', 'Lower play amount'], betUp: ['Raise bet', 'Raise play amount'],
    rules: 'GAME INFO', autoTitle: 'AUTOPLAY', autoText: 'Choose the number of rounds, then press Start.',
    autoNote: ['Each round is played at the bet shown. Autoplay stops when the balance is too low.', 'Each round uses the play amount shown. Autoplay stops when the balance is too low.'],
    buyText: ['Buy the free spins feature for {x}x your bet?', 'Play the free spins feature for {x}x your play amount?'],
    buyPick: ['Choose a feature to buy.', 'Choose a feature.'],
    cost: ['COST', 'FEATURE MULTIPLIER'], total: ['TOTAL COST', 'TOTAL PLAY'], mode: 'MODE',
    low: 'Your balance is too low for this play.',
    won: 'You won {v}', spinWin: 'Spin win {v}', goodLuck: 'Good luck!', noWin: '',
    fs: 'FREE SPINS', fsAward: '{n} free spins', fsSpin: 'FREE SPIN {a} / {b}', fsMore: '+{n} FREE SPINS', fsOver: 'FREE SPINS OVER', fsTotal: 'Total win {v}',
    demo: 'DEMO', net: 'NET', time: 'TIME', error: 'SOMETHING WENT WRONG',
    replay: 'REPLAY', again: 'PLAY AGAIN', multiplier: 'MULTIPLIER',
    roundDone: 'Round finished: you won {v}',
  };
  const t = (k, vars) => {
    let v = TEXT[k]; if (Array.isArray(v)) v = v[S.social ? 1 : 0];
    return vars ? v.replace(/\{(\w+)\}/g, (m, n) => vars[n]) : v;
  };
  /* RGS error codes -> what the player reads. */
  const ERRORS = {
    ERR_VAL: 'The game server did not accept the request. Reload the game.',
    ERR_IPB: ['Insufficient balance for this bet.', 'Not enough balance for this play.'],
    ERR_IS: 'Your session has ended. Reload the game.',
    ERR_ATE: 'Sign-in failed or has expired. Reload the game.',
    ERR_GLE: ['Your gambling limit has been reached.', 'Your play limit has been reached.'],
    ERR_LOC: 'This game is not available in your location.',
    ERR_ACT: 'Too many requests, or another action is still running. Wait a moment and try again.',
    ERR_GEN: 'The game server had a problem. Try again in a moment.',
    ERR_MAINTENANCE: 'The game is under maintenance. Try again later.',
    ERR_LOCKED: 'The game is locked at the moment (HTTP 423). Try again later.',
    ERR_BAD_REPLY: 'The game server sent a reply that could not be read. Reload the game.',
    ERR_NETWORK: 'Unable to reach the game server. Check the connection and reload.',
    ERR_TIMEOUT: 'The game server did not answer in time. Check the connection and reload.',
    ERR_RGS_URL: 'The game server address (rgs_url) is missing or not valid.',
    ERR_SESSION: 'This launch link has no session (sessionID).',
    ERR_LEVELS: ['The game server sent no bet levels.', 'The game server sent no play levels.'],
  };
  const errorText = e => {
    const code = (e && e.code) || 'ERR_GEN';
    let v = ERRORS[code] || 'The game server reported an error (' + code + ').';
    if (Array.isArray(v)) v = v[S.social ? 1 : 0];
    return v;
  };

  /* ---------------- money: always through the kit's currency table ---------------- */
  const fo = () => ({ social: S.social });
  const fmtBalance = u => K.formatBalance(u / K.API, S.currency, fo());
  const fmtBet = u => K.formatBet(u / K.API, S.currency, fo());
  const fmtWin = u => K.formatWin(u / K.API, S.currency, fo());       // up to 4 decimals: a sub-cent win is never "0.00"
  const modeOf = m => G.modes[m] || { cost: 1, label: String(m || ''), socialLabel: String(m || '') };
  const modeLabel = m => (S.social ? modeOf(m).socialLabel : modeOf(m).label).toUpperCase();
  const buyModes = () => Object.keys(G.modes).filter(m => G.modes[m].buy);

  /* ---------------- sound: every beep goes through S.soundOn ---------------- */
  let audio = null, master = null;
  function unlockAudio() {
    if (audio) { if (audio.state === 'suspended') audio.resume().catch(() => {}); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    try { audio = new AC(); master = audio.createGain(); master.gain.value = S.soundOn ? 1 : 0; master.connect(audio.destination); } catch (e) { audio = null; }
  }
  function beep(freq, ms, delay, type) {
    if (!S.soundOn || !audio || !master) return;            // muted, or no user gesture yet
    try {
      const at = audio.currentTime + (delay || 0) / 1000, o = audio.createOscillator(), g = audio.createGain();
      o.type = type || 'triangle'; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.12, at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000);
      o.connect(g); g.connect(master); o.start(at); o.stop(at + ms / 1000 + 0.02);
    } catch (e) { /* audio is never required */ }
  }
  const SFX = {
    spin: () => beep(220, 90), land: () => beep(160, 60, 0, 'square'), win: () => { beep(660, 120); beep(880, 160, 90); },
    fs: () => [523, 659, 784, 1047].forEach((f, i) => beep(f, 180, i * 110)), big: () => [784, 988, 1175, 1568].forEach((f, i) => beep(f, 220, i * 120)),
    click: () => beep(440, 40), no: () => beep(140, 160, 0, 'sawtooth'),
  };
  function setSound(on) {
    S.soundOn = !!on;
    if (master) master.gain.value = S.soundOn ? 1 : 0;      // mute everything that is already playing too
    $('btnSound').setAttribute('aria-pressed', String(S.soundOn));
  }

  /* ---------------- speed: turbo, and a press while a round plays (kit: only the current free spin) ---------------- */
  const skip = K.createStepSkip({ fast: 4 });
  const speed = () => skip.speed(S.turbo && !S.jur.disabledTurbo ? G.turboSpeed : 1);
  const wait = ms => { root.style.setProperty('--spd', speed()); return new Promise(r => setTimeout(r, ms / speed())); };

  /* ---------------- the board: tiles[reel][row], moved with CSS transforms ---------------- */
  const board = $('board'), cols = [];
  function tileNew() {
    const el = document.createElement('div'), face = document.createElement('div');
    face.className = 'face'; el.appendChild(face); board.appendChild(el);
    return { el, face, sym: null };
  }
  function tileSet(tile, sym) {
    const d = G.symbols[sym] || { text: String(sym == null ? '?' : sym), color: '#666' };
    tile.sym = sym; tile.el.className = 'tile' + (d.dark ? ' dark' : '');
    tile.face.textContent = d.text; tile.face.style.setProperty('--c', d.color);
  }
  function place(tile, reel, row, snap) {
    tile.el.classList.toggle('snap', !!snap);
    tile.el.style.transform = 'translate(' + reel * 100 + '%,' + row * 100 + '%)';
  }
  const eachTile = fn => cols.forEach((c, r) => c.forEach((tile, y) => fn(tile, r, y)));
  const tileAt = (r, y) => (cols[r] || [])[y];
  function clearMarks() {
    board.querySelectorAll('.pop').forEach(p => p.remove());
    eachTile(tile => tile.el.classList.remove('dim', 'win', 'hot'));
  }
  async function showBoard(grid, animate) {
    clearMarks();
    board.style.setProperty('--t', G.time.drop + 'ms');
    for (let r = 0; r < G.reels; r++) {
      const col = cols[r] || (cols[r] = []);
      for (let y = 0; y < G.rows; y++) {
        const tile = col[y] || (col[y] = tileNew());
        tileSet(tile, (grid[r] || [])[y]);
        place(tile, r, animate ? y - G.rows - 1 : y, true);
        tile.el.style.transitionDelay = animate ? (r * G.time.stagger / speed()) + 'ms' : '';
      }
      while (col.length > G.rows) col.pop().el.remove();
    }
    if (!animate) return;
    void board.offsetHeight;                                 // apply the start positions before the drop
    eachTile((tile, r, y) => place(tile, r, y, false));
    await wait(G.time.drop + G.time.stagger * (G.reels - 1));
    eachTile(tile => { tile.el.style.transitionDelay = ''; });
    SFX.land();
  }
  function pop(fx, fy, text) {
    const p = document.createElement('div'); p.className = 'pop'; p.textContent = text;
    p.style.left = Math.min(86, Math.max(14, fx * 100)) + '%'; p.style.top = Math.min(92, Math.max(8, fy * 100)) + '%';
    board.appendChild(p);
  }
  async function banner(title, sub, ms) {
    const b = $('banner'); b.textContent = title;
    if (sub) { const s = document.createElement('small'); s.textContent = sub; b.appendChild(s); }
    b.hidden = false; await wait(ms || G.time.banner); b.hidden = true;
  }
  function setFs(on, label) {
    S.inFs = !!on; $('app').classList.toggle('fs', S.inFs);
    $('chipFs').hidden = !on; if (on && label) $('chipFs').textContent = label;
  }
  function idleBoard() {                                     // something to look at before the first round: no clusters in it
    const ids = Object.keys(G.symbols).filter(k => G.symbols[k].pays);
    showBoard(Array.from({ length: G.reels }, (_, r) => Array.from({ length: G.rows }, (_, y) => ids[(r + 2 * y) % ids.length])), false);
  }

  /* ---------------- book events ---------------- */
  const EVENTS = {
    async reveal(d) { SFX.spin(); await showBoard(d.board || [], true); },
    async sticky(d) {                                        // positions are [row, reel]
      for (const [y, r] of d.positions || []) { const tile = tileAt(r, y); if (tile) tile.el.classList.add('sticky'); }
    },
    async clusterWin(d, ctx) {
      eachTile(tile => tile.el.classList.add('dim'));
      for (const w of d.wins || []) {
        let sx = 0, sy = 0, n = 0;
        for (const [r, y] of w.positions || []) {
          const tile = tileAt(r, y); if (!tile) continue;
          tile.el.classList.remove('dim'); tile.el.classList.add('win'); sx += r; sy += y; n++;
        }
        if (n) pop((sx / n + 0.5) / G.reels, (sy / n + 0.5) / G.rows, fmtWin(Math.round(w.win * ctx.bet)));
      }
      ctx.spin = Number(d.spinWin) || 0;
      setWin(Math.round(Math.min(ctx.banked + ctx.spin, ctx.cap) * ctx.bet));
      SFX.win();
      await wait(G.time.win);
      clearMarks();
    },
    async tumble(d) {
      const hit = new Set((d.removed || []).map(([r, y]) => r + ':' + y)), gone = [];
      for (let r = 0; r < G.reels; r++) {
        gone[r] = (cols[r] || []).filter((tile, y) => hit.has(r + ':' + y));
        gone[r].forEach(tile => tile.el.classList.add('gone'));
      }
      await wait(G.time.remove);
      board.style.setProperty('--t', G.time.fall + 'ms');
      for (let r = 0; r < G.reels; r++) {
        const keep = (cols[r] || []).filter(tile => !gone[r].includes(tile));
        const fill = (d.fill && d.fill[r]) || [];           // new symbols for this reel, topmost first
        const fresh = fill.map((sym, i) => { const tile = gone[r].pop() || tileNew(); tileSet(tile, sym); place(tile, r, i - fill.length, true); return tile; });
        gone[r].forEach(tile => tile.el.remove());
        cols[r] = fresh.concat(keep);
      }
      void board.offsetHeight;
      eachTile((tile, r, y) => place(tile, r, y, false));
      await wait(G.time.fall);
    },
    async spinWin(d, ctx) {
      ctx.banked += Number(d.amount) || 0; ctx.spin = 0;
      setWin(Math.round(Math.min(ctx.banked, ctx.cap) * ctx.bet));
      if (S.inFs) status(t('spinWin', { v: fmtWin(Math.round(d.amount * ctx.bet)) }));
    },
    async fsTrigger(d) {
      eachTile(tile => { if ((G.symbols[tile.sym] || {}).scatter) tile.el.classList.add('hot'); });
      SFX.fs();
      setFs(true, t('fs') + ' ' + d.spins);
      await banner(t('fs'), t('fsAward', { n: d.spins }));
      clearMarks();
    },
    async fsSpin(d) {
      skip.stepBoundary();                                   // a press only sped up the previous free spin
      setFs(true, t('fsSpin', { a: d.spin, b: d.of }));
      await wait(G.time.between);
    },
    async fsRetrigger(d) {
      eachTile(tile => { if ((G.symbols[tile.sym] || {}).scatter) tile.el.classList.add('hot'); });
      SFX.fs();
      await banner(t('fsMore', { n: d.add }));
      clearMarks();
    },
    async fsEnd(d, ctx) {
      skip.stepBoundary();
      await banner(t('fsOver'), t('fsTotal', { v: fmtWin(Math.round(d.total * ctx.bet)) }));
      setFs(false);
    },
    async finalWin(d, ctx) { ctx.final = Number(d.amount) || 0; },
  };
  const stateOf = round => (Array.isArray(round && round.state) ? round.state : (round && round.state && round.state.events) || []);
  /** Plays a book's events in order. bet in micro-units; returns {final} (x the bet) from finalWin. */
  async function playEvents(events, bet, mode) {
    const ctx = { bet, banked: 0, spin: 0, final: null, cap: G.MAX_WIN[mode] || Math.max(...Object.values(G.MAX_WIN)) };
    skip.reset(); setFs(false); setWin(0); status('');
    for (const ev of events) {
      const fn = ev && EVENTS[ev.type];
      if (fn) await fn(ev.data || ev, ctx);
    }
    setFs(false);
    return ctx;
  }
  /** The round's win in micro-units: what the RGS says (payout, else payoutMultiplier), not what the animation added up. */
  function roundWin(round, ctx, bet) {
    if (round && Number.isSafeInteger(round.payout)) return round.payout;
    const x = Number(round && round.payoutMultiplier);
    return Math.round((Number.isFinite(x) ? x : (ctx && ctx.final) || 0) * bet);
  }
  function showResult(units) {
    setWin(units);
    if (units > 0) { status(t('won', { v: fmtWin(units) }), 'good'); SFX.big(); } else status(t('noWin'));
  }

  /* ---------------- RGS ---------------- */
  const rgsError = (code, status, message) => Object.assign(new Error(code), { code, status: status || 0, detail: message || '' });
  async function rgs(path, body) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 20000);
    let r, raw = '';
    try {
      r = await fetch(S.rgs + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
      raw = await r.text();
    } catch (e) { throw rgsError(e && e.name === 'AbortError' ? 'ERR_TIMEOUT' : 'ERR_NETWORK'); } finally { clearTimeout(timer); }
    let d = null; try { d = JSON.parse(raw); } catch (e) { d = null; }           // an HTML error page or empty body is not JSON
    if (!d || typeof d !== 'object') d = null;
    const code = d && typeof (d.error || d.code) === 'string' ? (d.error || d.code) : '';
    if (r.status === 423) throw rgsError('ERR_LOCKED', 423);
    if (r.status === 429) throw rgsError('ERR_ACT', 429);
    if (/^ERR_/.test(code)) throw rgsError(code, r.status, d.message);
    if (!r.ok) throw rgsError(d || r.status >= 500 ? 'ERR_GEN' : 'ERR_BAD_REPLY', r.status);
    if (!d) throw rgsError('ERR_BAD_REPLY', r.status);
    return d;
  }
  function setBalance(b) {
    if (b && Number.isSafeInteger(b.amount)) S.balance = b.amount;
    if (b && b.currency) S.currency = K.normalizeCurrency(b.currency, S.currency);
    ui();
  }
  const guard = K.makeBalanceGuard({                       // the one balance check: Space, SPIN, every autoplay round, the bonus buy
    getBalance: () => S.balance, getAmount: () => S.bet, costOf: m => modeOf(m).cost,
    onBlocked: () => { stopAuto(); status(t('low'), 'err'); SFX.no(); },
  });

  /** One paid round. Returns true when it was played to the end. */
  async function play(mode, source) {
    if (!S.ready || S.busy || S.replay) return false;
    if (!guard.check(mode, source)) return false;          // balance < bet x mode cost: nothing is sent
    S.busy = true; ui();
    const began = Date.now(), cost = K.playCost(S.bet, modeOf(mode).cost), bet = S.bet;
    status(t('goodLuck')); setWin(0);
    let res;
    try { res = await rgs('/wallet/play', { sessionID: P.sessionID, amount: bet, mode }); }
    catch (e) { S.busy = false; stopAuto(); ui(); showError(e); return false; }
    S.net -= cost; setBalance(res.balance);
    const round = res.round || {};
    const ctx = await playEvents(stateOf(round), bet, mode);
    const won = roundWin(round, ctx, bet);
    showResult(won); S.net += won;
    let ok = true;
    if (round.active) {                                    // a win keeps the round open: close it. A 0x round is already closed by /wallet/play.
      try { setBalance((await rgs('/wallet/end-round', { sessionID: P.sessionID })).balance); }
      catch (e) { ok = false; stopAuto(); showError(e); }
    }
    const left = minRoundMs() - (Date.now() - began);      // jurisdiction.minimumRoundDuration
    if (left > 0) await new Promise(r => setTimeout(r, left));
    S.busy = false; ui();
    return ok;
  }
  /** jurisdiction.minimumRoundDuration in ms (a small number is taken as seconds). */
  const minRoundMs = () => { const v = S.jur.minimumRoundDuration; return v > 0 && v < 100 ? v * 1000 : v; };

  function pressSpin(source) {
    unlockAudio();
    if (S.replay) { replayPress(); return; }
    if (dialogOpen()) return;
    if (S.busy) { skip.press(S.inFs); root.style.setProperty('--spd', speed()); return; }   // never a second play: only faster
    if (S.auto) return;
    play(G.defaultMode, source);
  }

  /* ---------------- bet levels: from authenticate only ---------------- */
  function nextBet(dir) {
    const lv = S.levels, i = lv.indexOf(S.bet);
    if (i >= 0) return lv[i + dir];                        // undefined at either end: the button stops there
    return dir < 0 ? lv.filter(v => v < S.bet).pop() : lv.find(v => v > S.bet);   // a resumed round's amount that is no longer offered
  }
  function stepBet(dir) {
    if (S.busy || S.auto || !S.ready) return;
    const v = nextBet(dir); if (v == null) return;
    S.bet = v; SFX.click(); ui();
  }

  /* ---------------- autoplay: the first press only opens the settings ---------------- */
  function openAuto() {
    if (S.auto) { stopAuto(); return; }
    if (S.busy || !S.ready || S.jur.disabledAutoplay) return;
    let chosen = 0;
    const body = document.createElement('div');
    body.innerHTML = '<p class="center">' + esc(t('autoText')) + '</p><div class="choices"></div><p class="center disc">' + esc(t('autoNote')) + '</p>';
    const startBtn = { label: t('start'), main: true, disabled: true, onClick: () => { closeDialog(); startAuto(chosen); } };
    for (const n of G.autoplayCounts) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'act'; b.textContent = String(n); b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', () => {
        chosen = n; body.querySelectorAll('.choices .act').forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        $('dlgBtns').querySelector('.main').disabled = false;
      });
      body.querySelector('.choices').appendChild(b);
    }
    openDialog({ title: t('autoTitle'), node: body, small: true, buttons: [startBtn, { label: t('cancel'), onClick: closeDialog }] });
  }
  async function startAuto(n) {
    if (!(n > 0) || S.auto || S.busy) return;
    S.auto = n; ui();
    while (S.auto > 0) {
      if (dialogOpen()) break;
      if (!(await play(G.defaultMode, 'auto'))) break;
      if (S.auto > 0) S.auto--;
      ui();
      if (S.auto > 0) await wait(G.time.between);
    }
    S.auto = 0; ui();
  }
  function stopAuto() { if (S.auto) { S.auto = 0; ui(); } }

  /* ---------------- bonus buy: always a confirmation that states the cost in money ---------------- */
  function openBuy(mode) {
    if (S.busy || S.auto || !S.ready || S.jur.disabledBuyFeature) return;
    const list = buyModes(); if (!list.length) return;
    if (!mode && list.length > 1) {
      const body = document.createElement('div'); body.innerHTML = '<p class="center">' + esc(t('buyPick')) + '</p><div class="choices"></div>';
      for (const m of list) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'act';
        b.textContent = modeLabel(m) + ' ' + fmtBet(K.playCost(S.bet, modeOf(m).cost));
        b.addEventListener('click', () => openBuy(m)); body.querySelector('.choices').appendChild(b);
      }
      openDialog({ title: t('buy'), node: body, small: true, buttons: [{ label: t('cancel'), onClick: closeDialog }] });
      return;
    }
    mode = mode || list[0];
    const x = modeOf(mode).cost, total = K.playCost(S.bet, x), can = guard.canAfford(mode);
    const body = document.createElement('div');
    body.innerHTML = '<p class="center">' + esc(t('buyText', { x })) + '</p><div class="kv">' +
      '<span>' + esc(t('mode')) + '</span><b>' + esc(modeLabel(mode)) + '</b>' +
      '<span>' + esc(t('bet')) + '</span><b>' + esc(fmtBet(S.bet)) + '</b>' +
      '<span>' + esc(t('cost')) + '</span><b>' + esc(K.formatMultiplier(x)) + '</b>' +
      '<span>' + esc(t('total')) + '</span><b>' + esc(fmtBet(total)) + '</b></div>' +
      (can ? '' : '<p class="center" style="color:var(--bad)">' + esc(t('low')) + '</p>');
    openDialog({ title: t('buy'), node: body, small: true, buttons: [
      { label: t('confirm'), main: true, disabled: !can, onClick: () => { closeDialog(); play(mode, 'buy'); } },
      { label: t('cancel'), onClick: closeDialog }] });
  }

  /* ---------------- rules / game info ---------------- */
  function rulesHtml() {
    const soc = S.social, bet = S.bet || K.API, name = esc(G.name), unit = soc ? 'play amount' : 'bet';
    const x = n => Number(n).toLocaleString('en-US') + 'x';
    const list = o => { const k = Object.keys(o).map(Number).sort((a, b) => a - b); return { k, v: k.map(n => o[n]) }; };
    const words = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' or ' + a[a.length - 1] : String(a[0]);
    const fs = list(G.freeSpins), re = list(G.retrigger);
    const fsCounts = fs.k.map((n, i) => i === fs.k.length - 1 ? n + ' or more' : n);
    const reSame = re.v.every(v => v === re.v[0]);
    const wild = Object.values(G.symbols).find(s => s.wild), scat = Object.values(G.symbols).find(s => s.scatter);
    const W = esc(wild.name + ' (' + wild.text + ')'), SC = esc(scat.name + ' (' + scat.text + ')');
    const cards = Object.values(G.symbols).filter(s => s.pays).map(s =>
      '<div class="paycard"><span class="sym' + (s.dark ? ' dark' : '') + '" style="--c:' + esc(s.color) + '">' + esc(s.text) + '</span><dl>' +
      G.PAY_SIZES.map((n, i) => '<dt>' + n + (i === G.PAY_SIZES.length - 1 ? '+' : '') + '</dt><dd>' + esc(fmtWin(Math.round(s.pays[i] * bet))) + '</dd>').join('') + '</dl></div>').join('');
    const modeRows = Object.keys(G.modes).map(m =>
      '<tr><td>' + esc(soc ? G.modes[m].socialLabel : G.modes[m].label) + '</td><td>' + x(G.modes[m].cost) + ' (' + esc(fmtBet(K.playCost(bet, G.modes[m].cost))) + ')</td><td>' +
      esc(G.RTP[m]) + '</td><td>' + x(G.MAX_WIN[m]) + '</td></tr>').join('');
    const buys = buyModes().map(m => '<p><b>' + esc(soc ? G.modes[m].socialLabel : G.modes[m].label) + ' (' + x(G.modes[m].cost) + ' the ' + unit + '):</b> the round starts with ' +
      fs.k[0] + ' to ' + fs.k[fs.k.length - 1] + ' ' + esc(scat.name) + ' symbols on the grid, so the free spins start straight away.' +
      ' It is confirmed in a window that shows the full amount before anything is played.</p>').join('');
    const drop = ['menu'];
    if (S.jur.disabledTurbo) drop.push('turbo');
    if (S.jur.disabledAutoplay) drop.push('auto');
    if (S.jur.disabledSpacebar) drop.push('space');
    if (S.jur.disabledBuyFeature || !buyModes().length) drop.push('buy');
    const add = $('btnFull').hidden ? [] : [['fullscreen', 'Fullscreen', 'Switches full screen on or off.']];
    const controls = K.controlsGuide({ drop, add, title: 'CONTROLS', replace: {
      spin: ['Spin', 'Starts one round at the shown bet. While a round plays, pressing it again only makes the animation faster; during free spins it speeds up the current spin only, never the whole feature.'],
      space: ['Space bar', 'Does the same as the Spin button, and nothing else.'],
      bet: ['Bet − / +', 'Step down or up through the bet amounts that are available. Each button stops at the end of the list.'],
      auto: ['Autoplay (AUTO)', 'Opens the autoplay settings: choose the number of rounds, then press Start. Nothing is played before Start is pressed. While autoplay runs the button shows the rounds left; press it to stop after the current round.'],
      buy: ['Buy bonus', 'Shows what the free spins feature costs at the current bet and asks you to confirm. Nothing is played until Confirm is pressed; Cancel, Close or Escape goes back.'],
      sound: ['Sound', 'Turns every game sound on or off.'],
    } });
    return '<h3>ABOUT</h3><p>' + name + ' is played on a grid of ' + G.reels + ' reels and ' + G.rows + ' rows. Symbols win in clusters, wins cascade, and ' + esc(scat.name) + ' symbols award free spins with sticky wilds.</p>' +
      '<h3>HOW TO WIN</h3><ul><li>A cluster is ' + G.minCluster + ' or more of the same symbol touching each other side by side or one above the other (not diagonally).</li>' +
      '<li>' + W + ' counts as any symbol except ' + SC + ' and can be part of more than one cluster at the same time.</li>' +
      '<li>A cluster wins the amount listed for its symbol and size. Larger clusters win more; a cluster of ' + G.PAY_SIZES[G.PAY_SIZES.length - 1] + ' or more wins the top amount.</li></ul>' +
      '<h3>CASCADES</h3><p>After the clusters of a drop have been added up, their symbols are removed. The symbols above fall into the gaps and new symbols drop in from the top. ' +
      'New clusters win as well, and this repeats until no new cluster forms. All wins of a round are added together.</p>' +
      '<h3>' + (soc ? 'SYMBOL WINS' : 'SYMBOL PAYS') + '</h3><p>Cluster size and win, for the current ' + unit + ' of ' + esc(fmtBet(bet)) + '.</p><div class="paygrid">' + cards + '</div>' +
      '<h3>FREE SPINS</h3><ul><li>When a base game round ends with ' + words(fsCounts) + ' ' + SC + ' symbols on the grid, it awards ' + words(fs.v) + ' free spins.</li>' +
      '<li><b>Sticky wilds:</b> every ' + esc(wild.name) + ' on the grid when a free spin lands is remembered. At the start of each following free spin a ' + esc(wild.name) + ' is placed in that position again, until the free spins end.</li>' +
      '<li><b>Retrigger:</b> a free spin that ends with ' + (reSame ? re.k[0] + ' or more ' + SC + ' symbols awards ' + re.v[0] : words(re.k) + ' ' + SC + ' symbols awards ' + words(re.v)) + ' extra free spins. There is no limit to the number of retriggers.</li>' +
      '<li>Free spins use the ' + unit + ' of the round that started them.</li></ul>' +
      '<h3>MODES</h3><table><tr><th>Mode</th><th>' + (soc ? 'Play amount' : 'Cost') + '</th><th>RTP</th><th>Max win</th></tr>' + modeRows + '</table>' +
      '<p><b>' + esc(soc ? G.modes[G.defaultMode].socialLabel : G.modes[G.defaultMode].label) + ':</b> one round at the selected ' + unit + '.</p>' + buys +
      '<h3>MAXIMUM WIN</h3><p>The most one round can win is ' + x(Math.max(...Object.values(G.MAX_WIN))) + ' the ' + unit + '. When a round reaches it, the round ends at once and that amount is awarded.</p>' +
      '<h3>RETURN TO PLAYER</h3><p>The theoretical return to player (RTP) is ' + Object.keys(G.modes).map(m => esc(G.RTP[m]) + ' in ' + esc(soc ? G.modes[m].socialLabel : G.modes[m].label)).join(' and ') + '.</p>' +
      controls + '<h3>GENERAL</h3>' + K.disclaimerHtml('disc');
  }
  function openRules() {
    const body = document.createElement('div'); body.innerHTML = rulesHtml();
    openDialog({ title: t('rules'), node: body, buttons: [] });
  }

  /* ---------------- dialogs ---------------- */
  const dlg = $('dlg');
  function openDialog({ title, text, node, buttons, small }) {
    $('dlgTitle').textContent = title || '';
    const body = $('dlgBody'); body.replaceChildren(); body.scrollTop = 0;
    if (text) { const p = document.createElement('p'); p.className = 'center'; p.textContent = text; body.appendChild(p); }
    if (node) body.appendChild(node);
    const bar = $('dlgBtns'); bar.replaceChildren();
    for (const b of buttons || []) bar.appendChild(makeBtn(b));
    dlg.querySelector('.ovbox').style.width = small ? 'min(100%, 30em)' : '';
    dlg.hidden = false;
  }
  function makeBtn(b) {
    const el = document.createElement('button'); el.type = 'button'; el.className = 'act' + (b.main ? ' main' : ''); el.textContent = b.label;
    el.disabled = !!b.disabled; el.addEventListener('click', () => b.onClick && b.onClick());
    return el;
  }
  function closeDialog() { dlg.hidden = true; }
  const dialogOpen = () => !dlg.hidden || !$('cover').hidden || K.kitModalOpen(document);
  function showError(e) { SFX.no(); status(errorText(e), 'err'); openDialog({ title: t('error'), text: errorText(e), small: true, buttons: [{ label: t('ok'), main: true, onClick: closeDialog }] }); }
  /** An error the game cannot continue from (no server, no session): plain HTML text over the game, with Reload. */
  function fatal(e) {
    const c = $('cover'); c.classList.add('err'); c.hidden = false;
    $('coverText').textContent = errorText(typeof e === 'string' ? { code: e } : e);
    const btn = makeBtn({ label: t('reload'), main: true, onClick: () => location.reload() });
    $('coverBtns').replaceChildren(btn);
    $('app').classList.remove('loading');
  }

  /* ---------------- what is on screen ---------------- */
  function status(text, cls) { const s = $('status'); s.textContent = text || ''; s.className = cls || ''; }
  function setWin(units) { S.winUnits = units; $('valWin').textContent = fmtWin(units || 0); }
  function ui() {
    const idle = S.ready && !S.busy && !S.auto;
    $('valBalance').textContent = S.balance == null ? '–' : fmtBalance(S.balance);
    $('valBet').textContent = S.bet == null ? '–' : fmtBet(S.bet);
    if (S.winUnits != null) $('valWin').textContent = fmtWin(S.winUnits);
    $('btnBetDown').disabled = !idle || nextBet(-1) == null;
    $('btnBetUp').disabled = !idle || nextBet(1) == null;
    $('btnSpin').disabled = !S.ready || (!!S.auto && !S.busy);
    $('btnBuy').disabled = !idle;
    const a = $('btnAuto'); a.disabled = !S.ready || (S.busy && !S.auto);
    a.textContent = S.auto ? t('stop') + ' ' + S.auto : t('auto'); a.classList.toggle('stop', !!S.auto);
    $('btnTurbo').setAttribute('aria-pressed', String(S.turbo));
    if (S.jur.displayNetPosition) $('chipNet').textContent = t('net') + ' ' + fmtWin(S.net);
  }
  function renderText() {
    $('lblBalance').textContent = t('balance'); $('lblWin').textContent = t('win'); $('lblBet').textContent = t('bet');
    $('btnSpin').textContent = t('spin'); $('btnTurbo').textContent = t('turbo'); $('btnBuy').textContent = t('buy');
    $('btnReplay').textContent = t('again'); $('chipDemo').textContent = t('demo');
    $('btnSound').setAttribute('aria-label', t('sound')); $('btnInfo').setAttribute('aria-label', t('info'));
    $('btnFull').setAttribute('aria-label', t('fullscreen')); $('dlgClose').setAttribute('aria-label', t('close'));
    $('btnBetDown').setAttribute('aria-label', t('betDown')); $('btnBetUp').setAttribute('aria-label', t('betUp'));
    ui();
  }
  function enableSocial() {
    if (S.social) return;
    S.social = true;
    K.enableSocialDom(document);                           // safety net: rewrites any restricted word that still reaches the page
    renderText();
  }
  /** config.jurisdiction from authenticate: switch off what the operator disabled, show what it asks for. */
  function applyJurisdiction(j) {
    j = j || {};
    S.jur = {
      socialCasino: !!j.socialCasino, disabledAutoplay: !!j.disabledAutoplay, disabledSpacebar: !!j.disabledSpacebar,
      disabledBuyFeature: !!j.disabledBuyFeature, disabledTurbo: !!j.disabledTurbo, disabledFullscreen: !!j.disabledFullscreen,
      displayRTP: !!j.displayRTP, displayNetPosition: !!j.displayNetPosition, displaySessionTimer: !!j.displaySessionTimer,
      minimumRoundDuration: Math.max(0, Number(j.minimumRoundDuration) || 0),
    };
    $('btnAuto').hidden = S.jur.disabledAutoplay;
    $('btnBuy').hidden = S.jur.disabledBuyFeature || !buyModes().length;
    $('btnTurbo').hidden = S.jur.disabledTurbo; if (S.jur.disabledTurbo) S.turbo = false;
    $('btnFull').hidden = S.jur.disabledFullscreen || !(root.requestFullscreen && document.fullscreenEnabled);
    $('chipRtp').hidden = !S.jur.displayRTP; $('chipRtp').textContent = 'RTP ' + G.RTP[G.defaultMode];
    $('chipNet').hidden = !S.jur.displayNetPosition;
    $('chipTimer').hidden = !S.jur.displaySessionTimer;
    if (S.jur.displaySessionTimer && !applyJurisdiction.timer) {
      const tick = () => { const s = Math.floor((Date.now() - S.startedAt) / 1000), p = n => String(n).padStart(2, '0'); $('chipTimer').textContent = t('time') + ' ' + p(Math.floor(s / 3600)) + ':' + p(Math.floor(s / 60) % 60) + ':' + p(s % 60); };
      tick(); applyJurisdiction.timer = setInterval(tick, 1000);
    }
  }
  function layout() {
    const w = window.innerWidth, h = window.innerHeight, portrait = h > w;
    root.classList.toggle('portrait', portrait);
    const u = portrait ? Math.min(w / 90, h / 160) : Math.min(w / 160, h / 90);
    const fs = Math.min(24, portrait ? Math.max(11, u * 3.5) : Math.max(9, u * 2.4));
    root.style.setProperty('--fs', fs.toFixed(2) + 'px');
    root.style.setProperty('--reels', G.reels); root.style.setProperty('--rows', G.rows);
    const m = $('mid'), cell = Math.max(8, Math.floor(Math.min((m.clientWidth - 6) / G.reels, (m.clientHeight - 6) / G.rows)));
    root.style.setProperty('--cell', cell + 'px');
    board.style.width = cell * G.reels + 'px'; board.style.height = cell * G.rows + 'px';
  }

  /* ---------------- replay: GET /bet/replay/..., no wallet calls, PLAY then PLAY AGAIN ---------------- */
  let replayCtl = null;
  function startReplay(rp) {
    S.replay = rp; S.currency = rp.currency; S.bet = rp.amount; S.balance = null;
    $('cover').hidden = true; $('app').classList.remove('loading');
    $('replayBar').hidden = false; $('btnReplay').hidden = true;
    replayCtl = K.createReplay({
      params: rp, modeLabel, costOf: m => modeOf(m).cost, onSocial: enableSocial,
      validate: book => { if (!Array.isArray(stateOf(book)) || !stateOf(book).length) throw new Error('empty replay'); },
      onReady: ctl => renderReplay(ctl, null),
      play: book => runReplay(book),                         // the kit's PLAY button
    });
    replayCtl.start();                                       // loading text, then the PLAY window or an error, all as HTML
  }
  function renderReplay(ctl, finalX) {
    const s = ctl.summary, info = $('replayInfo'), cost = s.costMultiplier || 1;
    const rows = [[t('replay'), ''], [t('mode'), s.modeLabel], [t('bet'), fmtBet(s.amount)]];
    if (cost > 1) rows.push([t('multiplier'), K.formatMultiplier(cost)], [t('total'), fmtBet(K.playCost(s.amount, cost))]);
    if (finalX != null) rows.push([t('win'), K.formatMultiplier(finalX)]);
    info.replaceChildren(...rows.map(([k, v]) => { const sp = document.createElement('span'), b = document.createElement('b'); sp.textContent = k + (v ? ' ' : ''); b.textContent = v; sp.appendChild(b); return sp; }));
  }
  async function runReplay(book) {
    if (S.busy) return;
    S.busy = true; $('btnReplay').hidden = true; renderReplay(replayCtl, null);
    const ctx = await playEvents(stateOf(book), S.bet, S.replay.mode);
    const x = Number(book.payoutMultiplier), finalX = Number.isFinite(x) ? x : ctx.final || 0;
    showResult(Math.round(finalX * S.bet));                  // the result stays on screen
    renderReplay(replayCtl, finalX);
    $('btnReplay').hidden = false; S.busy = false;
  }
  function replayPress() {
    if (!replayCtl || !replayCtl.book || dialogOpen()) return;
    if (S.busy) { skip.press(S.inFs); root.style.setProperty('--spd', speed()); return; }
    runReplay(replayCtl.book);
  }

  /* ---------------- an unfinished round after a reload ---------------- */
  async function resume(round) {
    S.busy = true; ui();
    await K.resumeRound({
      round, currency: S.currency, modeLabel: modeLabel(round.mode),
      play: async r => { const ctx = await playEvents(stateOf(r), r.amount, r.mode); showResult(roundWin(r, ctx, r.amount)); },
      showFinal: r => { const won = roundWin(r, null, r.amount); setWin(won); status(t('roundDone', { v: fmtWin(won) }), 'good'); },
      endRound: async () => setBalance((await rgs('/wallet/end-round', { sessionID: P.sessionID })).balance),
      onError: showError,
    });
    S.busy = false; ui();
  }

  /* ---------------- start ---------------- */
  async function start() {
    if (P.device === 'mobile') root.classList.add('device-mobile');
    root.lang = P.lang;
    $('chipDemo').hidden = !P.demo;
    applyJurisdiction({});                                   // defaults until authenticate answers
    layout(); renderText(); idleBoard(); setWin(0);
    if (P.social || K.isSocialCurrency(P.currency)) enableSocial();
    const rp = K.parseReplayParams(location.search);
    if (rp.replay) { startReplay(rp); return; }

    try { S.rgs = K.normalizeRgsUrl(P.rgsUrl); } catch (e) { fatal('ERR_RGS_URL'); return; }
    if (!P.sessionID) { fatal('ERR_SESSION'); return; }
    let auth;
    try { auth = await rgs('/wallet/authenticate', { sessionID: P.sessionID, language: P.lang }); } catch (e) { fatal(e); return; }
    const cfg = auth.config || {};
    setBalance(auth.balance);
    applyJurisdiction(cfg.jurisdiction);
    if (K.isSocialLaunch({ query: location.search, config: cfg, currency: S.currency })) enableSocial();
    // Bet levels: config.minBet / maxBet / stepBet / betLevels, opened on config.defaultBetLevel, or on round.amount when a round is open.
    S.levels = K.betLevels(cfg);
    const restored = K.restoreBet(auth, S.levels);
    if (restored.amount == null) { fatal('ERR_LEVELS'); return; }
    S.bet = restored.amount;
    $('cover').hidden = true; $('app').classList.remove('loading');
    S.ready = true; ui(); layout();
    if (auth.round && auth.round.active) await resume(auth.round);
  }

  /* ---------------- input ---------------- */
  const on = (id, fn) => $(id).addEventListener('click', e => { unlockAudio(); fn(e); });
  on('btnSpin', () => pressSpin('button'));
  on('btnBetDown', () => stepBet(-1));
  on('btnBetUp', () => stepBet(1));
  on('btnAuto', openAuto);
  on('btnBuy', () => openBuy());
  on('btnTurbo', () => { if (S.jur.disabledTurbo) return; S.turbo = !S.turbo; SFX.click(); ui(); });
  on('btnSound', () => { setSound(!S.soundOn); SFX.click(); });
  on('btnInfo', openRules);
  on('btnFull', () => {
    if (S.jur.disabledFullscreen) return;
    try { (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}); } catch (e) { /* not available here */ }
  });
  on('btnReplay', replayPress);
  on('dlgClose', closeDialog);
  dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(); });
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !dlg.hidden) closeDialog(); });
  window.addEventListener('pointerdown', unlockAudio, { passive: true });
  // Space = the SPIN button and nothing else (kit: window listener, preventDefault, never presses a focused button).
  // It is ignored while a dialog is open; while a round plays it can only speed that round up.
  K.installSpaceHandler({ spin: () => pressSpin('space'), canSpin: () => !S.jur.disabledSpacebar && (S.ready || !!S.replay) && !dialogOpen() });
  document.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe($('mid'));

  start();
})();
