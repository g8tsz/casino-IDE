"""Finds one book id per interesting outcome in every mode, for forced test rounds.
    python pick_ids.py <game>/math/stake_upload  ids.json
Keys: loss_<gag>, loss_<gag>_tease, save_<gag>, guard, <tier>_<variant>, feat_<kind>, raid_<trigger>_<feature>, win, bust_<cause>,
levels (a bonus with a level-up), mid (a bonus near its cost), ge250 / ge1000 / ge5000 / ge10000, max (capped).
The books are streamed (a million-book mode needs no RAM); a mode stops early once every key it can have is found.
"""
import io, json, sys, zstandard
from pathlib import Path
M = Path(sys.argv[1]); OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'ids.json')
idx = json.load(open(M / 'index.json')); ids = {}
for m in idx['modes']:
    name, cost = m['name'], m['cost']; got = {}; seen = 0; last_new = 0
    with open(M / m['events'], 'rb') as fh:
        for line in io.TextIOWrapper(zstandard.ZstdDecompressor().stream_reader(fh), encoding='utf-8'):
            if not line.strip(): continue
            b = json.loads(line); pay = b['payoutMultiplier'] / 100; keys = []
            for e in b['events']:
                t = e['type']
                if t == 'trap':
                    keys.append(('save_' if e.get('survived') else 'loss_') + str(e.get('gag')) + ('_tease' if e.get('tease') else ''))
                elif t == 'loot':
                    keys.append(str(e.get('tier')) + '_' + str(e.get('variant')))
                    if e.get('feature'): keys.append('feat_' + str(e['feature'].get('kind')))
                elif t == 'raidStart':
                    keys.append('raid_' + str(e.get('trigger')) + '_' + str(e.get('feature')))
                elif t == 'raidGrabs':
                    f = e.get('finale') or {}
                    if f.get('kind') == 'bust': keys.append('bust_' + str(f.get('cause')))
                    if any(g.get('levelUp') for g in e.get('grabs', [])): keys.append('levels')
                elif t in ('guard', 'guardSpotted') or e.get('guard'): keys.append('guard')
            if pay > 0: keys.append('win')
            if cost >= 20 and cost * .8 <= pay <= cost * 1.3: keys.append('mid')
            for th in (250, 1000, 5000, 10000):
                if pay >= th: keys.append('ge%d' % th)
            if pay >= 25000: keys.append('max')
            for k in keys:
                if k not in got: got[k] = b['id']; last_new = seen
            seen += 1
            # the max win sits at the end of an enumerated mode: keep reading until it is found, or nothing new turned up for a long while
            if 'max' in got and seen - last_new > 200000: break
    ids[name] = got
json.dump(ids, open(OUT, 'w'), indent=1)
print({k: len(v) for k, v in ids.items()})
