"""Makes a single-file, offline preview of a burst game (for sharing as a page): the frontend plus a sample of real
books from every mode and a stand-in RGS (preview_mock.html). Wins in the preview are play money.
    python art/source/build_preview.py  [out.html]        (run from the game folder; needs: pip install zstandard)
"""
import json, random, csv, sys, zstandard
from pathlib import Path
HERE = Path(__file__).resolve().parent; ROOT = HERE.parent.parent
M = ROOT / 'math/stake_upload'; cfg = json.load(open(ROOT / 'math/game_config.json', encoding='utf-8'))
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / (cfg['gameID'].replace('_', '-') + '-preview.html')
idx = json.load(open(M / 'index.json')); rnd = random.Random(7)
def n_of(name, cost):                       # how many books to sample per mode
    return 300 if cost == 1 else 250 if cost < 2 else 200 if cost <= 3 else 120 if cost <= 5 else 100 if cost <= 10 else 80
P = {}
for m in idx['modes']:
    name = m['name']
    books = [json.loads(l) for l in zstandard.ZstdDecompressor().stream_reader(open(M / m['events'], 'rb')).read().decode().splitlines() if l.strip()]
    w = [int(r[1]) for r in csv.reader(open(M / m['weights']))]
    pick = rnd.choices(range(len(books)), weights=w, k=n_of(name, m['cost']))
    extra = []
    for crit in ('bonus', 'wincap'):
        c = [b for b in books if b.get('criteria') == crit]; rnd.shuffle(c); extra += c[:6]
    slim = lambda b: {'id': b['id'], 'payoutMultiplier': b['payoutMultiplier'], 'criteria': b.get('criteria'), 'events': b['events']}
    P[name] = {'cost': m['cost'], 'books': [slim(books[i]) for i in pick], 'extra': [slim(b) for b in extra]}
mock = (HERE / 'preview_mock.html').read_text(encoding='utf-8')
fe = (ROOT / 'frontend/index.html').read_text(encoding='utf-8')
KIT_TAG = '<script src="kit/stake-kit.js"></script>'          # one offline file: inline the Stake kit modules
if KIT_TAG in fe:
    fe = fe.replace(KIT_TAG, '<script>' + (ROOT / 'frontend/kit/stake-kit.js').read_text(encoding='utf-8').replace('</script', '<\\/script') + '</script>')
a = fe.index('const $=id=>'); a = fe.rindex('<script>', 0, a)
out = fe[:a] + '<script id="preview-books" type="application/json">' + json.dumps(P, separators=(',', ':')) + '</script>' + mock + fe[a:]
OUT.write_text(out, encoding='utf-8'); print('wrote', OUT, len(out))
