"""Screen sizes and the per-screen layout probe, shared by every browser check.

Canonical copy: games/.claude/skills/engine-review/scripts/screens.py. review-game ships an identical
copy (a test fails if they differ).

STAKE_SCREENS is the "Screen" menu in Stake's play modal; reviewers test every one. EXTRA_SCREENS are
common phones and landscape, because most players are on mobile and Stake's three mobile sizes miss
modern tall phones and landscape.
"""

# (name, width, height, touch)
STAKE_SCREENS = [
    ("desktop", 1200, 675, False),
    ("laptop", 1024, 576, False),
    ("popout_s", 400, 225, False),
    ("popout_l", 800, 450, False),
    ("mobile_l", 425, 812, True),
    ("mobile_m", 375, 667, True),
    ("mobile_s", 320, 568, True),
]
EXTRA_SCREENS = [
    ("phone_iphone", 390, 844, True),     # iPhone 12-16
    ("phone_android", 360, 800, True),    # common Android
    ("phone_max", 430, 932, True),        # large iPhone
    ("phone_landscape", 844, 390, True),  # phone turned sideways
    ("tablet", 768, 1024, True),
]
ALL_SCREENS = STAKE_SCREENS + EXTRA_SCREENS

# Thresholds a player feels on that screen size.
MIN_TEXT_PX = {"touch": 11, "desktop": 10, "popout": 8}
MIN_TOUCH_PX = 40

# Returns layout problems for the current page (QB-10). Run after the game has loaded.
LAYOUT_JS = r"""
(opts) => {
  const W = innerWidth, H = innerHeight, out = {offscreen: [], smallText: [], smallTargets: [], overlaps: [], canvasShare: 0};
  const vis = e => { const s = getComputedStyle(e); const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const label = e => (e.id ? '#' + e.id : e.tagName.toLowerCase()) +
    (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\s+/)[0] : '') +
    ((e.innerText || e.getAttribute('aria-label') || '').trim() ? ' "' + (e.innerText || e.getAttribute('aria-label')).trim().slice(0, 24) + '"' : '');
  const btns = [...document.querySelectorAll('button,[role=button],input,select')].filter(vis);
  for (const e of document.querySelectorAll('body *')) {
    if (!vis(e)) continue;
    const r = e.getBoundingClientRect();
    const hasText = [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1);
    if ((hasText || btns.includes(e)) && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2))
      out.offscreen.push(label(e));
    if (hasText) { const fs = parseFloat(getComputedStyle(e).fontSize); if (fs < opts.minText) out.smallText.push(label(e) + ' ' + fs + 'px'); }
  }
  if (opts.touch) for (const b of btns) { const r = b.getBoundingClientRect(); if (Math.min(r.width, r.height) < opts.minTouch) out.smallTargets.push(label(b) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); }
  for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
    const a = btns[i].getBoundingClientRect(), b = btns[j].getBoundingClientRect();
    if (btns[i].contains(btns[j]) || btns[j].contains(btns[i])) continue;
    const ix = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), iy = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    if (ix * iy > 0.3 * Math.min(a.width * a.height, b.width * b.height)) out.overlaps.push(label(btns[i]) + ' / ' + label(btns[j]));
  }
  for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); out.canvasShare = Math.max(out.canvasShare, Math.round(100 * r.width * r.height / (W * H))); }
  for (const k of ['offscreen', 'smallText', 'smallTargets', 'overlaps']) { out[k + 'Count'] = out[k].length; out[k] = [...new Set(out[k])].slice(0, 8); }
  return out;
}
"""


def layout_opts(name, touch):
    kind = "touch" if touch else ("popout" if name.startswith("popout") else "desktop")
    return {"touch": touch, "minText": MIN_TEXT_PX[kind], "minTouch": MIN_TOUCH_PX}


MIN_BOARD_SHARE_PORTRAIT = 40  # % of a portrait phone screen the game canvas should cover


def layout_summary(res, portrait_phone=False):
    """One line of problems for a LAYOUT_JS result, or 'ok'."""
    parts = []
    share = res.get("canvasShare") or 0
    if portrait_phone and 0 < share < MIN_BOARD_SHARE_PORTRAIT:
        parts.append(f"game canvas covers only {share}% of a portrait phone (board too small / empty space: re-lay out for portrait)")
    for key, what in (("offscreen", "off-screen"), ("overlaps", "overlapping controls"),
                      ("smallTargets", "small touch targets"), ("smallText", "tiny text")):
        if res.get(key + "Count"):
            parts.append(f"{res[key + 'Count']} {what} ({'; '.join(res[key][:3])})")
    return "; ".join(parts) or "ok"
