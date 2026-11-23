/* Stake kit: unfinished round after a refresh (KR-7, #187).
   Stake: "there should be no instance where a Bonus round is lost after a refresh, so ... the pop-up is ... advised."
   On authenticate with round.active, ask: RESUME plays the round from round.state exactly as it was dealt
   (bonus included); SKIP shows the final win straight away. Either way end-round is called after, so the win is
   paid and the next play isn't blocked. The bet shown is round.amount (see bet.js restoreBet).
   Needs: modal.js, currency.js, social.js. */
(function (root, factory) {
  const K = typeof module === 'object' && module.exports
    ? Object.assign({}, require('./modal.js'), require('./currency.js'), require('./social.js')) : root.StakeKit;
  const api = factory(K);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (K) {
  /** The round's final multiplier (x) from an RGS round: payoutMultiplier, else payout / amount. */
  function roundMultiplier(round) {
    if (!round) return 0;
    if (Number.isFinite(+round.payoutMultiplier)) return +round.payoutMultiplier;
    if (Number.isSafeInteger(round.payout) && Number.isSafeInteger(round.amount) && round.amount > 0) return round.payout / round.amount;
    return 0;
  }
  /**
   * resumeRound({round, currency, modeLabel, play, showFinal, endRound, doc})
   *   round      authenticate's round (active)
   *   play(r)    plays the whole round from r.state; returns a promise (or calls back) when the animation is done
   *   showFinal(r, winAmount)  optional: put the final win on screen when the player skips
   *   endRound() POST /wallet/end-round (called once, after RESUME finishes or right after SKIP)
   *   playEndsRound  true when play() already ends the round itself when its animation finishes
   *   revealWin      true to show the win in the modal (default: keep it for the replayed round)
   * Returns a promise: 'resume' | 'skip'.
   */
  function resumeRound(o) {
    const r = o.round, say = K.say || (t => t);
    const amount = (r.amount || 0) / K.API, x = roundMultiplier(r), win = amount * x;
    const fmt = { social: K.isSocialEnabled ? K.isSocialEnabled() : false };
    const modal = K.createModal({ doc: o.doc, id: 'kitResume', label: say('Unfinished round') });
    return new Promise(resolve => {
      const finish = async (choice) => {
        modal.hide();
        const end = () => o.endRound ? Promise.resolve(o.endRound()).catch(e => o.onError && o.onError(e)) : null;
        if (choice === 'resume') {
          await Promise.resolve(o.play(r));
          if (!o.playEndsRound) await end();      // playEndsRound: the game's player calls end-round itself (onEnd)
        } else {
          try { if (o.showFinal) await Promise.resolve(o.showFinal(r, win)); } finally { await end(); }
        }
        resolve(choice);
      };
      modal.show({
        title: say('UNFINISHED ROUND'),
        text: say('Your last round did not finish. Resume to watch it play out, or skip to see the result.'),
        rows: [[say('MODE'), say(o.modeLabel || String(r.mode || '').toUpperCase())],
          [say('BET AMOUNT'), K.formatBet(amount, o.currency, fmt)],
          ...(o.revealWin ? [[say('WIN'), K.formatWin(win, o.currency, fmt)]] : [])],
        buttons: [{ label: say('RESUME'), id: 'kitResumeGo', onClick: () => finish('resume') },
          { label: say('SKIP'), alt: true, id: 'kitResumeSkip', onClick: () => finish('skip') }],
      });
    });
  }
  return { resumeRound, roundMultiplier };
});
