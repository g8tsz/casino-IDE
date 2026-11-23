#!/usr/bin/env python3
"""Local dev RGS for Cosmic Abduction. Stands in for the Stake RGS during local testing.

It serves the real books and lookup tables in this folder (draws are weighted by the
LUT, exactly like the RGS), implements the wallet API the frontend calls, and serves
../frontend so everything is same-origin:

    POST /wallet/authenticate   POST /wallet/play   POST /wallet/end-round   POST /wallet/balance
    GET  /bet/replay/{game}/{version}/{mode}/{event}

Dev-only extra (not part of Stake): force the next round of a mode
    POST /dev/force  {"mode": "base", "criteria": "wincap"}   or   {"mode": "bonus", "bookId": 123}

Usage:
    pip install zstandard
    python dev_rgs.py            # then open the URL it prints
    python dev_rgs.py --port 9000
"""
from __future__ import annotations

import argparse
import bisect
import csv
import io
import json
import mimetypes
import random
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import zstandard as zstd

HERE = Path(__file__).resolve().parent
FRONT = HERE.parent / "frontend"
API = 1_000_000
BET_LEVELS = [x * API // 100 for x in (10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000)]


class _Lazy:
    def __init__(self, raw):
        self.raw = raw

    def __getitem__(self, i):
        return json.loads(self.raw[i])

    def __len__(self):
        return len(self.raw)


class Mode:
    def __init__(self, entry: dict):
        self.name, self.cost = entry["name"], float(entry["cost"])
        ids, weights = [], []
        with open(HERE / entry["weights"], newline="") as f:
            for row in csv.reader(f):
                ids.append(int(row[0]))
                weights.append(int(row[1]))
        self.ids, self.cum, acc = ids, [], 0
        for w in weights:
            acc += w
            self.cum.append(acc)
        # books are kept as compact raw lines and parsed only when served (keeps memory low for big books)
        self.raw, self.crit = {}, {}
        with open(HERE / entry["events"], "rb") as fh:
            for line in io.TextIOWrapper(zstd.ZstdDecompressor().stream_reader(fh), encoding="utf-8"):
                if line.strip():
                    head = line[:40]
                    i = int(head[head.index(':') + 1:head.index(',')])
                    self.raw[i] = line.encode()
                    j = line.rfind('"criteria":"')
                    self.crit.setdefault(line[j + 12:line.index('"', j + 12)], []).append(i)
        self.books = _Lazy(self.raw)

    def draw(self, rng: random.Random) -> dict:
        r = rng.randrange(self.cum[-1])
        return self.books[self.ids[bisect.bisect_right(self.cum, r)]]


class State:
    def __init__(self):
        index = json.loads((HERE / "index.json").read_text())
        self.modes = {m["name"]: Mode(m) for m in index["modes"]}
        self.balance = 10_000 * API
        self.round = None
        self.forced = {}
        self.rng = random.SystemRandom()
        self.lock = threading.Lock()


S: State


def round_json(book: dict, mode: Mode, amount: int, active: bool) -> dict:
    return {"betID": book["id"], "mode": mode.name, "event": book["id"], "amount": amount,
            "costMultiplier": mode.cost, "payoutMultiplier": book["payoutMultiplier"] / 100,
            "payout": amount * book["payoutMultiplier"] // 100, "active": active,
            "state": book["events"], "criteria": book.get("criteria")}


class Handler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        print("  " + fmt % args)

    def send_json(self, code: int, data: dict):
        body = json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.end_headers()

    def balance(self):
        return {"amount": S.balance, "currency": "USD"}

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        try:
            req = json.loads(self.rfile.read(n) or b"{}")
        except json.JSONDecodeError:
            return self.send_json(400, {"code": "ERR_VAL", "message": "bad json"})
        p = self.path.split("?")[0]
        with S.lock:
            if p == "/wallet/authenticate":
                return self.send_json(200, {
                    "balance": self.balance(),
                    "config": {"minBet": BET_LEVELS[0], "maxBet": BET_LEVELS[-1], "stepBet": BET_LEVELS[0],
                               "defaultBetLevel": 1 * API, "betLevels": BET_LEVELS,
                               "betModes": {k: {"costMultiplier": m.cost} for k, m in S.modes.items()}},
                    "round": S.round})
            if p == "/wallet/balance":
                return self.send_json(200, {"balance": self.balance()})
            if p == "/wallet/play":
                mode = S.modes.get(req.get("mode"))
                amount = int(req.get("amount") or 0)
                if not mode or amount not in BET_LEVELS:
                    return self.send_json(400, {"code": "ERR_VAL", "message": "invalid mode or amount"})
                if S.round and S.round["active"]:
                    return self.send_json(400, {"code": "ERR_VAL", "message": "Round already active"})
                debit = int(amount * mode.cost)
                if debit > S.balance:
                    return self.send_json(400, {"code": "ERR_IPB", "message": "insufficient balance"})
                f = S.forced.pop(mode.name, None)
                if f and "bookId" in f:
                    book = mode.books[int(f["bookId"])]
                elif f and "criteria" in f:
                    pool = mode.crit.get(f["criteria"], [])
                    book = mode.books[S.rng.choice(pool)] if pool else mode.draw(S.rng)
                else:
                    book = mode.draw(S.rng)
                S.balance -= debit
                S.round = round_json(book, mode, amount, book["payoutMultiplier"] > 0)
                if not S.round["active"]:
                    rd, S.round = S.round, None
                    return self.send_json(200, {"balance": self.balance(), "round": rd})
                return self.send_json(200, {"balance": self.balance(), "round": S.round})
            if p == "/wallet/end-round":
                if S.round and S.round["active"]:
                    S.balance += S.round["payout"]
                    S.round = None
                return self.send_json(200, {"balance": self.balance()})
            if p == "/dev/force":
                if req.get("mode") not in S.modes:
                    return self.send_json(400, {"message": "unknown mode"})
                S.forced[req["mode"]] = req
                return self.send_json(200, {"forced": req})
        self.send_json(404, {"code": "NOT_FOUND"})

    def do_GET(self):
        p = self.path.split("?")[0]
        if p.startswith("/bet/replay/"):
            parts = p.split("/")
            try:
                mode, event = S.modes[parts[-2]], int(parts[-1])
                book = mode.books[event]
            except (KeyError, ValueError, IndexError):
                return self.send_json(404, {"code": "NOT_FOUND"})
            return self.send_json(200, round_json(book, mode, API, False))
        rel = "index.html" if p in ("", "/") else p.lstrip("/")
        f = (FRONT / rel).resolve()
        if FRONT.resolve() not in f.parents and f != FRONT.resolve() or not f.is_file():
            return self.send_json(404, {"code": "NOT_FOUND"})
        body = f.read_bytes()
        self.send_response(200)
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if ctype.startswith("text/") or ctype.endswith(("javascript", "json")):
            ctype += "; charset=utf-8"
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


def main():
    global S
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--port", type=int, default=8787)
    a = ap.parse_args()
    print("loading books…")
    S = State()
    for m in S.modes.values():
        print(f"  {m.name:12s} cost {m.cost:>5g}x  {len(m.books):>6} books")
    base = f"http://127.0.0.1:{a.port}"
    print(f"\nplay:   {base}/?sessionID=dev&rgs_url={base}")
    print(f"replay: {base}/?replay=true&rgs_url={base}&game=cosmic_abduction&version=dev&mode=base&event=0&amount=1000000")
    print("Ctrl+C to stop\n")
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
