/* Stake kit: replay mode (KR-12, #171-174, #243, #188).
   URL: ?replay=true&game=..&version=..&mode=..&event=..&rgs_url=..[&currency=..&amount=..&lang=..&social=..]
   - loads GET {rgs_url}/bet/replay/{game}/{version}/{mode}/{event}, with a loading message
   - start modal with PLAY: mode, bet amount, feature multiplier (costMultiplier), real cost (amount x multiplier)
   - the game plays the book exactly as dealt; then the end modal: final multiplier, win, PLAY AGAIN
   - currency / amount / lang / social applied, with defaults when missing or invalid (USD, 1.00, en)
   - bet UI, balance and autoplay hidden; no wallet or session calls (blocked here as a safety net)
   - a 404 or failed fetch shows an error, never a blank screen; fits Popout S (400x225); social wording
   Needs: modal.js, currency.js, social.js (sweeps_en.js). */
(function (root, factory) {
  const K = typeof module === 'object' && module.exports
    ? Object.assign({}, require('./modal.js'), require('./currency.js'), require('./social.js')) : root.StakeKit;
  const api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (K) {
  const API = 1e6;
  const kitError = (code, message) => Object.assign(new Error(code), { code, rgs: { code, message } });

  /** Normalises rgs_url to an origin. https only (http allowed for localhost / 127.0.0.1). Throws ERR_RGS_URL. */
  function normalizeRgsUrl(raw) {
    let s = String(raw == null ? '' : raw).trim();
    if (!s) throw kitError('ERR_RGS_URL', 'Missing rgs_url');
    try { if (s.includes('%')) s = decodeURIComponent(s); } catch (e) { throw kitError('ERR_RGS_URL', 'Invalid rgs_url'); }
    let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'https://' + s); } catch (e) { throw kitError('ERR_RGS_URL', 'Invalid rgs_url'); }
    const local = u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if ((u.protocol !== 'https:' && !local) || u.username || u.password || !u.hostname) throw kitError('ERR_RGS_URL', 'Invalid rgs_url');
    return u.origin;
  }

  /**
   * Reads the replay parameters. Never throws: bad optional values fall back to defaults and are listed in `invalid`.
   * Returns {replay, complete, missing[], invalid[], game, version, mode, event, rgsUrl, currency, currencyGiven,
   *          amount (units), amountGiven, lang, social}
   */
  function parseReplayParams(search) {
    const q = typeof search === 'string' ? new URLSearchParams(search) : search;
    const get = k => { const v = q.get(k); return v == null ? '' : String(v).trim(); };
    const replay = get('replay').toLowerCase() === 'true';
    const req = { game: get('game'), version: get('version'), mode: get('mode'), event: get('event'), rgsUrl: get('rgs_url') };
    const missing = Object.entries({ game: req.game, version: req.version, mode: req.mode, event: req.event, rgs_url: req.rgsUrl })
      .filter(([, v]) => !v).map(([k]) => k);
    const invalid = [];
    // currency: any 2-5 letter code (unknown codes still display as the code); otherwise USD
    const rawCur = get('currency');
    let currency = 'USD', currencyGiven = false;
    if (rawCur) { if (/^[A-Za-z]{2,5}$/.test(rawCur)) { currency = rawCur.toUpperCase(); currencyGiven = true; } else invalid.push('currency'); }
    // amount: micro-units, a positive integer (10000 = 0.01); otherwise 1.00
    const rawAmt = get('amount');
    let amount = API, amountGiven = false;
    if (rawAmt) {
      const n = /^\d+$/.test(rawAmt) ? Number(rawAmt) : NaN;
      if (Number.isSafeInteger(n) && n > 0) { amount = n; amountGiven = true; } else invalid.push('amount');
    }
    // lang: the game is English-only in social mode; any unknown language falls back to English
    const rawLang = get('lang');
    let lang = /^[a-z]{2,3}([-_][A-Za-z]{2,4})?$/i.test(rawLang) ? rawLang.toLowerCase() : 'en';
    if (rawLang && lang === 'en' && !/^en/i.test(rawLang)) invalid.push('lang');
    const social = get('social').toLowerCase() === 'true' || ['XSC', 'XGC', 'XEC', 'SC', 'GC'].includes(currency);
    if (social) lang = 'en';
    if (req.mode && !/^[A-Za-z0-9_.-]{1,64}$/.test(req.mode)) invalid.push('mode');
    if (req.event && !/^[A-Za-z0-9_.-]{1,64}$/.test(req.event)) invalid.push('event');
    return { replay, complete: replay && !missing.length, missing, invalid, ...req, currency, currencyGiven, amount, amountGiven, lang, social };
  }

  /** "/bet/replay/{game}/{version}/{mode}/{event}" (each part URL-encoded). */
  function replayPath(p) {
    return '/bet/replay/' + [p.game, p.version, p.mode, p.event].map(encodeURIComponent).join('/');
  }

  /** GET the replay book. Errors: NOT_FOUND (404), ERR_NETWORK, ERR_RGS_URL, ERR_VAL (not JSON / no state). */
  async function fetchReplay(p, fetchImpl) {
    const f = fetchImpl || (typeof fetch !== 'undefined' ? fetch : null);
    const url = normalizeRgsUrl(p.rgsUrl) + replayPath(p);
    let r;
    try { r = await f(url, { method: 'GET' }); } catch (e) { throw kitError('ERR_NETWORK', 'Unable to reach the game server'); }
    if (r.status === 404) throw kitError('NOT_FOUND', 'Replay event not found');
    let d = null;
    try { d = await r.json(); } catch (e) { d = null; }
    if (!r.ok) throw kitError((d && (d.code || d.error)) || 'ERR_GEN', (d && d.message) || 'Replay could not be loaded');
    if (!d || typeof d !== 'object') throw kitError('ERR_VAL', 'Replay data is not valid');
    return d;
  }

  /** The book's cost multiplier: costMultiplier from the response, else the mode's cost. */
  function costMultiplierOf(book, modeCost) {
    const c = Number(book && (book.costMultiplier ?? book.cost));
    if (Number.isFinite(c) && c > 0) return c;
    const m = Number(modeCost);
    return Number.isFinite(m) && m > 0 ? m : 1;
  }

  /**
   * Rows for the replay modal. stage 'start' or 'end'.
   * {amount (units), currency, social, modeLabel, costMultiplier, finalMultiplier (x)}
   */
  function replaySummary(o, stage) {
    const tx = t => o.social ? K.socialText(t) : t;
    const fmt = { social: !!o.social }, bet = o.amount / API, cost = o.costMultiplier || 1;
    const rows = [[tx('MODE'), tx(o.modeLabel || '')], [tx('BET AMOUNT'), K.formatBet(bet, o.currency, fmt)],
      [tx('FEATURE MULTIPLIER'), K.formatMultiplier(cost)], [tx('REAL COST'), K.formatBet(bet * cost, o.currency, fmt)]];
    if (stage === 'end') rows.push([tx('FINAL MULTIPLIER'), K.formatMultiplier(o.finalMultiplier || 0)],
      [tx('WIN'), K.formatWin(bet * (o.finalMultiplier || 0), o.currency, fmt)]);
    return rows;
  }

  /** Stops /wallet/* and /session calls while a replay runs (the mock flags any as #171). Returns undo(). */
  function blockWalletCalls(win) {
    win = win || (typeof window !== 'undefined' ? window : null);
    if (!win || !win.fetch || win.fetch.__kitReplay) return () => {};
    const orig = win.fetch;
    const wrapped = function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (/\/wallet\/|\/session\b/.test(url)) return Promise.reject(kitError('ERR_REPLAY', 'No wallet calls in replay mode'));
      return orig.apply(this, arguments);
    };
    wrapped.__kitReplay = true; win.fetch = wrapped;
    return () => { win.fetch = orig; };
  }

  const HIDE_CSS = 'html.kit-replay [data-kit-bet]{visibility:hidden!important;pointer-events:none!important}';
  /** Hides every element marked data-kit-bet (bet bar amount, arrows, balance, autoplay, buy, ante...) and any extra selectors. */
  function hideBetUi(doc, selectors) {
    doc = doc || document;
    doc.documentElement.classList.add('kit-replay');
    for (const el of doc.querySelectorAll((selectors || []).join(',') || '[data-kit-bet]')) {
      el.setAttribute('data-kit-bet', '');
      if ('disabled' in el) el.disabled = true;
      el.setAttribute('aria-hidden', 'true'); el.tabIndex = -1;
    }
    if (!doc.getElementById('kit-replay-css')) {
      const st = doc.createElement('style'); st.id = 'kit-replay-css'; st.textContent = HIDE_CSS; doc.head.appendChild(st);
    }
  }

  /**
   * The whole replay flow. The game supplies:
   *   modeLabel(mode)         the mode's player-facing name
   *   costOf(mode)            the mode's cost multiplier (used when the response has no costMultiplier)
   *   finalMultiplier(book)   the round's final multiplier in x (e.g. from the book's finalWin / payoutMultiplier)
   *   validate(book)          optional: throw if the book can't be played
   *   play(book, {amount, mode, currency, social})  plays the round exactly as dealt; call ctl.finished() at the end
   *   onSocial()              optional: switch the game into social mode
   *   hide: [selectors]       bet UI to hide, plus anything marked data-kit-bet
   *   onLoading(text) / onError(text)   optional: mirror the status in the game's own loader
   *   onReady(ctl)            optional: the book loaded and checked
   *   autoShow                default true; false = the game shows its intro first, then calls ctl.showStart()
   *                           (errors then go to onError only)
   * Returns {params, start(), finished(), modal, book}.
   */
  function createReplay(o) {
    const doc = o.doc || document;
    const p = o.params || parseReplayParams(o.search != null ? o.search : (typeof location !== 'undefined' ? location.search : ''));
    const tx = t => p.social ? K.socialText(t) : t;
    const modal = K.createModal({ doc, id: 'kitReplay', label: 'Replay' });
    const ctl = { params: p, modal, book: null, summary: null, played: false };
    const fail = msg => {
      const text = tx(msg);
      ctl.error = text;
      if (o.onError) o.onError(text);
      if (o.autoShow !== false || !o.onError) modal.show({ title: tx('REPLAY'), text, error: true, buttons: [] });
    };
    const play = () => {
      modal.hide(); ctl.played = true;
      o.play(ctl.book, { amount: p.amount, bet: p.amount / API, mode: p.mode, currency: p.currency, social: p.social });
    };
    /** The start modal (PLAY). With autoShow:false the game calls this itself, e.g. after its intro screen. */
    ctl.showStart = () => {
      if (!ctl.book) return;
      modal.show({ title: tx('REPLAY'), rows: replaySummary(ctl.summary, ctl.played ? 'end' : 'start'),
        buttons: [{ label: tx(ctl.played ? 'PLAY AGAIN' : 'PLAY'), id: ctl.played ? 'kitReplayAgain' : 'kitReplayPlay', onClick: play }] });
    };
    ctl.finished = () => {
      modal.show({ title: tx('REPLAY'), rows: replaySummary(ctl.summary, 'end'),
        buttons: [{ label: tx('PLAY AGAIN'), id: 'kitReplayAgain', onClick: play }] });
    };
    ctl.start = async () => {
      if (!p.complete) { fail(p.replay ? 'Incomplete replay link (missing ' + p.missing.join(', ') + ').' : 'Not a replay link.'); return ctl; }
      ctl.unblock = blockWalletCalls(o.win);
      hideBetUi(doc, o.hide);
      if (p.social) { if (K.enableSocialDom) K.enableSocialDom(doc); if (o.onSocial) o.onSocial(); }
      if (o.onLoading) o.onLoading(tx('Loading replay…'));
      if (o.autoShow !== false) modal.show({ title: tx('REPLAY'), text: tx('Loading replay…'), buttons: [] });
      try {
        const book = await fetchReplay(p, o.fetch);
        if (o.validate) o.validate(book);
        ctl.book = book;
        ctl.summary = { amount: p.amount, currency: p.currency, social: p.social,
          modeLabel: o.modeLabel ? o.modeLabel(p.mode) : p.mode.toUpperCase(),
          costMultiplier: costMultiplierOf(book, o.costOf && o.costOf(p.mode)),
          finalMultiplier: o.finalMultiplier ? o.finalMultiplier(book) : Number(book.payoutMultiplier) || 0 };
        if (o.autoShow !== false) ctl.showStart();
        if (o.onReady) o.onReady(ctl);
      } catch (e) {
        const code = (e && e.code) || '';
        fail(code === 'NOT_FOUND' ? 'This replay could not be found.' : code === 'ERR_RGS_URL' ? 'Invalid game server URL.'
          : code === 'ERR_NETWORK' ? 'Unable to reach the game server. Check the connection and reload.' : 'This replay could not be loaded.');
      }
      return ctl;
    };
    /** Space / spin button in replay: start or play again, never a wallet call. */
    ctl.spin = () => { if (!ctl.book) return; if (!modal.isOpen() && ctl.played) return; play(); };
    return ctl;
  }

  return { normalizeRgsUrl, parseReplayParams, replayPath, fetchReplay, costMultiplierOf, replaySummary, blockWalletCalls, hideBetUi, createReplay };
});
