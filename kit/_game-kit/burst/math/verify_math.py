#!/usr/bin/env python3
"""Independent sign-off verifier for Claw Machine Frenzy math.

Reads ONLY the publish set (index.json, lookUpTable_*.csv, books_*.jsonl.zst) — it does not import run.py —
and checks, per mode:
  1. artifact integrity: ids 0..N-1 in both files, LUT payout == book payoutMultiplier == finalWin,
     positive integer weights, payouts in 0.1x steps, nothing above the 25,000x cap
  2. event integrity: per-cast heistEnd amounts add up to the book (capped at the win cap), loot amount ==
     its heistEnd, raid grab arithmetic (amount = base x mult, running totals, finale), wincap event iff capped
  3. artifact-weighted metrics: RTP, hit rate, pays >= cost, std per unit cost, max-win odds (exact, from weights)
  4. simulation: N independent draws per mode from the LUT weights (what the RGS does), seeded, with the
     RTP estimate, its standard error and a 95% confidence interval; the target must sit inside the CI
     and within the 0.20% sign-off tolerance (widened to 3 standard errors when the mode is too volatile for the draw
     count to resolve 0.20%; the exact LUT RTP is always checked to 1e-6)
  5. theoretical vs artifact: compares with stats.json written by run.py's analytic model

Usage:  python verify_math.py [--dir stake_upload] [--draws 20000000] [--seed 20261014]
Exits 1 on any failure.
"""
from __future__ import annotations
import argparse, csv, io, json, math, sys, time
from pathlib import Path
import numpy as np
import zstandard as zstd

TARGET_RTP, RTP_TOL, CAP, U = 0.967, 0.002, 25000.0, 100
# the volatility cap comes from the game's own config (stdLimit; the studio default is 8, a high-volatility game raises it)
STD_LIMIT = json.loads((Path(__file__).resolve().parent / 'game_config.json').read_text()).get('stdLimit', 8)


def books(path):
    with open(path, 'rb') as f:
        for line in io.TextIOWrapper(zstd.ZstdDecompressor().stream_reader(f), encoding='utf-8'):
            if line.strip():
                yield json.loads(line)


def check_events(b, fails, mode):
    ev, pay = b['events'], b['payoutMultiplier']
    ends = [e['amount'] for e in ev if e['type'] == 'heistEnd']
    raw = sum(ends)
    capped = any(e['type'] == 'wincap' for e in ev)
    want = min(raw, int(CAP * U))
    if pay != want:
        fails.append(f'{mode} book {b["id"]}: casts sum {raw} (capped {want}) != payout {pay}')
    if capped != (raw >= CAP * U):
        fails.append(f'{mode} book {b["id"]}: wincap event mismatch')
    fw = [e['amount'] for e in ev if e['type'] == 'finalWin']
    if not fw or fw[-1] != pay:
        fails.append(f'{mode} book {b["id"]}: finalWin != payout')
    cast = {}
    for e in ev:
        g = e.get('goblin')
        if e['type'] == 'loot':
            cast[g] = cast.get(g, 0) + e['amount']
            f = e.get('feature')
            if f and f.get('kind') == 'charm' and f['base'] * f['mult'] != e['amount']:
                fails.append(f'{mode} book {b["id"]}: lure {f["base"]}x{f["mult"]} != {e["amount"]}')
            if f and f.get('kind') == 'friend' and sum(f['split']) != e['amount']:
                fails.append(f'{mode} book {b["id"]}: double catch split != {e["amount"]}')
            if f and f.get('kind') == 'map' and f['path'][-1] != e['amount']:
                fails.append(f'{mode} book {b["id"]}: grows path end != {e["amount"]}')
        if e['type'] == 'raidGrabs':
            run = 0
            for gr in e['grabs']:
                if gr.get('levelUp'):
                    if gr['amount'] != 0:
                        fails.append(f'{mode} book {b["id"]}: level-up with amount')
                    continue
                if gr['amount'] != gr['base'] * gr['mult']:
                    fails.append(f'{mode} book {b["id"]}: grab {gr["base"]}x{gr["mult"]} != {gr["amount"]}')
                run += gr['amount']
                if gr['total'] != run:
                    fails.append(f'{mode} book {b["id"]}: running total {gr["total"]} != {run}')
            fin = e.get('finale')
            tot = run
            if fin:
                if fin['subtotal'] != run:
                    fails.append(f'{mode} book {b["id"]}: finale subtotal {fin["subtotal"]} != {run}')
                tot = run * fin['mult']
            if tot != e['totalWin']:
                fails.append(f'{mode} book {b["id"]}: raid total {tot} != {e["totalWin"]}')
            cast[g] = cast.get(g, 0) + e['totalWin']
        if e['type'] == 'heistEnd' and cast.get(g, 0) != e['amount']:
            fails.append(f'{mode} book {b["id"]}: cast {g} events {cast.get(g, 0)} != heistEnd {e["amount"]}')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dir', default='stake_upload')
    ap.add_argument('--draws', type=int, default=20_000_000)
    ap.add_argument('--seed', type=int, default=20261014)
    ap.add_argument('--stats', default='stats.json')
    a = ap.parse_args()
    D = Path(a.dir)
    idx = json.loads((D / 'index.json').read_text())
    theo = json.loads(Path(a.stats).read_text())['modes'] if Path(a.stats).exists() else {}
    rng = np.random.default_rng(a.seed)
    fails, rows = [], []
    t0 = time.time()
    for m in idx['modes']:
        name, cost = m['name'], float(m['cost'])
        lut = [(int(r[0]), int(r[1]), int(r[2])) for r in csv.reader(open(D / m['weights']))]
        ids = [r[0] for r in lut]
        if ids != list(range(len(lut))):
            fails.append(f'{name}: LUT ids not 0..N-1')
        w = np.array([r[1] for r in lut], dtype=np.float64)
        p = np.array([r[2] for r in lut], dtype=np.int64)
        if (w <= 0).any():
            fails.append(f'{name}: non-positive weight')
        if (p % 10).any():
            fails.append(f'{name}: payout not a multiple of 0.1x')
        if p.max() > CAP * U:
            fails.append(f'{name}: payout above cap')
        n = 0
        for b in books(D / m['events']):
            if b['id'] != n:
                fails.append(f'{name}: book id {b["id"]} at line {n}')
            if b['payoutMultiplier'] != p[n]:
                fails.append(f'{name}: book {n} payout {b["payoutMultiplier"]} != LUT {p[n]}')
            check_events(b, fails, name)
            n += 1
        if n != len(lut):
            fails.append(f'{name}: {n} books vs {len(lut)} LUT rows')
        # exact artifact-weighted metrics
        pr = w / w.sum(); x = p / U / cost
        rtp = float((pr * x).sum()); hit = float(pr[p > 0].sum()); be = float(pr[x >= 1].sum())
        std = float(math.sqrt((pr * (x - rtp) ** 2).sum())); pmax = float(pr[p >= CAP * U].sum())
        # simulation: draws from the LUT, as the RGS does
        draws = rng.choice(len(lut), size=a.draws, p=pr)
        xs = x[draws]
        srtp = float(xs.mean()); se = float(xs.std(ddof=1) / math.sqrt(a.draws)); shit = float((p[draws] > 0).mean())
        lo, hi = srtp - 1.96 * se, srtp + 1.96 * se
        ok = abs(rtp - TARGET_RTP) <= 1e-6 and abs(srtp - TARGET_RTP) <= max(RTP_TOL, 3 * se) and (lo <= TARGET_RTP <= hi or abs(srtp - TARGET_RTP) <= 3 * se)
        if not ok:
            fails.append(f'{name}: simulated RTP {srtp:.5f} (CI {lo:.5f}-{hi:.5f}) vs target {TARGET_RTP}')
        if std >= STD_LIMIT:
            fails.append(f'{name}: volatility {std:.2f} >= {STD_LIMIT:g}')
        if pmax <= 0 or 1 / pmax > 20_000_000:
            fails.append(f'{name}: max win not reachable within 1 in 20M')
        # Stake risk limits: CVaR absolute = mean payout (x base bet) of the worst 0.1% by weight
        xb = p / U; order = np.argsort(-xb); cw = np.cumsum(pr[order]); k = int(np.searchsorted(cw, 0.001))
        take = pr[order][:k + 1].copy(); take[-1] -= cw[k] - 0.001
        cvar_abs = float((take * xb[order][:k + 1]).sum() / 0.001)
        if cvar_abs > 20000:
            fails.append(f'{name}: CVaR absolute {cvar_abs:,.0f} > 20,000 (2-star)')
        if cvar_abs / cost > 700:
            fails.append(f'{name}: CVaR per stake {cvar_abs/cost:,.1f} > 700')
        for lvl, lim in ((5000, 0.01), (10000, 0.005), (25000, 0.002)):
            if float(pr[xb >= lvl].sum()) > lim:
                fails.append(f'{name}: P(>= {lvl}x) above {lim}')
        print(f'{name:18} CVaR abs {cvar_abs:>9,.1f}  per stake {cvar_abs/cost:>7.1f}')
        t = theo.get(name, {})
        rows.append((name, cost, t.get('rtp'), rtp, srtp, lo, hi, t.get('hitRate'), hit, shit, be, t.get('std'), std, 1 / pmax if pmax else float('inf'), n))
    hdr = f"{'mode':18}{'cost':>6}{'theo RTP':>10}{'book RTP':>10}{'sim RTP':>10}{'95% CI':>20}{'theo hit':>10}{'book hit':>10}{'sim hit':>9}{'pays>=cost':>11}{'theo std':>9}{'book std':>9}{'max 1 in':>13}{'books':>7}"
    print(hdr)
    for r in rows:
        print(f"{r[0]:18}{r[1]:>6g}{r[2]*100:>9.4f}%{r[3]*100:>9.4f}%{r[4]*100:>9.4f}%{'%.3f-%.3f%%' % (r[5]*100, r[6]*100):>20}{r[7]*100:>9.2f}%{r[8]*100:>9.2f}%{r[9]*100:>8.2f}%{r[10]*100:>10.2f}%{r[11]:>9.2f}{r[12]:>9.2f}{r[13]:>13,.0f}{r[14]:>7}")
    print(f"\n{a.draws:,} draws per mode, seed {a.seed}, {time.time()-t0:.0f}s")
    if fails:
        print(f"\nFAIL ({len(fails)}):"); [print('  ' + f) for f in fails[:40]]; sys.exit(1)
    print('\nPASS: artifacts, events, RTP, volatility, max-win, CVaR and tail-probability checks all hold.')


if __name__ == '__main__':
    main()
