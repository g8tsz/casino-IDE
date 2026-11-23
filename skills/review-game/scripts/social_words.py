"""Engine social-mode (stake.us) restricted wording: one list and one matcher for every check.

Canonical copy: games/.claude/skills/engine-review/scripts/social_words.py. The review-game skill
ships an identical copy so it works outside this repo, and prefers this file when it can find it;
tests/test_social_words.py fails if the two copies differ.

Source: Engine "Jurisdiction requirements" (restricted phrase table, social=true), plus "paytable",
which the approval checklist calls out, plus words Stake reviewers rejected in our games ("cost").
"""
import fnmatch
import json
import os
import re

SOCIAL_WORDS = [
    "at the cost of", "be awarded to player's accounts", "bet", "bet/s", "betting", "bets", "bonus buy", "bought",
    "buy", "buy bonus", "cash", "cost of", "credit", "currency", "deposit", "fund", "gamble", "money", "paid",
    "paid out", "pay", "pay out", "payer", "pays", "pays out", "place your bets", "purchase", "rebet", "stake",
    "total bet", "wager", "withdraw", "win feature", "paytable", "pay table",
    # Not in Engine's table, but Stake reviewers rejected our games for them (replay "cost", rules "Cost Multiplier").
    "cost", "costs",
]
# Replacement wording: Engine's table plus the exact rewrites Stake reviewers asked us for.
# Longest phrases first when applying. Used by the reports and by fix mode.
REPLACEMENTS = {
    "at the cost of": "for", "be awarded to player's accounts": "appear in player's accounts", "bet": "play",
    "bet/s": "play/s", "betting": "playing", "bets": "plays", "bonus buy": "bonus", "bought": "instantly triggered",
    "buy": "play", "buy bonus": "get bonus", "cash": "coins", "cost of": "can be played for", "credit": "balance",
    "currency": "token", "deposit": "get coins", "fund": "balance", "gamble": "play", "money": "coins", "paid": "won",
    "paid out": "win", "pay": "win", "pay out": "win", "payer": "winner", "pays": "wins", "pays out": "won",
    "place your bets": "join in the game", "purchase": "play", "rebet": "respin", "stake": "play amount",
    "total bet": "total play", "wager": "play", "withdraw": "redeem", "win feature": "play feature",
    # from Stake rejections
    "paytable": "wintable", "pay table": "wintable", "cost": "can be played for", "costs": "can be played for",
    "buys": "features", "base bet": "base play", "cost multiplier": "feature multiplier",
    "payout multiplier": "final multiplier", "payout": "win", "payouts": "wins", "autobet": "autoplay",
    "auto bet": "autoplay",
}


def suggest(word):
    """Replacement for a restricted word or phrase, or None."""
    return REPLACEMENTS.get(re.sub(r"[\s_-]+", " ", word.lower()))
# Not in the table, but a reviewer reads them as the same word: inflections and run-together UI labels.
SOCIAL_VARIANTS = [
    "buys", "buying", "purchases", "purchased", "purchasing", "wagers", "wagered", "wagering", "stakes", "staked",
    "gambling", "gambled", "gambles", "deposits", "deposited", "withdrawal", "withdrawals", "credits", "credited",
    "funds", "funded", "funding", "paying", "payment", "payments", "payout", "payouts", "cashed", "cashout",
    "betted", "rebets", "rebuy", "autobet", "autobets", "totalbet", "maxbet", "minbet", "superbet", "betsize",
    "betamount", "paytables", "payline", "paylines", "bonusbuy", "buybonus", "buyfeature", "featurebuy", "autobuy",
]
TITLE_TERMS = [
    r"megaways", r"x\s*ways", r"\benhanced\b", r"\bboost(ed)?\b", r"\brtp\b", r"\d+(\.\d+)?\s*%", r"gates of",
    r"bonanza", r"olympus", r"\brush\b", r"kraken", r"waylanders",
]

_alt = lambda ws: "|".join(sorted((re.escape(w).replace(r"\ ", r"[\s_-]+") for w in ws), key=len, reverse=True))
# Letters/digits are word characters; hyphens, underscores and slashes are boundaries, so "Auto-Bet",
# "BONUS_BUY" and "Bet/Spin" are caught while "between", "alphabet" and "mistake" are not.
SOCIAL_RE = re.compile(r"(?<![A-Za-z0-9])(" + _alt(SOCIAL_WORDS) + r")(?![A-Za-z0-9])", re.I)
SOCIAL_VARIANT_RE = re.compile(r"(?<![A-Za-z0-9])(" + _alt(SOCIAL_VARIANTS) + r")(?![A-Za-z0-9])", re.I)
# "autoBet", "buy15" -> "auto Bet", "buy 15"
SPLIT = re.compile(r"(?<=[a-z])(?=[A-Z])|(?<=[A-Za-z])(?=\d)|(?<=\d)(?=[A-Za-z])")


def _norm(w):
    return re.sub(r"[\s_-]+", " ", w.lower())


def social_hits(text):
    """[(word, 'listed'|'variant')] for restricted wording in one piece of player-facing text."""
    t = text.replace("’", "'").replace("‘", "'")
    out = [(_norm(m.group(1)), "listed") for m in SOCIAL_RE.finditer(t)]
    out += [(_norm(m.group(1)), "variant") for m in SOCIAL_VARIANT_RE.finditer(t)]
    split = SPLIT.sub(" ", t)
    if split != t:
        out += [(_norm(m.group(1)), "listed") for m in SOCIAL_RE.finditer(split) if (_norm(m.group(1)), "listed") not in out]
    return out


def title_hits(text):
    return sorted({t for t in TITLE_TERMS if re.search(t, text.lower())})


# ---------------------------------------------------------------- what is not player text

CODE_FRAGMENT = re.compile(
    r"^[,.;:)\]}]|[,(\[{:=]$"          # starts/ends mid-expression: ",weight:13,pays:["
    r"|[:=]\s*[\[{(]|\]\s*[,)]|=>|\|\||&&|\)\s*[+.]|[+.]\s*\("  # object/array/call syntax inside
    r"|^\w+\s*[:=]\s*\S+$"                # key:value / a=b
    r"|\w\.\w+\("                         # method call
    r"|\w\[[\w.'\"]*\]"                  # indexing: modes[shownMode]
    r"|^[\w$]+(\.[\w$]+)+$",              # dotted path
)


def looks_like_code(s):
    """True for minified fragments and identifiers the string regex picks up between quotes."""
    s = s.strip()
    if not re.search(r"[A-Za-z]{2}", s):
        return True
    if CODE_FRAGMENT.search(s):
        return True
    # more punctuation than a sentence would carry
    punct = sum(1 for c in s if c in "{}[]()=;:<>|&$\\")
    return punct >= 3 and punct / max(1, len(s)) > 0.08


# ---------------------------------------------------------------- the game's own social handling

PAIR_RE = re.compile(r"""\[\s*(['"`])([^'"`\n]{2,40})\1\s*,\s*(['"`])([^'"`\n]{1,40})\3\s*\]""")
KV_RE = re.compile(r"""(['"]?)([A-Za-z][A-Za-z '/_-]{1,38})\1\s*:\s*(['"`])([^'"`\n]{1,40})\3""")


def find_social_maps(sources):
    """Replacement tables (['bet','play'] pairs or {bet:'play'}) and sweeps_* locale files.

    Returns {file: {"line": n, "pairs": {restricted_from: to}}} for tables whose entries are mostly
    restricted words, which is how a game swaps wording at runtime when social=true.
    """
    maps = {}
    for path, text in sources.items():
        name = os.path.basename(path).lower()
        if re.match(r"sweeps[_-]", name) and name.endswith(".json"):
            try:
                data = json.loads(text)
            except ValueError:
                data = {}
            flat = {}

            def walk(o):
                if isinstance(o, dict):
                    for v in o.values():
                        walk(v)
                elif isinstance(o, str):
                    flat[o] = o
            walk(data)
            maps[path] = {"line": 1, "pairs": {}, "sweeps": True, "strings": len(flat)}
            continue
        for rx, fi, ti in ((PAIR_RE, 2, 4), (KV_RE, 2, 4)):
            pairs, first = {}, None
            for m in rx.finditer(text):
                src, dst = m.group(fi), m.group(ti)
                if social_hits(src) and not social_hits(dst):
                    pairs[_norm(src).replace("’", "'")] = dst
                    first = first or text.count("\n", 0, m.start()) + 1
            if len(pairs) >= 5:
                maps.setdefault(path, {"line": first, "pairs": {}, "sweeps": False})["pairs"].update(pairs)
    return maps


def covered_by(word, maps):
    """The table(s) that replace this restricted word, as 'file:line'."""
    w = _norm(word.replace(" (variant)", ""))
    return [f"{p}:{m['line']}" for p, m in maps.items() if w in m["pairs"]]


# ---------------------------------------------------------------- deliberate exceptions

def load_ignore(game_dir):
    """`.engine-review-ignore`: one entry per line, `<file glob> | <text substring> | <reason>`.

    Entries without a reason are returned as errors and ignored: an exception has to say why.
    """
    rules, errors = [], []
    for cand in (os.path.join(game_dir, ".engine-review-ignore"), os.path.join(os.path.dirname(game_dir), ".engine-review-ignore")):
        if not os.path.exists(cand):
            continue
        for n, line in enumerate(open(cand, encoding="utf-8"), 1):
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = [p.strip() for p in line.split("|")]
            if len(parts) < 3 or not parts[2]:
                errors.append(f"{cand}:{n}: needs `glob | substring | reason`: {line}")
                continue
            rules.append({"glob": parts[0], "text": parts[1], "reason": parts[2], "where": f"{cand}:{n}"})
        break
    return rules, errors


def ignored(rules, rel_path, text):
    for r in rules:
        if fnmatch.fnmatch(rel_path, r["glob"]) and r["text"].lower() in text.lower():
            return r
    return None
