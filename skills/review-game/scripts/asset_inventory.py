#!/usr/bin/env python3
"""Read-only asset inventory for a game frontend, used by the review-game skill.

Walks the frontend, catalogs every image (size, alpha, bytes), flags common
production problems, maps which assets the code actually references, counts
animation technology in the source, and writes contact sheets so the reviewer
can look at the whole art set at once.

Usage:
    python asset_inventory.py <frontend-dir> --out <dir> [--max-sheet 48] [--max-atlas-rows 10]

Outputs (in --out):
    inventory.md                     human-readable summary with flags (read this first)
    inventory.json                   full data
    sheet_<group>[_pN].png           still-image contact sheets, paginated (look at every one)
    sheet_<group>_atlases[_pN].png   sprite atlases as key frames (first/phases/peak/last)

Requires Python 3.8+ and Pillow (pip install pillow). Nothing in the game
folder is modified.
"""
import argparse
import hashlib
import json
import os
import re
import sys
from collections import Counter, defaultdict

try:
    from PIL import Image, ImageDraw
except ImportError:
    sys.exit("Pillow is required: pip install pillow")

IMAGE_EXT = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp", ".avif"}
VECTOR_EXT = {".svg"}
AUDIO_EXT = {".mp3", ".ogg", ".wav", ".m4a", ".aac", ".webm"}
FONT_EXT = {".ttf", ".otf", ".woff", ".woff2"}
ANIM_DATA_EXT = {".atlas", ".skel", ".json"}  # spine / sprite-sheet metadata
SOURCE_EXT = {".html", ".htm", ".css", ".js", ".mjs", ".ts", ".svelte", ".vue", ".jsx", ".tsx", ".json"}
SKIP_DIRS = {"node_modules", ".git", "graphify-out", "__pycache__", ".svelte-kit", ".cache"}
# Folders that hold math/data, not art; still walked for references but not catalogued as art.
DATA_DIR_HINTS = {"math", "locales", "i18n"}

ANIM_PATTERNS = {
    "css @keyframes": r"@keyframes\s+[\w-]+",
    "css transition": r"\btransition\s*:",
    "requestAnimationFrame": r"requestAnimationFrame\s*\(",
    "GSAP": r"\bgsap\.|TweenMax|TimelineMax",
    "PixiJS": r"\bPIXI\.|from ['\"]pixi\.js",
    "Spine": r"spine|\.skel\b|\.atlas\b",
    "Web Animations API": r"\.animate\s*\(\s*\[",
    "canvas 2D drawing": r"getContext\(\s*['\"]2d",
    "particles": r"particle",
    "easing functions": r"ease(In|Out|InOut)|cubic-bezier|easeOutBack|elastic",
    "screen shake": r"shake",
    "sprite-sheet frames": r"frame(s|Index|Count)\b",
}


def walk(root):
    for dirpath, dirnames, filenames in os.walk(root):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS and not d.startswith(".")]
        for f in filenames:
            yield os.path.join(dirpath, f)


def rel(path, root):
    return os.path.relpath(path, root).replace("\\", "/")


def is_data_path(relpath):
    return any(part.lower() in DATA_DIR_HINTS for part in relpath.split("/")[:-1])


def image_info(path):
    info = {"bytes": os.path.getsize(path)}
    try:
        with Image.open(path) as im:
            info["w"], info["h"] = im.size
            info["mode"] = im.mode
            info["frames"] = getattr(im, "n_frames", 1)
            has_alpha = im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info)
            info["alpha"] = has_alpha
            if has_alpha:
                a = im.convert("RGBA").getchannel("A")
                bbox = a.getbbox()
                info["opaque_bbox"] = bbox
                if bbox:
                    bw, bh = bbox[2] - bbox[0], bbox[3] - bbox[1]
                    info["fill_ratio"] = round((bw * bh) / float(im.size[0] * im.size[1]), 3)
                # semi-transparent edge pixels hint at soft/feathered cutouts or leftover halos
                hist = a.histogram()
                total = sum(hist) or 1
                info["semi_alpha_ratio"] = round(sum(hist[16:240]) / total, 3)
            small = im.convert("RGB").resize((8, 8))
            raw = small.tobytes()
            px = [tuple(raw[i:i + 3]) for i in range(0, len(raw), 3)]
            mean = [sum(c[i] for c in px) / 64.0 for i in range(3)]
            info["mean_rgb"] = [round(m) for m in mean]
    except Exception as e:  # corrupt or unsupported
        info["error"] = str(e)
    with open(path, "rb") as fh:
        info["sha1"] = hashlib.sha1(fh.read()).hexdigest()
    return info


def collect_sources(root):
    texts = {}
    for p in walk(root):
        ext = os.path.splitext(p)[1].lower()
        if ext not in SOURCE_EXT:
            continue
        r = rel(p, root)
        if ext == ".json" and is_data_path(r):
            continue
        if os.path.getsize(p) > 3_000_000:  # skip huge bundles/data blobs
            continue
        try:
            with open(p, encoding="utf-8", errors="ignore") as fh:
                texts[r] = fh.read()
        except OSError:
            pass
    return texts


ASSET_TAIL = r"\.(?:png|jpe?g|webp|gif|svg|avif|mp3|ogg|wav|m4a|woff2?|ttf|otf)"


def _specific(prefix, suffix):
    """True when a computed-name pattern is narrow enough to count as a reference."""
    if len(suffix) >= 8 and re.search(ASSET_TAIL + "$", suffix, re.I):
        return True  # e.g. '-win-v12.webp'
    p = prefix.rstrip("/")
    if not p:
        return False
    # 'assets/' alone would match everything; need a sub-folder or a partial file name
    return (prefix.endswith(("-", "_")) and len(p) >= 5) or p.count("/") >= 1


def computed_patterns(sources):
    """Regexes for asset names the code builds at runtime.

    Covers 'dir/'+x+'-tail.png' concatenation, a lone prefix ('crests/'+id) or suffix
    (x+'-win.webp'), and template literals (`dir/${x}.png`).
    """
    lit = r"['\"]([\w./-]*)['\"]"
    pairs = set()
    for text in sources.values():
        for m in re.finditer(lit + r"\s*\+[^;'\"\n]{1,80}?\+\s*" + lit, text):
            pairs.add((m.group(1), m.group(2)))
        for m in re.finditer(lit + r"\s*\+", text):
            pairs.add((m.group(1), ""))
        for m in re.finditer(r"\+\s*" + lit, text):
            pairs.add(("", m.group(1)))
        for m in re.finditer(r"`([^`\n]*\$\{[^`\n]*)`", text):
            parts = re.split(r"\$\{[^}]*\}", m.group(1))
            pairs.add((parts[0], parts[-1]))
    out = []
    for prefix, suffix in pairs:
        if not (prefix or suffix) or not _specific(prefix, suffix):
            continue
        if suffix and not re.search(ASSET_TAIL + "$", suffix, re.I) and not prefix:
            continue
        head = r"(?:^|/)" + re.escape(prefix.lstrip("./")) if prefix else ""
        tail = re.escape(suffix) + "$" if suffix else ""
        out.append(re.compile(head + r"[\w./-]*" + tail, re.I))
    return out


def is_rig_folder(r, info, group_infos):
    """Layered puppet parts (and similar) share one big canvas on purpose; low fill is expected."""
    name = r.lower()
    if any(f"/{k}/" in "/" + name for k in ("layers", "parts", "pieces", "rig", "bones", "slices")):
        return True
    group = r.rsplit("/", 1)[0] if "/" in r else "."
    sibs = group_infos.get(group, [])
    same = [i for i in sibs if (i.get("w"), i.get("h")) == (info.get("w"), info.get("h")) and i.get("fill_ratio") is not None]
    if len(same) >= 3:
        fills = sorted(i["fill_ratio"] for i in same)
        return fills[len(fills) // 2] < 0.45  # most siblings are sparse on the same canvas
    return False


def flags_for(r, info, group_sizes, group_infos=None, atlas=False):
    out = []
    if "error" in info:
        return ["unreadable: " + info["error"]]
    w, h = info["w"], info["h"]
    longest = max(w, h)
    name = r.lower()
    is_bg = any(k in name for k in ("background", "bg", "backdrop", "scene"))
    is_symbol = "symbol" in name or "/sym" in name
    if is_bg and 64 <= longest < 1600:  # smaller "bg" files are tiles/swatches meant to repeat
        out.append(f"background only {w}x{h}: will look soft on 1080p+ screens")
    if is_symbol and longest < 200:
        out.append(f"symbol only {w}x{h}: soft on hi-DPI reels unless intentionally pixel art")
    if not is_bg and longest < 64 and info["bytes"] > 0:
        out.append(f"tiny image {w}x{h}")
    if info["bytes"] > 2_500_000:
        out.append(f"heavy file {info['bytes'] // 1024} KB")
    rig = is_rig_folder(r, info, group_infos or {})
    if (info.get("alpha") and info.get("fill_ratio") is not None and info["fill_ratio"] < 0.45
            and not is_bg and not atlas and not rig):
        out.append(f"artwork fills only {int(info['fill_ratio'] * 100)}% of canvas (uneven padding/scale vs siblings likely)")
    if info.get("alpha") is False and is_symbol and not atlas:
        out.append("symbol has no transparency (boxed/opaque cutout)")
    if info.get("semi_alpha_ratio", 0) > 0.25 and not is_bg and not atlas:
        out.append("large soft-alpha area: check for halos, glow used to hide edges, or bad cutout")
    # inconsistent size within its folder (atlases are sized by frame count, not art)
    group = r.rsplit("/", 1)[0] if "/" in r else "."
    sizes = group_sizes.get(group)
    if sizes and len(sizes) >= 3 and not atlas:
        common, n = Counter(sizes).most_common(1)[0]
        if (w, h) != common and n >= 2 and n / len(sizes) >= 0.5:
            out.append(f"size {w}x{h} differs from folder norm {common[0]}x{common[1]}")
    return out


RECT_KEYS = ("frameRects", "frames", "rects", "sprites")
IMAGE_KEYS = ("path", "file", "image", "src", "texture", "sheet", "atlas")


def _rect(v):
    if isinstance(v, (list, tuple)) and len(v) == 4 and all(isinstance(n, (int, float)) for n in v):
        return tuple(int(n) for n in v)
    if isinstance(v, dict):
        f = v.get("frame", v)
        if isinstance(f, dict) and all(k in f for k in ("x", "y", "w", "h")):
            return (int(f["x"]), int(f["y"]), int(f["w"]), int(f["h"]))
        if isinstance(f, (list, tuple)):
            return _rect(f)
    return None


def parse_rects(v):
    """Frame rects from [[x,y,w,h]], [{x,y,w,h}], {name: {frame:{...}}} (TexturePacker) and similar."""
    if isinstance(v, list):
        rects = [_rect(x) for x in v]
        names = [None] * len(rects)
    elif isinstance(v, dict):
        names = list(v.keys())
        rects = [_rect(v[k]) for k in names]
    else:
        return None, None
    if len(rects) < 2 or any(r is None or r[2] <= 0 or r[3] <= 0 for r in rects):
        return None, None
    return rects, names


def find_atlases(root, images):
    """Map image rel path -> frame data, from any JSON that lists frame rects for that image."""
    by_base = defaultdict(list)
    for r in images:
        by_base[os.path.basename(r)].append(r)
    found = {}

    def resolve(img, jdir):
        for base in (jdir, ""):
            cand = os.path.normpath(os.path.join(base, img.lstrip("./"))).replace("\\", "/")
            if cand in images:
                return cand
        hits = by_base.get(os.path.basename(img), [])
        return hits[0] if len(hits) == 1 else None

    def visit(o, jdir, jrel, key):
        if isinstance(o, dict):
            img = next((o[k] for k in IMAGE_KEYS if isinstance(o.get(k), str) and re.search(ASSET_TAIL + "$", o[k], re.I)), None)
            meta = o.get("meta")
            if not img and isinstance(meta, dict) and isinstance(meta.get("image"), str):
                img = meta["image"]
            if img:
                for rk in RECT_KEYS:
                    rects, names = parse_rects(o.get(rk))
                    if rects:
                        target = resolve(img, jdir)
                        if target and target not in found:
                            durs = o.get("durationsMs") or o.get("durations")
                            found[target] = {
                                "state": key, "source": jrel, "rects": rects, "names": names,
                                "durations": durs if isinstance(durs, list) and len(durs) == len(rects) else None,
                                "phases": o.get("phaseFrameStarts") if isinstance(o.get("phaseFrameStarts"), dict) else {},
                                "loop": o.get("loop"),
                            }
                        break
            for k, v in o.items():
                visit(v, jdir, jrel, k)
        elif isinstance(o, list):
            for v in o:
                visit(v, jdir, jrel, key)

    for p in walk(root):
        if not p.lower().endswith(".json"):
            continue
        r = rel(p, root)
        if is_data_path(r) or os.path.getsize(p) > 3_000_000:
            continue
        try:
            with open(p, encoding="utf-8") as fh:
                data = json.load(fh)
        except (OSError, ValueError):
            continue
        jdir = r.rsplit("/", 1)[0] if "/" in r else ""
        visit(data, jdir, r, "")
    return found


def _segments(profile, min_gap=2):
    """Runs of non-empty entries in a 1-D alpha profile, split by gaps of >= min_gap empty entries."""
    segs, start, gap = [], None, 0
    for i, v in enumerate(profile):
        if v > 0:
            if start is None:
                start = i
            gap, end = 0, i
        elif start is not None:
            gap += 1
            if gap >= min_gap:
                segs.append((start, end + 1))
                start = None
    if start is not None:
        segs.append((start, end + 1))
    return segs


ATLAS_NAME = re.compile(r"atlas|sheet|strip|frames|sprite", re.I)


def guess_atlas(path, info):
    """Frame grid for an image with no metadata: transparent gutters first, then square strips."""
    w, h = info.get("w"), info.get("h")
    if not w or not h:
        return None
    strip = (w % h == 0 and w // h >= 4) or (h % w == 0 and h // w >= 4)
    if not (ATLAS_NAME.search(os.path.basename(path)) or strip):
        return None
    rects = None
    if info.get("alpha"):
        try:
            with Image.open(path) as im:
                a = im.convert("RGBA").getchannel("A")
                cols = list(a.resize((w, 1), Image.BOX).tobytes())
                rows = list(a.resize((1, h), Image.BOX).tobytes())
                cs, rs = _segments(cols), _segments(rows)
                if len(cs) * len(rs) >= 4:
                    rects = []
                    for y0, y1 in rs:
                        for x0, x1 in cs:
                            if a.crop((x0, y0, x1, y1)).getbbox():
                                rects.append((x0, y0, x1 - x0, y1 - y0))
        except Exception:
            rects = None
    if rects:
        # gutters inside one frame (floating sparks, a gap under the feet) split it into
        # pieces; real frames come out roughly the same size
        ws, hs = sorted(r[2] for r in rects), sorted(r[3] for r in rects)
        mw, mh = ws[len(ws) // 2], hs[len(hs) // 2]
        if mw < 24 or mh < 24 or any(abs(r[2] - mw) > .25 * mw or abs(r[3] - mh) > .25 * mh for r in rects):
            rects = None
    if strip:  # an exact strip of square cells is the stronger signal
        n = w // h if w >= h else h // w
        if not rects or len(rects) != n:
            rects = None
    if not rects and strip:
        if w >= h:
            rects = [(i * h, 0, h, h) for i in range(w // h)]
        else:
            rects = [(0, i * w, w, w) for i in range(h // w)]
    if not rects or len(rects) < 4:
        return None
    return {"state": None, "source": "guessed from gutters/strip shape", "rects": rects, "names": [None] * len(rects),
            "durations": None, "phases": {}, "loop": None}


def key_frames(im, atlas, limit=6):
    """First, last, named phase starts and the frame that differs most from frame 0 (the 'peak')."""
    rects = atlas["rects"]
    n = len(rects)
    picks = {0: "first", n - 1: "last"}
    for name, idx in (atlas.get("phases") or {}).items():
        if isinstance(idx, int) and 0 <= idx < n:
            picks.setdefault(idx, name)
    try:
        from PIL import ImageChops, ImageStat

        def thumb(r):
            x, y, w, h = r
            return im.crop((x, y, x + w, y + h)).resize((32, 32))
        base = thumb(rects[0])
        step = max(1, n // 96)
        scores = [(sum(ImageStat.Stat(ImageChops.difference(base, thumb(rects[i]))).mean), i) for i in range(1, n, step)]
        if scores:
            peak = max(scores)[1]
            picks.setdefault(peak, "peak")
    except Exception:
        pass
    if len(picks) == 2 and n > 2:
        picks.setdefault(n // 2, "middle")
    order = sorted(picks)
    if len(order) > limit:  # keep first, last, peak; then phases in order
        must = {0, n - 1} | {i for i, v in picks.items() if v == "peak"}
        rest = [i for i in order if i not in must][: limit - len(must)]
        order = sorted(must | set(rest))
    return [(i, picks[i]) for i in order]


ACTION_STATE = re.compile(r"win|cast|celebrat|land|trigger|big|hit|burst|explo|attack|react|spell|bonus", re.I)


def motion_stats(im, atlas):
    """How much an atlas actually moves: peak pixel change vs frame 0 (0-255) and silhouette change.

    A win state with a tiny peak and no silhouette change is glow/shimmer over one static drawing.
    """
    from PIL import ImageChops, ImageStat
    rects = atlas["rects"]

    def thumb(r):
        x, y, w, h = r
        return im.crop((x, y, x + w, y + h)).resize((48, 48))
    base = thumb(rects[0])
    bb0 = base.getchannel("A").getbbox()
    area = lambda b: (b[2] - b[0]) * (b[3] - b[1]) if b else 0
    peak = sil = 0.0
    step = max(1, len(rects) // 96)
    for r in rects[1::step]:
        t = thumb(r)
        peak = max(peak, sum(ImageStat.Stat(ImageChops.difference(base, t)).mean) / 4)
        b = t.getchannel("A").getbbox()
        if bb0 and b:
            sil = max(sil, abs(area(b) - area(bb0)) / max(1, area(bb0)))
    return {"peak": round(peak, 1), "silhouette": round(sil, 3)}


def atlas_sheet(entries, root, out_path, title):
    """One row per atlas: label column plus its key frames at readable size."""
    cell, pad, label_w, row_label = 160, 10, 250, 16
    max_frames = max(len(e[2]) for e in entries)
    W = label_w + max_frames * (cell + pad) + pad
    H = 30 + len(entries) * (cell + row_label + pad) + pad
    sheet = Image.new("RGB", (W, H), (40, 40, 44))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 8), title, fill=(230, 230, 230))
    checker = Image.new("RGB", (cell, cell), (90, 90, 96))
    cd = ImageDraw.Draw(checker)
    for y in range(0, cell, 16):
        for x in range(0, cell, 16):
            if (x // 16 + y // 16) % 2:
                cd.rectangle([x, y, x + 15, y + 15], fill=(120, 120, 128))
    for row, (r, atlas, picks) in enumerate(entries):
        cy = 30 + pad + row * (cell + row_label + pad)
        n = len(atlas["rects"])
        total = sum(atlas["durations"]) if atlas.get("durations") else None
        lines = [os.path.basename(r)[:34], f"{n} frames  {atlas['rects'][0][2]}x{atlas['rects'][0][3]}"]
        if atlas.get("state"):
            lines.append(f"state: {atlas['state']}")
        if total:
            lines.append(f"{total} ms" + ("  loop" if atlas.get("loop") else ""))
        lines.append(("meta: " + atlas["source"])[:36])
        for j, t in enumerate(lines):
            draw.text((pad, cy + 4 + j * 15), t, fill=(220, 220, 220) if j == 0 else (150, 150, 160))
        try:
            with Image.open(os.path.join(root, r)) as src:
                src = src.convert("RGBA")
                for k, (idx, why) in enumerate(picks):
                    cx = label_w + k * (cell + pad)
                    sheet.paste(checker, (cx, cy))
                    x, y, w, h = atlas["rects"][idx]
                    fr = src.crop((x, y, x + w, y + h))
                    k_up = cell // max(w, h)
                    if k_up >= 2:  # small / pixel-art frames: integer upscale keeps pixels crisp
                        fr = fr.resize((w * k_up, h * k_up), Image.NEAREST)
                    fr.thumbnail((cell, cell))
                    sheet.paste(fr, (cx + (cell - fr.size[0]) // 2, cy + (cell - fr.size[1]) // 2), fr)
                    draw.text((cx, cy + cell + 2), f"#{idx} {why}"[:24], fill=(200, 200, 210))
        except Exception:
            draw.text((label_w, cy + cell // 2), "unreadable", fill=(255, 90, 90))
    sheet.save(out_path)
    return out_path


def pages(items, size):
    size = max(1, size)
    return [items[i:i + size] for i in range(0, len(items), size)] or [[]]


def contact_sheet(items, root, out_path, title, max_items, prefix=""):
    items = items[:max_items]
    if not items:
        return None
    cell, pad, label_h = 220, 10, 30
    cols = min(6, len(items))
    rows = (len(items) + cols - 1) // cols
    W = cols * (cell + pad) + pad
    H = rows * (cell + label_h + pad) + pad + 30
    sheet = Image.new("RGB", (W, H), (40, 40, 44))
    draw = ImageDraw.Draw(sheet)
    draw.text((pad, 8), title, fill=(230, 230, 230))
    # checkerboard behind transparent art so cutout problems are visible
    checker = Image.new("RGB", (cell, cell), (90, 90, 96))
    cd = ImageDraw.Draw(checker)
    for y in range(0, cell, 16):
        for x in range(0, cell, 16):
            if (x // 16 + y // 16) % 2:
                cd.rectangle([x, y, x + 15, y + 15], fill=(120, 120, 128))
    for i, (r, info) in enumerate(items):
        cx = pad + (i % cols) * (cell + pad)
        cy = 30 + pad + (i // cols) * (cell + label_h + pad)
        sheet.paste(checker, (cx, cy))
        try:
            with Image.open(os.path.join(root, r)) as im:
                im = im.convert("RGBA")
                im.thumbnail((cell, cell))
                ox = cx + (cell - im.size[0]) // 2
                oy = cy + (cell - im.size[1]) // 2
                sheet.paste(im, (ox, oy), im)
        except Exception:
            draw.text((cx + 8, cy + cell // 2), "unreadable", fill=(255, 90, 90))
        label = r[len(prefix) + 1:] if prefix and r.startswith(prefix + "/") else os.path.basename(r)
        if len(label) > 30:
            label = label[:27] + "..."
        dims = f"{info.get('w', '?')}x{info.get('h', '?')}"
        draw.text((cx, cy + cell + 3), label, fill=(220, 220, 220))
        draw.text((cx, cy + cell + 15), dims, fill=(150, 150, 160))
    sheet.save(out_path)
    return out_path


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("frontend", help="game frontend folder (the one holding index.html)")
    ap.add_argument("--out", required=True, help="output folder (use a scratch dir, not the game)")
    ap.add_argument("--max-sheet", type=int, default=48, help="images per contact sheet page")
    ap.add_argument("--max-atlas-rows", type=int, default=10, help="atlases per atlas sheet page")
    args = ap.parse_args()

    root = os.path.abspath(args.frontend)
    if not os.path.isdir(root):
        sys.exit(f"not a folder: {root}")
    os.makedirs(args.out, exist_ok=True)

    images, vectors, audio, fonts, anim_data = {}, [], [], [], []
    for p in walk(root):
        r = rel(p, root)
        ext = os.path.splitext(p)[1].lower()
        if is_data_path(r):
            continue
        if ext in IMAGE_EXT:
            images[r] = image_info(p)
        elif ext in VECTOR_EXT:
            vectors.append(r)
        elif ext in AUDIO_EXT:
            audio.append(r)
        elif ext in FONT_EXT:
            fonts.append(r)
        elif ext in {".atlas", ".skel"}:
            anim_data.append(r)

    group_sizes, group_infos = defaultdict(list), defaultdict(list)
    for r, info in images.items():
        if "w" in info:
            g = r.rsplit("/", 1)[0] if "/" in r else "."
            group_sizes[g].append((info["w"], info["h"]))
            group_infos[g].append(info)

    atlases = find_atlases(root, images)
    for r, info in images.items():
        if r not in atlases and "error" not in info:
            guess = guess_atlas(os.path.join(root, r), info)
            if guess:
                atlases[r] = guess

    sources = collect_sources(root)
    blob = "\n".join(sources.values())

    all_assets = list(images) + vectors + audio + fonts
    computed = computed_patterns(sources)

    # references: basename (with and without extension) appearing anywhere in source,
    # or a match against a name the code builds at runtime ('assets/'+tier+'-win.webp')
    referenced, unreferenced, by_computed = [], [], []
    for r in all_assets:
        base = os.path.basename(r)
        stem = os.path.splitext(base)[0]
        if base in blob or (len(stem) > 3 and re.search(r"['\"/]" + re.escape(stem) + r"['\"]", blob)):
            referenced.append(r)
        elif any(p.search(r) for p in computed):
            referenced.append(r)
            by_computed.append(r)
        else:
            unreferenced.append(r)

    # referenced asset paths that don't exist on disk. Fragments of computed names are
    # skipped; a reference whose stem exists with another extension is reported apart.
    on_disk_stems = defaultdict(set)
    for r in all_assets:
        on_disk_stems[os.path.splitext(os.path.basename(r))[0]].add(os.path.splitext(r)[1].lower())
    missing, ext_mismatch = set(), set()
    for src, text in sources.items():
        for m in re.finditer(r"['\"(`]([\w./-]+\.(?:png|jpe?g|webp|gif|svg|mp3|ogg|wav|woff2?|ttf|otf))['\")`]", text, re.I):
            ref = m.group(1)
            if ref.startswith(("http:", "https:", "data:")):
                continue
            before = text[max(0, m.start() - 3):m.start()].rstrip()
            if (not ref[0].isalnum() and ref[0] not in "./") or before.endswith(("+", "}")):
                continue  # tail of a string built at runtime
            candidates = [
                os.path.normpath(os.path.join(root, ref.lstrip("./"))),
                os.path.normpath(os.path.join(root, os.path.dirname(src), ref)),
            ]
            if any(os.path.exists(c) for c in candidates):
                continue
            if any(os.path.basename(ref) == os.path.basename(k) for k in images):
                continue
            stem, ext = os.path.splitext(os.path.basename(ref))
            others = on_disk_stems.get(stem, set()) - {ext.lower()}
            if others:
                ext_mismatch.add(f"{ref} -> ships as {', '.join(sorted(others))}  (in {src})")
            else:
                missing.add(f"{ref}  (in {src})")

    dupes = defaultdict(list)
    for r, info in images.items():
        dupes[info["sha1"]].append(r)
    dupes = [v for v in dupes.values() if len(v) > 1]

    flagged = {}
    for r, info in images.items():
        f = flags_for(r, info, group_sizes, group_infos, atlas=r in atlases)
        if f:
            flagged[r] = f

    anim = {}
    for label, pat in ANIM_PATTERNS.items():
        hits = defaultdict(int)
        for src, text in sources.items():
            n = len(re.findall(pat, text, re.I))
            if n:
                hits[src] += n
        if hits:
            anim[label] = dict(sorted(hits.items(), key=lambda kv: -kv[1])[:6])
    keyframe_names = sorted(set(re.findall(r"@keyframes\s+([\w-]+)", blob)))

    # contact sheets per top-level asset group (two levels deep)
    groups = defaultdict(list)
    for r, info in sorted(images.items()):
        parts = r.split("/")
        key = "/".join(parts[:2]) if len(parts) > 2 else (parts[0] if len(parts) > 1 else "root")
        groups[key].append((r, info))
    # still art goes on paginated contact sheets; atlases get their own sheets showing
    # key frames at readable size (a whole 96-frame atlas shrunk to 220px is confetti)
    sheets = []
    atlas_rows = []
    for g, items in sorted(groups.items()):
        safe = re.sub(r"[^\w-]+", "_", g).strip("_") or "root"
        still = [(r, i) for r, i in items if r not in atlases]
        anims = [(r, i) for r, i in items if r in atlases]
        chunks = pages(still, args.max_sheet) if still else []
        for n, chunk in enumerate(chunks, 1):
            suffix = f"_p{n}" if len(chunks) > 1 else ""
            label = f"{g}  ({len(still)} still images" + (f", page {n}/{len(chunks)})" if len(chunks) > 1 else ")")
            path = os.path.join(args.out, f"sheet_{safe}{suffix}.png")
            if contact_sheet(chunk, root, path, label, len(chunk), prefix=g):
                sheets.append(path)
        entries = []
        for r, _ in anims:
            try:
                with Image.open(os.path.join(root, r)) as im:
                    rgba = im.convert("RGBA")
                    picks = key_frames(rgba, atlases[r])
                    atlases[r]["motion"] = motion_stats(rgba, atlases[r])
            except Exception:
                picks = [(0, "first")]
            mo = atlases[r].get("motion")
            label = f"{atlases[r].get('state') or ''} {os.path.basename(r)}"
            if mo and ACTION_STATE.search(label) and not re.search(r"effect|poof|fx|particle", r, re.I)                     and atlases[r].get("loop") is not True and mo["peak"] < 6 and mo["silhouette"] < 0.05:
                flagged.setdefault(r, []).append(
                    f"action animation barely moves (peak change {mo['peak']}/255, silhouette {mo['silhouette']:+.0%}): "
                    "likely glow/shimmer on a static drawing")
            entries.append((r, atlases[r], picks))
            a = atlases[r]
            atlas_rows.append((r, len(a["rects"]), f"{a['rects'][0][2]}x{a['rects'][0][3]}",
                               sum(a["durations"]) if a.get("durations") else None, a.get("loop"), a["source"],
                               ", ".join(f"#{i} {why}" for i, why in picks), a.get("motion")))
        chunks = pages(entries, args.max_atlas_rows) if entries else []
        for n, chunk in enumerate(chunks, 1):
            suffix = f"_p{n}" if len(chunks) > 1 else ""
            label = f"{g}  sprite atlases ({len(entries)}): key frames" + (f", page {n}/{len(chunks)}" if len(chunks) > 1 else "")
            path = os.path.join(args.out, f"sheet_{safe}_atlases{suffix}.png")
            sheets.append(atlas_sheet(chunk, root, path, label))

    data = {
        "frontend": root,
        "counts": {"images": len(images), "svg": len(vectors), "audio": len(audio), "fonts": len(fonts), "spine/atlas": len(anim_data)},
        "images": images,
        "flags": flagged,
        "duplicates": dupes,
        "unreferenced": unreferenced,
        "referenced_by_computed_name": by_computed,
        "missing_references": sorted(missing),
        "extension_mismatch": sorted(ext_mismatch),
        "atlases": {r: {k: v for k, v in a.items() if k != "names"} for r, a in atlases.items()},
        "animation_tech": anim,
        "keyframes": keyframe_names,
        "audio": audio,
        "fonts": fonts,
        "anim_data": anim_data,
        "contact_sheets": sheets,
    }
    with open(os.path.join(args.out, "inventory.json"), "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=1, default=str)

    L = [f"# Asset inventory: {root}", ""]
    c = data["counts"]
    L.append(f"Images {c['images']} | SVG {c['svg']} | audio {c['audio']} | fonts {c['fonts']} | spine/atlas {c['spine/atlas']}")
    L.append("")
    L.append("## Images by folder")
    L.append("| Folder | Count | Sizes |")
    L.append("|---|---|---|")
    for g, items in sorted(groups.items()):
        sizes = Counter(f"{i.get('w', '?')}x{i.get('h', '?')}" for _, i in items)
        L.append(f"| {g} | {len(items)} | " + ", ".join(f"{s} x{n}" for s, n in sizes.most_common(5)) + " |")
    L.append("")
    L.append("## Flags (leads to verify by looking, not verdicts)")
    if flagged:
        # collapse the same kind of flag repeated across a folder (e.g. 200 sprite frames) into one line
        kind = lambda msg: re.split(r"[\d:(]", msg, 1)[0].strip()
        buckets = defaultdict(list)
        for r, f in flagged.items():
            folder = r.rsplit("/", 1)[0] if "/" in r else "."
            for msg in f:
                buckets[(folder, kind(msg))].append((r, msg))
        lines = defaultdict(list)
        for (folder, k), hits in sorted(buckets.items()):
            if len(hits) > 5:
                L.append(f"- `{folder}/` x{len(hits)}: {k} (e.g. `{os.path.basename(hits[0][0])}`: {hits[0][1]})")
            else:
                for r, msg in hits:
                    lines[r].append(msg)
        for r, msgs in sorted(lines.items()):
            L.append(f"- `{r}`: " + "; ".join(msgs))
    else:
        L.append("- none")
    L.append("")
    if dupes:
        L.append("## Byte-identical duplicates")
        for d in dupes:
            L.append("- " + ", ".join(f"`{x}`" for x in d))
        L.append("")
    L.append("## Unreferenced in source (likely dead weight; names built in code were already matched)")
    if by_computed:
        L.append(f"_{len(by_computed)} assets matched only through names built at runtime (e.g. `{by_computed[0]}`)._")
    # collapse whole unreferenced folders so 40 dead frames read as one line
    folders = defaultdict(list)
    for u in unreferenced:
        folders[u.rsplit("/", 1)[0] if "/" in u else "."].append(u)
    totals = Counter((a.rsplit("/", 1)[0] if "/" in a else ".") for a in all_assets)
    shown = 0
    for folder, items in sorted(folders.items()):
        if len(items) >= 4 and len(items) >= 0.8 * totals[folder]:
            whole = f"all {len(items)}" if len(items) == totals[folder] else f"{len(items)} of {totals[folder]}"
            L.append(f"- `{folder}/` ({whole} files)")
            shown += 1
        else:
            for u in items:
                if shown < 60:
                    L.append(f"- `{u}`")
                shown += 1
    if not unreferenced:
        L.append("- none")
    elif shown > 60:
        L.append(f"- ... {shown - 60} more (see inventory.json)")
    L.append("")
    L.append("## Referenced but not found on disk")
    L += [f"- `{m}`" for m in sorted(missing)[:40]] or ["- none"]
    L.append("")
    if ext_mismatch:
        L.append("## Referenced with a different extension than ships (check the loader swaps it; else broken)")
        L += [f"- `{m}`" for m in sorted(ext_mismatch)[:40]]
        L.append("")
    L.append("## Sprite atlases (shown as key frames on the *_atlases sheets)")
    if atlas_rows:
        L.append("_Motion: peak = largest per-pixel change from frame 0 (0-255); silhouette = largest change in outline area. "
                 "Under ~6 with no silhouette change is glow/shimmer on one drawing, not real animation._")
        L.append("| Atlas | Frames | Cell | Total ms | Loop | Motion (peak / silhouette) | Metadata | Key frames shown |")
        L.append("|---|---|---|---|---|---|---|---|")
        for r, n, cellsz, total, loop, src, picks, mo in atlas_rows:
            mot = f"{mo['peak']} / {mo['silhouette']:+.0%}" if mo else "?"
            L.append(f"| `{r}` | {n} | {cellsz} | {total if total else '?'} | {'yes' if loop else ('no' if loop is False else '?')} | {mot} | {src} | {picks} |")
    else:
        L.append("- none detected")
    L.append("")
    L.append("## Animation technology in source")
    if anim:
        for label, hits in anim.items():
            L.append(f"- **{label}**: " + ", ".join(f"`{s}` ({n})" for s, n in hits.items()))
    else:
        L.append("- none detected (static presentation?)")
    if keyframe_names:
        L.append(f"- keyframes: {', '.join(keyframe_names[:40])}")
    L.append("")
    L.append("## Audio")
    L += [f"- `{a}`" for a in audio] or ["- none"]
    L.append("")
    L.append("## Contact sheets (open every one)")
    L += [f"- {s}" for s in sheets] or ["- none"]
    with open(os.path.join(args.out, "inventory.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(L) + "\n")

    print("\n".join(L))


if __name__ == "__main__":
    main()
