/* Stake kit: one small dialog used by the resume and replay modals.
   Fits Popout S (400x225): scales its text with the viewport, scrolls vertically only (KR-10), never wider than
   the screen. Colours come from the game's CSS variables so it matches the game (KR-21):
     --kit-bg, --kit-fg, --kit-accent, --kit-accent-fg, --kit-muted, --kit-font, --kit-radius
   (set them on :root in the game's CSS; the fallbacks are neutral). */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.StakeKit = root.StakeKit || {}; Object.assign(root.StakeKit, api); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const CSS = `
.kit-modal{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;padding:2vmin;
  background:rgba(0,0,0,.62);box-sizing:border-box;overflow:hidden;touch-action:manipulation}
.kit-modal[hidden]{display:none}
.kit-modal .kit-box{box-sizing:border-box;width:min(92vw,420px);max-height:96vh;overflow-y:auto;overflow-x:hidden;
  background:var(--kit-bg,#15121c);color:var(--kit-fg,#f4efe6);border:2px solid var(--kit-accent,#e8b84a);
  border-radius:var(--kit-radius,10px);padding:clamp(6px,2.4vmin,16px);font-family:var(--kit-font,inherit);
  font-size:clamp(10px,2.6vmin,15px);line-height:1.3;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.5)}
.kit-modal h2{margin:0 0 .5em;font-size:1.25em;letter-spacing:.04em;color:var(--kit-accent,#e8b84a);overflow-wrap:anywhere}
.kit-modal p{margin:.3em 0 .6em;overflow-wrap:anywhere}
.kit-modal .kit-kv{display:grid;grid-template-columns:auto auto;gap:.15em .8em;justify-content:center;text-align:left;margin:0 0 .7em}
.kit-modal .kit-kv span{color:var(--kit-muted,#b8aec8);white-space:nowrap}
.kit-modal .kit-kv b{text-align:right;overflow-wrap:anywhere;min-width:0}
.kit-modal .kit-btns{display:flex;gap:.6em;justify-content:center;flex-wrap:wrap}
.kit-modal button{font:inherit;font-weight:700;cursor:pointer;min-height:2.2em;min-width:6em;padding:.3em 1em;border-radius:999px;
  border:2px solid var(--kit-accent,#e8b84a);background:var(--kit-accent,#e8b84a);color:var(--kit-accent-fg,#1a1208)}
.kit-modal button.kit-alt{background:transparent;color:var(--kit-fg,#f4efe6)}
.kit-modal .kit-err{color:#ff8a7a}
@media (max-height:260px){.kit-modal .kit-box{padding:4px 8px;font-size:clamp(9px,4.2vh,12px)}.kit-modal h2{margin-bottom:.2em}.kit-modal .kit-kv{margin-bottom:.3em}}`;
  function ensureCss(doc) {
    if (doc.getElementById('kit-modal-css')) return;
    const st = doc.createElement('style'); st.id = 'kit-modal-css'; st.textContent = CSS; doc.head.appendChild(st);
  }
  /**
   * createModal({doc, id, label}) -> {el, show({title, text, rows:[[label,value]], buttons:[{label, alt, onClick}], error}), hide(), isOpen()}
   * Text goes in with textContent (never HTML), so book or URL values can't inject markup.
   */
  function createModal({ doc, id, label } = {}) {
    doc = doc || document;
    ensureCss(doc);
    const el = doc.createElement('div');
    el.className = 'kit-modal'; el.hidden = true; if (id) el.id = id;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); if (label) el.setAttribute('aria-label', label);
    const box = doc.createElement('div'); box.className = 'kit-box'; el.appendChild(box);
    (doc.body || doc.documentElement).appendChild(el);
    let open = false;
    function show({ title, text, rows, buttons, error } = {}) {
      box.replaceChildren();
      if (title) { const h = doc.createElement('h2'); h.textContent = title; box.appendChild(h); }
      if (text) { const p = doc.createElement('p'); p.textContent = text; if (error) p.className = 'kit-err'; box.appendChild(p); }
      if (rows && rows.length) {
        const kv = doc.createElement('div'); kv.className = 'kit-kv';
        for (const [k, v] of rows) { const s = doc.createElement('span'), b = doc.createElement('b'); s.textContent = k; b.textContent = v; kv.append(s, b); }
        box.appendChild(kv);
      }
      const bar = doc.createElement('div'); bar.className = 'kit-btns';
      let first = null;
      for (const btn of buttons || []) {
        const b = doc.createElement('button'); b.type = 'button'; b.textContent = btn.label; if (btn.alt) b.className = 'kit-alt';
        if (btn.id) b.id = btn.id;
        b.addEventListener('click', ev => { ev.stopPropagation(); btn.onClick && btn.onClick(); });
        bar.appendChild(b); first = first || b;
      }
      if (bar.childNodes.length) box.appendChild(bar);
      el.hidden = false; open = true;
      if (first) try { first.focus({ preventScroll: true }); } catch (e) { /* old browsers */ }
    }
    function hide() { el.hidden = true; open = false; }
    return { el, show, hide, isOpen: () => open };
  }
  /** True while any kit dialog (resume, replay) is showing: Space and the bet controls must wait. */
  function kitModalOpen(doc) {
    doc = doc || (typeof document !== 'undefined' ? document : null);
    return !!(doc && doc.querySelector && doc.querySelector('.kit-modal:not([hidden])'));
  }
  return { createModal, kitModalOpen };
});
