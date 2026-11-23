// node --test _game-kit/shared/test
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../kit/currency.js');

test('KR-2: balance and bet always show exactly 2 decimals', () => {
  assert.equal(C.formatBalance(1000, 'USD'), '$1,000.00');
  assert.equal(C.formatBalance(12.3456, 'USD'), '$12.34');          // truncated: never more than the player has
  assert.equal(C.formatBet(0.1, 'EUR'), '€0.10');
  assert.equal(C.formatBet(1.25, 'USD'), '$1.25');
  assert.equal(C.formatBalance(100, 'JPY'), '¥100.00');             // "regardless of the selected currency"
  assert.equal(C.formatBet(5, 'KWD'), 'KD5.00');
  assert.equal(C.formatBalance(1234567.891, 'IDR'), 'Rp1,234,567.89');
});

test('KR-2: wins are exact up to 4 decimals, at least 2', () => {
  assert.equal(C.formatWin(0.125, 'USD'), '$0.125');
  assert.equal(C.formatWin(1.5, 'USD'), '$1.50');
  assert.equal(C.formatWin(2, 'USD'), '$2.00');
  assert.equal(C.formatWin(0.0125, 'USD'), '$0.0125');
  assert.equal(C.formatWin(0.00125, 'USD'), '$0.0013');             // past 4 decimals: rounded at the 4th
  assert.equal(C.formatWin(0.1 + 0.2, 'USD'), '$0.30');             // float noise does not leak
  assert.equal(C.formatWin(12500.5, 'EUR'), '€12,500.50');
  assert.equal(C.formatWin(0, 'USD'), '$0.00');
  assert.equal(C.formatWin(0.125, 'JPY'), '¥0.125');
});

test('KR-3/4: social coins show SC / GC after the number, XEC is SC', () => {
  assert.equal(C.formatBalance(10, 'XSC'), '10.00 SC');
  assert.equal(C.formatBalance(10, 'XGC'), '10.00 GC');
  assert.equal(C.formatBalance(10, 'XEC'), '10.00 SC');
  assert.equal(C.formatWin(0.125, 'XEC'), '0.125 SC');
  assert.equal(C.currencyLabel('xsc'), 'SC');
  assert.ok(C.isSocialCurrency('XEC') && C.isSocialCurrency('xgc') && !C.isSocialCurrency('USD'));
});

test('KR-3: never "$" in social mode, whatever the currency', () => {
  for (const code of ['USD', 'CAD', 'MXN', 'XSC', 'XGC', 'XEC', 'AUD']) {
    for (const f of [C.formatBalance, C.formatBet, C.formatWin]) {
      assert.ok(!f(12.5, code, { social: true }).includes('$'), code + ' ' + f.name);
    }
  }
  assert.equal(C.formatBet(1, 'USD', { social: true }), '1.00 USD');
});

test('KR-3: every code in the map formats, unknown and bad codes never throw', () => {
  for (const code of Object.keys(C.CURRENCIES)) {
    const s = C.formatWin(1234.5, code);
    assert.match(s, /1,234\.50/, code);
  }
  assert.equal(C.formatBet(3, 'ABC'), '3.00 ABC');
  assert.equal(C.formatBet(3, ''), '$3.00');                        // missing -> USD
  assert.equal(C.formatBet(3, '<script>'), '$3.00');
  assert.equal(C.formatBet(NaN, 'USD'), '–');
  assert.equal(C.normalizeCurrency('eur'), 'EUR');
});

test('Engine test currencies load with the right symbol', () => {
  const want = { USD: '$1.00', EUR: '€1.00', GBP: '£1.00', CAD: 'CA$1.00', JPY: '¥1.00', BRL: 'R$1.00', MXN: 'MX$1.00',
    INR: '₹1.00', KRW: '₩1.00', TRY: '₺1.00', PHP: '₱1.00', IDR: 'Rp1.00', AUD: 'A$1.00', PLN: '1.00 zł' };
  for (const [code, s] of Object.entries(want)) assert.equal(C.formatBet(1, code), s, code);
});

test('units helpers and multipliers', () => {
  assert.equal(C.formatUnits(125000, 'USD', 'win'), '$0.125');
  assert.equal(C.formatUnits(125000, 'USD', 'balance'), '$0.12');
  assert.equal(C.formatUnits(1250000, 'USD', 'bet'), '$1.25');
  assert.equal(C.formatMultiplier(250), 'x250');
  assert.equal(C.formatMultiplier(1.5), 'x1.5');
  assert.equal(C.formatMultiplier(25000), 'x25,000');
  assert.equal(C.formatMultiplier(0.125), 'x0.125');
  assert.equal(C.formatBalance(-5, 'USD'), '-$5.00');
});

test('BTC keeps 6 decimals, USDT reads as a 2-decimal code', () => {
  const K = require('../kit/currency.js');
  assert.strictEqual(K.formatBet(10, 'BTC'), '10.000000 BTC');
  assert.strictEqual(K.formatBalance(0.000015, 'BTC'), '0.000015 BTC');
  assert.strictEqual(K.formatWin(0.000001, 'BTC'), '0.000001 BTC');
  assert.strictEqual(K.formatBet(10, 'USDT'), '10.00 USDT');
  assert.strictEqual(K.formatBet(10, 'USD'), '$10.00');
});
