/* Stake kit: currency formatting (KR-2, KR-3, KR-4).
   - balance and bet: always exactly 2 decimals, in every currency (JPY too: Stake asked for this).
   - wins: exact up to 4 decimals, trailing zeros trimmed to at least 2 (0.125 -> "0.125", 1.5 -> "1.50").
   - crypto codes with more than 4 decimals (BTC: 6) show all of them everywhere, as Engine's table does ("10.000000 BTC").
   - XSC and XEC show as "SC", XGC as "GC", after the number. Social mode never shows "$" or another money symbol.
   - an unknown code never throws (Intl.NumberFormat does on XSC/XGC/XEC): it shows "10.00 ABC".
   Amounts are in currency units (1.25 = 1.25 USD). RGS amounts are integers in micro-units: use fromUnits(). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const API = 1e6;   // RGS amounts: 1,000,000 = 1 currency unit

  // Engine's supported currencies (stake-engine.com/docs/rgs#supported-currencies) plus common extras.
  // decimals = the currency's minor units, for reference: display follows Stake's 2-decimal rule above.
  // after = the symbol goes after the number ("10.00 SC").
  const CURRENCIES = {
    USD: { symbol: '$', decimals: 2 },
    CAD: { symbol: 'CA$', decimals: 2 },
    AUD: { symbol: 'A$', decimals: 2 },
    NZD: { symbol: 'NZ$', decimals: 2 },
    EUR: { symbol: '€', decimals: 2 },
    GBP: { symbol: '£', decimals: 2 },
    JPY: { symbol: '¥', decimals: 0 },
    CNY: { symbol: 'CN¥', decimals: 2 },
    KRW: { symbol: '₩', decimals: 0 },
    INR: { symbol: '₹', decimals: 2 },
    IDR: { symbol: 'Rp', decimals: 0 },
    PHP: { symbol: '₱', decimals: 2 },
    VND: { symbol: '₫', decimals: 0, after: true },
    THB: { symbol: '฿', decimals: 2 },
    MYR: { symbol: 'RM', decimals: 2 },
    SGD: { symbol: 'SG$', decimals: 2 },
    TWD: { symbol: 'NT$', decimals: 2 },
    HKD: { symbol: 'HK$', decimals: 2 },
    BRL: { symbol: 'R$', decimals: 2 },
    MXN: { symbol: 'MX$', decimals: 2 },
    ARS: { symbol: 'ARS', decimals: 2, after: true },
    CLP: { symbol: 'CLP', decimals: 0, after: true },
    PEN: { symbol: 'S/', decimals: 2 },
    COP: { symbol: 'COP', decimals: 2, after: true },
    CRC: { symbol: '₡', decimals: 2 },
    RUB: { symbol: '₽', decimals: 2 },
    UAH: { symbol: '₴', decimals: 2 },
    KZT: { symbol: '₸', decimals: 2 },
    TRY: { symbol: '₺', decimals: 2 },
    PLN: { symbol: 'zł', decimals: 2, after: true },
    CZK: { symbol: 'Kč', decimals: 2, after: true },
    HUF: { symbol: 'Ft', decimals: 2, after: true },
    DKK: { symbol: 'kr', decimals: 2, after: true },
    NOK: { symbol: 'kr', decimals: 2, after: true },
    SEK: { symbol: 'kr', decimals: 2, after: true },
    CHF: { symbol: 'CHF', decimals: 2, after: true },
    ZAR: { symbol: 'R', decimals: 2 },
    NGN: { symbol: '₦', decimals: 2 },
    ILS: { symbol: '₪', decimals: 2 },
    AED: { symbol: 'AED', decimals: 2, after: true },
    SAR: { symbol: 'SAR', decimals: 2, after: true },
    QAR: { symbol: 'QAR', decimals: 2, after: true },
    KWD: { symbol: 'KD', decimals: 3 },
    BHD: { symbol: 'BD', decimals: 3 },
    JOD: { symbol: 'JD', decimals: 3 },
    OMR: { symbol: 'OMR', decimals: 3, after: true },
    TND: { symbol: 'TND', decimals: 3, after: true },
    // crypto: USDT reads like any 2-decimal code; BTC keeps its 6 decimals in balance, bet and wins
    USDT: { symbol: 'USDT', decimals: 2, after: true },
    BTC: { symbol: 'BTC', decimals: 6, after: true, precise: true },
    // social / sweepstakes coins: Stake.us (XSC, XGC) and Stake.eu (XEC, shown as SC)
    XSC: { symbol: 'SC', decimals: 2, after: true, social: true },
    XEC: { symbol: 'SC', decimals: 2, after: true, social: true },
    XGC: { symbol: 'GC', decimals: 2, after: true, social: true },
    SC: { symbol: 'SC', decimals: 2, after: true, social: true },
    GC: { symbol: 'GC', decimals: 2, after: true, social: true },
  };
  const SOCIAL_CODES = ['XSC', 'XGC', 'XEC', 'SC', 'GC'];

  /** A valid upper-case code, or `fallback` (USD) for a missing or malformed one. Never throws. */
  function normalizeCurrency(raw, fallback = 'USD') {
    const code = String(raw == null ? '' : raw).trim().toUpperCase();
    return /^[A-Z]{2,5}$/.test(code) ? code : fallback;
  }
  function isSocialCurrency(code) { return SOCIAL_CODES.includes(normalizeCurrency(code, '')); }

  /** {code, symbol, after, decimals}. Social mode: SC/GC for the coins, the code after the number for anything else. */
  function currencyMeta(code, opts = {}) {
    const c = normalizeCurrency(code);
    const m = CURRENCIES[c];
    if (m && m.social) return { code: c, symbol: m.symbol, after: true, decimals: 2 };
    if (opts.social) return { code: c, symbol: c, after: true, decimals: m ? m.decimals : 2 };   // never "$" in social
    if (m) return { code: c, symbol: m.symbol, after: !!m.after, decimals: m.decimals, precise: !!m.precise };
    return { code: c, symbol: c, after: true, decimals: 2 };
  }
  /** "SC", "GC", "$", "€" … the label the game shows next to amounts. */
  function currencyLabel(code, opts) { return currencyMeta(code, opts).symbol; }

  // ---- exact decimal formatting on integers (no float drift: 0.125 stays 0.125) ----
  function toUnits(amount) {
    const v = Number(amount);
    if (!Number.isFinite(v)) return null;
    return Math.round(v * API);
  }
  function fromUnits(units) { return Number(units) / API; }
  function group(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
  /** units (micro) -> "1,234.50" with `min`..`max` decimals; `floor` truncates instead of rounding. */
  function digits(units, min, max, floor) {
    const neg = units < 0; let u = Math.abs(units);
    const step = Math.pow(10, 6 - max);
    u = floor ? Math.floor(u / step) * step : Math.round(u / step) * step;
    const whole = Math.floor(u / API);
    let frac = String(u % API).padStart(6, '0').slice(0, max);
    while (frac.length > min && frac.endsWith('0')) frac = frac.slice(0, -1);
    return (neg && u ? '-' : '') + group(whole) + (frac ? '.' + frac : '');
  }
  /** Decimals a `precise` currency (BTC) always shows; 0 for every other code (the 2-decimal rule applies). */
  function fine(code, opts) { const m = currencyMeta(code, opts); return m.precise ? Math.min(6, m.decimals) : 0; }
  function attach(num, code, opts) {
    const m = currencyMeta(code, opts);
    if (opts && opts.symbol === false) return num;
    if (m.after) return num + ' ' + m.symbol;
    return num.startsWith('-') ? '-' + m.symbol + num.slice(1) : m.symbol + num;
  }
  /** Balance: exactly 2 decimals in every currency (truncated, so it never shows more than the player has). */
  function formatBalance(amount, code, opts = {}) {
    const u = toUnits(amount); if (u === null) return '–';
    const f = fine(code, opts);
    return attach(f ? digits(u, f, f, true) : digits(u, 2, 2, true), code, opts);
  }
  /** Bet / play amount: exactly 2 decimals. Bet levels are whole cents in practice; sub-cent levels round. */
  function formatBet(amount, code, opts = {}) {
    const u = toUnits(amount); if (u === null) return '–';
    const f = fine(code, opts);
    return attach(f ? digits(u, f, f, false) : digits(u, 2, 2, false), code, opts);
  }
  /** Wins, totals, counters, replay amounts: up to 4 decimals, at least 2. */
  function formatWin(amount, code, opts = {}) {
    const u = toUnits(amount); if (u === null) return '–';
    const f = fine(code, opts);
    return attach(f ? digits(u, f, f, false) : digits(u, 2, 4, false), code, opts);
  }
  /** Same as the three above, from RGS micro-units (integers). kind: 'balance' | 'bet' | 'win'. */
  function formatUnits(units, code, kind = 'win', opts = {}) {
    const f = kind === 'balance' ? formatBalance : kind === 'bet' ? formatBet : formatWin;
    return f(fromUnits(units), code, opts);
  }
  /** A multiplier label: "x1.5", "x25,000", "x0.125" (up to 4 decimals, no trailing zeros). */
  function formatMultiplier(x) {
    const u = toUnits(x); if (u === null) return '–';
    return 'x' + digits(u, 0, 4, false);
  }

  return { API, CURRENCIES, SOCIAL_CODES, normalizeCurrency, isSocialCurrency, currencyMeta, currencyLabel,
    toUnits, fromUnits, formatBalance, formatBet, formatWin, formatUnits, formatMultiplier };
});
