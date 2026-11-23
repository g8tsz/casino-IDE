const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../kit/replay.js');

const base = 'replay=true&game=claw_machine_frenzy&version=3&mode=grab&event=57189&rgs_url=rgs.example.com';

test('KR-12: complete link with defaults (USD, 1.00, en)', () => {
  const p = R.parseReplayParams('?' + base);
  assert.equal(p.replay, true); assert.equal(p.complete, true); assert.deepEqual(p.missing, []);
  assert.equal(p.game, 'claw_machine_frenzy'); assert.equal(p.version, '3'); assert.equal(p.mode, 'grab'); assert.equal(p.event, '57189');
  assert.equal(p.currency, 'USD'); assert.equal(p.currencyGiven, false);
  assert.equal(p.amount, 1e6); assert.equal(p.amountGiven, false);
  assert.equal(p.lang, 'en'); assert.equal(p.social, false); assert.deepEqual(p.invalid, []);
});

test('KR-12: optional currency, amount, lang applied', () => {
  const p = R.parseReplayParams(base + '&currency=eur&amount=10000&lang=de');
  assert.equal(p.currency, 'EUR'); assert.equal(p.amount, 10000); assert.equal(p.lang, 'de');
});

test('KR-12: invalid optional values fall back, never throw', () => {
  const p = R.parseReplayParams(base + '&currency=$$&amount=-5&lang=<x>');
  assert.equal(p.currency, 'USD'); assert.equal(p.amount, 1e6); assert.equal(p.lang, 'en');
  assert.deepEqual(p.invalid.sort(), ['amount', 'currency', 'lang']);
  assert.equal(R.parseReplayParams(base + '&amount=1.5').amount, 1e6);
  assert.equal(R.parseReplayParams(base + '&amount=0').amount, 1e6);
  assert.equal(R.parseReplayParams(base + '&amount=99999999999999999999').amount, 1e6);
  assert.equal(R.parseReplayParams(base + '&currency=').currency, 'USD');
  assert.equal(R.parseReplayParams(base + '&lang=xx').lang, 'xx');   // unknown language: the game shows English
});

test('KR-12: social from the flag or a social currency, always English', () => {
  assert.equal(R.parseReplayParams(base + '&social=true&lang=fr').social, true);
  assert.equal(R.parseReplayParams(base + '&social=true&lang=fr').lang, 'en');
  assert.equal(R.parseReplayParams(base + '&currency=XEC').social, true);
  assert.equal(R.parseReplayParams(base + '&social=false').social, false);
});

test('KR-12: missing required parts are listed; not a replay without replay=true', () => {
  const p = R.parseReplayParams('replay=true&game=g&mode=base&rgs_url=x.com');
  assert.equal(p.complete, false); assert.deepEqual(p.missing, ['version', 'event']);
  assert.equal(R.parseReplayParams('sessionID=abc&rgs_url=x.com').replay, false);
  assert.equal(R.parseReplayParams(new URLSearchParams(base)).complete, true);
});

test('replay path is encoded; rgs_url normalised to https', () => {
  const p = R.parseReplayParams(base);
  assert.equal(R.replayPath(p), '/bet/replay/claw_machine_frenzy/3/grab/57189');
  assert.equal(R.replayPath({ game: 'a b', version: '1', mode: 'x/y', event: '2' }), '/bet/replay/a%20b/1/x%2Fy/2');
  assert.equal(R.normalizeRgsUrl('rgs.example.com/'), 'https://rgs.example.com');
  assert.equal(R.normalizeRgsUrl('http://localhost:8787'), 'http://localhost:8787');
  assert.equal(R.normalizeRgsUrl('https%3A%2F%2Frgs.example.com'), 'https://rgs.example.com');
  assert.throws(() => R.normalizeRgsUrl('http://evil.example.com'), /ERR_RGS_URL/);
  assert.throws(() => R.normalizeRgsUrl(''), /ERR_RGS_URL/);
});

test('fetchReplay: 404 -> NOT_FOUND, network -> ERR_NETWORK, ok -> book', async () => {
  const p = R.parseReplayParams(base);
  const ok = async url => ({ status: 200, ok: true, json: async () => ({ url, payoutMultiplier: 2, costMultiplier: 1, state: [] }) });
  const d = await R.fetchReplay(p, ok);
  assert.equal(d.url, 'https://rgs.example.com/bet/replay/claw_machine_frenzy/3/grab/57189');
  await assert.rejects(R.fetchReplay(p, async () => ({ status: 404, ok: false, json: async () => ({}) })), e => e.code === 'NOT_FOUND');
  await assert.rejects(R.fetchReplay(p, async () => { throw new Error('offline'); }), e => e.code === 'ERR_NETWORK');
  await assert.rejects(R.fetchReplay(p, async () => ({ status: 200, ok: true, json: async () => { throw new Error('html'); } })), e => e.code === 'ERR_VAL');
});

test('KR-12: summary shows mode, amount, feature multiplier, real cost; end adds final multiplier and win', () => {
  const o = { amount: 10000, currency: 'USD', social: false, modeLabel: 'PRIZE WALL', costMultiplier: 50, finalMultiplier: 12.5 };
  assert.deepEqual(R.replaySummary(o, 'start'), [['MODE', 'PRIZE WALL'], ['BET AMOUNT', '$0.01'], ['FEATURE MULTIPLIER', 'x50'], ['REAL COST', '$0.50']]);
  const end = R.replaySummary(o, 'end');
  assert.deepEqual(end.slice(4), [['FINAL MULTIPLIER', 'x12.5'], ['WIN', '$0.125']]);   // KR-2: tiny amount not rounded away
});

test('KR-12 / #188: social summary has no restricted words and no "$"', () => {
  const S = require('../kit/sweeps_en.js');
  const words = new RegExp('(^|[^a-z0-9])(' + S.SOCIAL_WORDS.map(w => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')).join('|') + ')(?![a-z0-9])', 'i');
  const o = { amount: 1e6, currency: 'XSC', social: true, modeLabel: 'BONUS', costMultiplier: 250, finalMultiplier: 3 };
  const rows = R.replaySummary(o, 'end').flat();
  for (const s of rows) { assert.ok(!words.test(s), s); assert.ok(!s.includes('$'), s); }
  assert.ok(rows.includes('250.00 SC'));
  assert.ok(rows.includes('FEATURE MULTIPLIER') && rows.includes('FINAL MULTIPLIER') && rows.includes('TOTAL PLAY'));
});

test('costMultiplierOf prefers the response, then the mode cost', () => {
  assert.equal(R.costMultiplierOf({ costMultiplier: 100 }, 1), 100);
  assert.equal(R.costMultiplierOf({}, 1.25), 1.25);
  assert.equal(R.costMultiplierOf(null, undefined), 1);
});

test('blockWalletCalls stops wallet requests, lets the replay fetch through', async () => {
  const calls = []; const win = { fetch: async u => { calls.push(u); return { ok: true }; } };
  const undo = R.blockWalletCalls(win);
  await win.fetch('https://rgs/bet/replay/a/1/b/2');
  await assert.rejects(win.fetch('https://rgs/wallet/play'), e => e.code === 'ERR_REPLAY');
  await assert.rejects(win.fetch('https://rgs/wallet/authenticate'));
  assert.deepEqual(calls, ['https://rgs/bet/replay/a/1/b/2']);
  undo(); await win.fetch('https://rgs/wallet/balance'); assert.equal(calls.length, 2);
});
