/* Stake kit: social-mode wording (KR-5, #77, #225, #188).
   Social mode is on when the URL has social=true, authenticate says config.jurisdiction.socialCasino, or the
   currency is a social coin (XSC, XGC, XEC). Then every player-facing string goes through socialText():
   rules, buttons, dialogs, the replay window and mode names. enableSocialDom() also rewrites the page's text
   nodes and aria-label/title/placeholder/alt as they change.
   The table is sweeps_en.js (generated from engine-review's social_words.py). A game adds its own whole
   sentences first with addSocialPhrases([[from, to], ...]) so they read well instead of word by word.
   Needs: sweeps_en.js loaded first. */
(function (root, factory) {
  const sweeps = typeof module === 'object' && module.exports ? require('./sweeps_en.js') : root.StakeKit;
  const api = factory(sweeps);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (sweeps) {
  const norm = s => String(s).toLowerCase().replace(/[’‘]/g, "'").replace(/[\s_-]+/g, ' ');
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’‘]").replace(/ /g, '[\\s_-]+');
  let extra = [], map = null, rx = null;
  let enabled = false;

  function compile() {
    map = new Map();
    for (const [from, to] of extra.concat(sweeps.SWEEPS_EN)) if (!map.has(norm(from))) map.set(norm(from), to);
    const keys = [...map.keys()].sort((a, b) => b.length - a.length);
    // no lookbehind: older iOS Safari can't parse it. Group 1 keeps the character before the word.
    rx = new RegExp('(^|[^A-Za-z0-9])(' + keys.map(esc).join('|') + ')(?![A-Za-z0-9])', 'gi');
  }
  function matchCase(found, to) {
    if (/[A-Za-z]/.test(found) && found === found.toUpperCase()) return to.toUpperCase();
    if (/^[A-Z]/.test(found)) return to[0].toUpperCase() + to.slice(1);
    return to;
  }
  /** Rewrites restricted wording. Always rewrites; use say() to rewrite only while social mode is on. */
  function socialText(text) {
    if (text == null) return text;
    if (!rx) compile();
    let s = String(text), prev;
    // two passes catch neighbours that shared a separator ("bet bet"); a third would be a no-op
    for (let i = 0; i < 2 && s !== prev; i++) {
      prev = s;
      s = s.replace(rx, (m, pre, word) => pre + matchCase(word, map.get(norm(word))));
    }
    return s;
  }
  /** Game-specific whole phrases, checked before the shared table: [[from, to], ...]. */
  function addSocialPhrases(pairs) { extra = extra.concat(pairs || []); compile(); }
  function isSocialEnabled() { return enabled; }
  function say(text) { return enabled ? socialText(text) : text; }

  /** Social mode from the launch URL, the authenticate response and/or the currency. */
  function isSocialLaunch({ query, config, currency } = {}) {
    const q = typeof query === 'string' ? new URLSearchParams(query) : query;
    if (q && String(q.get('social')).toLowerCase() === 'true') return true;
    if (config && config.jurisdiction && config.jurisdiction.socialCasino) return true;
    return ['XSC', 'XGC', 'XEC', 'SC', 'GC'].includes(String(currency || '').toUpperCase());
  }

  const ATTRS = ['aria-label', 'title', 'placeholder', 'alt'];
  function socialize(node) {
    if (!node) return;
    if (node.nodeType === 3) { const v = socialText(node.nodeValue); if (v !== node.nodeValue) node.nodeValue = v; return; }
    if (node.nodeType !== 1 && node.nodeType !== 9) return;
    const doc = node.ownerDocument || node;
    const w = doc.createTreeWalker(node, 4 /* SHOW_TEXT */);
    let n;
    while ((n = w.nextNode())) {
      const p = n.parentNode && n.parentNode.nodeName;
      if (p === 'SCRIPT' || p === 'STYLE') continue;
      const v = socialText(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v;
    }
    const els = node.querySelectorAll ? [...(node.nodeType === 1 ? [node] : []), ...node.querySelectorAll('[aria-label],[title],[placeholder],[alt]')] : [];
    for (const el of els) for (const a of ATTRS) if (el.hasAttribute && el.hasAttribute(a)) {
      const v = socialText(el.getAttribute(a)); if (v !== el.getAttribute(a)) el.setAttribute(a, v);
    }
  }
  let observer = null;
  /** Turns social mode on and keeps the whole page rewritten from now on. Safe to call twice. */
  function enableSocialDom(doc) {
    enabled = true;
    doc = doc || (typeof document !== 'undefined' ? document : null);
    if (!doc || observer) return;
    doc.title = socialText(doc.title);
    socialize(doc.body);
    observer = new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === 'attributes') socialize(m.target);
        else if (m.type === 'characterData') socialize(m.target);
        else m.addedNodes.forEach(socialize);
      }
    });
    observer.observe(doc.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  /** For tests: turn the flag on without a DOM. */
  function setSocialEnabled(on) { enabled = !!on; }

  return { socialText, addSocialPhrases, isSocialLaunch, isSocialEnabled, setSocialEnabled, say, socialize, enableSocialDom };
});
