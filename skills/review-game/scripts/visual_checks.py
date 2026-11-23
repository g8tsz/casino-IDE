#!/usr/bin/env python3
"""Measured visual checks for the review-game skill (run after asset_inventory.py).

Turns four eyeball calls into numbers plus sheets to look at:

  1. Style fingerprint per asset family (symbols, character, UI, plates, logo,
     backgrounds): outline darkness/thickness, saturation, colour count, flat
     fill vs gloss highlights. Families that drift from the symbols are flagged.
  2. Text on art: enlarged sheets of every asset likely to carry text, plus OCR
     when Tesseract is installed. Words are checked against Engine's social
     wording list and the restricted-title list.
  3. Readability at real display size: each symbol rendered at its on-screen
     cell size (colour and greyscale) on the board colour, with pairwise checks
     for symbols that share a colour, or a silhouette and brightness.
  4. Lobby test: logo / thumbnail at 200 px and 100 px on dark, navy and light tiles.

Usage:
    python visual_checks.py <frontend-dir> --inventory <out>/inventory.json --out <out>
        [--cell-px 56] [--dpr 2] [--board-bg #14102a] [--symbols "assets/*.png" ...]
        [--extra <game>/art] [--style-guide <game>/design/style_guide.json | none]

  5. Style guide (when <game>/design/style_guide.json exists or --style-guide is given):
     each asset family measured against the agreed guide (outline px and colour,
     saturation budget, background vs symbols, palette distance, hue count, gloss,
     fonts, banned code FX). See references/style-guide-template.md.

Requires Pillow and numpy. Read-only for the game folder.
"""
import argparse
import fnmatch
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from collections import defaultdict

try:
    import numpy as np
    from PIL import Image, ImageDraw, ImageOps
except ImportError:
    sys.exit("Pillow and numpy are required: pip install pillow numpy")

IMAGE_EXT = (".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif")

# Restricted wording lives in social_words.py (shared with engine-review).

def _load_social_words(start):
    """Prefer the repo's canonical engine-review copy (walk up from the game); fall back to ours."""
    import importlib.util
    d = os.path.abspath(start)
    for _ in range(8):
        cand = os.path.join(d, ".claude", "skills", "engine-review", "scripts", "social_words.py")
        if os.path.exists(cand):
            break
        d = os.path.dirname(d)
    else:
        cand = os.path.join(os.path.dirname(os.path.abspath(__file__)), "social_words.py")
    if not os.path.exists(cand):
        cand = os.path.join(os.path.dirname(os.path.abspath(__file__)), "social_words.py")
    spec = importlib.util.spec_from_file_location("social_words", cand)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, cand


SW, SW_PATH = _load_social_words(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else os.getcwd())
SOCIAL_WORDS, SOCIAL_VARIANTS, TITLE_TERMS = SW.SOCIAL_WORDS, SW.SOCIAL_VARIANTS, SW.TITLE_TERMS
SOCIAL_SPLIT, social_hits = SW.SPLIT, SW.social_hits
LOADER_TERMS = re.compile(r"stake[\s_-]?engine|powered\s+by\s+stake|engine[-_]?loader", re.I)

FAMILY_RULES = [  # first match wins; tested against the lowercased relative path
    ("effects", r"effect|poof|spark|particle|glow|halo|smoke|burst|flame|fx"),
    ("logo", r"logo|wordmark"),
    ("plates", r"big-?win|mega|epic|free-?spins|bonus-?buy|win-?banner|plate|banner"),
    ("character", r"host|character|mascot|hero|npc|avatar|bust|wizard|pose"),
    ("ui", r"button|icon|crest|badge|control|rune|frame|panel|meter|corner|ward|switch|toggle"),
    ("background", r"background|\bbg\b|bg[-_]|room|scene|backdrop|floor|loading|splash"),
]
TEXT_HINT = re.compile(r"logo|title|win|plate|banner|bonus|buy|free|spin|sign|label|text|button|loading|splash|crest|badge|thumb|tile|lobby|cover", re.I)
LOBBY_HINT = re.compile(r"logo|thumb|tile|lobby|wordmark|key-?art|cover-?art", re.I)
SOURCE_DIR = re.compile(r"(^|/)(sources?|masters?|psd|raw|wip)/", re.I)
SYMBOL_KEY = re.compile(r"^symbols?([_-]?(list|set|table|defs?))?$", re.I)


# ---------------------------------------------------------------- helpers

def rel(path, root):
    return os.path.relpath(path, root).replace("\\", "/")


def load_rgba(path, longest=256):
    with Image.open(path) as im:
        im = im.convert("RGBA")
        if max(im.size) > longest:
            im.thumbnail((longest, longest), Image.LANCZOS)
        return im.copy()


def erode(mask):
    m = mask.copy()
    m[1:, :] &= mask[:-1, :]
    m[:-1, :] &= mask[1:, :]
    m[:, 1:] &= mask[:, :-1]
    m[:, :-1] &= mask[:, 1:]
    m[0, :] = m[-1, :] = False
    m[:, 0] = m[:, -1] = False
    return m


def hsv(rgb):
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    s = np.where(mx > 0, d / np.maximum(mx, 1e-6), 0)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    h = np.zeros_like(mx)
    nz = d > 1e-6
    rm = nz & (mx == r)
    gm = nz & (mx == g) & ~rm
    bm = nz & ~rm & ~gm
    h[rm] = ((g - b)[rm] / d[rm]) % 6
    h[gm] = (b - r)[gm] / d[gm] + 2
    h[bm] = (r - g)[bm] / d[bm] + 4
    return h * 60, s, mx


def to_lab(rgb):
    c = np.where(rgb > 0.04045, ((rgb + 0.055) / 1.055) ** 2.4, rgb / 12.92)
    x = (c @ np.array([0.4124, 0.3576, 0.1805])) / 0.95047
    y = c @ np.array([0.2126, 0.7152, 0.0722])
    z = (c @ np.array([0.0193, 0.1192, 0.9505])) / 1.08883
    f = lambda t: np.where(t > 0.008856, np.cbrt(t), 7.787 * t + 16 / 116)
    return np.stack([116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))], -1)


def fingerprint(path):
    """Style metrics on the opaque pixels of one image (None if too little art)."""
    im = load_rgba(path)
    arr = np.asarray(im).astype(np.float32) / 255
    rgb, alpha = arr[..., :3], arr[..., 3]
    mask = alpha > 0.5
    if mask.sum() < 300:
        return None
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    h, s, v = hsv(rgb)
    out = {"saturation": float(s[mask].mean())}
    has_edge = (~mask).any()
    if has_edge:  # outline only means something for cut-out art
        rings, m = [], mask
        for _ in range(14):
            nxt = erode(m)
            ring = m & ~nxt
            if ring.sum() == 0:
                break
            rings.append(float(lum[ring].mean()))
            m = nxt
        inner = lum[m].mean() if m.sum() > 50 else np.median(lum[mask])
        thick = 0
        for L in rings:
            if L < max(0.12, 0.6 * inner):
                thick += 1
            else:
                break
        out["outline_dark"] = round(1 - rings[0], 3) if rings else None
        out["outline_pct"] = round(100 * thick / max(im.size), 2)
    else:
        out["outline_dark"] = out["outline_pct"] = None
    inner = erode(erode(mask))
    if inner.sum() > 100:
        dx = np.abs(np.diff(rgb, axis=1)).max(-1)
        dy = np.abs(np.diff(rgb, axis=0)).max(-1)
        flat = np.zeros_like(mask)
        flat[:-1, :-1] = (dx[:-1, :] < 3 / 255) & (dy[:, :-1] < 3 / 255)
        out["flat_fill"] = round(float((flat & inner).sum() / inner.sum()), 3)
    else:
        out["flat_fill"] = None
    out["highlight"] = round(float(((v > 0.9) & (s < 0.2) & mask).sum() / mask.sum()), 4)
    q = (rgb[mask] * 31).astype(np.int32)
    keys = q[:, 0] * 1024 + q[:, 1] * 32 + q[:, 2]
    counts = np.sort(np.bincount(keys))[::-1]
    out["colours90"] = int(np.searchsorted(np.cumsum(counts), 0.9 * counts.sum()) + 1)
    out["saturation"] = round(out["saturation"], 3)
    return out


def dominant(path):
    """Dominant saturated colour (Lab), mean luminance and a 48x48 silhouette of a symbol."""
    im = load_rgba(path, 160)
    arr = np.asarray(im).astype(np.float32) / 255
    rgb, mask = arr[..., :3], arr[..., 3] > 0.5
    if mask.sum() < 50:
        return None
    h, s, v = hsv(rgb)
    sel = mask & (s > 0.3) & (v > 0.2)
    if sel.sum() < 30:
        sel = mask
    bins = (h[sel] // 15).astype(int) % 24
    top = np.bincount(bins, minlength=24)
    k = int(top.argmax())
    hb = (h // 15).astype(int) % 24
    near = sel & (np.minimum((hb - k) % 24, (k - hb) % 24) <= 1)
    col = rgb[near].mean(0) if near.sum() else rgb[sel].mean(0)
    lum = float((rgb[mask] @ np.array([0.2126, 0.7152, 0.0722])).mean())
    bbox = Image.fromarray((mask * 255).astype(np.uint8)).getbbox()
    sil = Image.fromarray((mask * 255).astype(np.uint8)).crop(bbox)
    sil = ImageOps.pad(sil, (48, 48), color=0)
    ch, cs, _ = hsv(col[None])
    return {"rgb": col, "lab": to_lab(col[None])[0], "lum": lum, "sil": np.asarray(sil) > 127,
            "hue": float(ch[0]), "sat": float(cs[0])}


def checker(w, h, a=(90, 90, 96), b=(120, 120, 128), step=12):
    im = Image.new("RGB", (w, h), a)
    d = ImageDraw.Draw(im)
    for y in range(0, h, step):
        for x in range(0, w, step):
            if (x // step + y // step) % 2:
                d.rectangle([x, y, x + step - 1, y + step - 1], fill=b)
    return im


def hex_rgb(s):
    s = s.lstrip("#")
    return tuple(int(s[i:i + 2], 16) for i in (0, 2, 4))


# ---------------------------------------------------------------- symbol set

def find_symbols(root, images, atlases, patterns):
    if patterns:
        out = []
        for r in images:
            if any(fnmatch.fnmatch(r, p) for p in patterns):
                out.append(r)
        return sorted(out), "--symbols"
    by_base = defaultdict(list)
    for r in images:
        by_base[os.path.basename(r)].append(r)
    found = []

    def visit(o, jdir, under):
        """Any image path inside something keyed 'symbol(s)' (static frames; atlases are excluded)."""
        if isinstance(o, dict):
            if under:
                p = next((o[k] for k in ("path", "file", "image", "src", "static") if isinstance(o.get(k), str)), None)
                if p and p.lower().endswith(IMAGE_EXT):
                    c = os.path.normpath(os.path.join(jdir, p)).replace("\\", "/")
                    hits = by_base[os.path.basename(p)]
                    hit = c if c in images else (hits[0] if len(hits) == 1 else None)
                    if hit and hit not in atlases:
                        found.append(hit)
            for k, v in o.items():
                if isinstance(v, (dict, list)):
                    visit(v, jdir, under or bool(SYMBOL_KEY.match(k)))
        elif isinstance(o, list):
            for v in o:
                visit(v, jdir, under)

    for p in glob.glob(os.path.join(root, "**", "*.json"), recursive=True):
        r = rel(p, root)
        if re.search(r"(^|/)(math|locales|i18n|audio)/", r) or os.path.getsize(p) > 3_000_000:
            continue
        try:
            data = json.load(open(p, encoding="utf-8"))
        except (OSError, ValueError):
            continue
        visit(data, r.rsplit("/", 1)[0] if "/" in r else "", False)
    found = sorted(set(found))
    if len(found) >= 4:
        return found, "declared in game JSON"
    folder = [r for r in images if re.search(r"(^|/)symbols?/", r.lower()) and r not in atlases]
    if len(folder) >= 4:
        # several symbol folders (hd/, bonus/, old/) repeat the same names: keep the largest set
        by_dir = defaultdict(list)
        for r in folder:
            by_dir[r.rsplit("/", 1)[0]].append(r)
        best = max(by_dir.values(), key=lambda v: (len(v), -v[0].count("/")))
        return sorted(best), f"symbols/ folder ({best[0].rsplit('/', 1)[0]})"
    # square cut-outs of a shared size, at least 5 in one folder
    groups = defaultdict(list)
    for r, i in images.items():
        if r in atlases or not i.get("alpha") or "w" not in i:
            continue
        w, h = i["w"], i["h"]
        if 0.8 <= w / h <= 1.25 and max(w, h) <= 512 and (i.get("fill_ratio") or 0) >= 0.2:
            groups[(r.rsplit("/", 1)[0] if "/" in r else ".", w)].append(r)
    best = max(groups.values(), key=len, default=[])
    return (sorted(best), "guessed: square cut-outs of one size") if len(best) >= 5 else ([], "none found")


# ---------------------------------------------------------------- checks

def family_of(r, symbols):
    if r in symbols:
        return "symbols"
    low = r.lower()
    for name, pat in FAMILY_RULES:
        if re.search(pat, low):
            return name
    return None


def style_check(root, images, atlases, symbols, unreferenced, out_dir):
    rows, fam = [], defaultdict(list)
    for r, info in sorted(images.items()):
        if r in unreferenced or "error" in info or max(info.get("w", 0), info.get("h", 0)) < 48:
            continue
        f = family_of(r, symbols)
        if not f or f == "effects":
            continue
        if f == "logo" and ("logo" not in os.path.basename(r).lower() and (not info.get("alpha") or max(info["w"], info["h"]) < 300
                            or re.search(r"mask|weight|flow|orb|spark|ember|particle", r, re.I))):
            continue
        path = os.path.join(root, r)
        if r in atlases:  # fingerprint the first frame of an atlas
            x, y, w, h = atlases[r]["rects"][0]
            with Image.open(path) as im:
                tmp = os.path.join(out_dir, "_frame.png")
                im.convert("RGBA").crop((x, y, x + w, y + h)).save(tmp)
            fp, path = fingerprint(tmp), tmp
            if f == "symbols":
                continue
        else:
            fp = fingerprint(path)
        if fp:
            fam[f].append((r, fp))
            rows.append((f, r, fp))
    keys = ["outline_dark", "outline_pct", "saturation", "flat_fill", "highlight", "colours90"]
    med = {}
    for f, items in fam.items():
        med[f] = {}
        for k in keys:
            vals = sorted(fp[k] for _, fp in items if fp.get(k) is not None)
            med[f][k] = vals[len(vals) // 2] if vals else None
    ref = "symbols" if "symbols" in med else (max(fam, key=lambda k: len(fam[k])) if fam else None)
    drift = []
    if ref:
        R = med[ref]
        for f, M in med.items():
            if f in (ref, "background"):  # opaque scenes aren't comparable to cut-outs
                continue
            why = []
            if None not in (M["flat_fill"], R["flat_fill"]) and abs(M["flat_fill"] - R["flat_fill"]) > 0.25:
                why.append(f"flat fill {M['flat_fill']:.0%} vs {R['flat_fill']:.0%} (one is flat vector, the other shaded)")
            if None not in (M["saturation"], R["saturation"]) and abs(M["saturation"] - R["saturation"]) > 0.2:
                why.append(f"saturation {M['saturation']:.2f} vs {R['saturation']:.2f}")
            if None not in (M["outline_pct"], R["outline_pct"]) and max(M["outline_pct"], R["outline_pct"]) > 0.8 and \
                    max(M["outline_pct"], R["outline_pct"]) / max(0.2, min(M["outline_pct"], R["outline_pct"])) > 2:
                why.append(f"outline {M['outline_pct']}% vs {R['outline_pct']}% of size")
            if None not in (M["highlight"], R["highlight"]) and abs(M["highlight"] - R["highlight"]) > 0.04:
                why.append(f"specular highlights {M['highlight']:.1%} vs {R['highlight']:.1%}")
            if None not in (M["colours90"], R["colours90"]) and \
                    max(M["colours90"], R["colours90"]) / max(1, min(M["colours90"], R["colours90"])) > 3:
                why.append(f"colour count {M['colours90']} vs {R['colours90']}")
            if why:
                drift.append((f, ref, why))
    # line-up: up to 4 representatives per family at the same height
    lineup = None
    if fam:
        cell, pad = 150, 10
        fams = sorted(fam)
        W = 140 + 4 * (cell + pad)
        H = 30 + len(fams) * (cell + 24)
        sheet = Image.new("RGB", (W, H), (40, 40, 44))
        d = ImageDraw.Draw(sheet)
        d.text((10, 8), "Style line-up: up to 4 per family (first atlas frame for animated families)", fill=(230, 230, 230))
        ck = checker(cell, cell)
        for i, f in enumerate(fams):
            y = 30 + i * (cell + 24)
            d.text((10, y + cell // 2 - 6), f, fill=(220, 220, 220))
            for j, (r, _) in enumerate(fam[f][:4]):
                x = 140 + j * (cell + pad)
                sheet.paste(ck, (x, y))
                p = os.path.join(root, r)
                try:
                    with Image.open(p) as im:
                        im = im.convert("RGBA")
                        if r in atlases:
                            fx, fy, fw, fh = atlases[r]["rects"][0]
                            im = im.crop((fx, fy, fx + fw, fy + fh))
                        im.thumbnail((cell, cell))
                        sheet.paste(im, (x + (cell - im.size[0]) // 2, y + (cell - im.size[1]) // 2), im)
                except Exception:
                    pass
                d.text((x, y + cell + 4), os.path.basename(r)[:24], fill=(150, 150, 160))
        lineup = os.path.join(out_dir, "style_lineup.png")
        sheet.save(lineup)
    tmp = os.path.join(out_dir, "_frame.png")
    if os.path.exists(tmp):
        os.remove(tmp)
    return rows, med, ref, drift, lineup


def readability(root, symbols, out_dir, cell_px, dpr, board_bg):
    if not symbols:
        return None, [], []
    phys = max(8, round(cell_px * dpr))
    show = cell_px * 3
    pad, label = 12, 16
    W = 150 + len(symbols) * (show + pad)
    H = 40 + 3 * (show + label + pad)
    sheet = Image.new("RGB", (W, H), (40, 40, 44))
    d = ImageDraw.Draw(sheet)
    d.text((10, 8), f"Symbols at {cell_px} CSS px cell (DPR {dpr} = {phys} device px), shown 3x for viewing", fill=(230, 230, 230))
    rows = [("colour", None), ("greyscale", "L"), ("blur check", "small")]
    bg = hex_rgb(board_bg)
    for ri, (name, mode) in enumerate(rows):
        y = 40 + ri * (show + label + pad)
        d.text((10, y + show // 2 - 6), name, fill=(220, 220, 220))
        for j, r in enumerate(symbols):
            x = 150 + j * (show + pad)
            with Image.open(os.path.join(root, r)) as im:
                im = im.convert("RGBA")
                tile = Image.new("RGBA", (phys, phys), bg + (255,))
                fit = im.copy()
                fit.thumbnail((phys, phys), Image.LANCZOS)
                tile.alpha_composite(fit, ((phys - fit.size[0]) // 2, (phys - fit.size[1]) // 2))
                if mode == "L":
                    tile = tile.convert("L").convert("RGBA")
                if mode == "small":  # what a 1x screen or a zoomed-out lobby preview gets
                    tile = tile.resize((max(4, cell_px // 2),) * 2, Image.LANCZOS)
                view = tile.resize((show, show), Image.NEAREST if mode == "small" else Image.LANCZOS)
            sheet.paste(view.convert("RGB"), (x, y))
            if ri == 0:
                d.text((x, y + show + 2), os.path.basename(r)[:20], fill=(150, 150, 160))
    path = os.path.join(out_dir, "readability.png")
    sheet.save(path)
    # pairwise
    info = {r: dominant(os.path.join(root, r)) for r in symbols}
    colour_twins, grey_twins = [], []
    names = [r for r in symbols if info[r]]
    seen_base = {}
    for i, a in enumerate(names):
        for b in names[i + 1:]:
            if os.path.basename(a) == os.path.basename(b):
                continue  # two copies of one symbol
            A, B = info[a], info[b]
            de = float(np.linalg.norm(A["lab"] - B["lab"]))
            iou = float((A["sil"] & B["sil"]).sum() / max(1, (A["sil"] | B["sil"]).sum()))
            # ΔE alone misses "both blue" (a cyan J and an azure Q are ΔE ~30 apart but read as one colour
            # at reel size), so a shared saturated hue family also counts
            hd = abs(A["hue"] - B["hue"]) % 360
            same_family = min(hd, 360 - hd) <= 15 and min(A["sat"], B["sat"]) > 0.5 and abs(A["lab"][0] - B["lab"][0]) < 20 and de < 40
            if de < 15 or same_family:
                colour_twins.append((a, b, round(de, 1), round(iou, 2)))
            if abs(A["lum"] - B["lum"]) < 0.05 and iou > 0.75:
                grey_twins.append((a, b, round(abs(A["lum"] - B["lum"]), 3), round(iou, 2)))
    return path, colour_twins, grey_twins


def scale_check(root, symbols):
    """How big each symbol's art is inside its own canvas. The game draws canvases at one size, so
    a symbol whose art fills less of its canvas renders smaller on the reels."""
    rows = []
    for r in symbols:
        try:
            with Image.open(os.path.join(root, r)) as im:
                im = im.convert("RGBA")
                bb = im.getchannel("A").point(lambda v: 255 if v > 40 else 0).getbbox()
                if not bb:
                    continue
                W, H = im.size
                bw, bh = bb[2] - bb[0], bb[3] - bb[1]
                cx, cy = (bb[0] + bb[2]) / 2 / W - 0.5, (bb[1] + bb[3]) / 2 / H - 0.5
                rows.append({"symbol": r, "long": max(bw / W, bh / H), "area": bw * bh / (W * H), "off": (round(cx, 3), round(cy, 3))})
        except Exception:
            continue
    if len(rows) < 3:
        return rows, []
    longs = sorted(x["long"] for x in rows)
    med = longs[len(longs) // 2]
    out = []
    for x in rows:
        x["vs_median"] = round(x["long"] / med - 1, 3)
        if abs(x["vs_median"]) > 0.2:
            out.append((x["symbol"], x["vs_median"], "smaller" if x["vs_median"] < 0 else "larger"))
        if max(abs(x["off"][0]), abs(x["off"][1])) > 0.08:
            out.append((x["symbol"], x["off"], "off-centre"))
    return rows, out


def text_sheets(root, images, atlases, symbols, unreferenced, out_dir, extra):
    cands, seen = [], set()
    for r, i in sorted(images.items()):
        if r in atlases or r in unreferenced or "error" in i or max(i.get("w", 0), i.get("h", 0)) < 96:
            continue
        if not (r in symbols or TEXT_HINT.search(os.path.basename(r)) or re.search(r"background|room|scene", r, re.I)):
            continue
        stem = os.path.splitext(r)[0]  # room.png + room.webp, or byte-identical copies: check once
        if stem in seen or i.get("sha1") in seen:
            continue
        seen.update({stem, i.get("sha1")})
        cands.append((root, r))
    # extra art folders hold masters; only their shippable lobby/marketing art is checked
    for base, imgs in extra:
        for r, i in sorted(imgs.items()):
            stem = os.path.splitext(r)[0]
            if LOBBY_HINT.search(os.path.basename(r)) and not SOURCE_DIR.search(r) and stem not in seen:
                seen.add(stem)
                cands.append((base, r))
    sheets, cell, pad = [], 420, 12
    per = 6
    for n in range(0, len(cands), per):
        chunk = cands[n:n + per]
        cols = min(3, len(chunk))
        rows = (len(chunk) + cols - 1) // cols
        sheet = Image.new("RGB", (cols * (cell + pad) + pad, 30 + rows * (cell + 20 + pad)), (40, 40, 44))
        d = ImageDraw.Draw(sheet)
        d.text((10, 8), f"Text-on-art check, page {n // per + 1}/{(len(cands) + per - 1) // per}: transcribe every word and glyph", fill=(230, 230, 230))
        ck = checker(cell, cell)
        for k, (base, r) in enumerate(chunk):
            x, y = pad + (k % cols) * (cell + pad), 30 + (k // cols) * (cell + 20 + pad)
            sheet.paste(ck, (x, y))
            with Image.open(os.path.join(base, r)) as im:
                im = im.convert("RGBA")
                bb = im.getchannel("A").getbbox()
                if bb:
                    im = im.crop(bb)  # padding wastes the cell; the label is what matters here
                k = cell / max(im.size)
                im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
                sheet.paste(im, (x + (cell - im.size[0]) // 2, y + (cell - im.size[1]) // 2), im)
            d.text((x, y + cell + 3), r[-56:], fill=(150, 150, 160))
        p = os.path.join(out_dir, f"text_check_p{n // per + 1}.png")
        sheet.save(p)
        sheets.append(p)
    ocr = {}
    exe = shutil.which("tesseract")
    if exe:
        for base, r in cands:
            with Image.open(os.path.join(base, r)) as im:
                im = im.convert("RGBA")
                flat = Image.new("RGB", im.size, (255, 255, 255))
                flat.paste(im, mask=im.getchannel("A"))
                if max(flat.size) < 800:
                    s = 800 / max(flat.size)
                    flat = flat.resize((round(flat.width * s), round(flat.height * s)), Image.LANCZOS)
                fd, tmp = tempfile.mkstemp(suffix=".png")
                os.close(fd)
                flat.save(tmp)
            try:
                txt = subprocess.run([exe, tmp, "stdout", "--psm", "11"], capture_output=True, text=True, timeout=60).stdout
            except Exception:
                txt = ""
            finally:
                os.remove(tmp)
            words = [w for w in re.findall(r"[A-Za-z][A-Za-z']{1,}", txt)]
            if words:
                ocr[r] = words
    return cands, sheets, ocr, bool(exe)


def word_hits(text):
    soc = sorted({w + ("" if k == "listed" else " (variant)") for w, k in social_hits(text)})
    ttl = sorted({t for t in TITLE_TERMS if re.search(t, text.lower())})
    return soc, ttl


def baked_text_leads(root, images, sources):
    """Images likely to carry restricted words: by file name, and SVG <text>. Plus any social twin asset."""
    leads = []
    names = set(images)
    for r in sorted(images):
        stem = os.path.splitext(os.path.basename(r))[0]
        words = sorted({w for w, _ in social_hits(SOCIAL_SPLIT.sub(" ", stem))})
        if not words:
            continue
        base = os.path.splitext(r)[0]
        twins = [n for n in names if n != r and re.search(re.escape(os.path.basename(base)) + r"[-_.]?(social|sweeps|us|sc)\b", n, re.I)
                 or re.search(r"(social|sweeps)[-_/]", n, re.I) and os.path.basename(base) in n]
        refs = [f"{src}:{n}" for src, text in sources.items() for n, line in enumerate(text.splitlines(), 1)
                if stem in line and re.search(r"social|sweeps", line, re.I)]
        leads.append((r, words, "file name", twins, refs[:3]))
    for p in glob.glob(os.path.join(root, "**", "*.svg"), recursive=True):
        try:
            txt = open(p, encoding="utf-8", errors="ignore").read()
        except OSError:
            continue
        shown = " ".join(re.sub(r"<[^>]+>", " ", m) for m in re.findall(r"<text\b[^>]*>(.*?)</text>", txt, re.S | re.I))
        words = sorted({w for w, _ in social_hits(shown)})
        if words:
            leads.append((rel(p, root), words, "SVG <text>", [], []))
    return leads


def lobby(root, images, unreferenced, out_dir, extra):
    cands, seen = [], set()
    for base, imgs in [(root, images)] + extra:
        for r, i in sorted(imgs.items()):
            stem = re.sub(r"[-_@]?\d+x\d+$|@\dx$", "", os.path.basename(os.path.splitext(r)[0]))
            if "error" not in i and LOBBY_HINT.search(os.path.basename(r)) and max(i.get("w", 0), i.get("h", 0)) >= 200 \
                    and r not in unreferenced and not SOURCE_DIR.search(r) and stem not in seen:
                seen.add(stem)
                cands.append((base, r))
    if not cands:
        return None, []
    tiles = [("dark", (11, 11, 15)), ("lobby navy", (26, 44, 56)), ("light", (242, 242, 242))]
    sizes = [200, 100]
    tile = 220
    W = 280 + len(tiles) * len(sizes) * (tile + 10) + tile + 10
    H = 30 + len(cands) * (tile + 30)
    sheet = Image.new("RGB", (W, H), (40, 40, 44))
    d = ImageDraw.Draw(sheet)
    d.text((10, 8), "Lobby test: 200 px and 100 px wide on dark, lobby-navy and light tiles; last column 100 px greyscale", fill=(230, 230, 230))
    for i, (base, r) in enumerate(cands):
        y = 30 + i * (tile + 30)
        d.text((10, y + tile // 2 - 6), r[-40:], fill=(220, 220, 220))
        with Image.open(os.path.join(base, r)) as im:
            im = im.convert("RGBA")
            x = 280
            for size in sizes:
                for tname, col in tiles:
                    t = Image.new("RGBA", (tile, tile), col + (255,))
                    f = im.copy()
                    f.thumbnail((size, size), Image.LANCZOS)
                    t.alpha_composite(f, ((tile - f.size[0]) // 2, (tile - f.size[1]) // 2))
                    sheet.paste(t.convert("RGB"), (x, y))
                    d.text((x, y + tile + 3), f"{size}px {tname}", fill=(150, 150, 160))
                    x += tile + 10
            t = Image.new("RGBA", (tile, tile), (26, 44, 56, 255))
            f = im.copy()
            f.thumbnail((100, 100), Image.LANCZOS)
            t.alpha_composite(f, ((tile - f.size[0]) // 2, (tile - f.size[1]) // 2))
            sheet.paste(t.convert("L").convert("RGB"), (x, y))
            d.text((x, y + tile + 3), "100px greyscale", fill=(150, 150, 160))
    path = os.path.join(out_dir, "lobby_test.png")
    sheet.save(path)
    return path, [r for _, r in cands]


def scan_images(base):
    out = {}
    for p in glob.glob(os.path.join(base, "**", "*"), recursive=True):
        if p.lower().endswith(IMAGE_EXT) and os.path.isfile(p):
            try:
                with Image.open(p) as im:
                    out[rel(p, base)] = {"w": im.size[0], "h": im.size[1]}
            except Exception:
                pass
    return out


# ---------------------------------------------------------------- style guide (references/style-guide-template.md)

GENERIC_FONTS = {"serif", "sans-serif", "monospace", "cursive", "fantasy", "system-ui", "ui-sans-serif", "ui-serif",
                 "ui-monospace", "ui-rounded", "emoji", "math", "fangsong", "inherit", "initial", "unset", "revert", "var"}
SYMBOL_TIERS = ("low", "high", "special", "symbols")


def find_style_guide(frontend):
    """<game>/design/style_guide.json next to the frontend, used automatically when present."""
    for c in (os.path.join(frontend, "..", "design", "style_guide.json"), os.path.join(frontend, "design", "style_guide.json")):
        if os.path.isfile(c):
            return os.path.abspath(c)
    return None


def load_scaled(path, at_px):
    """RGBA float array with the canvas's longest side at at_px (up or down), so px rules compare across sizes."""
    with Image.open(path) as im:
        im = im.convert("RGBA")
        k = at_px / max(im.size)
        im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)
        return np.asarray(im).astype(np.float32) / 255


def lab_of_hex(colours):
    return to_lab(np.array([[c / 255 for c in hex_rgb(h)] for h in colours], dtype=np.float32))


def guide_measure(path, at_px, outline_hex):
    """Outline band (px, colour), saturation, hues, gloss and flat fill for one asset, at the guide's size."""
    arr = load_scaled(path, at_px)
    rgb, mask = arr[..., :3], arr[..., 3] > 0.5
    if mask.sum() < 200:
        return None
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    h, s, v = hsv(rgb)
    m = {"saturation": round(float(s[mask].mean()), 3), "pixels": rgb[mask]}
    sat = mask & (s > 0.35) & (v > 0.25)
    if sat.sum() >= 0.15 * mask.sum():
        bins = np.bincount((h[sat] // 30).astype(int) % 12, minlength=12) / sat.sum()
        m["hues"] = int((bins >= 0.12).sum())
    else:
        m["hues"] = 0  # mostly neutral
    m["specular"] = round(float(((v > 0.9) & (s < 0.2) & mask).sum() / mask.sum()), 4)
    inner = erode(erode(mask))
    if inner.sum() > 100:
        dx = np.abs(np.diff(rgb, axis=1)).max(-1)
        dy = np.abs(np.diff(rgb, axis=0)).max(-1)
        flat = np.zeros_like(mask)
        flat[:-1, :-1] = (dx[:-1, :] < 3 / 255) & (dy[:, :-1] < 3 / 255)
        m["flat_fill"] = round(float((flat & inner).sum() / inner.sum()), 3)
    else:
        m["flat_fill"] = None
    m["outline_px"] = m["outline_hex"] = None
    m["outline_note"] = None
    if not (~mask).any():
        m["outline_note"] = "opaque (no cut-out edge)"
        return m
    rings, cur = [], mask
    for _ in range(max(16, at_px // 10)):
        nxt = erode(cur)
        ring = cur & ~nxt
        if ring.sum() == 0:
            break
        rings.append(ring)
        cur = nxt
    if not rings:
        return m
    inner_lum = float(lum[cur].mean()) if cur.sum() > 50 else float(np.median(lum[mask]))
    g_lum = float(np.array(hex_rgb(outline_hex)) @ np.array([0.2126, 0.7152, 0.0722]) / 255) if outline_hex else 0.05
    if inner_lum < g_lum + 0.1:
        m["outline_note"] = "art too dark to separate an outline"
        return m
    thresh = max(0.12, min(0.6 * inner_lum, g_lum + 0.2))
    band = []
    for ring in rings:
        if float(lum[ring].mean()) < thresh:
            band.append(ring)
        else:
            break
    m["outline_px"] = len(band)
    if band and len(band) == len(rings) or len(band) > max(12, at_px // 16):
        # the dark band runs on past any plausible line width: a dark tile, box or halo around the art
        m["outline_note"] = f"dark edge band {len(band)}+ px: boxed or haloed art, not a line"
        m["outline_box"] = True
    sel = np.logical_or.reduce(band) if band else rings[0]
    col = rgb[sel].mean(0)
    m["outline_hex"] = "#%02x%02x%02x" % tuple(int(round(c * 255)) for c in col)
    m["outline_lab"] = to_lab(col[None])[0]
    m["outline_lum"] = float(col @ np.array([0.2126, 0.7152, 0.0722]))
    return m


def palette_off(pixels, pal_lab, tol):
    """Share of pixels further than tol ΔE from every palette colour, and the worst offenders as hex."""
    q = np.clip(np.round(pixels * 31), 0, 31).astype(np.int32)
    keys, counts = np.unique(q[:, 0] * 1024 + q[:, 1] * 32 + q[:, 2], return_counts=True)
    cols = np.stack([keys // 1024, (keys // 32) % 32, keys % 32], -1).astype(np.float32) / 31
    d = np.linalg.norm(to_lab(cols)[:, None, :] - pal_lab[None, :, :], axis=-1).min(1)
    off = d > tol
    share = float(counts[off].sum() / counts.sum())
    worst = []
    if off.any():
        # merge near-identical offenders so the list names distinct colours
        order = np.argsort(-counts * off)
        for i in order[:200]:
            if not off[i]:
                break
            lab_i = to_lab(cols[i][None])[0]
            if any(np.linalg.norm(lab_i - w[2]) < 10 for w in worst):
                continue
            worst.append(("#%02x%02x%02x" % tuple(int(round(c * 255)) for c in cols[i]), round(float(counts[i] / counts.sum()), 3), lab_i))
            if len(worst) == 3:
                break
    return round(share, 3), [(hx, sh) for hx, sh, _ in worst]


def guide_families(guide, root, images, atlases, symbols, unreferenced):
    """asset -> family name. Guide globs first, then the review's own detection mapped onto guide family names."""
    fams = guide.get("families", {}) or {}
    out = {}
    for r, info in sorted(images.items()):
        if r in unreferenced or r in atlases or "error" in info or max(info.get("w", 0), info.get("h", 0)) < 48:
            continue
        hit = next((f for f, spec in fams.items() if any(fnmatch.fnmatch(r, g) for g in (spec or {}).get("assets", []))), None)
        if hit is None:
            auto = family_of(r, symbols)
            if auto == "symbols":
                hit = "symbols" if "symbols" in fams or not any(t in fams for t in SYMBOL_TIERS[:3]) else "symbols (no tier)"
            elif auto and auto != "effects" and auto in fams:
                hit = auto
        if hit:
            out[r] = hit
    return out


def font_check(root, guide):
    allowed = {f.lower() for v in (guide.get("fonts") or {}).values() for f in (v if isinstance(v, list) else [v]) if f}
    if not allowed:
        return [], set()
    used, bad = set(), []
    pat_css = re.compile(r"font-family\s*:\s*([^;{}]+)", re.I)
    pat_canvas = re.compile(r"\bfont\s*=\s*[`'\"][^`'\"]*?\d+(?:\.\d+)?px\s+([^`'\",]+)", re.I)
    pat_var = re.compile(r"(--[\w-]+)\s*:\s*([^;{}]+)")
    files = {}
    for p in glob.glob(os.path.join(root, "**", "*"), recursive=True):
        if not p.lower().endswith((".css", ".html", ".js", ".mjs", ".svelte")) or not os.path.isfile(p) or os.path.getsize(p) > 3_000_000:
            continue
        r = rel(p, root)
        if re.search(r"(^|/)(node_modules|math|vendor)/|\.min\.js$", r):
            continue
        files[r] = open(p, encoding="utf-8", errors="ignore").read()
    cssvars = {m.group(1): m.group(2).strip() for txt in files.values() for m in pat_var.finditer(txt)}

    def first_font(stack, depth=0):
        """First family of a stack, following var(--x) through the CSS custom properties."""
        head = stack.split(",")[0].strip()
        v = re.match(r"var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$", head) or re.match(r"var\(\s*(--[\w-]+)", head)
        if v and depth < 5:
            return first_font(cssvars.get(v.group(1), v.group(2) if v.lastindex and v.lastindex > 1 else "") or "", depth + 1)
        return head.strip("'\"").strip()

    for r, txt in files.items():
        for pat in (pat_css, pat_canvas):
            for m in pat.finditer(txt):
                first = first_font(m.group(1))
                low = first.lower()
                if not first or low in GENERIC_FONTS or low.startswith("var(") or "${" in first:
                    continue
                used.add(low)
                if low not in allowed:
                    line = txt.count("\n", 0, m.start()) + 1
                    bad.append((f"{r}:{line}", first))
    seen, uniq = set(), []
    for where, f in bad:
        if (where.split(":")[0], f.lower()) not in seen:
            seen.add((where.split(":")[0], f.lower()))
            uniq.append((where, f))
    return uniq, allowed - used


def fx_check(root, guide):
    pats = (guide.get("fx") or {}).get("banned_css") or []
    hits = []
    for p in glob.glob(os.path.join(root, "**", "*"), recursive=True):
        if not p.lower().endswith((".css", ".html", ".js", ".mjs", ".svelte")) or not os.path.isfile(p) or os.path.getsize(p) > 3_000_000:
            continue
        r = rel(p, root)
        if re.search(r"(^|/)(node_modules|math|vendor)/", r):
            continue
        txt = open(p, encoding="utf-8", errors="ignore").read()
        for pat in pats:
            for m in re.finditer(re.escape(pat) if pat.replace("-", "").isalnum() else pat, txt, re.I):
                hits.append((f"{r}:{txt.count(chr(10), 0, m.start()) + 1}", pat))
                break
    return hits


def style_guide_check(guide_path, root, images, atlases, symbols, unreferenced):
    """Measure every asset family against the agreed style guide; returns (rows, family medians, violations, notes)."""
    guide = json.load(open(guide_path, encoding="utf-8"))
    at_px = int(guide.get("measure_at_px", 256))
    ol = guide.get("outline") or {}
    sat_rules = guide.get("saturation") or {}
    pal = guide.get("palette") or {}
    fams_spec = guide.get("families") or {}
    shading = guide.get("shading") or {}
    tol = float(guide.get("palette_tolerance", 22))
    max_off = float(guide.get("max_off_palette", 0.25))
    ol_fams = set(ol.get("families") or [f for f in list(fams_spec) + ["symbols", "symbols (no tier)"] if f not in ("background", "board", "fx")])
    ol_lab = lab_of_hex([ol["colour"]])[0] if ol.get("colour") else None
    shared = list(pal.get("shared", [])) + ([ol["colour"]] if ol.get("colour") else [])
    tier_union = [c for t in ("low", "high", "special", "symbols") for c in pal.get(t, [])]
    notes = []

    def pal_for(f):
        cols = pal.get(f) or (tier_union if f == "symbols (no tier)" else [])
        return lab_of_hex(cols + shared) if cols else None

    assign = guide_families(guide, root, images, atlases, symbols, unreferenced)
    if any((fams_spec.get(t) or {}).get("assets") for t in ("low", "high", "special")):
        loose = [r for r, f in assign.items() if f == "symbols (no tier)"]
        for r in loose:
            del assign[r]
        if loose:
            notes.append(f"{len(loose)} detected symbol image(s) match no tier glob in the guide and were skipped "
                         f"(e.g. {', '.join(loose[:3])}); add them to a family's assets if they ship as symbols")
    rows, viol, by_fam = [], [], defaultdict(list)
    for r, f in assign.items():
        m = guide_measure(os.path.join(root, r), at_px, ol.get("colour"))
        if not m:
            continue
        spec = fams_spec.get(f) or {}
        row = {"asset": r, "family": f, **{k: m[k] for k in ("saturation", "hues", "specular", "flat_fill", "outline_px", "outline_hex", "outline_note")}}
        V = lambda rule, measured, expected: viol.append({"asset": r, "family": f, "rule": rule, "measured": measured, "expected": expected})
        # outline
        if f in ol_fams and ol.get("px") is not None:
            if m.get("outline_box"):
                V("outline", f"dark box/halo {m['outline_px']}+ px instead of a line", f"{float(ol['px']):g} px {ol.get('colour', '')}".strip())
            elif m["outline_px"] is not None and not m["outline_note"]:
                want, t = float(ol["px"]), float(ol.get("tolerance_px", max(1.0, 0.25 * float(ol["px"]))))
                if m["outline_px"] == 0:
                    V("outline", "no dark outline", f"{want:g} px {ol.get('colour', '')}".strip())
                elif abs(m["outline_px"] - want) > t:
                    V("outline thickness", f"{m['outline_px']} px at {at_px} px", f"{want:g} ± {t:g} px")
                if m["outline_px"] and ol_lab is not None:  # colour of a real line only
                    de = float(np.linalg.norm(m["outline_lab"] - ol_lab))
                    lighter = m["outline_lum"] > float(np.array(hex_rgb(ol["colour"])) @ np.array([0.2126, 0.7152, 0.0722]) / 255) + 0.12
                    if de > float(ol.get("max_delta_e", 20)) or lighter:
                        V("outline colour", f"{m['outline_hex']} (ΔE {de:.0f}{', lighter' if lighter else ''})", ol["colour"])
        # saturation per family
        smax = spec.get("saturation_max", sat_rules.get(f"{f}_max"))
        smin = spec.get("saturation_min", sat_rules.get(f"{f}_min"))
        if smax is not None and m["saturation"] > float(smax):
            V("saturation", f"{m['saturation']:.2f}", f"≤ {float(smax):.2f}")
        if smin is not None and m["saturation"] < float(smin):
            V("saturation", f"{m['saturation']:.2f}", f"≥ {float(smin):.2f}")
        # hues, gloss, flat fill
        if spec.get("max_hues") is not None and m["hues"] > int(spec["max_hues"]):
            V("colour families", f"{m['hues']} hue families", f"≤ {spec['max_hues']}")
        if shading.get("max_specular") is not None and m["specular"] > float(shading["max_specular"]):
            V("specular gloss", f"{m['specular']:.1%}", f"≤ {float(shading['max_specular']):.1%}")
        if shading.get("min_flat_fill") is not None and m["flat_fill"] is not None and m["flat_fill"] < float(shading["min_flat_fill"]):
            V("flat fill (shading)", f"{m['flat_fill']:.0%}", f"≥ {float(shading['min_flat_fill']):.0%}")
        # palette
        pl = pal_for(f)
        if pl is not None:
            share, worst = palette_off(m["pixels"], pl, tol)
            row["off_palette"], row["off_colours"] = share, worst
            if share > max_off:
                V("palette", f"{share:.0%} off-palette (" + ", ".join(f"{hx} {sh:.0%}" for hx, sh in worst) + ")", f"≤ {max_off:.0%} beyond ΔE {tol:g}")
        rows.append(row)
        by_fam[f].append(row)
    med = {}
    for f, items in by_fam.items():
        vals = sorted(x["saturation"] for x in items)
        ops = sorted(x["outline_px"] for x in items if x["outline_px"] is not None)
        offs = sorted(x["off_palette"] for x in items if x.get("off_palette") is not None)
        med[f] = {"n": len(items), "saturation": vals[len(vals) // 2],
                  "outline_px": ops[len(ops) // 2] if ops else None, "off_palette": offs[len(offs) // 2] if offs else None,
                  "violations": sum(1 for v in viol if v["family"] == f)}
    # background quieter than the board's symbols
    sym_sats = sorted(x["saturation"] for f, items in by_fam.items() if f in SYMBOL_TIERS or f == "symbols (no tier)" for x in items)
    sym_med = sym_sats[len(sym_sats) // 2] if sym_sats else None
    for f, key in (("background", "background_max"), ("board", "board_max")):
        if f in med and sat_rules.get(key) is not None and med[f]["saturation"] > float(sat_rules[key]):
            viol.append({"asset": f"(family median, {med[f]['n']} assets)", "family": f, "rule": "saturation budget",
                         "measured": f"{med[f]['saturation']:.2f}", "expected": f"≤ {float(sat_rules[key]):.2f}"})
    if "background" in med and sym_med is not None and sat_rules.get("min_gap") is not None:
        gap = sym_med - med["background"]["saturation"]
        if gap < float(sat_rules["min_gap"]):
            viol.append({"asset": "(background vs symbols)", "family": "background", "rule": "background vs symbols",
                         "measured": f"symbols {sym_med:.2f} − background {med['background']['saturation']:.2f} = {gap:.2f}",
                         "expected": f"gap ≥ {float(sat_rules['min_gap']):.2f}"})
    elif sat_rules.get("min_gap") is not None:
        notes.append("background vs symbols gap not measured: " + ("no background assets matched" if "background" not in med else "no symbols matched"))
    order = [f for f in sat_rules.get("order", []) if f in med]
    for a, b in zip(order, order[1:]):
        if med[a]["saturation"] > med[b]["saturation"] + 0.03:
            viol.append({"asset": f"({a} vs {b})", "family": a, "rule": "tier order",
                         "measured": f"{a} {med[a]['saturation']:.2f} > {b} {med[b]['saturation']:.2f}", "expected": f"{a} ≤ {b}"})
    missing = [f for f, spec in fams_spec.items() if (spec or {}).get("assets") and f not in by_fam]
    if missing:
        notes.append("guide families with globs that matched no measurable asset: " + ", ".join(missing))
    bad_fonts, unused_fonts = font_check(root, guide)
    for where, f in bad_fonts:
        viol.append({"asset": where, "family": "fonts", "rule": "font", "measured": f, "expected": "one of the guide's fonts"})
    if unused_fonts:
        notes.append("guide fonts not found in any font-family stack: " + ", ".join(sorted(unused_fonts)))
    for where, pat in fx_check(root, guide):
        viol.append({"asset": where, "family": "fx", "rule": "banned FX (PT-12)", "measured": pat, "expected": "authored FX art"})
    for r in rows:
        r.pop("pixels", None)
    return {"path": guide_path, "status": guide.get("status", "proposed"), "at_px": at_px, "rows": rows, "medians": med,
            "symbol_median_saturation": sym_med, "violations": viol, "notes": notes}


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("frontend")
    ap.add_argument("--inventory", required=True, help="inventory.json from asset_inventory.py")
    ap.add_argument("--out", required=True)
    ap.add_argument("--cell-px", type=float, default=None, help="symbol cell size in CSS px on a 425 px phone (measure it)")
    ap.add_argument("--cols", type=int, default=6, help="board columns, used only to estimate --cell-px")
    ap.add_argument("--dpr", type=float, default=2.0)
    ap.add_argument("--board-bg", default="#14102a", help="colour behind the symbols on the board")
    ap.add_argument("--symbols", nargs="*", default=None, help="glob(s) relative to the frontend; overrides detection")
    ap.add_argument("--extra", nargs="*", default=[], help="other art folders for the lobby/text checks (e.g. <game>/art)")
    ap.add_argument("--style-guide", default=None,
                    help="style_guide.json to measure art against (default: <game>/design/style_guide.json when present; 'none' to skip)")
    args = ap.parse_args()

    root = os.path.abspath(args.frontend)
    inv = json.load(open(args.inventory, encoding="utf-8"))
    images = inv["images"]
    atlases = inv.get("atlases", {})
    unreferenced = set(inv.get("unreferenced", []))
    os.makedirs(args.out, exist_ok=True)
    extra = [(os.path.abspath(e), scan_images(os.path.abspath(e))) for e in args.extra if os.path.isdir(e)]

    symbols, how = find_symbols(root, images, atlases, args.symbols)
    if not args.symbols:
        symbols = [s for s in symbols if s not in unreferenced]
    cell_px = int(round(args.cell_px or (425 - 24) / max(1, args.cols)))

    rows, med, ref, drift, lineup = style_check(root, images, atlases, set(symbols), unreferenced, args.out)
    scale_rows, scale_flags = scale_check(root, symbols)
    read_path, colour_twins, grey_twins = readability(root, symbols, args.out, cell_px, args.dpr, args.board_bg)
    cands, tsheets, ocr, has_ocr = text_sheets(root, images, atlases, set(symbols), unreferenced, args.out, extra)
    lobby_path, lobby_items = lobby(root, images, unreferenced, args.out, extra)
    guide_path = None if (args.style_guide or "").lower() == "none" else (args.style_guide or find_style_guide(root))
    guide = style_guide_check(os.path.abspath(guide_path), root, images, atlases, set(symbols), unreferenced) if guide_path else None

    title = ""
    idx = os.path.join(root, "index.html")
    if os.path.exists(idx):
        m = re.search(r"<title>(.*?)</title>", open(idx, encoding="utf-8", errors="ignore").read(), re.I | re.S)
        title = m.group(1).strip() if m else ""
    title_hits = word_hits(title)[1]
    sources = {}
    for p in glob.glob(os.path.join(root, "**", "*"), recursive=True):
        r = rel(p, root)
        if p.lower().endswith((".html", ".js", ".mjs", ".css", ".json")) and not re.search(r"(^|/)math/", r) \
                and os.path.isfile(p) and os.path.getsize(p) < 3_000_000:
            try:
                sources[r] = open(p, encoding="utf-8", errors="ignore").read()
            except OSError:
                pass
    baked = baked_text_leads(root, images, sources)
    loader_hits = []
    for p in glob.glob(os.path.join(root, "**", "*"), recursive=True):
        r = rel(p, root)
        if LOADER_TERMS.search(os.path.basename(r)):
            loader_hits.append(f"file name: {r}")
        elif p.lower().endswith((".html", ".js", ".css", ".svg", ".json")) and os.path.getsize(p) < 3_000_000 \
                and not re.search(r"(^|/)math/", r):
            try:
                for m in LOADER_TERMS.finditer(open(p, encoding="utf-8", errors="ignore").read()):
                    loader_hits.append(f"{r}: '{m.group(0)}'")
                    break
            except OSError:
                pass

    L = [f"# Visual checks: {root}", ""]
    L.append("## 1. Style fingerprint by family")
    L.append("_Medians per family. outline_dark: 1 = black outline; outline_pct: dark edge band as % of the image's longest side; "
             "flat_fill: share of interior in flat colour (vector art is high, painted/rendered art low); highlight: share of "
             "near-white specular pixels (gloss); colours90: colours covering 90% of pixels._")
    L.append("")
    L.append("| Family | n | outline_dark | outline_pct | saturation | flat_fill | highlight | colours90 |")
    L.append("|---|---|---|---|---|---|---|---|")
    count = defaultdict(int)
    for f, _, _ in rows:
        count[f] += 1
    for f in sorted(med):
        M = med[f]
        fmt = lambda v, p="{:.2f}": "-" if v is None else p.format(v)
        L.append(f"| {f}{' (reference)' if f == ref else ''} | {count[f]} | {fmt(M['outline_dark'])} | {fmt(M['outline_pct'])} | "
                 f"{fmt(M['saturation'])} | {fmt(M['flat_fill'], '{:.0%}')} | {fmt(M['highlight'], '{:.1%}')} | {fmt(M['colours90'], '{}')} |")
    L.append("")
    L += [f"- **{f} drifts from {r}:** " + "; ".join(w) for f, r, w in drift] or ["- no family drifts past the thresholds"]
    L.append(f"- Per-asset values: visual_checks.json. Line-up sheet: {lineup}")
    L.append("- Family membership is by path keywords; check the json if an asset landed in the wrong family.")
    L.append("")
    L.append("## 2. Text on art")
    L.append(f"- Word list: `{SW_PATH}`")
    L.append(f"- Game title (`<title>`): \"{title}\"" + (f": **restricted terms [213]: {', '.join(title_hits)}**" if title_hits else ": no restricted terms [213]"))
    L.append(f"- Stake Engine loader traces [275]: " + ("; ".join(loader_hits[:8]) if loader_hits else "none in file names or source"))
    L.append(f"- {len(cands)} assets likely to carry text, on {len(tsheets)} sheet(s): " + ", ".join(os.path.basename(s) for s in tsheets))
    if has_ocr:
        if ocr:
            L.append("- OCR (Tesseract, rough: misses stylised lettering, invents words from ornament):")
            for r, words in ocr.items():
                soc, ttl = word_hits(" ".join(words))
                extra_note = (f" **social words: {', '.join(soc)}**" if soc else "") + (f" **title terms: {', '.join(ttl)}**" if ttl else "")
                L.append(f"  - `{r}`: {' '.join(words[:20])}{extra_note}")
        else:
            L.append("- OCR ran and read no words.")
    else:
        L.append("- OCR unavailable (Tesseract not installed): transcribe the text sheets by eye; that is the check.")
    L.append("- **Restricted words baked into art [77]** (stake.us / social=true: text in images counts, like any UI text):")
    for r, words, where, twins, refs in baked:
        swap = (f"social variant: {', '.join(twins)}" if twins else "NO social variant found") + \
            (f"; social switch near its reference: {', '.join(refs)}" if refs else "; no social switch next to its reference")
        L.append(f"  - `{r}` ({where}): **{', '.join(words)}**. {swap}")
    if not baked:
        L.append("  - none by file name or SVG text. Text baked into other art is only found by reading the text sheets.")
    L.append("- Then check every word you transcribe against Engine's restricted list, whole words, case-insensitive, "
             "with -, _ and / as word breaks (\"BONUS-BUY\" counts): " + ", ".join(SOCIAL_WORDS)
             + ". Treat inflections and run-together labels the same: " + ", ".join(SOCIAL_VARIANTS) + ".")
    L.append("")
    L.append("## 3. Readability at display size")
    L.append(f"- Symbols ({len(symbols)}, {how}): " + ", ".join(f"`{os.path.basename(s)}`" for s in symbols))
    L.append(f"- Cell {cell_px} CSS px" + ("" if args.cell_px else f" (ESTIMATED from {args.cols} columns on a 425 px phone; pass --cell-px with the measured size)")
             + f", DPR {args.dpr}, board {args.board_bg}. Sheet: {read_path}")
    L += [f"- **Same colour:** `{os.path.basename(a)}` / `{os.path.basename(b)}` (ΔE {de}, silhouette overlap {iou})" for a, b, de, iou in colour_twins] \
        or ["- No symbol pair shares a dominant colour (ΔE < 15)."]
    L += [f"- **Greyscale twins:** `{os.path.basename(a)}` / `{os.path.basename(b)}` (brightness diff {dl}, silhouette overlap {iou})" for a, b, dl, iou in grey_twins] \
        or ["- No pair is both the same brightness and the same shape."]
    if scale_rows:
        L.append("- Art size inside the symbol canvas (longest side of the art ÷ canvas; the game draws every canvas the same size): "
                 + ", ".join(f"`{os.path.basename(x['symbol'])}` {x['long']:.0%}" for x in scale_rows))
    for sym, v, kind in scale_flags:
        if kind == "off-centre":
            L.append(f"- **Off-centre:** `{os.path.basename(sym)}` art centre offset {v} of the canvas (x, y)")
        else:
            L.append(f"- **Drawn {kind} than the set:** `{os.path.basename(sym)}` is {abs(v):.0%} {kind} than the median symbol")
    L.append("")
    L.append("## 4. Lobby test")
    L.append(f"- {lobby_path}: " + ", ".join(f"`{x}`" for x in lobby_items) if lobby_path else "- No logo/thumbnail found by name (logo, thumb, tile, lobby, cover). Pass --extra <game>/art.")
    L.append("")
    L.append("## 5. Style guide")
    if not guide:
        L.append("- No style guide (`<game>/design/style_guide.json`). Run `/review-game <game> --design` to create one; until then "
                 "consistency is judged against the symbols only (section 1).")
    else:
        L.append(f"- Guide: `{guide['path']}` (status: **{guide['status']}**" + ("" if guide["status"] == "agreed" else "; not signed off yet, so violations are leads for the guide as much as the art")
                 + f"). Assets measured at a {guide['at_px']} px canvas.")
        L.append("")
        L.append("| Family | n | median saturation | median outline px | median off-palette | violations |")
        L.append("|---|---|---|---|---|---|")
        for f in sorted(guide["medians"]):
            M = guide["medians"][f]
            L.append(f"| {f} | {M['n']} | {M['saturation']:.2f} | {'-' if M['outline_px'] is None else M['outline_px']} | "
                     f"{'-' if M['off_palette'] is None else format(M['off_palette'], '.0%')} | {M['violations']} |")
        L.append("")
        V = guide["violations"]
        L.append(f"**{len(V)} violation(s).** Confirm each on the asset before reporting it (QB-5 / QB-8 / PT-1 evidence).")
        for v in V:
            L.append(f"- `{v['asset']}` [{v['family']}] **{v['rule']}**: {v['measured']} (guide: {v['expected']})")
        for n in guide["notes"]:
            L.append(f"- Note: {n}")
        unm = [r for r in guide["rows"] if r.get("outline_note") and "boxed" not in r["outline_note"]]
        if unm:
            L.append("- Outline not measurable: " + ", ".join(f"`{os.path.basename(r['asset'])}` ({r['outline_note']})" for r in unm[:12])
                     + (f" and {len(unm) - 12} more" if len(unm) > 12 else ""))
    with open(os.path.join(args.out, "visual_checks.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(L) + "\n")
    json.dump({"symbol_scale": scale_rows, "symbols": symbols, "symbol_source": how, "cell_px": cell_px, "style": [{"family": f, "asset": r, **fp} for f, r, fp in rows],
               "family_medians": med, "drift": drift, "colour_twins": colour_twins, "grey_twins": grey_twins,
               "text_candidates": [r for _, r in cands], "ocr": ocr, "title": title, "title_terms": title_hits,
               "loader_hits": loader_hits, "lobby": lobby_items, "style_guide": guide},
              open(os.path.join(args.out, "visual_checks.json"), "w", encoding="utf-8"), indent=1, default=str)
    sys.stdout.buffer.write(("\n".join(L) + "\n").encode("utf-8"))


if __name__ == "__main__":
    main()
