/* Stake kit: rules page boilerplate.
   KR-16 (#185): Engine's general disclaimer, every point, word for word.
   KR-17 (#235): a controls guide that explains every button and interactive element. Start from DEFAULT_CONTROLS,
   drop what the game doesn't have, add its own (ante, camera views, pick screens...) with controlsGuide().
   Everything returned is HTML for the rules page; run it through socialText() in social mode (the kit does when
   enableSocialDom() is on). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const YEAR = 2026;
  const DISCLAIMER = 'Malfunction voids all wins and plays. A consistent internet connection is required. ' +
    'In the event of a disconnection, reload the game to finish any uncompleted rounds. ' +
    'The expected return is calculated over many plays. ' +
    'The game display is not representative of any physical device and is for illustrative purposes only. ' +
    'Winnings are settled according to the amount received from the Remote Game Server and not from events within the web browser. ' +
    'TM and © ' + YEAR + ' Engine.';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  function disclaimerHtml(cls) { return '<p class="' + esc(cls || 'disc') + '">' + esc(DISCLAIMER) + '</p>'; }

  // [key, name, what it does]. Keys let a game drop or override an entry.
  const DEFAULT_CONTROLS = [
    ['spin', 'Spin', 'Starts one round at the shown bet. While a round plays, pressing it again speeds up the current animation; during a bonus it only finishes the current step, never the whole bonus.'],
    ['space', 'Space bar', 'Does the same as the Spin button, and nothing else. It never presses the last button you clicked. In a text field it types a space.'],
    ['bet', 'Bet amount − / +', 'Steps through the bet amounts the casino allows. The total shown includes the cost of the selected mode.'],
    ['turbo', 'Turbo', 'Plays rounds faster. The results are the same.'],
    ['auto', 'Autoplay', 'Opens the autoplay settings: choose the number of rounds and optional stop limits, then press Start to begin. Press the Stop button (or Spin) to stop after the current round.'],
    ['buy', 'Bonus', 'Opens the bonus options. Each shows its price; choose one, then confirm before anything is played. Close or Escape cancels.'],
    ['menu', 'Menu', 'Opens settings: sound, music, game information and these rules.'],
    ['sound', 'Sound / Music', 'Turns sound effects and music on or off.'],
    ['info', 'Game info', 'Opens these rules. Close or Escape returns to the game.'],
    ['balance', 'Balance and win', 'The balance shows your current balance; the win field shows the win of the last round.'],
    ['resume', 'Unfinished round', 'If a round was interrupted, the game offers Resume (watch it play out, bonus included) or Skip (see the result). The win is credited either way.'],
    ['replay', 'Replay', 'A replay link shows the recorded round: Play starts it, Play Again repeats it. Betting is off during a replay.'],
    ['keys', 'Keyboard', 'Escape closes an open window. Enter activates the focused button.'],
  ];
  /**
   * controlsGuide({drop:[keys], replace:{key:[name, text]}, add:[[key, name, text], ...], title, cls}) -> HTML section.
   * Throws if an entry has no text, so a half-written guide never ships.
   */
  function controlsGuide(o = {}) {
    const drop = new Set(o.drop || []), rep = o.replace || {};
    const list = DEFAULT_CONTROLS.filter(([k]) => !drop.has(k)).map(([k, n, t]) => rep[k] ? [k, rep[k][0], rep[k][1]] : [k, n, t]).concat(o.add || []);
    for (const [k, n, t] of list) if (!n || !t) throw new Error('controlsGuide: entry ' + k + ' needs a name and a text');
    return '<section' + (o.id ? ' id="' + esc(o.id) + '"' : '') + ' class="' + esc(o.cls || 'kit-controls') + '"><h3>' + esc(o.title || 'CONTROLS') + '</h3><ul>' +
      list.map(([k, n, t]) => '<li data-control="' + esc(k) + '"><b>' + esc(n) + '.</b> ' + esc(t) + '</li>').join('') + '</ul></section>';
  }
  return { DISCLAIMER, disclaimerHtml, DEFAULT_CONTROLS, controlsGuide };
});
