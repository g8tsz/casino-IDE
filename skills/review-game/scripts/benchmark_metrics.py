#!/usr/bin/env python3
"""Screenshot metrics for the quality-benchmark comparison (review-game Step 2b, QB-8).

Measures what playtesters react to at first glance:
  colourfulness   Hasler-Suesstrunk colourfulness of the whole frame (higher = more vivid overall)
  loud_pct        share of pixels that are both saturated (S > 0.6) and bright (V > 0.5)
  busy            share of pixels on a strong edge (detail / visual noise)
  focus_sat       loud_pct in the centre box / loud_pct in the outer ring (> 1: colour sits on the board)
  focus_busy      busy in the centre box / busy in the outer ring (> 1: detail sits on the board)
  brightness      mean value (V); very dark frames sink into Stake's dark lobby

Centre box = the middle 50% of width and height (where the board is in most layouts).

Usage:
    python benchmark_metrics.py <benchmarks dir> [--write]                    # table of every benchmark shot
    python benchmark_metrics.py <benchmarks dir> --game <dir or image>...     # compare a game's screenshots

With --game, each game screenshot is compared with the median of benchmark shots of the same kind
(file name contains idle / win / bonus / popout; otherwise all shots). Flags are leads for QB-8, not verdicts.
Read-only unless --write (which writes <benchmark>/metrics.json).
"""
import argparse
import json
import os
import statistics
import sys

IMG_EXT = {".png", ".jpg", ".jpeg", ".webp"}
KINDS = ("idle", "win", "bonus", "popout", "rules")
KEYS = ("colourfulness", "loud_pct", "busy", "focus_sat", "focus_busy", "brightness")


def measure(path):
    import numpy as np
    from PIL import Image
    im = Image.open(path).convert("RGB")
    im.thumbnail((640, 640))
    a = np.asarray(im).astype("float32") / 255.0
    # crop pure-black letterbox (e.g. a popout screenshot inside a larger black canvas)
    lit = a.max(axis=2) > 0.03
    ys, xs = np.where(lit)
    if len(ys):
        a = a[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    rg, yb = r - g, 0.5 * (r + g) - b
    colourfulness = float(np.sqrt(rg.std() ** 2 + yb.std() ** 2) + 0.3 * np.sqrt(rg.mean() ** 2 + yb.mean() ** 2)) * 100
    mx, mn = a.max(axis=2), a.min(axis=2)
    sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
    loud = (sat > 0.6) & (mx > 0.5)
    grey = a.mean(axis=2)
    gy, gx = np.gradient(grey)
    edge = np.hypot(gx, gy) > 0.08
    h, w = grey.shape
    centre = np.zeros_like(edge)
    centre[h // 4: h - h // 4, w // 4: w - w // 4] = True
    ring = ~centre

    def ratio(mask):
        c, o = mask[centre].mean(), mask[ring].mean()
        return float(c / o) if o > 1e-4 else 9.99

    return {"colourfulness": round(colourfulness, 1), "loud_pct": round(float(loud.mean()) * 100, 1),
            "busy": round(float(edge.mean()) * 100, 1), "focus_sat": round(ratio(loud), 2),
            "focus_busy": round(ratio(edge), 2), "brightness": round(float(mx.mean()), 2)}


def kind(name):
    n = name.lower()
    return next((k for k in KINDS if k in n), "other")


def images(p):
    if os.path.isfile(p):
        return [p]
    out = []
    for d, _, fs in os.walk(p):
        out += [os.path.join(d, f) for f in sorted(fs) if os.path.splitext(f)[1].lower() in IMG_EXT]
    return out


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("benchmarks", help="the _quality-benchmarks folder")
    ap.add_argument("--game", nargs="*", help="screenshots (files or folders) of the game under review")
    ap.add_argument("--write", action="store_true", help="write <benchmark>/metrics.json")
    a = ap.parse_args()
    try:
        import numpy  # noqa: F401
        import PIL  # noqa: F401
    except ImportError:
        sys.exit("needs numpy and Pillow (ask before installing)")

    bench = []
    for g in sorted(os.listdir(a.benchmarks)):
        gdir = os.path.join(a.benchmarks, g)
        if not os.path.isdir(gdir) or g.startswith("_"):  # _anti/ = what not to do, never part of the baseline
            continue
        shots = images(os.path.join(gdir, "shots")) if os.path.isdir(os.path.join(gdir, "shots")) else []
        rows = {os.path.basename(s): measure(s) for s in shots}
        bench += [(g, s, kind(s), m) for s, m in rows.items()]
        if a.write and rows:
            json.dump(rows, open(os.path.join(gdir, "metrics.json"), "w", encoding="utf-8"), indent=1)
    if not bench:
        print(f"No benchmark screenshots found under {a.benchmarks}/*/shots/. Add some (see README.md).")
        if not a.game:
            return

    head = "| Benchmark | Shot | " + " | ".join(KEYS) + " |\n|" + "---|" * (len(KEYS) + 2)
    print("## Benchmark shots\n" + head)
    for g, s, _, m in bench:
        print(f"| {g} | {s} | " + " | ".join(str(m[k]) for k in KEYS) + " |")

    if not a.game:
        return
    print("\n## Game vs benchmark median (same kind of shot)\n| Shot | metric | game | benchmarks | note |\n|---|---|---|---|---|")
    for p in [x for g in a.game for x in images(g)]:
        m, k = measure(p), kind(os.path.basename(p))
        pool = [b[3] for b in bench if b[2] == k] or [b[3] for b in bench]
        if not pool:
            print(f"| {os.path.basename(p)} | (no benchmarks) | " + ", ".join(f"{x}={m[x]}" for x in KEYS) + " | | |")
            continue
        for key in KEYS:
            med = statistics.median(b[key] for b in pool)
            note = ""
            if key in ("loud_pct", "busy", "colourfulness") and med and m[key] > 1.4 * med:
                note = "**much louder/busier than the benchmarks** (QB-8 overload lead)"
            if key in ("focus_sat", "focus_busy") and m[key] < 0.8 * med and m[key] < 1.0:
                note = "**colour/detail sits outside the board** (QB-8 focus lead)"
            if key == "brightness" and m[key] < 0.75 * med:
                note = "darker than the benchmarks (lobby / readability)"
            print(f"| {os.path.basename(p)} | {key} | {m[key]} | {med} | {note} |")
    print("\nNumbers are leads. Confirm by putting the game's screenshot next to the benchmark shot and looking.")


if __name__ == "__main__":
    main()
