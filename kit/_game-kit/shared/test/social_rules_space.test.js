// Social wording, rules boilerplate, Space handler and the bonus click (no DOM: small fakes).
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../kit/social.js');
const W = require('../kit/sweeps_en.js');
const Ru = require('../kit/rules.js');
const Sp = require('../kit/space.js');
const Bc = require('../kit/bonus_click.js');

const restricted = new RegExp('(^|[^A-Za-z0-9])(' + W.SOCIAL_WORDS.slice().sort((a, b) => b.length - a.length)
  .map(w => w.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/ /g, '[\\s_-]+')).join('|') + ')(?![A-Za-z0-9])', 'i');

test('KR-5: every restricted word and variant has a replacement that is clean', () => {
  for (const w of W.SOCIAL_WORDS) {
    for (const form of [w, w.toUpperCase(), w[0].toUpperCase() + w.slice(1)]) {
      const out = S.socialText(form);
      assert.ok(!restricted.test(out), `${form} -> ${out}`);
    }
  }
});

test('KR-5: Stake\'s exact rewrites', () => {
  assert.equal(S.socialText('Paytable'), 'Wintable');
  assert.equal(S.socialText('BASE BET'), 'BASE PLAY');
  assert.equal(S.socialText('Cost Multiplier'), 'Feature multiplier');
  assert.equal(S.socialText('PAYOUT MULTIPLIER'), 'FINAL MULTIPLIER');
  assert.equal(S.socialText('Bonus buys'), 'Bonus features');
  assert.equal(S.socialText('Total bet: 5'), 'Total play: 5');
  assert.equal(S.socialText('Each bonus costs 100x'), 'Each bonus can be played for 100x');
});

test('KR-5: whole words only, case kept, sentences read', () => {
  assert.equal(S.socialText('between alphabet mistake'), 'between alphabet mistake');
  assert.equal(S.socialText('Place your bets and BET again, bet/s'), 'Join in the game and PLAY again, play/s');
  assert.equal(S.socialText('Auto-Bet'), 'Autoplay');
  assert.equal(S.socialText('BONUS_BUY'), 'BONUS');
  assert.equal(S.socialText("be awarded to player’s accounts"), 'appear in player’s accounts');
  assert.equal(S.socialText(''), '');
  assert.equal(S.socialText(null), null);
});

test('KR-5: a game adds its own sentences first', () => {
  S.addSocialPhrases([['the price is your bet times the bonus cost', 'each bonus can be played for your play amount times its multiplier']]);
  assert.equal(S.socialText('The price is your bet times the bonus cost.'), 'Each bonus can be played for your play amount times its multiplier.');
});

test('social switch: URL, jurisdiction or coin currency', () => {
  assert.equal(S.isSocialLaunch({ query: 'social=true' }), true);
  assert.equal(S.isSocialLaunch({ query: 'social=false' }), false);
  assert.equal(S.isSocialLaunch({ config: { jurisdiction: { socialCasino: true } } }), true);
  assert.equal(S.isSocialLaunch({ currency: 'XEC' }), true);
  S.setSocialEnabled(false); assert.equal(S.say('bet'), 'bet');
  S.setSocialEnabled(true); assert.equal(S.say('bet'), 'play'); S.setSocialEnabled(false);
});

test('KR-16: disclaimer carries every template point', () => {
  const pts = [/malfunction\s+voids/i, /internet\s+connection/i, /reload\s+the\s+game/i, /expected\s+return/i,
    /illustrative\s+purposes/i, /remote\s+game\s+server/i, /TM and © \d{4} Engine/];
  for (const p of pts) assert.match(Ru.DISCLAIMER, p);
  assert.match(Ru.disclaimerHtml(), /^<p class="disc">Malfunction/);
});

test('KR-17: controls guide covers Space, spin, bonus click, and can be tailored', () => {
  const html = Ru.controlsGuide({ drop: ['buy'], add: [['ante', 'Double chance', 'Doubles the chance of the bonus for 1.5x the bet.']] });
  assert.match(html, /Space bar/); assert.match(html, /only finishes the current step/);
  assert.ok(!html.includes('data-control="buy"')); assert.match(html, /data-control="ante"/);
  assert.throws(() => Ru.controlsGuide({ add: [['x', 'X', '']] }), /needs a name and a text/);
});

// --- Space: a fake window / document is enough to drive the handler
function fakeEnv() {
  const listeners = {}; const docL = {};
  const win = { addEventListener: (t, f, c) => (listeners[t + (c ? ':c' : '')] = f), removeEventListener: (t, f, c) => delete listeners[t + (c ? ':c' : '')] };
  const doc = { body: { tagName: 'BODY', nodeType: 1 }, activeElement: null, addEventListener: (t, f) => (docL[t] = f), removeEventListener: t => delete docL[t] };
  doc.activeElement = doc.body;
  const key = (type, target, extra = {}) => {
    const e = { type, code: 'Space', key: ' ', target, repeat: false, prevented: false, preventDefault() { this.prevented = true; }, ...extra };
    listeners[type + ':c'](e); return e;
  };
  return { win, doc, key, listeners, docL };
}
const button = (blurred = []) => ({ tagName: 'BUTTON', nodeType: 1, blur() { blurred.push(this); } });

test('KR-1: Space spins once per press, never activates the focused button', () => {
  const env = fakeEnv(); let spins = 0, can = true; const blurred = [];
  Sp.installSpaceHandler({ target: env.win, doc: env.doc, spin: () => spins++, canSpin: () => can });
  const menuBtn = button(blurred); env.doc.activeElement = menuBtn;
  const d = env.key('keydown', menuBtn); const u = env.key('keyup', menuBtn);
  assert.equal(spins, 1); assert.ok(d.prevented && u.prevented); assert.deepEqual(blurred, [menuBtn]);
  env.key('keydown', env.doc.body, { repeat: true }); assert.equal(spins, 1);            // auto-repeat
  env.key('keydown', env.doc.body); env.key('keydown', env.doc.body); assert.equal(spins, 2);   // held without keyup
  env.key('keyup', env.doc.body);
  can = false; const e = env.key('keydown', menuBtn); env.key('keyup', menuBtn);
  assert.equal(spins, 2); assert.ok(e.prevented);                                         // dialog open: nothing, not even the button
});

test('KR-1: Space types in text fields; other keys untouched', () => {
  const env = fakeEnv(); let spins = 0;
  Sp.installSpaceHandler({ target: env.win, doc: env.doc, spin: () => spins++, canSpin: () => true });
  const input = { tagName: 'INPUT', type: 'number', nodeType: 1 };
  const e = env.key('keydown', input); assert.equal(e.prevented, false); assert.equal(spins, 0);
  const ta = { tagName: 'TEXTAREA', nodeType: 1 }; assert.equal(env.key('keydown', ta).prevented, false);
  const cb = { tagName: 'INPUT', type: 'checkbox', nodeType: 1 }; assert.equal(env.key('keydown', cb).prevented, true);
  env.key('keyup', cb);
  const ent = env.key('keydown', env.doc.body, { code: 'Enter', key: 'Enter' }); assert.equal(ent.prevented, false);
  assert.equal(spins, 1);
});

test('KR-1: clicked buttons lose focus (mouse), keyboard activation keeps it', async () => {
  const env = fakeEnv(); const blurred = [];
  Sp.installSpaceHandler({ target: env.win, doc: env.doc, spin() {}, canSpin: () => true });
  const b = button(blurred); b.closest = () => b;
  env.doc.activeElement = b; env.docL.click({ target: b, detail: 1 }); await Promise.resolve();
  assert.deepEqual(blurred, [b]);
  env.docL.click({ target: b, detail: 0 }); await Promise.resolve(); assert.equal(blurred.length, 1);
});

test('KR-19: a press in a bonus speeds the current step only', () => {
  const k = Bc.createStepSkip();
  assert.equal(k.press(true), 'step'); assert.equal(k.speed(1), 4);
  assert.equal(k.stepBoundary(), true); assert.equal(k.speed(1), 1);       // next free spin at normal speed
  assert.equal(k.stepBoundary(), false);
  assert.equal(k.press(false), 'round'); assert.equal(k.speed(1), 4); k.stepBoundary(); assert.equal(k.speed(1), 4);
  k.reset(); assert.equal(k.speed(1.6), 1.6);
});
