"""Cosmic Abduction - book generator for Stake Engine.

    python run.py            -> out/  (books_*.jsonl.zst, lookUpTable_*_0.csv, index.json, force_record_*.json,
                                        force.json, config.json, fe_config.json, stats.json)

Books are real plays of game.py. The lookup-table weights set how often each book is served:
  base (1x)   : natural spins, natural free-spin spins, a thin 'tail' of lucky free spins (500x+) and max-win books.
                Category probabilities are pinned (free-spin rate, tail rate, max-win rate) and the zero-vs-win
                split is solved so RTP lands exactly on target.
  bonus (100x): natural bonuses (exponentially tilted to hit RTP), a thin lucky tail and max-win books.
"""
import csv, hashlib, json, math, random, sys, time
from collections import Counter
from pathlib import Path
import zstandard as zstd
from game import Game, U, WINCAP, PAYING, NAMES, BANDS, PAY, FS_AWARD, FS_RETRIGGER

CFG = json.load(open(Path(__file__).with_name('game_config.json')))
OUT = Path(__file__).with_name('out')
SCALE = 10 ** 15


def strip(events):
    for e in events:
        e.pop('board', None) if e['type'] in ('tumble', 'ufoWilds', 'cropCircle') else None
    return events


def criteria(total, info):
    if info.get('capped'):
        return 'wincap'
    if info.get('fs'):
        return 'freegame'
    return 'basegame' if total > 0 else '0'


def stats(lut, cost):
    W = sum(w for _, w, _ in lut)
    m = sum(w * p for _, w, p in lut) / W / U
    m2 = sum(w * (p / U) ** 2 for _, w, p in lut) / W
    hit = sum(w for _, w, p in lut if p > 0) / W
    be = sum(w for _, w, p in lut if p >= cost * U) / W
    pmax = sum(w for _, w, p in lut if p >= WINCAP) / W
    def tail(x):
        return sum(w * (p / U) for _, w, p in lut if p / U >= x * cost) / W / cost
    q = 1 - hit
    streak = {str(n): (round(math.log(n * (1 - q)) / -math.log(q)) if 0 < q < 1 else 0) for n in (10 ** 4, 10 ** 5, 10 ** 6)}
    # Stake Engine "Math Distribution & Summary" checks (payouts in raw bet multiples, ETL as RTP contribution)
    pr = sorted(((p / U, w) for _, w, p in lut), reverse=True)
    def p_at_least(x):
        return sum(w for v, w in pr if v >= x) / W
    left, acc = 0.001 * W, 0.0
    for v, w in pr:
        take = min(w, left)
        acc += take * v
        left -= take
        if left <= 0:
            break
    cvar_abs = acc / (0.001 * W)
    etl10k_abs = sum(w * v for v, w in pr if v >= 10000) / W / cost
    stake = {'p5k': p_at_least(5000), 'p10k': p_at_least(10000), 'p25k': p_at_least(25000), 'cvarAbs': cvar_abs,
             'cvarStake': cvar_abs / cost, 'etl40': tail(40), 'etl10kAbs': etl10k_abs, 'etlSum': tail(40) + etl10k_abs}
    return {'stakeChecks': stake, 'rtp': m / cost, 'std': math.sqrt(max(0, m2 - m * m)) / cost, 'hitRate': hit, 'breakEven': be,
            'maxWin': max(p for _, _, p in lut) / U, 'maxWinOneIn': round(1 / pmax) if pmax else None,
            'etl40': tail(40), 'etl10k': tail(10000), 'zeroStreak': streak}


def weights_from(cats, probs):
    """cats: {name: [book ids]}, probs: {name: probability} -> {id: integer weight} (uniform inside a category)."""
    w = {}
    for k, ids in cats.items():
        if not ids or probs.get(k, 0) <= 0:
            continue
        per = max(1, round(probs[k] * SCALE / len(ids)))
        for i in ids:
            w[i] = per
    return w


def gen(game, fn, n, rng, keep=None, limit=None):
    out = []
    tries = 0
    while len(out) < n:
        tries += 1
        if limit and tries > limit:
            break
        ev, tot, info = fn(rng)
        if keep and not keep(tot, info):
            continue
        out.append((strip(ev), tot, info))
    return out, tries


def build_base(game, rng, reuse=None, fs_mult=1.0, cost=1.0):
    c = CFG['base']
    if reuse:
        return weight_base(reuse[0], reuse[1], c, fs_mult, cost)
    t0 = time.time()
    nat, _ = gen(game, game.play_base, c['naturalBooks'], rng)
    print(f'  base natural {len(nat)} ({time.time()-t0:.0f}s)')
    fsx = []
    for tier, (n_books, counts) in c['tierExtra'].items():
        got, _ = gen(game, lambda r: game.play_base(r, force_scatters=rng.choice(counts)), n_books, rng,
                     keep=lambda t, i, tier=tier: i['tier'] == tier)
        fsx += got
    luck = CFG['luck']
    tail, tr = gen(game, lambda r: game.play_base(r, force_scatters=rng.choice([3, 4, 5, 6]), luck=luck), c['tailBooks'], rng,
                   keep=lambda t, i: t >= c['tailMin'] * U and not i['capped'])
    cap, cr = gen(game, lambda r: game.play_base(r, force_scatters=6, luck=CFG['capLuck']), c['capBooks'], rng,
                  keep=lambda t, i: i['capped'], limit=200000)
    print(f'  base tail {len(tail)} (tries {tr}), cap {len(cap)} (tries {cr}) ({time.time()-t0:.0f}s)')
    books = nat + fsx + tail + cap
    cats = {'0': [], 'win': [], 'fs_bonus': [], 'fs_bonus_fury': [], 'fs_bonus_wrath': [], 'tail': [], 'cap': []}
    for i, (ev, tot, info) in enumerate(books):
        if info['capped']:
            cats['cap'].append(i)
        elif i >= len(nat) + len(fsx):
            cats['tail'].append(i)
        elif info['fs']:
            cats['fs_' + info['tier']].append(i)
        elif tot > 0:
            cats['win'].append(i)
        else:
            cats['0'].append(i)
    # natural share of each free-spins game among triggers (3-4 / 5 / 6+ FS), measured on the natural spins;
    # the rarest tier falls back to the binomial ratio when the natural sample is thin
    nat_t = Counter(b[2]['tier'] for b in nat if b[2]['fs'])
    p1 = CFG['baseWeights']['S'] / sum(CFG['baseWeights'].values())
    binom = lambda k: math.comb(35, k) * p1 ** k * (1 - p1) ** (35 - k)
    b34, b5, b6 = binom(3) + binom(4), binom(5), sum(binom(k) for k in range(6, 36))
    tot = sum(nat_t.values())
    qf = nat_t['bonus_fury'] / tot if nat_t['bonus_fury'] >= 30 else b5 / (b34 + b5 + b6)
    qw = nat_t['bonus_wrath'] / tot if nat_t['bonus_wrath'] >= 30 else qf * b6 / b5
    cats['_q'] = {'bonus': 1 - qf - qw, 'bonus_fury': qf, 'bonus_wrath': qw, 'naturalCounts': dict(nat_t)}
    return weight_base(books, cats, c, fs_mult, cost)


def weight_base(books, cats, c, fs_mult, cost):
    q = cats['_q']
    cats = {k: v for k, v in cats.items() if k != '_q'}
    pay = [b[1] for b in books]
    mean = {k: (sum(pay[i] for i in v) / len(v) / U if v else 0) for k, v in cats.items()}
    p_fs, p_tail, p_cap = fs_mult / c['freeSpinsOneIn'], fs_mult / c['tailOneIn'], fs_mult / c['maxWinOneIn']
    mean['fs'] = sum(q[t] * mean['fs_' + t] for t in ('bonus', 'bonus_fury', 'bonus_wrath'))
    fixed = p_fs * mean['fs'] + p_tail * mean['tail'] + p_cap * mean['cap']
    p_win = (CFG['rtp'] * cost - fixed) / mean['win']
    p_zero = 1 - p_win - p_fs - p_tail - p_cap
    assert 0 < p_win < 1 and p_zero > 0, (p_win, p_zero, mean)
    w = weights_from(cats, {'0': p_zero, 'win': p_win, 'fs_bonus': p_fs * q['bonus'], 'fs_bonus_fury': p_fs * q['bonus_fury'],
                            'fs_bonus_wrath': p_fs * q['bonus_wrath'], 'tail': p_tail, 'cap': p_cap})
    extra = {'categoryMeans': mean, 'categoryProbs': {'zero': p_zero, 'win': p_win, 'freeSpins': p_fs, 'tail': p_tail, 'cap': p_cap},
             'tierShare': {k: v for k, v in q.items()}, 'cats': dict(cats, _q=q)}
    return books, w, extra


def build_bonus(game, rng, key='bonus'):
    c = CFG[key]
    cost = c['cost']
    f = c.get('free')
    buy = c.get('buy')
    t0 = time.time()
    nat, _ = gen(game, lambda r: game.play_bonus(r, fcfg=f, buy=buy), c['naturalBooks'], rng)
    tail, tr = gen(game, lambda r: game.play_bonus(r, luck=CFG['luck'], fcfg=f, buy=buy), c['tailBooks'], rng,
                   keep=lambda t, i: t >= c['tailMin'] * U and not i['capped'])
    cap, cr = gen(game, lambda r: game.play_bonus(r, luck=CFG['capLuck'], fcfg=f, buy=buy), c['capBooks'], rng,
                  keep=lambda t, i: i['capped'], limit=200000)
    print(f'  {key} natural {len(nat)}, tail {len(tail)} (tries {tr}), cap {len(cap)} (tries {cr}) ({time.time()-t0:.0f}s)')
    books = nat + tail + cap
    n_nat = len(nat)
    ids_tail = list(range(n_nat, n_nat + len(tail)))
    ids_cap = list(range(n_nat + len(tail), len(books)))
    p_tail, p_cap = 1 / c['tailOneIn'], 1 / c['maxWinOneIn']
    mt = sum(books[i][1] for i in ids_tail) / len(ids_tail) / U
    target = CFG['rtp'] * cost
    need = (target - p_tail * mt - p_cap * WINCAP / U) / (1 - p_tail - p_cap)   # mean the natural books must have
    xs = [books[i][1] / U for i in range(n_nat)]
    def tilted_mean(lam):
        m = max(xs)
        ws = [math.exp(lam * (x - m) / cost) for x in xs]
        return sum(w * x for w, x in zip(ws, xs)) / sum(ws), ws
    lo, hi = -5.0, 5.0
    for _ in range(80):
        mid = (lo + hi) / 2
        if tilted_mean(mid)[0] < need:
            lo = mid
        else:
            hi = mid
    lam = (lo + hi) / 2
    _, ws = tilted_mean(lam)
    sw = sum(ws)
    p_nat = 1 - p_tail - p_cap
    w = {i: max(1, round(ws[i] / sw * p_nat * SCALE)) for i in range(n_nat)}
    w.update(weights_from({'tail': ids_tail, 'cap': ids_cap}, {'tail': p_tail, 'cap': p_cap}))
    return books, w, {'tiltLambda': lam, 'naturalMean': sum(xs) / len(xs), 'tailMean': mt, 'neededNaturalMean': need}


def sha(p):
    return hashlib.sha256(Path(p).read_bytes()).hexdigest()


def main():
    OUT.mkdir(exist_ok=True)
    game = Game(CFG)
    cctx = zstd.ZstdCompressor(level=19)
    shelf, allst, force, gates = [], {}, {}, {}
    base_cache = {}
    def b_base(g, r):
        books, w, extra = build_base(g, r)
        base_cache['v'] = (books, extra.pop('cats'))
        return books, w, extra
    def b_ante(g, r):
        books, w, extra = build_base(g, r, reuse=base_cache['v'], fs_mult=CFG['ante']['freeSpinsMultiplier'], cost=CFG['ante']['cost'])
        extra.pop('cats', None)
        return books, w, extra
    MODES = (('base', 1.0, b_base), ('ante', float(CFG['ante']['cost']), b_ante),
             ('bonus', float(CFG['bonus']['cost']), build_bonus),
             ('bonus_fury', float(CFG['bonus_fury']['cost']), lambda g, r: build_bonus(g, r, 'bonus_fury')),
             ('bonus_wrath', float(CFG['bonus_wrath']['cost']), lambda g, r: build_bonus(g, r, 'bonus_wrath')),
             ('hunt', float(CFG['hunt']['cost']), lambda g, r: build_bonus(g, r, 'hunt')))
    only = set(sys.argv[1:])
    for name, cost, builder in MODES:
        rng = random.Random(f'cosmic-abduction:{name}')
        print(name)
        books, w, extra = builder(game, rng)
        lut, recs = [], []
        bf, lf, ff = f'books_{name}.jsonl.zst', f'lookUpTable_{name}_0.csv', f'force_record_{name}.json'
        fr = {}
        with open(OUT / bf, 'wb') as fh, cctx.stream_writer(fh) as z:
            for i, (ev, tot, info) in enumerate(books):
                crit = criteria(tot, info)
                base_w = info.get('baseWin', 0) if name in ('base', 'ante') else 0
                b = {'id': i, 'payoutMultiplier': tot, 'events': ev, 'criteria': crit,
                     'baseGameWins': base_w / U, 'freeGameWins': (tot - base_w) / U}
                z.write((json.dumps(b, separators=(',', ':')) + '\n').encode())
                lut.append((i, w[i], tot))
                keys = {('criteria', crit)}
                for e in ev:
                    if e['type'] == 'ufoWilds':
                        keys.add(('feature', 'ufoWilds'))
                    if e['type'] == 'fsRetrigger':
                        keys.add(('feature', 'retrigger'))
                    if e['type'] in ('cropCircle', 'cowBonus', 'wildsWalk'):
                        keys.add(('feature', e['type']))
                    if e['type'] == 'ufoWilds' and e.get('finale'):
                        keys.add(('feature', 'mothershipFinale'))
                    if e['type'] == 'fsTrigger' and name in ('base', 'ante'):
                        keys.add(('feature', e.get('bonus', 'bonus')))
                for k in keys:
                    fr.setdefault(k, []).append(i)
        with open(OUT / lf, 'w', newline='') as fh:
            csv.writer(fh).writerows(lut)
        records = [{'search': [{'name': 'gametype', 'value': 'basegame'}, {'name': k, 'value': v}],
                    'timesTriggered': len(ids), 'bookIds': ids} for (k, v), ids in sorted(fr.items())]
        (OUT / ff).write_text(json.dumps(records))
        force[name] = {'criteria': sorted({v for (k, v) in fr if k == 'criteria'}), 'feature': sorted({v for (k, v) in fr if k == 'feature'})}
        st = stats(lut, cost)
        st.update(extra)
        st['cost'] = cost
        st['books'] = len(books)
        allst[name] = st
        g = {
            'RTP within 0.05%': abs(st['rtp'] - CFG['rtp']) < 5e-4,
            'max payout == 25,000x': st['maxWin'] == WINCAP / U,
            'max win no rarer than 1 in 20M': st['maxWinOneIn'] is not None and st['maxWinOneIn'] <= 20_000_000,
            'payouts are multiples of 0.1x': all(p % 10 == 0 for _, _, p in lut),
            'weights positive integers': all(isinstance(x, int) and x > 0 for _, x, _ in lut),
            'book == LUT == finalWin': all(b[1] == l[2] == b[0][-1]['amount'] for b, l in zip(books, lut)),
            'cluster wins add up': all(sum(x['win'] for x in e['wins']) >= e['step'] for b in books for e in b[0] if e['type'] == 'clusterWin'),
            'UFO wilds reachable': any(e['type'] == 'ufoWilds' for b in books for e in b[0]),
            'max win reachable': any(b[2]['capped'] for b in books),
        }
        g['free spins reachable'] = any(b[2]['fs'] for b in books)
        if name == 'hunt':       # the hunt always plays exactly 4 spins: no retriggers
            g['hunt never retriggers'] = not any(e['type'] == 'fsRetrigger' for b in books for e in b[0])
        else:
            g['retrigger reachable'] = any(e['type'] == 'fsRetrigger' for b in books for e in b[0])
        sc = st['stakeChecks']   # Stake Engine 2-star limits (the strictest template)
        g['stake: P(>=5,000x) <= 1%'] = sc['p5k'] <= 0.01
        g['stake: P(>=10,000x) <= 0.5%'] = sc['p10k'] <= 0.005
        g['stake: P(>=25,000x) <= 0.2%'] = sc['p25k'] <= 0.002
        g['stake: CVaR absolute <= 20,000x'] = sc['cvarAbs'] <= 20000
        g['stake: CVaR per stake <= 700'] = sc['cvarStake'] <= 700
        g['stake: ETL 40x <= 0.80'] = sc['etl40'] <= 0.80
        g['stake: ETL 10,000x <= 0.60'] = sc['etl10kAbs'] <= 0.60
        g['stake: ETL sum <= 1.30'] = sc['etlSum'] <= 1.30
        evs = lambda t: any(e['type'] == t for b in books for e in b[0])
        if name in ('base', 'ante'):
            g['crop circle reachable'] = evs('cropCircle')
        g['cow collector bonus reachable'] = evs('cowBonus')
        if name in ('bonus', 'bonus_fury', 'bonus_wrath'):
            g['mothership finale reachable'] = any(e.get('finale') for b in books for e in b[0] if e['type'] == 'ufoWilds')
        if name == 'bonus_fury':
            g['wild walk reachable'] = evs('wildsWalk')
        if name == 'hunt':
            g['hunt plays exactly 4 spins'] = all(max([e['spin'] for e in b[0] if e['type'] == 'fsSpin'] or [4]) == 4 for b in books if not b[2]['capped'])
            g['hunt board has no FS doubloons'] = all(not any('S' in col for col in e['board']) for b in books for e in b[0][:1] if e['type'] == 'reveal')
        if name in ('base', 'ante'):
            syms = {x['symbol'] for b in books for e in b[0] if e['type'] == 'clusterWin' for x in e['wins']}
            g['every symbol pays somewhere'] = syms == set(PAYING)
        gates[name] = g
        shelf.append({'name': name, 'tables': [{'file': lf, 'sha256': sha(OUT / lf)}], 'cost': cost, 'rtp': CFG['rtp'] * 100,
                      'std': round(st['std'], 2), 'bookLength': len(books), 'feature': True, 'autoEndRoundDisabled': False,
                      'buyBonus': name not in ('base', 'ante'), 'maxWin': float(WINCAP / U),
                      'booksFile': {'file': bf, 'sha256': sha(OUT / bf)}, 'forceFile': {'file': ff, 'sha256': sha(OUT / ff)}})
        sc = st['stakeChecks']
        print(f"       stake: P5k {sc['p5k']:.4f} P10k {sc['p10k']:.4f} P25k {sc['p25k']:.5f} CVaR {sc['cvarAbs']:.0f} ({sc['cvarStake']:.1f}/stake) ETL40 {sc['etl40']:.3f} ETL10k {sc['etl10kAbs']:.3f} sum {sc['etlSum']:.3f}")
        print(f"{name:6s} cost {cost:>5g} books {len(books):>6}  RTP {st['rtp']*100:.4f}%  hit {st['hitRate']*100:.2f}%  "
              f"std {st['std']:.2f}  max 1 in {st['maxWinOneIn']:,}  ETL40 {st['etl40']:.3f}  ETL10k {st['etl10k']:.4f}")
    (OUT / 'index.json').write_text(json.dumps({'modes': [{'name': s['name'], 'cost': s['cost'], 'events': s['booksFile']['file'],
                                                          'weights': s['tables'][0]['file']} for s in shelf]}, indent=4))
    (OUT / 'force.json').write_text(json.dumps(force, indent=4))
    fe = {'providerName': 'nexus_studios', 'gameName': 'cosmic_abduction', 'gameID': 'cosmic_abduction', 'rtp': CFG['rtp'],
          'numReels': 7, 'numRows': [5] * 7,
          'betModes': {s['name']: {'cost': s['cost'], 'feature': True, 'buyBonus': s['buyBonus'], 'rtp': CFG['rtp'], 'max_win': s['maxWin']} for s in shelf},
          'paytable': {s: {str(b): PAY[s][i] / U for i, b in enumerate(BANDS)} for s in PAYING},
          'symbols': NAMES, 'freeSpins': {str(k): v for k, v in FS_AWARD.items()}, 'retrigger': FS_RETRIGGER}
    (OUT / 'fe_config.json').write_text(json.dumps(fe, indent=4))
    (OUT / 'config.json').write_text(json.dumps({'workingName': "Cosmic Abduction", 'gameID': 'cosmic_abduction',
        'frontendConfig': {'file': 'fe_config.json', 'sha256': sha(OUT / 'fe_config.json')}, 'rtp': CFG['rtp'] * 100,
        'betDenomination': 1000, 'minDenomination': 10, 'providerNumber': 0,
        'standardForceFile': {'file': 'force.json', 'sha256': sha(OUT / 'force.json')}, 'bookShelfConfig': shelf}, indent=4))
    (OUT / 'stats.json').write_text(json.dumps({'modes': allst, 'gates': gates}, indent=2, default=str))
    npass = sum(v for g in gates.values() for v in g.values())
    nall = sum(len(g) for g in gates.values())
    print(f'gates: {npass}/{nall} passed')
    (OUT / 'books_ante.jsonl.zst').exists()
    for m, g in gates.items():
        for k, v in g.items():
            if not v:
                print('  FAIL', m, k)


if __name__ == '__main__':
    main()
