/* Stake kit: bet levels, bet restore (KR-6, #242/#187) and the balance guard (KR-8, #222).
   All amounts are RGS micro-units (integers, 1,000,000 = 1.00).

   Bet restore: after a refresh the bet is round.amount when a round is still active, otherwise
   config.defaultBetLevel. Never localStorage, never "the last bet": Stake rejects a remembered bet.

   Balance guard: ONE check, canAfford(balance, amount, modeCost), used before every /wallet/play:
   Space, the spin button, every autoplay round, every bonus buy and the ante / double-chance mode.
   If it says no, nothing is sent and the player sees a message. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const isUnits = v => Number.isSafeInteger(v) && v > 0;

  /** Sorted, de-duplicated bet levels (units) from authenticate's config: betLevels, else minBet..maxBet by stepBet. */
  function betLevels(config) {
    const c = config || {};
    const min = Number.isSafeInteger(c.minBet) ? c.minBet : null, max = Number.isSafeInteger(c.maxBet) ? c.maxBet : null;
    let lv = Array.isArray(c.betLevels) ? c.betLevels.filter(isUnits) : [];
    if (min !== null) lv = lv.filter(v => v >= min);
    if (max !== null) lv = lv.filter(v => v <= max);
    if (!lv.length && min !== null && max !== null && isUnits(c.stepBet) && max >= min) {
      for (let v = min; v <= max && lv.length < 100000; v += c.stepBet) if (v > 0) lv.push(v);
    }
    return [...new Set(lv)].sort((a, b) => a - b);
  }

  /**
   * The bet to show after authenticate.
   * auth:   the /wallet/authenticate response ({config, round, ...})
   * levels: bet levels in units (default: betLevels(auth.config))
   * Returns {amount, index, source, mode, available}
   *   source 'round'   an active round: amount = round.amount (index -1 if that level is no longer offered:
   *                    show it, play the round out, then let the player pick an available level)
   *   source 'default' config.defaultBetLevel (or the nearest level if the default isn't in the list)
   *   source 'first'   no default sent: the lowest level
   */
  function restoreBet(auth, levels) {
    const a = auth || {};
    const lv = levels || betLevels(a.config);
    const r = a.round;
    if (r && r.active && isUnits(r.amount)) {
      const index = lv.indexOf(r.amount);
      return { amount: r.amount, index, source: 'round', mode: r.mode || null, available: index >= 0 };
    }
    if (!lv.length) return { amount: null, index: -1, source: 'none', mode: null, available: false };
    const def = a.config && a.config.defaultBetLevel;
    if (isUnits(def)) {
      let index = lv.indexOf(def);
      if (index < 0) { index = 0; lv.forEach((v, i) => { if (Math.abs(v - def) < Math.abs(lv[index] - def)) index = i; }); }
      return { amount: lv[index], index, source: 'default', mode: null, available: true };
    }
    return { amount: lv[0], index: 0, source: 'first', mode: null, available: true };
  }

  /** Units a play of `amount` costs in a mode that costs `modeCost`× (ante 1.25/1.5, buys 50-600...). */
  function playCost(amount, modeCost) {
    const c = Number(modeCost == null ? 1 : modeCost);
    if (!isUnits(amount) || !Number.isFinite(c) || c <= 0) return NaN;
    return Math.round(amount * c);
  }
  /** The one balance check. balance and amount in units. Unknown / broken numbers never pass. */
  function canAfford(balance, amount, modeCost) {
    const need = playCost(amount, modeCost);
    return Number.isSafeInteger(balance) && balance >= 0 && Number.isFinite(need) && need <= balance;
  }

  /**
   * A guard bound to the game's state, so every entry point asks the same question.
   *   getBalance()  units   getAmount()  units   costOf(mode)  multiplier
   *   onBlocked(message, info)   show the message (status line / toast); stop autoplay there too
   * guard.check(mode, source) -> true to go ahead; false = blocked, onBlocked was called, send nothing.
   */
  function makeBalanceGuard({ getBalance, getAmount, costOf, onBlocked, message }) {
    const text = message || 'Your balance is too low for this play.';
    return {
      canAfford(mode) { return canAfford(getBalance(), getAmount(), costOf(mode)); },
      need(mode) { return playCost(getAmount(), costOf(mode)); },
      check(mode, source) {
        if (canAfford(getBalance(), getAmount(), costOf(mode))) return true;
        if (onBlocked) onBlocked(text, { mode, source, need: playCost(getAmount(), costOf(mode)), balance: getBalance() });
        return false;
      },
    };
  }

  return { betLevels, restoreBet, playCost, canAfford, makeBalanceGuard };
});
