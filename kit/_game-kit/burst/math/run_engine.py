#!/usr/bin/env python3
"""LOOT GOBLIN - Stake Engine math for all bet modes (on nexus_math).

Only what is Loot Goblin lives here: which modes exist and how each is built (model.py), the force-record keys,
the game-specific approval gates and the fe_config symbol list. File formats, stats, Stake distribution limits,
review ids and the dev RGS are nexus_math.

Usage:  python run.py [--config game_config.json] [--out out]
Exits 1 if any gate fails.
"""
from __future__ import annotations

import argparse
import json
import random
import sys
from pathlib import Path

from nexus_math import Publisher, Mode, core_gates, stake_gates
from model import Model, feature_ok, raid_ok

HERE = Path(__file__).resolve().parent


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", default="game_config.json")
    ap.add_argument("--out", default="out")
    ap.add_argument("modes", nargs="*", help="only these modes (default: all)")
    a = ap.parse_args()
    cfg_path = Path(a.config) if Path(a.config).exists() else HERE / a.config
    cfg = json.loads(cfg_path.read_text())
    M = Model(cfg)
    U = M.U

    # ---- modes: (name, cost, is_buy) -> builder(game, rng) -> (books, lut, extra); force records come from recs
    recs_by_mode = {}

    def builder(name, cost, is_buy):
        def build(game, rng):
            if is_buy:
                books, lut, recs, extra = M.build_buy(name, rng)
            elif name in M.boost_outcomes:
                books, lut, recs, extra = M.build_heist(rng, M.boost_outcomes[name], cost)
            elif cost == 1:
                books, lut, recs, extra = M.build_heist(rng)
            else:
                books, lut, recs, extra = M.build_multi(int(cost), rng)
            recs_by_mode[name] = recs
            return books, lut, extra
        return build

    modes = [(name, float(n), False) for name, n in cfg["heistModes"].items()]
    modes += [(name, float(b["cost"]), False) for name, b in cfg.get("boostModes", {}).items()]
    modes += [(t, float(v["cost"]), True) for t, v in cfg["raid"]["tiers"].items() if v.get("buy", True)]
    is_buy = {name: b for name, _, b in modes}

    # ---- force records: which books contain each (kind, symbol) heist result. The book id is the position in
    # the builder's output, and recs is aligned with it, so we look the keys up by a counter per mode.
    counters = {}

    def force_keys(name, ev):
        i = counters[name] = counters.get(name, -1) + 1
        return {(("kind", k), ("symbol", s)) for k, s in recs_by_mode[name][i]}

    # ---- gates (verbatim from the original run.py, on top of the shared core + Stake gates)
    def gates(name, books, lut, st):
        cost = st["cost"]
        g = core_gates(st, lut, books, cfg["rtp"], M.cap_u, u=U, max_win_one_in=cfg["maxWinOddsLimit"], pay_step=cfg["payoutStep"])
        g["RTP within tolerance"] = abs(st["rtp"] - cfg["rtp"]) <= cfg["rtpTolerance"]
        g["heist features add up exactly"] = all(feature_ok(e) for b in books for e in b[0] if e["type"] == "loot")
        g["winInfo / raid grabs add up"] = all(
            (sum(x["amount"] for x in e["wins"]) >= e["totalWin"]) if e["type"] == "winInfo" else
            raid_ok(e) if e["type"] == "raidGrabs" else True
            for b in books for e in b[0])
        g[f"volatility (std per cost) < {cfg['stdLimit']:g}"] = st["std"] < cfg["stdLimit"]
        g["criteria set"] = all(b[2]["criteria"] in ("0", "basegame", "bonus", "wincap") for b in books)
        if is_buy[name]:
            bt = cfg["raid"]["tiers"][name]
            g["bust chance as configured (+-0.002)"] = abs((1 - st["hitRate"]) - bt["bustChance"]) < 2e-3
            causes = {e["finale"]["cause"] for b in books for e in b[0] if e["type"] == "raidGrabs" and e.get("finale", {}).get("kind") == "bust"}
            g["every bust cause reachable"] = causes == set(bt["bustCauses"])
            lv = {g2.get("levelUp") for b in books for e in b[0] if e["type"] == "raidGrabs" for g2 in e["grabs"] if g2.get("levelUp")}
            g["bonus levels 2 and 3 reachable"] = {2, 3} <= lv
            g["max win reachable"] = any(b[2]["criteria"] == "wincap" for b in books)
        elif cost == 1 or name in M.boost_outcomes:
            seen = {e["winIndex"] for b in books for e in b[0] if e["type"] == "loot"}
            gags = {e["gag"] for b in books for e in b[0] if e["type"] == "trap" and not e["survived"]}
            g["all 40 win types reachable"] = seen == set(range(1, 41))
            g[f"all {len(cfg['lossGags'])} loss gags reachable"] = gags == set(cfg["lossGags"])
            lw = [o["p"] for o in M.boost_outcomes.get(name, M.base_outcomes) if o["kind"] == "loot"]
            g["rarity falls as pays rise"] = all(x > y for x, y in zip(lw, lw[1:]))
            g["organic Vault Raid reachable"] = any(b[2]["criteria"] == "bonus" for b in books)
            fk = {e["feature"]["kind"] for b in books for e in b[0] if e["type"] == "loot" and e.get("feature")}
            g["heist features reachable (charm, friend, map, tease)"] = {"charm", "friend", "map"} <= fk and any(e.get("tease") for b in books for e in b[0] if e["type"] == "trap")
            g["organic Vault Raid bust reachable"] = any(e.get("finale", {}).get("kind") == "bust" for b in books for e in b[0] if e["type"] == "raidGrabs")
            g["max win reachable"] = any(b[2]["criteria"] == "wincap" for b in books)
        else:
            g["hit rate matches exact (+-0.0005)"] = abs(st["hitRate"] - st["exactHitRate"]) < 5e-4
            g["RTP tilt is small (|lambda| < 0.05)"] = abs(st["tiltLambda"]) < 0.05
            g["max win reachable"] = any(b[2]["criteria"] == "wincap" for b in books)
        g.update(stake_gates(st))
        return g

    def fe_config(fe, shelf):
        fe.update({"numReels": 1, "numRows": [1],
                   "symbols": [{"LOSS": {"paytable": [{"1": 0.0}]}}] +
                              [{w["name"]: {"paytable": [{"1": w["pays"]}]}} for w in cfg["winTypes"]] +
                              [{"RAID": {"paytable": [{"1": 0.0}], "special_properties": ["scatter"]}}],
                   "paddingReels": {"basegame": [["LOSS", "A HANDFUL", "RAID"]]}})
        return fe

    pub = Publisher(out=HERE / a.out, game_id=cfg["gameID"], working_name=cfg["workingName"], seed="loot-goblin",
                    rtp=cfg["rtp"], u=U, wincap=M.cap_u, provider=cfg["providerName"], base_modes=(),
                    bet_denomination=cfg["betDenomination"], min_denomination=cfg["minDenomination"],
                    force_keys=force_keys, gates=gates, fe_config=fe_config, force_indent=4)
    ok = pub.run([Mode(name, cost, builder(name, cost, b), buy=b) for name, cost, b in modes], M, only=set(a.modes))
    base_outs = [{"kind": o["kind"], "name": o["win"]["name"] if o["kind"] == "loot" else None,
                  "pays": o["u"] / U, "probability": o["p"], "oneIn": round(1 / o["p"])} for o in M.base_outcomes]
    (HERE / a.out / "heist_outcomes.json").write_text(json.dumps(base_outs, indent=2))
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
