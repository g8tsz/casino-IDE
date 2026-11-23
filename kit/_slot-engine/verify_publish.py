"""Checks a Stake math upload folder (index.json + lookUpTable_<mode>_0.csv + books_<mode>.jsonl.zst).

    python verify_publish.py <folder> [--rtp 0.967] [--tol 0.0005] [--max-win 10000]

Works for any game (Slot Engine or Python Math SDK):
  * every mode in index.json has its lookup table and books; book ids match the lookup-table ids (0-based, 0.4 rule)
  * payouts are whole numbers in steps of 10, weights are positive integers, book payoutMultiplier == table payout
  * exact weighted RTP per mode (and within --tol of --rtp when given), modes within 0.5% of each other
  * the official Math SDK upload checks (utils.rgs_verification.execute_all_tests)
"""
import argparse, csv, io, json, sys
from itertools import combinations
from pathlib import Path
import zstandard as zstd

HERE = Path(__file__).resolve().parent
SDK = HERE.parents[1] / "math-sdk-main"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("folder")
    ap.add_argument("--rtp", type=float)
    ap.add_argument("--tol", type=float, default=0.0005)
    ap.add_argument("--max-win", type=float)
    a = ap.parse_args()
    D = Path(a.folder)
    index = json.loads((D / "index.json").read_text())
    fails, rtps = [], {}
    for m in index["modes"]:
        name, cost = m["name"], float(m["cost"])
        lut = [(int(r[0]), int(r[1]), int(r[2])) for r in csv.reader(open(D / m["weights"], newline=""))]
        ids = [r[0] for r in lut]
        if ids[0] != 0:
            fails.append(f"{name}: lookup table ids start at {ids[0]}, not 0")
        if any(p % 10 or p < 0 for _, _, p in lut):
            fails.append(f"{name}: payouts not in steps of 10")
        if any(w < 0 for _, w, _ in lut) or sum(w for _, w, _ in lut) <= 0:
            fails.append(f"{name}: bad weights")
        pay = {i: p for i, _, p in lut}
        n, bad = 0, 0
        with open(D / m["events"], "rb") as fh:
            for line in io.TextIOWrapper(zstd.ZstdDecompressor().stream_reader(fh), encoding="utf-8"):
                if not line.strip():
                    continue
                b = json.loads(line)
                n += 1
                if pay.get(b["id"]) != b["payoutMultiplier"]:
                    bad += 1
        if n != len(lut) or bad:
            fails.append(f"{name}: {n} books vs {len(lut)} rows, {bad} payout mismatches")
        W = sum(w for _, w, _ in lut)
        rtp = sum(w * p for _, w, p in lut) / W / 100 / cost
        mx = max(p for _, _, p in lut) / 100
        rtps[name] = rtp
        ok = a.rtp is None or abs(rtp - a.rtp) <= a.tol
        okmax = a.max_win is None or mx <= a.max_win
        print(f"{name:14s} cost {cost:>6g}  books {n:>8}  RTP {rtp*100:.4f}%  max {mx:,.0f}x  {'OK' if ok and okmax else 'FAIL'}")
        if not ok:
            fails.append(f"{name}: RTP {rtp:.5f} outside {a.rtp}±{a.tol}")
        if not okmax:
            fails.append(f"{name}: max payout {mx} above {a.max_win}")
    if len(rtps) > 1 and max(abs(x - y) for x, y in combinations(rtps.values(), 2)) > 0.005:
        fails.append("modes more than 0.5% apart in RTP")
    try:
        sys.path.insert(0, str(SDK))
        import utils.rgs_verification as rv
        class BM:
            def __init__(s, n, c): s.n, s.c = n, c
            def get_name(s): return s.n
            def get_cost(s): return s.c
        class Cfg:
            bet_modes = [BM(m["name"], float(m["cost"])) for m in index["modes"]]
            publish_path = str(D); library_path = str(D / "_none"); game_id = "check"
        rv.write_all_stats = lambda stats, fname: None
        rv.execute_all_tests(Cfg)
        print("math-sdk rgs_verification: PASS")
    except Exception as e:
        fails.append(f"math-sdk rgs_verification: {e!r}")
    print("RESULT:", "PASS" if not fails else "FAIL\n  " + "\n  ".join(fails))
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
