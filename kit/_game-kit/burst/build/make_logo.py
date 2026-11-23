"""Builds frontend/assets/game-logo.png (and art/game-logo.png): the title in the pixel font, a dark rim, scaled up crisply.
The words and colours come from theme.py T['LOGO']; an optional T['LOGO_EMBLEM'](draw) paints a little picture on the left.
    python art/source/make_logo.py            (needs Pillow)
"""
import importlib.util
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent.parent
spec = importlib.util.spec_from_file_location('theme', HERE / 'theme.py'); th = importlib.util.module_from_spec(spec); spec.loader.exec_module(th); T = th.T
FONT = str(ROOT / 'frontend/fonts/press-start-2p.ttf')
W, H, S = 260, 80, 8
px = {}
def text(s, x, y, size, cols):
    f = ImageFont.truetype(FONT, size)
    im = Image.new('L', (300, 40), 0); ImageDraw.Draw(im).text((0, 0), s, font=f, fill=255)
    bb = im.getbbox(); hgt = bb[3] - bb[1]
    for yy in range(bb[1], bb[3]):
        for xx in range(bb[0], bb[2]):
            if im.getpixel((xx, yy)) > 110:
                px[(x + xx - bb[0], y + yy - bb[1])] = cols[min(len(cols) - 1, int((yy - bb[1]) / hgt * len(cols)))]
    return bb[2] - bb[0], hgt
def rect(x, y, w, h, c):
    for yy in range(y, y + h):
        for xx in range(x, x + w): px[(xx, yy)] = c
def disc(cx, cy, r, c, top=None):
    for y in range(int(cy - r) - 1, int(cy + r) + 2):
        for x in range(int(cx - r) - 1, int(cx + r) + 2):
            u = (x + .5 - cx) / r; v = (y + .5 - cy) / r
            if u * u + v * v <= 1: px[(x, y)] = (top if (top and y < cy) else c)
def line(x0, y0, x1, y1, c, w=1):
    n = max(abs(x1 - x0), abs(y1 - y0), 1)
    for i in range(n + 1):
        x = round(x0 + (x1 - x0) * i / n); y = round(y0 + (y1 - y0) * i / n)
        for dx in range(w):
            for dy in range(w): px[(x + dx, y + dy)] = c
draw = dict(px=px, rect=rect, disc=disc, line=line, text=text)
L = T['LOGO']                                   # {'x': left edge of the words, 'rows': [[size, [(word, [colour ramp]), ...]], ...]}
if T.get('LOGO_EMBLEM'): T['LOGO_EMBLEM'](draw)
y = 4
for size, words in L['rows']:
    x = L.get('x', 4) + (L.get('indent', [0] * len(L['rows']))[L['rows'].index([size, words])])
    hh = 0
    for word, cols in words:
        w, h = text(word, x, y, size, cols); x += w + 6; hh = max(hh, h)
    y += hh + 6
lit = set(px); rim = {}
for (x, y) in lit:
    for dx in (-1, 0, 1):
        for dy in (-1, 0, 1, 2):
            q = (x + dx, y + dy)
            if q not in lit: rim[q] = L.get('rim', ['#1a0a20', '#08040c'])[0 if dy < 2 else 1]
im = Image.new('RGBA', (W, H), (0, 0, 0, 0))
for (x, y), c in list(rim.items()) + list(px.items()):
    if 0 <= x < W and 0 <= y < H: im.putpixel((x, y), Image.new('RGB', (1, 1), c).getpixel((0, 0)) + (255,))
bb = im.getbbox(); im = im.crop((bb[0] - 1, bb[1] - 1, bb[2] + 1, bb[3] + 1)).resize(((bb[2] - bb[0] + 2) * S, (bb[3] - bb[1] + 2) * S), Image.NEAREST)
out = ROOT / 'frontend/assets/game-logo.png'; out.parent.mkdir(parents=True, exist_ok=True); im.save(out)
(ROOT / 'art').mkdir(exist_ok=True); im.save(ROOT / 'art/game-logo.png'); print('logo', im.size)
