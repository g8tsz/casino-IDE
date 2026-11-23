const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../kit/bet.js');
const U = 1e6;

const config = { minBet: 0.1 * U, maxBet: 100 * U, stepBet: 0.1 * U, defaultBetLevel: 1.25 * U,
  betLevels: [1 * U, 1.25 * U, 1.5 * U, 2 * U] };

test('bet levels: betLevels first, else min..max by step, sorted and unique', () => {
  assert.deepEqual(B.betLevels(config), [1 * U, 1.25 * U, 1.5 * U, 2 * U]);
  assert.deepEqual(B.betLevels({ betLevels: [2 * U, 1 * U, 2 * U] }), [1 * U, 2 * U]);
  assert.deepEqual(B.betLevels({ minBet: 1 * U, maxBet: 3 * U, stepBet: 1 * U }), [1 * U, 2 * U, 3 * U]);
  assert.deepEqual(B.betLevels({ betLevels: [0.05 * U, 1 * U, 500 * U], minBet: 0.1 * U, maxBet: 100 * U }), [1 * U]);
  assert.deepEqual(B.betLevels(null), []);
});

test('KR-6: no active round -> defaultBetLevel from authenticate', () => {
  const r = B.restoreBet({ config });
  assert.deepEqual(r, { amount: 1.25 * U, index: 1, source: 'default', mode: null, available: true });
});

test('KR-6: active round -> round.amount (even when the default differs)', () => {
  const r = B.restoreBet({ config, round: { active: true, amount: 2 * U, mode: 'bonus' } });
  assert.equal(r.amount, 2 * U); assert.equal(r.index, 3); assert.equal(r.source, 'round'); assert.equal(r.mode, 'bonus');
});

test('KR-6: active round with a level no longer offered keeps round.amount, index -1', () => {
  const r = B.restoreBet({ config, round: { active: true, amount: 3 * U, mode: 'base' } });
  assert.equal(r.amount, 3 * U); assert.equal(r.index, -1); assert.equal(r.available, false);
});

test('KR-6: a finished round does not override the default', () => {
  assert.equal(B.restoreBet({ config, round: { active: false, amount: 2 * U } }).amount, 1.25 * U);
  assert.equal(B.restoreBet({ config, round: null }).amount, 1.25 * U);
});

test('KR-6: default missing from the list -> nearest level; no default -> lowest', () => {
  assert.equal(B.restoreBet({ config: { ...config, defaultBetLevel: 1.4 * U } }).amount, 1.5 * U);
  assert.equal(B.restoreBet({ config: { betLevels: config.betLevels } }).source, 'first');
  assert.equal(B.restoreBet({ config: {} }).source, 'none');
});

test('KR-6: restore never reads localStorage', () => {
  const saved = globalThis.localStorage;
  let read = false;
  globalThis.localStorage = { getItem() { read = true; return String(2 * U); }, setItem() {} };
  try { assert.equal(B.restoreBet({ config }).amount, 1.25 * U); assert.equal(read, false); }
  finally { globalThis.localStorage = saved; }
});

test('KR-8: canAfford(balance, amount x modeCost)', () => {
  assert.equal(B.canAfford(1 * U, 1 * U, 1), true);
  assert.equal(B.canAfford(1 * U - 1, 1 * U, 1), false);
  assert.equal(B.canAfford(0, 0.1 * U, 1), false);
  assert.equal(B.canAfford(1.24 * U, 1 * U, 1.25), false);         // ante / boost
  assert.equal(B.canAfford(1.25 * U, 1 * U, 1.25), true);
  assert.equal(B.canAfford(99 * U, 1 * U, 100), false);            // bonus buy
  assert.equal(B.canAfford(100 * U, 1 * U, 100), true);
  assert.equal(B.canAfford(10 * U, 1 * U, undefined), true);       // missing cost = 1x
  for (const bad of [[NaN, U, 1], [10 * U, 0, 1], [10 * U, U, 0], [10 * U, U, -2], [10 * U, 1.5, 1], [-1, U, 1], [10 * U, U, 'x']]) {
    assert.equal(B.canAfford(...bad), false, JSON.stringify(bad));
  }
});

test('KR-8: one guard for every entry point; blocked calls report and send nothing', () => {
  const st = { bal: 5 * U, amt: 1 * U }, cost = { base: 1, ante: 1.5, bonus: 100 }, blocked = [];
  const g = B.makeBalanceGuard({ getBalance: () => st.bal, getAmount: () => st.amt, costOf: m => cost[m],
    onBlocked: (msg, info) => blocked.push([msg, info.source, info.need]) });
  assert.equal(g.check('base', 'space'), true);
  assert.equal(g.check('ante', 'button'), true);
  assert.equal(g.check('bonus', 'buy'), false);
  st.bal = 0;
  for (const src of ['space', 'button', 'autoplay']) assert.equal(g.check('base', src), false);
  assert.deepEqual(blocked.map(b => b[1]), ['buy', 'space', 'button', 'autoplay']);
  assert.equal(blocked[0][2], 100 * U);
  assert.match(blocked[0][0], /too low/);
});
