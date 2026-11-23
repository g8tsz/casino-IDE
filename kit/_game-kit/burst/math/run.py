#!/usr/bin/env python3
"""CLAW MACHINE FRENZY - Stake Engine math for all bet modes.

Writes the full Stake publish set (same layout as orbit-toss/math):
  index.json, config.json, fe_config.json, force.json
  books_{mode}.jsonl.zst, lookUpTable_{mode}_0.csv, force_record_{mode}.json
plus stats.json (numbers for the report). Nothing here is copied into the frontend:
the game only ever plays books it receives from the RGS (or from dev_rgs.py locally).

Modes
  grab (1x), grab_2/3/5/10     one round = N grabs, each lands one outcome
  grab_boost (1.25x)           Lucky Token: Bonus Ticket twice as likely
  prize_wall (50x)             buy: Prize Wall bonus (greed mechanic)
  golden_claw (100x)           buy: Golden Claw bonus (token / egg mechanic)
  capsule_rain (150x)          buy: Capsule Rain bonus (crowns mechanic)
  jackpot_crane (200x)         buy: Jackpot Crane bonus (greed mechanic, heavy tail)

The book event names (heistStart, trap, loot, raidStart, raidGrabs, heistEnd) are the
engine contract shared with the burst frontend; 'goblin' in an event is the grab index.
Every outcome is decided here. The frontend only animates the book events.
Payouts are integer hundredths of the base bet (150 = 1.5x), always multiples of 0.1x.

Usage:  python run.py [--config game_config.json] [--out .]
Exits 1 if any gate fails.
"""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
import random
import sys
from collections import defaultdict
from pathlib import Path

import zstandard as zstd

# --------------------------------------------------------------------------- helpers


def split(total: int, shares: list[float]) -> list[int]:
    """Largest-remainder integer split; parts sum exactly to total."""
    s = sum(shares)
    raw = [total * x / s for x in shares]
    parts = [int(math.floor(r)) for r in raw]
    left = total - sum(parts)
    for i in sorted(range(len(raw)), key=lambda i: raw[i] - parts[i], reverse=True)[:left]:
        parts[i] += 1
    return parts


def power_shape(levels: list[float], target_mean: float) -> list[float]:
    """Weights proportional to x^k, with k solved so the weighted mean equals target_mean."""
    lo, hi = min(levels), max(levels)
    if not lo < target_mean < hi:
        raise SystemExit(f"BLOCKER: band mean {target_mean:.2f} outside ({lo}, {hi})")

    def mean(k):
        ws = [x ** k for x in levels]
        return sum(w * x for w, x in zip(ws, levels)) / sum(ws)

    a, b = -30.0, 30.0
    for _ in range(200):
        m = (a + b) / 2
        if mean(m) < target_mean:
            a = m
        else:
            b = m
    k = (a + b) / 2
    ws = [x ** k for x in levels]
    s = sum(ws)
    return [w / s for w in ws]


def win_level(x: float) -> int:
    # math-sdk standard win levels (x base bet)
    for lvl, top in ((1, 0.1), (2, 1), (3, 2), (4, 5), (5, 15), (6, 30), (7, 50), (8, 100)):
        if x < top:
            return lvl
    return 9


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


# --------------------------------------------------------------------------- model


class Model:
    def __init__(self, cfg: dict):
        self.cfg = cfg
        self.U = cfg["payoutUnits"]
        self.cap_u = cfg["wincap"] * self.U
        self.wins = cfg["winTypes"]
        for i, w in enumerate(self.wins):
            w["index"] = i + 1
            w["tier"] = self.tier_of(w["pays"])
            w["u"] = round(w["pays"] * self.U)
        self.raid_dist = {t: self.raid_distribution(t) for t in cfg["raid"]["tiers"]}
        self.base_outcomes = self.base_distribution()
        # ante / boost modes: one goblin, higher cost, more Secret Doors; still exactly cfg rtp per unit of cost
        self.boost_outcomes = {name: self.base_distribution(cfg["raidChance"] * b["raidMultiplier"], cfg["rtp"] * b["cost"])
                               for name, b in cfg.get("boostModes", {}).items()}

    def tier_of(self, pays: float) -> str:
        for name, (lo, hi) in self.cfg["tiers"].items():
            if lo <= pays < hi:
                return name
        raise ValueError(pays)

    # ---- bonus (Vault Raid) payout distribution per tier ------------------------------
    def raid_distribution(self, tier: str) -> list[tuple[int, float]]:
        """Totals the raid can pay (units) with probabilities.

        Shaped to Stake's 2-star ETL budget the same way orbit-toss buys are:
          ETL(40x)  = RTP share (per unit of cost) from pays > 40x    <= 0.80
          ETL(10kx) = RTP share (per unit of cost) from pays > 10,000x <= 0.60
        Bands: body (<= 40x) | near miss (40x..cost) | main tail (cost..<1,000x)
               | jackpot band (1,000x..jackpotMax, pinned 1-in-N) | max win (pinned 1-in-N).
        """
        rc = self.cfg["raid"]
        t = rc["tiers"][tier]
        cost, rtp, cap = t["cost"], self.cfg["rtp"], self.cfg["wincap"]
        pmax = 1 / t["maxWinOneIn"]
        pjack = 1 / t["jackpotOneIn"]
        body_ev = (rtp - t["etl40"]) * cost
        m_body = body_ev / t["bodyMean"]
        pz = t.get("bustChance", 0.0)                   # bust: the goblin walks out with nothing (taken from the tail mass)
        m_tail = 1 - m_body - pmax - pz
        tail_ev = t["etl40"] * cost - pmax * cap
        if m_body <= 0 or m_tail <= 0:
            raise SystemExit(f"BLOCKER: {tier} band masses infeasible")
        body = power_shape(rc["bodyLevels"], t["bodyMean"])
        jack = [x for x in rc["tailLevels"] if 1000 <= x <= t.get("jackpotMax", 10 ** 9)]
        near = [x for x in rc["tailLevels"] if x < cost]
        far = [x for x in rc["tailLevels"] if cost <= x < 1000]
        jw = [x ** -t["jackpotExponent"] for x in jack]
        jp = [pjack * w / sum(jw) for w in jw]
        jack_ev = sum(p * x for p, x in zip(jp, jack))
        m_near = m_tail * rc["nearMissShare"] if near else 0.0
        near_ev = m_near * (sum(near) / len(near)) if near else 0.0
        m_far = m_tail - m_near - pjack
        farp = power_shape(far, (tail_ev - near_ev - jack_ev) / m_far)
        out = [(round(x * self.U), p * m_body) for x, p in zip(rc["bodyLevels"], body)]
        out += [(round(x * self.U), m_near / len(near)) for x in near]
        out += [(round(x * self.U), p * m_far) for x, p in zip(far, farp)]
        out += [(round(x * self.U), p) for x, p in zip(jack, jp)]
        out.append((self.cap_u, pmax))
        if pz > 0:
            out.insert(0, (0, pz))
        return out

    # ---- one heist (base game) -------------------------------------------------------
    def base_distribution(self, raid_chance: float | None = None, ev: float | None = None) -> list[dict]:
        """Exact single-heist outcome list: loss, 40 loot types, organic Vault Raid totals."""
        cfg = self.cfg
        rtp = cfg["rtp"] if ev is None else ev          # expected pay per heist (x base bet)
        pr = cfg["raidChance"] if raid_chance is None else raid_chance
        raid = self.raid_dist[cfg["raid"]["organicTier"]]
        raid_mean = sum(u * p for u, p in raid) / self.U
        a, b, knee = cfg["rarityExponent"], cfg["rarityTailExponent"], cfg["rarityKnee"]
        # chance per win type ~ 1/pays^a up to the knee, then 1/pays^b (a flatter tail keeps big wins reachable)
        rel = [w["pays"] ** -a if w["pays"] <= knee else knee ** -a * (w["pays"] / knee) ** -b for w in self.wins]
        # the max win is pinned just inside Stake's 1-in-20M achievability limit (keeps volatility down)
        p_max = 1 / cfg["maxWinOneIn"]
        top = self.wins[-1]["pays"]
        sm = sum(r * w["pays"] for r, w in zip(rel[:-1], self.wins[:-1]))
        c = (rtp - pr * raid_mean - p_max * top) / sm
        if c <= 0:
            raise SystemExit("BLOCKER: raid chance too high for the RTP target")
        outs = []
        for r, w in zip(rel, self.wins):
            outs.append({"kind": "loot", "win": w, "u": w["u"], "p": p_max if w is self.wins[-1] else c * r})
        for u, p in raid:
            outs.append({"kind": "raid", "tier": cfg["raid"]["organicTier"], "u": u, "p": pr * p})
        p_loss = 1 - sum(o["p"] for o in outs)
        if p_loss <= 0:
            raise SystemExit("BLOCKER: negative loss probability")
        outs.insert(0, {"kind": "loss", "u": 0, "p": p_loss})
        return outs

    # ---- presentation ---------------------------------------------------------------
    def climb(self, pays: float, k: int) -> list[int]:
        steps = [x for x in self.cfg["climbLadder"] if x < pays]
        tier = self.tier_of(pays)
        return [round(x * self.U) for x in steps[-(2 + k % 2):]] if tier in ("armful", "vault") and steps else []

    def item_for(self, amount_u: int) -> tuple[str, str | None]:
        best = None
        for w in self.wins:
            if w["u"] <= amount_u and w["variant"] != "maxwin":
                best = w
        if best is None:
            return "COIN PURSE", "coins"
        return best["name"], best.get("prize") or "coins"

    # ---- bonus presentation: each tier has its own mechanic; every one adds up exactly to the book total
    def _positive_split(self, n: int, k: int, rng: random.Random) -> list[int]:
        """k positive ints summing to n, ascending (biggest last)."""
        k = max(1, min(k, n))
        shares = [rng.gammavariate(0.9, 1) for _ in range(k)]
        parts = [1 + p for p in split(n - k, shares)] if n > k else [1] * k
        return sorted(parts)

    def _grab(self, i, amount, base, mult, run, **kw):
        name, prize = self.item_for(amount)
        return {"index": i, "item": name, "prize": prize, "base": base, "mult": mult, "amount": amount, "total": run, **kw}

    def _dud(self, i, mult, run, rng, **kw):
        e = rng.choice(self.cfg["raid"]["emptyGrabs"])
        return {"index": i, "item": e.upper(), "prize": e, "base": 0, "mult": mult, "amount": 0, "total": run, **kw}

    def raid_grabs(self, total_u: int, tier: str, rng: random.Random) -> tuple[list[dict], dict | None, str]:
        """Returns (grabs, finale, mechanic). Grabs are split into levels: a level-up pickup (amount 0) takes the
        goblin deeper and grants the grabs of the next level."""
        grabs, finale, mech = self._raid_core(total_u, tier, rng)
        return self._levels(grabs, mech, rng), finale, mech

    def _levels(self, grabs: list[dict], mech: str, rng: random.Random) -> list[dict]:
        L = self.cfg["raid"]["levels"]
        n = len(grabs)
        levels = 1
        if n >= 4 and rng.random() < L["second"]:
            levels = 2
            if n >= 6 and rng.random() < L["third"]:
                levels = 3
        if levels == 1:
            return [{**g, "level": 1} for g in grabs]
        cuts = sorted(rng.sample(range(2, n - 1), levels - 1))
        out, lvl, prev = [], 1, 0
        bounds = cuts + [n]
        for ci, cut in enumerate(bounds):
            for g in grabs[prev:cut]:
                out.append({**g, "level": lvl})
            if ci < len(cuts):
                last = out[-1]
                lvl += 1
                up = {"index": 0, "item": L["labels"][mech][lvl - 1], "prize": "key", "base": 0, "mult": last["mult"],
                      "amount": 0, "total": last["total"], "levelUp": lvl, "extraGrabs": bounds[ci + 1] - cut, "level": lvl}
                out.append(up)
            prev = cut
        for i, g in enumerate(out):
            g["index"] = i
        return out

    def _raid_core(self, total_u: int, tier: str, rng: random.Random) -> tuple[list[dict], dict | None, str]:
        if total_u == 0:
            # Bust: the goblin grabs some loot, then loses all of it. The finale multiplier of 0 lands on the 0 total.
            t = self.cfg["raid"]["tiers"][tier]
            step = self.cfg["payoutStep"]
            fake = rng.choice([x for x in self.cfg["raid"]["bodyLevels"] if x >= 3]) * self.U
            fake -= fake % step
            grabs, _, mech = self.raid_grabs(fake, tier, rng)
            run = grabs[-1]["total"] if grabs else 0
            return grabs, {"kind": "bust", "cause": rng.choice(t["bustCauses"]), "subtotal": run, "mult": 0}, mech
        t = self.cfg["raid"]["tiers"][tier]
        step = self.cfg["payoutStep"]
        S = total_u // step
        mech = t["mechanic"]
        g = rng.randint(*t["grabs"])
        duds = sum(1 for _ in range(g) if rng.random() < t["emptyShare"])
        k = max(1, g - duds)

        if mech == "greed":
            # Greed meter: the n-th paying grab is multiplied by 1 + n//2 (x1, x1, x2, x2, x3 ...).
            # The first grab (x1) absorbs the rounding so the total is exact.
            while True:
                mults = [1 + j // 2 for j in range(k)]
                if sum(mults) <= S:
                    break
                k -= 1
            shares = sorted(rng.gammavariate(0.9, 1) for _ in range(k))
            bases = [0] * k
            budget = S - 1
            tot = sum(shares[1:]) + shares[0]
            for j in range(1, k):
                bases[j] = max(1, int(budget * shares[j] / tot) // mults[j])
            while sum(b * m for b, m in zip(bases[1:], mults[1:])) > S - 1:
                j = max(range(1, k), key=lambda q: bases[q])
                bases[j] -= 1
                if bases[j] == 0:
                    raise SystemExit("BLOCKER: greed split failed")
            bases[0] = S - sum(b * m for b, m in zip(bases[1:], mults[1:]))
            seq = [(b * m * step, b * step, m) for b, m in zip(bases, mults)]
            events, run, out = [None] * duds, 0, []
            order = [("pay", x) for x in seq]
            for _ in range(duds):
                order.insert(rng.randint(1, len(order) - 1) if len(order) > 1 else 1, ("dud", None))
            cur = 1
            for i, (kind, x) in enumerate(order):
                if kind == "dud":
                    out.append(self._dud(i, cur, run, rng))
                else:
                    a, b, m = x
                    cur = m
                    run += a
                    out.append(self._grab(i, a, b, m, run))
            assert run == total_u
            return out, None, mech

        if mech == "egg":
            # Sneak past the dragon, then the Dragon Egg multiplies everything grabbed.
            opts = [e for e in (10, 5, 4, 3, 2, 1) if S % e == 0 and S // e >= 1]
            wts = {10: 1, 5: 2, 4: 2, 3: 3, 2: 3, 1: 2}
            E = rng.choices(opts, weights=[wts[e] for e in opts])[0]
            sub = S // E
            parts = self._positive_split(sub, k, rng)
            order = [("pay", p) for p in parts]
            for _ in range(duds):
                order.insert(rng.randint(0, len(order) - 1), ("dud", None))
            run, out = 0, []
            for i, (kind, p) in enumerate(order):
                if kind == "dud":
                    out.append(self._dud(i, 1, run, rng))
                else:
                    run += p * step
                    out.append(self._grab(i, p * step, p * step, 1, run))
            assert run * E == total_u
            return out, {"kind": "egg", "subtotal": run, "mult": E}, mech

        # crowns: pick chests from the royal table; each crown found adds +1 to the multiplier for later chests.
        chests = t["chests"]
        k = min(k, chests - 1)
        crowns = rng.choices([0, 1, 2, 3], weights=[1, 3, 3, 2 if S >= 5000 else 1])[0]
        crowns = min(crowns, max(0, chests - k - 1))
        slots = ["pay"] + [x for x in rng.sample(["pay"] * (k - 1) + ["crown"] * crowns + ["dud"] * min(duds, 2),
                                                 k - 1 + crowns + min(duds, 2))]
        mult, mults = 1, []
        for sl in slots:
            if sl == "crown":
                mult += 1
            elif sl == "pay":
                mults.append(mult)
        while sum(mults) > S:  # tiny totals: drop multiplied chests until it fits
            i = max(i for i, sl in enumerate(slots) if sl == "pay")
            slots.pop(i)
            mults = []
            mult = 1
            for sl in slots:
                if sl == "crown":
                    mult += 1
                elif sl == "pay":
                    mults.append(mult)
        n = len(mults)
        shares = sorted(rng.gammavariate(0.9, 1) for _ in range(n))
        bases = [0] * n
        for j in range(1, n):
            bases[j] = max(1, int((S - 1) * shares[j] / sum(shares)) // mults[j])
        while sum(b * m for b, m in zip(bases[1:], mults[1:])) > S - 1:
            j = max(range(1, n), key=lambda q: bases[q])
            bases[j] -= 1
        bases[0] = S - sum(b * m for b, m in zip(bases[1:], mults[1:]))
        pos = rng.sample(range(chests), len(slots))
        run, out, pi, mult = 0, [], 0, 1
        for i, sl in enumerate(slots):
            if sl == "crown":
                mult += 1
                out.append({"index": i, "item": "CROWN", "prize": "crown", "base": 0, "mult": mult, "amount": 0,
                            "total": run, "chest": pos[i], "crown": True})
            elif sl == "dud":
                out.append(self._dud(i, mult, run, rng, chest=pos[i]))
            else:
                b, m = bases[pi] * step, mults[pi]
                pi += 1
                run += b * m
                out.append(self._grab(i, b * m, b, m, run, chest=pos[i]))
        assert run == total_u, (run, total_u)
        return out, None, mech

    def feature_for(self, w: dict, rng: random.Random) -> dict | None:
        """In-heist feature that builds this exact pay: Lucky Charm (base x mult), Goblin Friend (two grabs)
        or Treasure Map (an upgrade path of paytable items ending on the pay). None = plain loot."""
        if w["variant"] == "maxwin":
            return None
        F, W, st, mp = self.cfg["features"], w["u"], self.cfg["payoutStep"], self.cfg["features"]["minPart"]
        opts = []
        mults = [m for m in F["charmMults"] if W % (m * st) == 0 and W // m >= mp]
        if mults:
            opts.append("charm")
        if W >= 2 * mp + 50:
            opts.append("friend")
        lower = [x["u"] for x in self.wins if x["u"] < W and x["variant"] != "maxwin"]
        if W >= 5 * self.U and len(lower) >= 2:
            opts.append("map")
        if not opts or rng.random() >= F["chance"]:
            return None
        kind = rng.choices(opts, weights=[F["weights"][k] for k in opts])[0]
        if kind == "charm":
            m = rng.choice(mults)
            return {"kind": "charm", "mult": m, "base": W // m}
        if kind == "friend":
            a = max(mp, min(W - mp, int(W * rng.uniform(.3, .7)) // st * st))
            return {"kind": "friend", "split": [a, W - a], "items": [self.item_for(a)[0], self.item_for(W - a)[0]]}
        pick = sorted(rng.sample(lower[-8:] if len(lower) > 8 else lower, 2))
        return {"kind": "map", "path": pick + [W], "items": [self.item_for(u)[0] for u in pick] + [w["name"]]}

    def heist_events(self, o: dict, goblin: int, pres: dict, rng: random.Random) -> tuple[list[dict], dict]:
        """Events for one goblin's heist. Returns (events, record)."""
        ev = [{"type": "heistStart", "goblin": goblin, "seed": pres["seed"], "guard": pres["guard"]}]
        if o["kind"] == "loss":
            trap = {"type": "trap", "goblin": goblin, "gag": pres["gag"], "survived": False}
            if rng.random() < self.cfg["features"]["tease"]:
                trap["tease"] = {"kind": "charm", "mult": rng.choice(self.cfg["features"]["charmMults"])}
            ev.append(trap)
            rec = ("0", "LOSS")
        elif o["kind"] == "loot":
            w = o["win"]
            if pres.get("save"):
                ev.append({"type": "trap", "goblin": goblin, "gag": pres["save"], "survived": True})
            loot = {"type": "loot", "goblin": goblin, "winType": w["name"], "winIndex": w["index"],
                    "tier": w["tier"], "variant": w["variant"], "prize": w.get("prize"),
                    "climb": self.climb(w["pays"], pres["k"]), "amount": w["u"]}
            feat = self.feature_for(w, rng)
            if feat:
                loot["feature"] = feat
                loot["climb"] = []
            ev.append(loot)
            rec = ("1", "MAXWIN" if w["variant"] == "maxwin" else w["tier"].upper())
        else:
            grabs, finale, mech = self.raid_grabs(o["u"], o["tier"], rng)
            feature = self.cfg["raid"]["tiers"][o["tier"]].get("visual", o["tier"])
            ev.append({"type": "raidStart", "goblin": goblin, "feature": feature, "mechanic": mech,
                       "trigger": pres.get("trigger", "secretDoor"), "grabCount": len(grabs)})
            rg = {"type": "raidGrabs", "goblin": goblin, "feature": feature, "mechanic": mech, "grabs": grabs,
                  "totalWin": o["u"]}
            if finale:
                rg["finale"] = finale
            ev.append(rg)
            rec = ("1", "RAID") if o["u"] > 0 else ("0", "RAIDBUST")
        ev.append({"type": "heistEnd", "goblin": goblin, "amount": o["u"]})
        return ev, rec

    def finish_book(self, bid: int, heists: list[tuple[dict, list[dict]]], mode: str) -> tuple[dict, int]:
        events = []
        for _, evs in heists:
            events.extend(evs)
        raw = sum(o["u"] for o, _ in heists)
        pay = min(raw, self.cap_u)
        base_w = sum(o["u"] for o, _ in heists if o["kind"] == "loot")
        raid_w = raw - base_w
        if raw > 0:
            events.append({"type": "winInfo", "totalWin": pay, "wins": [
                {"goblin": g, "amount": o["u"], "source": o["kind"]} for g, (o, _) in enumerate(heists) if o["u"] > 0]})
        if raw >= self.cap_u:
            events.append({"type": "wincap", "amount": pay})
        if pay > 0:
            events.append({"type": "setWin", "amount": pay, "winLevel": win_level(pay / self.U)})
        events.append({"type": "setTotalWin", "amount": pay})
        events.append({"type": "finalWin", "amount": pay})
        for i, e in enumerate(events):
            events[i] = {"index": i, **e}
        if raw > self.cap_u:  # trim the reported split to the capped payout
            over = raw - self.cap_u
            cut = min(over, raid_w)
            raid_w -= cut
            base_w -= over - cut
        crit = "wincap" if pay == self.cap_u else "0" if pay == 0 else \
            "bonus" if any(o["kind"] == "raid" for o, _ in heists) else "basegame"
        return {"id": bid, "payoutMultiplier": pay, "events": events, "criteria": crit,
                "baseGameWins": round(base_w / self.U, 2), "freeGameWins": round(raid_w / self.U, 2)}, pay

    # ---- modes ----------------------------------------------------------------------
    def build_heist(self, rng: random.Random, outcomes: list[dict] | None = None, cost: float = 1.0):
        """Single-goblin modes: exact enumeration of every outcome x presentation."""
        cfg = self.cfg
        T = cfg["totalWeight"]
        g = cfg["guardChance"]
        outcomes = outcomes or self.base_outcomes
        books, lut, recs = [], [], []
        # integer outcome weights, then solve loss weight so RTP (per unit of cost) is exact
        ow = [round(o["p"] * T) for o in outcomes]
        num = sum(w * o["u"] for w, o in zip(ow, outcomes))
        ow[0] = round(num / (cfg["rtp"] * cost * self.U)) - sum(ow[1:])

        def add(o, weight, pres):
            if weight <= 0:
                return
            evs, rec = self.heist_events(o, 0, pres, rng)
            b, pay = self.finish_book(len(books), [(o, evs)], "heist")
            books.append(b)
            lut.append((b["id"], weight, pay))
            recs.append([rec])

        for o, w in zip(outcomes, ow):
            if o["kind"] == "loss":
                for gag, gw in zip(cfg["lossGags"], split(w, [1] * len(cfg["lossGags"]))):
                    for guard, gw2 in zip((False, True), split(gw, [1 - g, g])):
                        for sw in split(gw2, [1] * cfg["seedsPerLoss"]):
                            add(o, sw, {"seed": rng.getrandbits(31), "guard": guard, "gag": gag})
            elif o["kind"] == "loot":
                win = o["win"]
                can_save = win["variant"] != "maxwin"
                saves = [None] + (cfg["saveGags"] if can_save else [])
                shares = [1 - cfg["trapSaveChance"]] + [cfg["trapSaveChance"] / len(cfg["saveGags"])] * (len(saves) - 1)
                k = 0
                for guard, gw in zip((False, True), split(w, [1 - g, g])):
                    for save, sw in zip(saves, split(gw, shares)):
                        for s2 in split(sw, [1] * cfg["seedsPerWin"]):
                            k += 1
                            add(o, s2, {"seed": rng.getrandbits(31), "guard": guard, "save": save, "k": k})
            else:
                n = min(w, cfg["booksPerRaidLevel"])
                for s2 in split(w, [1] * n):
                    add(o, s2, {"seed": rng.getrandbits(31), "guard": rng.random() < g, "trigger": "secretDoor"})
        return books, lut, recs, {}

    def random_pres(self, o: dict, rng: random.Random) -> dict:
        cfg = self.cfg
        pres = {"seed": rng.getrandbits(31), "guard": rng.random() < cfg["guardChance"], "k": rng.randint(0, 9)}
        if o["kind"] == "loss":
            pres["gag"] = rng.choice(cfg["lossGags"])
        elif o["kind"] == "loot" and o["win"]["variant"] != "maxwin" and rng.random() < cfg["trapSaveChance"]:
            pres["save"] = rng.choice(cfg["saveGags"])
        return pres

    def build_multi(self, n: int, rng: random.Random):
        """N-goblin mode. Stratified by the round's best heist, so every stratum's probability is exact:
        P(best heist = j) = F(j)^N - F(j-1)^N, outcomes ordered by payout. Inside a stratum, heists are
        drawn exactly from the conditional distribution. A tiny log-payout tilt then removes the
        sampling error in RTP (reported as tiltLambda)."""
        cfg = self.cfg
        T = cfg["totalWeight"]
        B = cfg["multiHeistBooks"]
        outs = sorted(self.base_outcomes, key=lambda o: (o["u"], o["kind"] != "loot"))
        ps = [o["p"] for o in outs]
        F = []
        acc = 0.0
        for p in ps:
            acc += p
            F.append(acc)
        F[-1] = 1.0
        strata = []
        for j in range(len(outs)):
            lo = F[j - 1] if j else 0.0
            pj = F[j] ** n - lo ** n
            if pj > 0:
                strata.append((j, pj))
        # books per stratum: sqrt allocation with a floor, so rare strata (max win) still get books
        root = [math.sqrt(p) for _, p in strata]
        alloc = [max(12, round(B * r / sum(root))) for r in root]
        alloc[0] = max(alloc[0], 60)
        books, lut, recs, weights, pays = [], [], [], [], []
        for (j, pj), nb in zip(strata, alloc):
            o_j = outs[j]
            lower = ps[:j]
            lo = F[j - 1] if j else 0.0
            # P(K = k copies of j | best = j)
            kw = [math.comb(n, k) * ps[j] ** k * lo ** (n - k) for k in range(1, n + 1)]
            wj = split(round(pj * T), [1] * nb)
            for b in range(nb):
                k = rng.choices(range(1, n + 1), weights=kw)[0]
                seq = [o_j] * k + (rng.choices(outs[:j], weights=lower, k=n - k) if n - k else [])
                rng.shuffle(seq)
                heists = []
                book_recs = []
                for gi, o in enumerate(seq):
                    evs, rec = self.heist_events(o, gi, self.random_pres(o, rng), rng)
                    heists.append((o, evs))
                    book_recs.append(rec)
                bk, pay = self.finish_book(len(books), heists, f"heist_{n}")
                books.append(bk)
                recs.append(book_recs)
                weights.append(wj[b])
                pays.append(pay)
        # exact RTP: tilt non-zero books by x^lambda, keeping the zero mass (hit rate) fixed
        target = cfg["rtp"] * n * self.U
        nz = [i for i, p in enumerate(pays) if p > 0]
        nz_mass = sum(weights[i] for i in nz)
        W = sum(weights)

        def rtp_for(lam):
            ws = [weights[i] * (pays[i] / self.U) ** lam for i in nz]
            s = sum(ws)
            return sum(w * pays[i] for w, i in zip(ws, nz)) * nz_mass / s / W

        a, b = -0.5, 0.5
        for _ in range(100):
            m = (a + b) / 2
            if rtp_for(m) < target:
                a = m
            else:
                b = m
        lam = (a + b) / 2
        tilted = [weights[i] * (pays[i] / self.U) ** lam for i in nz]
        new = split(nz_mass, tilted)
        for i, w in zip(nz, new):
            weights[i] = max(1, w)
        # final integer touch on the zero books so RTP is exact to ~1e-12
        num = sum(w * p for w, p in zip(weights, pays))
        zero_idx = [i for i, p in enumerate(pays) if p == 0]
        zero_total = round(num / (cfg["rtp"] * n * self.U)) - sum(weights[i] for i in nz)
        for i, w in zip(zero_idx, split(zero_total, [weights[i] for i in zero_idx])):
            weights[i] = w
        lut = [(bk["id"], w, p) for bk, w, p in zip(books, weights, pays)]
        exact_hit = 1 - sum(o["p"] for o in outs if o["u"] == 0) ** n
        return books, lut, recs, {"tiltLambda": lam, "exactHitRate": exact_hit, "strata": len(strata)}

    def build_buy(self, tier: str, rng: random.Random):
        cfg = self.cfg
        rc = cfg["raid"]
        T = cfg["totalWeight"]
        dist = self.raid_dist[tier]
        cost = rc["tiers"][tier]["cost"]
        ow = [max(1, round(p * T)) for _, p in dist]  # every level stays reachable (MIN_WEIGHT 1, as orbit-toss)
        # exact RTP: settle the rounding on the most common body level
        num = sum(w * u for w, (u, _) in zip(ow, dist))
        need = cfg["rtp"] * cost * self.U * sum(ow) - num
        j = max(range(len(dist)), key=lambda i: ow[i] if dist[i][0] <= 40 * self.U else -1)
        # move weight between the busiest body level and the level just above it
        k = j + 1
        d = round(need / (dist[k][0] - dist[j][0]))
        ow[k] += d
        ow[j] -= d
        books, lut, recs = [], [], []
        for (u, _), w in zip(dist, ow):
            o = {"kind": "raid", "tier": tier, "u": u}
            nb = min(w, rc["maxWinBooks"] if u == self.cap_u else rc["bustBooks"] if u == 0 else rc["booksPerLevel"])
            for s in split(w, [1] * nb):
                pres = {"seed": rng.getrandbits(31), "guard": False, "trigger": "buy"}
                evs, rec = self.heist_events(o, 0, pres, rng)
                bk, pay = self.finish_book(len(books), [(o, evs)], tier)
                books.append(bk)
                lut.append((bk["id"], s, pay))
                recs.append([rec])
        return books, lut, recs, {}


# --------------------------------------------------------------------------- stats + gates


def feature_ok(e: dict) -> bool:
    f = e.get("feature")
    if not f:
        return True
    if f["kind"] == "charm":
        return f["base"] * f["mult"] == e["amount"]
    if f["kind"] == "friend":
        return sum(f["split"]) == e["amount"] and min(f["split"]) > 0
    return f["path"][-1] == e["amount"] and f["path"] == sorted(f["path"]) and len(set(f["path"])) == len(f["path"])


def raid_ok(e: dict) -> bool:
    """Every grab is base x multiplier, running totals add up, and the finale (if any) lands on the book total."""
    run = 0
    for g in e["grabs"]:
        run += g["amount"]
        if g["amount"] != g["base"] * g["mult"] or g["total"] != run:
            return False
    f = e.get("finale")
    if f:
        return f["subtotal"] == run and run * f["mult"] == e["totalWin"]
    return run == e["totalWin"]


def streak(q: float, n: float) -> int:
    """Expected longest run of an event with per-round probability q across n rounds."""
    if q <= 0:
        return 0
    if q >= 1:
        return int(n)
    return round(math.log(n * (1 - q)) / -math.log(q))


def cvar(xs, W, q=0.001):
    """Mean payout (x base bet) of the worst q of outcomes by weight (Stake's CVaR, absolute)."""
    need, acc, s = q * W, 0.0, 0.0
    for w, x in sorted(xs, key=lambda t: -t[1]):
        take = min(w, need - acc)
        s += take * x
        acc += take
        if acc >= need:
            break
    return s / need


def mode_stats(lut, cost, units=100, cap_u=None):
    W = sum(w for _, w, _ in lut)
    xs = [(w, p / units) for _, w, p in lut]
    ev = sum(w * x for w, x in xs) / W
    ev2 = sum(w * x * x for w, x in xs) / W
    f = lambda c: sum(w for w, x in xs if c(x)) / W
    mx = max(x for _, x in xs)
    pmax = f(lambda x: x == mx)
    return {
        "rtp": ev / cost, "hitRate": f(lambda x: x > 0), "breakEven": f(lambda x: x >= cost),
        "std": math.sqrt(max(0.0, ev2 - ev * ev)) / cost, "maxWin": mx, "maxWinOneIn": round(1 / pmax),
        "etl40": sum(w * x for w, x in xs if x > 40) / W / cost,
        "etl10k": sum(w * x for w, x in xs if x > 10000) / W / cost,
        "payUpTo40": f(lambda x: 0 < x <= 40),
        "cvarAbs": cvar(xs, W), "cvarPerStake": cvar(xs, W) / cost,
        "tail5k": f(lambda x: x >= 5000), "tail10k": f(lambda x: x >= 10000), "tail25k": f(lambda x: x >= 25000),
        "oddsAtLeast": {f"{t}x": (round(1 / f(lambda x, t=t: x >= t)) if f(lambda x, t=t: x >= t) > 0 else None)
                        for t in (1, 10, 100, 1000, 10000)},
        "books": len(lut), "totalWeight": W,
        # worst-case streaks: expected longest run over N rounds is ~ ln(N) / -ln(q)
        "zeroStreak": {f"{n:.0e}": streak(f(lambda x: x == 0), n) for n in (1e4, 1e5, 1e6)},
        "lossStreak": {f"{n:.0e}": streak(f(lambda x: x < cost), n) for n in (1e4, 1e5, 1e6)},
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--config", default="game_config.json")
    ap.add_argument("--out", default=".")
    a = ap.parse_args()
    here = Path(__file__).resolve().parent
    cfg_path = Path(a.config) if Path(a.config).exists() else here / a.config
    cfg = json.loads(cfg_path.read_text())
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    M = Model(cfg)
    U = M.U

    modes = [(name, float(n), False) for name, n in cfg["heistModes"].items()]
    modes += [(name, float(b["cost"]), False) for name, b in cfg.get("boostModes", {}).items()]
    modes += [(t, float(v["cost"]), True) for t, v in cfg["raid"]["tiers"].items() if v.get("buy", True)]

    cctx = zstd.ZstdCompressor(level=19)
    all_stats, gates, shelf, force = {}, {}, [], {}
    for name, cost, is_buy in modes:
        rng = random.Random(f"claw-machine-frenzy:{name}")
        if is_buy:
            books, lut, recs, extra = M.build_buy(name, rng)
        elif name in M.boost_outcomes:
            books, lut, recs, extra = M.build_heist(rng, M.boost_outcomes[name], cost)
        elif cost == 1:
            books, lut, recs, extra = M.build_heist(rng)
        else:
            books, lut, recs, extra = M.build_multi(int(cost), rng)

        bf, lf, ff = f"books_{name}.jsonl.zst", f"lookUpTable_{name}_0.csv", f"force_record_{name}.json"
        with open(out / bf, "wb") as fh, cctx.stream_writer(fh) as z:
            for b in books:
                z.write((json.dumps(b, separators=(",", ":")) + "\n").encode())
        with open(out / lf, "w", newline="") as fh:
            csv.writer(fh).writerows(lut)
        # force records: which books contain each (kind, symbol) heist result
        fr = defaultdict(set)
        for bid, rs in enumerate(recs):
            for kind, sym in rs:
                fr[(kind, sym)].add(bid)
        records = [{"search": [{"name": "gametype", "value": "basegame"}, {"name": "kind", "value": k},
                               {"name": "symbol", "value": s}],
                    "timesTriggered": len(ids), "bookIds": sorted(ids)} for (k, s), ids in sorted(fr.items())]
        (out / ff).write_text(json.dumps(records, indent=4))
        force[name] = {"gametype": ["basegame"], "kind": sorted({k for k, _ in fr}),
                       "symbol": sorted({s for _, s in fr})}

        st = mode_stats(lut, cost, U)
        st.update(extra)
        st["cost"] = cost
        all_stats[name] = st

        g = {}
        g["RTP within tolerance"] = abs(st["rtp"] - cfg["rtp"]) <= cfg["rtpTolerance"]
        g["max payout == wincap"] = st["maxWin"] == cfg["wincap"]
        g["max win odds <= 1 in 20M"] = st["maxWinOneIn"] <= cfg["maxWinOddsLimit"]
        g["payouts are multiples of 0.1x"] = all(p % cfg["payoutStep"] == 0 for _, _, p in lut)
        g["ids 0..N-1, book == LUT == finalWin"] = all(
            b["id"] == i == l[0] and b["payoutMultiplier"] == l[2] == b["events"][-1]["amount"]
            for i, (b, l) in enumerate(zip(books, lut)))
        g["weights positive integers"] = all(isinstance(w, int) and w > 0 for _, w, _ in lut)
        g["heist features add up exactly"] = all(feature_ok(e) for b in books for e in b["events"] if e["type"] == "loot")
        g["winInfo / raid grabs add up"] = all(
            (sum(x["amount"] for x in e["wins"]) >= e["totalWin"]) if e["type"] == "winInfo" else
            raid_ok(e) if e["type"] == "raidGrabs" else True
            for b in books for e in b["events"])
        g[f"volatility (std per cost) < {cfg['stdLimit']:g}"] = st["std"] < cfg["stdLimit"]
        g["CVaR absolute (worst 0.1%) <= 20,000x (2-star)"] = st["cvarAbs"] <= 20000 * 0.9
        g["CVaR per stake <= 700"] = st["cvarPerStake"] <= 700
        g["tail P(>=5,000x) <= 0.01, P(>=10,000x) <= 0.005, P(>=25,000x) <= 0.002"] = st["tail5k"] <= 0.01 and st["tail10k"] <= 0.005 and st["tail25k"] <= 0.002
        g["criteria set"] = all(b["criteria"] in ("0", "basegame", "bonus", "wincap") for b in books)
        if is_buy:
            L = cfg["etlLimits"]
            bt = cfg["raid"]["tiers"][name]
            g["bust chance as configured (+-0.002)"] = abs((1 - st["hitRate"]) - bt["bustChance"]) < 2e-3
            causes = {e["finale"]["cause"] for b in books for e in b["events"] if e["type"] == "raidGrabs" and e.get("finale", {}).get("kind") == "bust"}
            g["every bust cause reachable"] = causes == set(bt["bustCauses"])
            lv = {g2.get("levelUp") for b in books for e in b["events"] if e["type"] == "raidGrabs" for g2 in e["grabs"] if g2.get("levelUp")}
            g["bonus levels 2 and 3 reachable"] = {2, 3} <= lv
            g["max win reachable"] = any(b["criteria"] == "wincap" for b in books)
            g["ETL40 <= 0.80"] = st["etl40"] <= L["etl40"]
            g["ETL10k <= 0.60"] = st["etl10k"] <= L["etl10k"]
            g["ETL sum <= 1.30"] = st["etl40"] + st["etl10k"] <= L["sum"]
        elif cost == 1 or name in M.boost_outcomes:
            seen = {e["winIndex"] for b in books for e in b["events"] if e["type"] == "loot"}
            gags = {e["gag"] for b in books for e in b["events"] if e["type"] == "trap" and not e["survived"]}
            g["all 40 win types reachable"] = seen == set(range(1, 41))
            g[f"all {len(cfg['lossGags'])} loss gags reachable"] = gags == set(cfg["lossGags"])
            lw = [o["p"] for o in M.boost_outcomes.get(name, M.base_outcomes) if o["kind"] == "loot"]
            g["rarity falls as pays rise"] = all(x > y for x, y in zip(lw, lw[1:]))
            g["organic Vault Raid reachable"] = any(b["criteria"] == "bonus" for b in books)
            fk = {e["feature"]["kind"] for b in books for e in b["events"] if e["type"] == "loot" and e.get("feature")}
            g["heist features reachable (charm, friend, map, tease)"] = {"charm", "friend", "map"} <= fk and any(e.get("tease") for b in books for e in b["events"] if e["type"] == "trap")
            g["organic Vault Raid bust reachable"] = any(e.get("finale", {}).get("kind") == "bust" for b in books for e in b["events"] if e["type"] == "raidGrabs")
            g["max win reachable"] = any(b["criteria"] == "wincap" for b in books)
        else:
            g["hit rate matches exact (+-0.0005)"] = abs(st["hitRate"] - extra["exactHitRate"]) < 5e-4
            g["RTP tilt is small (|lambda| < 0.05)"] = abs(extra["tiltLambda"]) < 0.05
            g["max win reachable"] = any(b["criteria"] == "wincap" for b in books)
        gates[name] = g

        shelf.append({"name": name, "tables": [{"file": lf, "sha256": sha(out / lf)}], "cost": cost,
                      "rtp": cfg["rtp"], "std": round(st["std"], 2), "bookLength": len(books),
                      "feature": True, "autoEndRoundDisabled": False, "buyBonus": is_buy,
                      "maxWin": float(cfg["wincap"]), "booksFile": {"file": bf, "sha256": sha(out / bf)},
                      "forceFile": {"file": ff, "sha256": sha(out / ff)}})
        print(f"{name:12s} cost {cost:>5g}  books {len(books):>6}  RTP {st['rtp']*100:.5f}%  "
              f"hit {st['hitRate']*100:6.2f}%  B/E {st['breakEven']*100:6.2f}%  std {st['std']:6.2f}  "
              f"max 1 in {st['maxWinOneIn']:,}  zero-streak/1M {st['zeroStreak']['1e+06']:>3}  loss-streak/1M {st['lossStreak']['1e+06']:>3}  ETL40 {st['etl40']:.3f}  ETL10k {st['etl10k']:.4f}  CVaRabs {st['cvarAbs']:,.0f}"
              + (f"  tilt {extra['tiltLambda']:+.4f}" if "tiltLambda" in extra else ""))

    # index.json
    (out / "index.json").write_text(json.dumps({"modes": [
        {"name": s["name"], "cost": s["cost"], "events": s["booksFile"]["file"], "weights": s["tables"][0]["file"]}
        for s in shelf]}, indent=4))
    (out / "force.json").write_text(json.dumps(force, indent=4))
    fe = {
        "providerName": cfg["providerName"], "gameName": cfg["gameID"], "gameID": cfg["gameID"],
        "rtp": cfg["rtp"], "numReels": 1, "numRows": [1],
        "betModes": {s["name"]: {"cost": s["cost"], "feature": True, "buyBonus": s["buyBonus"],
                                 "rtp": cfg["rtp"], "max_win": float(cfg["wincap"])} for s in shelf},
        "symbols": [{"LOSS": {"paytable": [{"1": 0.0}]}}] +
                   [{w["name"]: {"paytable": [{"1": w["pays"]}]}} for w in cfg["winTypes"]] +
                   [{"RAID": {"paytable": [{"1": 0.0}], "special_properties": ["scatter"]}}],
        "paddingReels": {"basegame": [["LOSS", "A HANDFUL", "RAID"]]},
    }
    (out / "fe_config.json").write_text(json.dumps(fe, indent=4))
    conf = {
        "workingName": cfg["workingName"],
        "frontendConfig": {"file": "fe_config.json", "sha256": sha(out / "fe_config.json")},
        "gameID": cfg["gameID"], "rtp": round(cfg["rtp"] * 100, 4),
        "betDenomination": cfg["betDenomination"], "minDenomination": cfg["minDenomination"],
        "providerNumber": 0,
        "standardForceFile": {"file": "force.json", "sha256": sha(out / "force.json")},
        "bookShelfConfig": shelf,
    }
    (out / "config.json").write_text(json.dumps(conf, indent=4))


    base_outs = [{"kind": o["kind"], "name": o["win"]["name"] if o["kind"] == "loot" else None,
                  "pays": o["u"] / U, "probability": o["p"], "oneIn": round(1 / o["p"])} for o in M.base_outcomes]
    (out / "stats.json").write_text(json.dumps({"modes": all_stats, "gates": gates, "heistOutcomes": base_outs},
                                               indent=2))
    bad = [(m, k) for m, g in gates.items() for k, v in g.items() if not v]
    print(f"\ngates: {sum(len(g) for g in gates.values()) - len(bad)} passed, {len(bad)} failed")
    for m, k in bad:
        print(f"FAIL  {m}: {k}")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
