#!/usr/bin/env python3
"""Standard live capture for the review-game skill (Step 4): the same screenshots every time, plus
measured timing for spins and big wins.

Captures, per run:
  loading (0.5 s after navigation), idle, a spin as a frame burst (as fast as screenshots allow, each frame timestamped), the settled result,
  the rules/paytable (first control matching info|rules|paytable|help|menu), and every screen: Stake's 7
  (desktop 1200x675, laptop, popout S/L, mobile L/M/S) plus extra phones, phone landscape and tablet, each with
  a layout probe; the smallest screens also get a forced big win (KR-11).
  With --force big|max (needs mock_rgs.py, which accepts /__mock/next), the next round is a big win and
  its celebration is recorded frame by frame.

Timeline: every 100 ms it records which large overlays are visible (elements whose id/class mentions
win, celebrat, big, mega, epic, feature, bonus, summary, banner, overlay and cover >8% of the screen),
so the report can say "big-win plate visible 2.4 s, count-up 1.8 s" instead of guessing from setTimeout values.

Usage:
    python capture.py --url "http://localhost:8787/index.html?sessionID=test&rgs_url=http://localhost:8787&lang=en&currency=USD&device=desktop&social=false" \
        --out <scratch>/capture-<game> [--force big] [--burst 6] [--wait 8] [--spins 1]

Flow: closes an intro/start screen first, then (unless --no-relock) forces a losing and a winning round and
presses Space every 250 ms to time when the next bet is accepted (works for canvas UIs too).

Writes PNGs, frames_*.png contact strips, capture.md and capture.json. Uses the mock RGS's fake
balance; places up to seven rounds; never leaves autoplay running.
"""
import argparse
import json
import ssl
import os
import re
import sys
import time
import urllib.request
from urllib.parse import urlparse

_HERE = os.path.dirname(os.path.abspath(__file__))
# prefer the canonical engine-review copy when this runs from the repo
for _p in (os.path.join(_HERE, "..", "..", "engine-review", "scripts"), _HERE):
    if os.path.exists(os.path.join(_p, "screens.py")):
        sys.path.insert(0, _p)
        break
from screens import ALL_SCREENS, LAYOUT_JS, STAKE_SCREENS, layout_opts, layout_summary  # noqa: E402
# Smallest screens get a forced big win too: that's where win labels cover the board or overflow (KR-11).
WIN_SCREENS = ("popout_s", "mobile_s", "phone_landscape")
OVERLAYS = r"""
() => {
  const rx = /win|celebrat|big|mega|epic|feature|bonus|summary|banner|overlay|plate|tier/i;
  const vw = innerWidth * innerHeight, out = [];
  for (const el of document.querySelectorAll('body *')) {
    const key = (el.id || '') + ' ' + (typeof el.className === 'string' ? el.className : '');
    if (!rx.test(key)) continue;
    const r = el.getBoundingClientRect(); if (r.width * r.height < 0.08 * vw) continue;
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05 || el.hidden) continue;
    out.push((el.id ? '#' + el.id : el.tagName.toLowerCase()) + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''));
  }
  return [...new Set(out)];
}
"""
RULES = re.compile(r"info|rules|pay ?table|help|menu|ⓘ|\?", re.I)
# Playtester complaints: "the spin button takes a while to let you click again" and
# "remove the press anywhere to continue from small wins". Sampled with the overlay timeline.
STATE = r"""
() => {
  const btns = [...document.querySelectorAll('button,[role=button]')].filter(e => {
    const k = [e.id, typeof e.className === 'string' ? e.className : '', e.getAttribute('aria-label') || '', e.title || ''].join(' ');
    const r = e.getBoundingClientRect(); return /spin/i.test(k) && r.width > 0 && r.height > 0; });
  let ready = null;
  if (btns.length) {
    const b = btns[0], s = getComputedStyle(b);
    ready = !(b.disabled || b.getAttribute('aria-disabled') === 'true' || s.pointerEvents === 'none' || +s.opacity < 0.6
              || /disabled|busy|locked|spinning/i.test(typeof b.className === 'string' ? b.className : ''));
  }
  const txt = document.body.innerText || '';
  const m = txt.match(/(press|tap|click)\s+(anywhere|to\s+continue|to\s+skip|to\s+collect)[^\n]{0,30}/i);
  return { ready, prompt: m ? m[0].trim().slice(0, 60) : null };
}
"""
# A visible start/continue control on an intro screen (short label, not the spin button).
INTRO = r"""
() => {
  const rx = /^(start|play|play now|continue|enter|ok|got it|let'?s go|tap to (start|play|continue)|click to (start|play|continue)|press (any key|space) to (start|continue))!?$/i;
  for (const e of document.querySelectorAll('button,[role=button],a,div,span')) {
    const t = (e.innerText || e.getAttribute('aria-label') || '').trim();
    if (!t || t.length > 40 || !rx.test(t)) continue;
    const k = [e.id, typeof e.className === 'string' ? e.className : ''].join(' ');
    if (/spin/i.test(k)) continue;
    const r = e.getBoundingClientRect(), s = getComputedStyle(e);
    if (r.width < 20 || r.height < 12 || s.visibility === 'hidden' || +s.opacity < 0.1) continue;
    e.setAttribute('data-cap-intro', '1'); return t;
  }
  return null;
}
"""


def mock_post(base, path, body):
    """POST to the engine-review mock. Its HTTPS cert is self-signed, so skip verification for localhost only."""
    host = urlparse(base).hostname or ""
    ctx = ssl._create_unverified_context() if host in ("localhost", "127.0.0.1", "::1") else None
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    return urllib.request.urlopen(req, timeout=5, context=ctx).read().decode()


def strip(frames, path, cols=10, w=200):
    """frames: [(file, seconds after Space)]"""
    from PIL import Image, ImageDraw
    ims = [Image.open(f) for f, _ in frames]
    if not ims:
        return None
    h = int(w * ims[0].height / ims[0].width)
    rows = (len(ims) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * w, rows * (h + 14)), (30, 30, 34))
    d = ImageDraw.Draw(sheet)
    for i, im in enumerate(ims):
        x, y = (i % cols) * w, (i // cols) * (h + 14)
        sheet.paste(im.convert("RGB").resize((w, h)), (x, y))
        d.text((x + 3, y + h + 1), f"{frames[i][1]:.2f} s", fill=(200, 200, 210))
    sheet.save(path)
    return path


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--url", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--force", choices=["big", "max", "win"], help="ask mock_rgs.py for this outcome on the captured spin")
    ap.add_argument("--mode", default="base")
    ap.add_argument("--burst", type=float, default=6.0, help="seconds of 10 fps frames after pressing Space")
    ap.add_argument("--settle", type=float, default=20.0, help="extra seconds to watch overlays after the burst")
    ap.add_argument("--wait", type=float, default=8.0)
    ap.add_argument("--stake-only", action="store_true", help="only Stake's 7 screens (default: also extra phones, landscape, tablet)")
    ap.add_argument("--no-relock", action="store_true", help="skip the re-lock probe (it places two extra rounds)")
    a = ap.parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        sys.exit("Python Playwright is required (ask before installing): pip install playwright && playwright install chromium")
    os.makedirs(a.out, exist_ok=True)
    shots, timeline, errors, plays, states, ends, notes, layouts = {}, [], [], [], [], [], [], {}
    u = urlparse(a.url)
    mock = f"{u.scheme}://{u.netloc}"

    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1024, "height": 576}, ignore_https_errors=True)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("request", lambda r: plays.append(time.time()) if "/wallet/play" in r.url else None)
        page.on("request", lambda r: ends.append(time.time()) if "end-round" in r.url else None)
        t_nav = time.time()
        page.goto(a.url, wait_until="domcontentloaded")
        page.wait_for_timeout(500)
        shots["loading"] = os.path.join(a.out, "01_loading.png")
        page.screenshot(path=shots["loading"])
        page.wait_for_timeout(int(a.wait * 1000))
        shots["idle"] = os.path.join(a.out, "02_idle.png")
        page.screenshot(path=shots["idle"])
        load_s = round(time.time() - t_nav, 1)

        # Intro / start screens swallow the first Space (loot-goblin did). Close them first, so the
        # captured Space is a real spin. A start button is clicked, then blurred (Space must not re-press it).
        intro = page.evaluate(INTRO)
        if intro:
            page.click("[data-cap-intro]", timeout=3000)
            page.evaluate("() => document.activeElement && document.activeElement.blur && document.activeElement.blur()")
            page.wait_for_timeout(1500)
            notes.append(f"closed a start screen first by clicking \"{intro}\"")
        else:
            n0 = len(plays)
            page.keyboard.press("Space")
            page.wait_for_timeout(2500)
            if len(plays) == n0:
                notes.append("first Space sent no bet (treated as closing an intro screen); the captured Space is the second press")
            else:
                notes.append("no intro screen: the first Space started a warm-up round, captured round is the next one")
                page.wait_for_timeout(int(a.settle * 1000))
            page.wait_for_timeout(500)

        forced = None
        if a.force:
            try:
                forced = mock_post(mock, "/__mock/next", {"outcome": a.force, "mode": a.mode})[:200]
            except Exception as e:
                errors.append(f"--force needs mock_rgs.py at {mock}: {e}")
        page.mouse.move(5, 5)
        t0 = time.time()
        page.keyboard.press("Space")
        frames = []
        i = 0
        while time.time() - t0 < a.burst + a.settle:
            i += 1
            ts = round(time.time() - t0, 2)
            try:
                timeline.append((ts, page.evaluate(OVERLAYS)))
            except Exception:
                timeline.append((ts, []))
            try:
                states.append((ts, page.evaluate(STATE)))
            except Exception:
                pass
            if time.time() - t0 < a.burst:
                f = os.path.join(a.out, f"burst_{i:03d}.jpg")
                page.screenshot(path=f, type="jpeg", quality=70)
                frames.append((f, ts))
            else:
                page.wait_for_timeout(100)
            if "settled" not in shots and time.time() - t0 >= a.burst:
                shots["settled"] = os.path.join(a.out, "03_settled.png")
                page.screenshot(path=shots["settled"])
        # Re-lock probe (QB-9 "the spin button takes a while to let you click again"): works without a DOM
        # spin button. Force a loss, then a win, press Space every 250 ms after the bet and time when the
        # next bet is accepted. A press during a win may skip the presentation, which is allowed.
        relock = {}
        # let the captured round finish first (big wins can run past --settle)
        t_wait = time.time()
        while time.time() - t_wait < 40:
            try:
                if page.evaluate(STATE).get("ready") is not False:
                    break
            except Exception:
                break
            page.wait_for_timeout(250)
        waited = round(time.time() - t_wait, 1)
        if waited >= 40:
            page.screenshot(path=os.path.join(a.out, "06_stuck_after_round.png"))
            notes.append("spin button still busy 40 s after the capture window: 06_stuck_after_round.png (a click needed? QB-9)")
        elif waited > 1:
            notes.append(f"captured round needed {waited} s more after the capture window to free the spin button")
        t_relock = time.time()
        if not a.no_relock:
            for outcome in ("zero", "win"):
                try:
                    mock_post(mock, "/__mock/next", {"outcome": outcome, "mode": a.mode})
                except Exception as e:
                    notes.append(f"re-lock probe: could not force '{outcome}' ({e}); probing an unforced round")
                    if outcome == "win":
                        break
                n0 = len(plays)
                page.keyboard.press("Space")
                t_start = time.time()
                while len(plays) == n0 and time.time() - t_start < 5:
                    page.wait_for_timeout(50)
                if len(plays) == n0:
                    relock[outcome] = None
                    break
                tp = plays[-1]
                while len(plays) == n0 + 1 and time.time() - tp < 30:
                    page.keyboard.press("Space")
                    page.wait_for_timeout(250)
                relock[outcome] = round(plays[n0 + 1] - tp, 2) if len(plays) > n0 + 1 else None
                if relock[outcome] is None:
                    page.screenshot(path=os.path.join(a.out, f"06_relock_stuck_{outcome}.png"))
                    notes.append(f"re-lock {outcome}: Space ignored for 30 s, see 06_relock_stuck_{outcome}.png")
                    break
                page.wait_for_timeout(int(min(a.settle, 12) * 1000))

        strips = []
        for k in range(0, len(frames), 30):
            sp = strip(frames[k:k + 30], os.path.join(a.out, f"frames_{k // 30 + 1}.png"))
            if sp:
                strips.append(sp)
        for f, _ in frames:
            os.remove(f)

        # rules / paytable
        for el in page.query_selector_all("button, [role=button]"):
            try:
                lab = " ".join(filter(None, [el.inner_text() or "", el.get_attribute("aria-label") or "", el.get_attribute("id") or ""]))
                if el.is_visible() and el.is_enabled() and RULES.search(lab):
                    el.click(timeout=2000)
                    page.wait_for_timeout(800)
                    shots["rules"] = os.path.join(a.out, "04_rules.png")
                    page.screenshot(path=shots["rules"])
                    page.keyboard.press("Escape")
                    break
            except Exception:
                continue

        for name, w, h, touch in (STAKE_SCREENS if a.stake_only else ALL_SCREENS):
            ctx = browser.new_context(viewport={"width": w, "height": h}, has_touch=touch, is_mobile=touch, ignore_https_errors=True)
            pg = ctx.new_page()
            url = a.url.replace("device=desktop", "device=mobile") if touch else a.url
            pg.goto(url, wait_until="domcontentloaded")
            pg.wait_for_timeout(int(a.wait * 1000))
            shots[name] = os.path.join(a.out, f"05_{name}_{w}x{h}.png")
            pg.screenshot(path=shots[name])
            try:
                layouts[name] = layout_summary(pg.evaluate(LAYOUT_JS, layout_opts(name, touch)), touch and h > w)
            except Exception as e:
                layouts[name] = f"probe failed: {str(e)[:80]}"
            if name in WIN_SCREENS and not a.no_relock:
                try:
                    mock_post(mock, "/__mock/next", {"outcome": "big", "mode": a.mode})
                    n0 = len(plays)
                    pg.on("request", lambda r: plays.append(time.time()) if "/wallet/play" in r.url else None)
                    pg.keyboard.press("Space")
                    pg.wait_for_timeout(2500)
                    if len(plays) == n0:  # intro took the press
                        pg.keyboard.press("Space")
                    pg.wait_for_timeout(7000)
                    shots[name + "_win"] = os.path.join(a.out, f"07_{name}_big_win.png")
                    pg.screenshot(path=shots[name + "_win"])
                    layouts[name + " (big win)"] = layout_summary(pg.evaluate(LAYOUT_JS, layout_opts(name, touch)), touch and h > w)
                except Exception as e:
                    layouts[name + " (big win)"] = f"not captured: {str(e)[:80]}"
            ctx.close()
        browser.close()

    # overlay intervals
    spans, open_at = [], {}
    for ts, els in timeline:
        cur = set(els)
        for e in cur - set(open_at):
            open_at[e] = ts
        for e in [e for e in open_at if e not in cur]:
            spans.append((e, open_at.pop(e), ts))
    end = timeline[-1][0] if timeline else 0
    spans += [(e, s, None) for e, s in open_at.items()]
    t_end = t_relock
    cap_plays = [p for p in plays if t0 <= p < t_end]
    first_play = round(cap_plays[0] - t0, 2) if cap_plays else None
    L = [f"# Live capture: {a.url}", "",
         f"- Load to idle screenshot: {load_s} s (loading shot at 0.5 s)",
         f"- Forced outcome: {a.force or 'none'}" + (f" (mock replied {forced})" if forced else ""),
         f"- /wallet/play sent {first_play} s after Space" if first_play is not None else "- **No /wallet/play seen after Space** (#228: check focus / binding)", "",
         "## Overlay timeline after Space (from DOM; canvas-only effects don't appear here, read the frame strips)"]
    L += [f"- `{e}`: {s:.1f} s -> " + (f"{t:.1f} s (**{t - s:.1f} s on screen**)" if t is not None else f"still visible at {end:.1f} s")
          for e, s, t in sorted(spans, key=lambda x: x[1])] or ["- no large overlay elements appeared"]
    L.append("")
    L.append("## Flow (playtester checks: spin lock, tap-to-continue)")
    busy = [ts for ts, s in states if s.get("ready") is False]
    ready_again = next((ts for ts, s in states if busy and ts > busy[0] and s.get("ready")), None)
    last_overlay = max((t for _, _, t in spans if t is not None), default=None)
    cap_ends = [e for e in ends if t0 <= e < t_end]
    end_at = round(cap_ends[-1] - t0, 2) if cap_ends else None
    if not any(s.get("ready") is not None for _, s in states):
        L.append("- spin button not found in the DOM (canvas UI?): judge the lock time from the frame strips")
    elif not busy:
        L.append("- spin button never showed as busy (it may ignore clicks silently while busy: test by clicking)")
    else:
        L.append(f"- spin button busy from {busy[0]:.1f} s, usable again at " + (f"{ready_again:.1f} s" if ready_again else f"(still busy at {end:.1f} s)"))
        settled = max(x for x in [last_overlay, end_at] if x is not None) if (last_overlay or end_at) else None
        if ready_again and settled is not None:
            lag = max(0.0, ready_again - settled)
            L.append(f"- result finished (last overlay / end-round) at {settled:.1f} s → spin usable **{lag:.1f} s** later"
                     + ("  **SLOW: a player notices > 0.5 s**" if lag > 0.5 else ""))
    for outcome, label, limit in (("zero", "losing round", 3.0), ("win", "winning round (Space pressed during the win)", 4.0)):
        if outcome in relock:
            v = relock[outcome]
            L.append(f"- re-lock, {label}: next bet accepted " + (f"**{v:.1f} s** after the previous one" + ("  **SLOW**" if v > limit else "")
                     if v is not None else "**never within 30 s of pressing Space every 250 ms**"))
    L += [f"- note: {n}" for n in notes]
    prompts = sorted({s["prompt"] for _, s in states if s.get("prompt")})
    L += [f"- **blocking prompt shown:** \"{p}\" (fine on big wins and feature ends only; never on small wins)" for p in prompts] \
        or ["- no press/tap-to-continue prompt seen"]
    L.append("")
    L.append("## Per-screen layout (QB-10; DOM only, canvas-drawn UI needs the screenshots)")
    L += [f"- {k}: {v}" for k, v in layouts.items()] or ["- not run"]
    L.append("")
    L.append("## Files")
    L += [f"- {k}: {v}" for k, v in shots.items()] + [f"- frame strip (as fast as screenshots allow, labelled seconds after Space): {s}" for s in strips]
    if errors:
        L.append("")
        L.append("## Console / page errors")
        L += [f"- {e[:200]}" for e in errors[:20]]
    md = "\n".join(L) + "\n"
    open(os.path.join(a.out, "capture.md"), "w", encoding="utf-8").write(md)
    json.dump({"shots": shots, "strips": strips, "overlays": spans, "timeline": timeline, "states": states, "relock_s": relock, "notes": notes, "layouts": layouts,
               "end_round_s": end_at, "errors": errors, "load_s": load_s},
              open(os.path.join(a.out, "capture.json"), "w", encoding="utf-8"), indent=1)
    print(md)


if __name__ == "__main__":
    main()
