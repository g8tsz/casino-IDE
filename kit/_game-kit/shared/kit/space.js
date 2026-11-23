/* Stake kit: Space bar (KR-1, #228).
   Stake: "the spacebar ... triggers whichever UI element was last interacted with. Please make sure the spacebar is
   only bound to the spin button."
   One keydown/keyup pair on window, capture phase, runs before any other handler:
   - Space never activates a focused button, link, checkbox or slider (preventDefault on keydown and keyup).
   - Space in a text field (text/number/search input, textarea, contenteditable) is left alone.
   - Space spins only when canSpin() says betting is available (no dialog open, idle or speeding up, enough balance:
     the game's own spin() still runs the balance guard).
   - buttons lose focus after a mouse/touch click, so nothing keeps a "last clicked" focus ring.
   Usage:  StakeKit.installSpaceHandler({ spin: () => spin(), canSpin: () => !anyDialogOpen() }); */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const TEXT_TYPES = ['text', 'search', 'email', 'number', 'password', 'tel', 'url'];
  /** True for elements where a typed space is text, so Space must keep working there. */
  function isTextEntry(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'TEXTAREA') return !el.disabled && !el.readOnly;
    if (tag === 'INPUT') return TEXT_TYPES.includes(String(el.type || 'text').toLowerCase()) && !el.disabled && !el.readOnly;
    return !!el.isContentEditable;
  }
  function isSpace(e) { return e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar' || e.keyCode === 32; }

  /**
   * opts.spin()      called once per press (not on auto-repeat) when canSpin() is true
   * opts.canSpin()   betting available right now (false while a dialog, the intro or a replay modal is open)
   * opts.target      default window; opts.doc default document
   * opts.blurOnClick default true: blur a clicked button so focus never lingers on it
   * Returns uninstall().
   */
  function installSpaceHandler(opts) {
    const win = opts.target || (typeof window !== 'undefined' ? window : null);
    const doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    if (!win) throw new Error('installSpaceHandler: no window');
    let down = false;
    const onDown = e => {
      if (!isSpace(e) || isTextEntry(e.target)) return;
      e.preventDefault();                    // no button/link/checkbox activation, no page scroll
      if (e.repeat || down) return;
      down = true;
      let ok = false;
      try { ok = !!opts.canSpin(); } catch (err) { ok = false; }
      if (ok) {
        const a = doc && doc.activeElement;
        if (a && a !== doc.body && a.blur && !isTextEntry(a)) a.blur();
        opts.spin(e);
      }
    };
    const onUp = e => {
      if (!isSpace(e) || isTextEntry(e.target)) return;
      e.preventDefault();                    // Chrome activates a focused button on keyup: block that too
      down = false;
    };
    const onBlur = () => { down = false; };
    const onClick = e => {
      if (opts.blurOnClick === false || !doc) return;
      if (e.detail === 0) return;            // keyboard (Enter) activation: keep focus for keyboard users
      const t = e.target && e.target.closest && e.target.closest('button,[role=button],a,summary,input[type=checkbox],input[type=radio],input[type=range],select');
      if (!t) return;
      Promise.resolve().then(() => { if (doc.activeElement === t && t.blur) t.blur(); });
    };
    win.addEventListener('keydown', onDown, true);
    win.addEventListener('keyup', onUp, true);
    win.addEventListener('blur', onBlur);
    if (doc) doc.addEventListener('click', onClick, true);
    return function uninstall() {
      win.removeEventListener('keydown', onDown, true);
      win.removeEventListener('keyup', onUp, true);
      win.removeEventListener('blur', onBlur);
      if (doc) doc.removeEventListener('click', onClick, true);
    };
  }

  return { installSpaceHandler, isTextEntry };
});
