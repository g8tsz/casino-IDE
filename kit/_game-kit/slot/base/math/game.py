"""Cosmic Abduction - game rules (7 reels x 5 rows, cluster pays, tumbles).

Every book is produced by play_base() / play_bonus() below, so the frontend only replays what these functions decide.

Units: all amounts are hundredths of the bet (100 = 1x). Pays are multiples of 0.1x (10 units).

Rules
  * Grid: 7 columns (reels) x 5 rows. A board is board[col][row], row 0 at the top.
  * Cluster: 5+ orthogonally touching cells of one paying symbol (wilds join any cluster). A cluster must hold at
    least one real symbol of its kind. A wild can count in several clusters.
  * Win of a cluster = PAY[symbol][size] x (sum of the multipliers of the wilds in it, or 1 if none).
  * Tumble: winning symbols are removed, everything above falls down (sticky wilds stay put), new symbols drop in
    from the top. Repeat until no cluster.
  * Scatter (FS orb): 3+ anywhere after the tumbles open free spins. 3-4 FS -> Tractor Beam (10 spins),
    5 FS -> Warp Storm (12 spins, bigger wilds), 6+ FS -> Mothership (15 spins, biggest wilds).
    The bonus buys land exactly 3 / 5 / 6 FS and play the same games.
  * Base game "Beam Down": on some spins the UFO beams 1-3 plain wilds (x1) onto the board before it pays.
  * Free spins: before each spin the UFO may beam down 1-3 STICKY wilds with multipliers. A UFO wild stays on the
    board until it is part of a win: it pays once (clusters add up the multipliers of their wilds) and then leaves.
    Every free spin a wild survives unused, its multiplier charges up by +1 (max x10). 3+ scatters: +5 spins.
  * Base game "Crop Circle": on some spins the UFO burns a crop circle onto a connected patch of 3-9 cells (never an
    FS orb) and every cell in it turns into the same paying symbol before the board pays.
  * Free spins "Cow Collector": every Space Cow that lands on a free-spin board is abducted to the collector. Every 15
    cows: +1 free spin and every sticky wild on the board charges +1x (Max Win Hunt: the +1x only, it always plays
    exactly 4 spins). Cows still pay normally.
  * Warp Storm "Wild Walk": before each spin every sticky wild hops one cell (up/down/left/right) to a free cell.
  * "Mothership Finale" (Tractor Beam, Warp Storm, Mothership): if the bonus has paid under 40% of its buy cost (40x,
    120x, 240x) when its last spin starts, the mothership beams 2-4 extra sticky wilds onto the board for that spin.
  * Max win 25,000x the bet per round; the round stops the moment it is reached.
  * Bonus buys differ only in the UFO's wild multipliers (and how fast they charge):
      bonus (Tractor Beam), bonus_fury (Warp Storm), bonus_wrath (Mothership).
  * Bonus buys land a fixed number of FS symbols and award their own spins: bonus 3 FS -> 10 spins,
    bonus_fury 5 FS -> 12 spins, bonus_wrath 6 FS -> 15 spins.
  * Max Win Hunt (500x): 4 free spins straight away on a board with no FS orbs; every spin the UFO
    throws 1-3 sticky wilds, x15-x200 (a small chance at the 25,000x max win).
"""
import random

COLS, ROWS = 7, 5
U = 100
WINCAP = 25000 * U
PAYING = ['L1', 'L2', 'L3', 'L4', 'H1', 'H2', 'H3', 'H4']
NAMES = {'L1': 'Moon', 'L2': 'Ringed Planet', 'L3': 'Comet', 'L4': 'Alien Crystal', 'H1': 'Rocket', 'H2': 'Robot',
         'H3': 'Space Cow', 'H4': 'Alien Boss', 'W': 'UFO Wild', 'S': 'FS Orb'}
# cluster size bands: 5,6,7,8,9,10,11-12,13-14,15+   (x bet)
BANDS = [5, 6, 7, 8, 9, 10, 11, 13, 15]
PAYX = {
    'L1': [0.2, 0.3, 0.4, 0.5, 0.6, 0.8, 1.0, 2.0, 5.0],
    'L2': [0.2, 0.3, 0.4, 0.5, 0.7, 1.0, 1.2, 2.5, 6.0],
    'L3': [0.3, 0.4, 0.5, 0.6, 0.8, 1.2, 1.5, 3.0, 8.0],
    'L4': [0.3, 0.4, 0.6, 0.8, 1.0, 1.5, 2.0, 4.0, 10.0],
    'H1': [0.4, 0.5, 0.7, 1.0, 1.2, 2.0, 3.0, 6.0, 15.0],
    'H2': [0.5, 0.6, 0.8, 1.2, 1.5, 2.5, 4.0, 8.0, 20.0],
    'H3': [0.8, 1.0, 1.2, 1.5, 2.0, 3.0, 6.0, 12.0, 30.0],
    'H4': [1.0, 1.2, 1.5, 2.0, 3.0, 5.0, 10.0, 20.0, 50.0],
}
PAY = {s: [round(v * U) for v in row] for s, row in PAYX.items()}
FS_AWARD = {3: 10, 4: 10, 5: 12, 6: 15, 7: 15}
# which free-spins game a trigger opens: 3-4 FS -> Tractor Beam, 5 -> Warp Storm, 6+ -> Mothership
TIERS = [(6, 'bonus_wrath'), (5, 'bonus_fury'), (3, 'bonus')]


def tier_of(n):
    for lo, key in TIERS:
        if n >= lo:
            return key
    return None
FS_RETRIGGER = 5
COW_EVERY = 15
COMBINE = 'sum'


def pay_of(sym, size):
    b = 0
    for i, lo in enumerate(BANDS):
        if size >= lo:
            b = i
    return PAY[sym][b]


class Reels:
    """Symbol weights per cell (cells are drawn independently; 'reel strips' of infinite length)."""
    def __init__(self, weights):
        self.syms = list(weights)
        self.w = [weights[s] for s in self.syms]
        self.cum = []
        c = 0
        for x in self.w:
            c += x
            self.cum.append(c)
        self.tot = c

    def draw(self, rng):
        r = rng.random() * self.tot
        lo, hi = 0, len(self.cum) - 1
        while lo < hi:
            m = (lo + hi) // 2
            if self.cum[m] > r:
                hi = m
            else:
                lo = m + 1
        return self.syms[lo]


def find_clusters(board, wmult):
    """board[c][r]; wmult: dict (c,r)->multiplier for wild cells. Returns list of (sym, cells)."""
    out = []
    for s in PAYING:
        seen = set()
        for c in range(COLS):
            for r in range(ROWS):
                if board[c][r] != s or (c, r) in seen:
                    continue
                comp = []
                stack = [(c, r)]
                local = {(c, r)}
                while stack:
                    x, y = stack.pop()
                    comp.append((x, y))
                    for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                        if 0 <= nx < COLS and 0 <= ny < ROWS and (nx, ny) not in local:
                            v = board[nx][ny]
                            if v == s or v == 'W':
                                local.add((nx, ny))
                                stack.append((nx, ny))
                for p in comp:
                    if board[p[0]][p[1]] == s:
                        seen.add(p)
                if len(comp) >= 5:
                    out.append((s, sorted(comp)))
    return out


def tumble(board, removed, sticky, reels, rng):
    """Remove cells, drop symbols (sticky wilds hold their cells), fill from the top.
    Returns (new board, fill) where fill[c] = list of new symbols, top-first."""
    nb = []
    fill = []
    for c in range(COLS):
        col = board[c]
        fixed = {r for r in range(ROWS) if (c, r) in sticky}
        keep = [col[r] for r in range(ROWS) if (c, r) not in removed and r not in fixed]
        free_rows = [r for r in range(ROWS) if r not in fixed]
        n_new = len(free_rows) - len(keep)
        new = [reels.draw(rng) for _ in range(n_new)]
        stack = new + keep  # top-first order for the free rows
        out = list(col)
        for i, r in enumerate(free_rows):
            out[r] = stack[i]
        nb.append(out)
        fill.append(new)
    return nb, fill


def board_str(board):
    return [list(col) for col in board]


def resolve(board, sticky, wmult, reels, rng, events, running, spin_base, cap_left, cows=None):
    """Pay clusters and tumble until none. Returns (board, spin win, capped)."""
    spin_win = 0
    capped = False
    while True:
        cl = find_clusters(board, wmult)
        if not cl:
            break
        wins = []
        removed = set()
        step = 0
        for s, cells in cl:
            ms = [wmult.get(p, 1) for p in cells if board[p[0]][p[1]] == 'W']
            m = max(1, (sum(ms) if COMBINE == 'sum' else max(ms))) if ms else 1
            base = pay_of(s, len(cells))
            amt = base * m
            wins.append({'symbol': s, 'size': len(cells), 'positions': [[p[0], p[1]] for p in cells],
                         'base': base, 'mult': m, 'win': amt})
            step += amt
            for p in cells:
                removed.add(p)           # every symbol in a win goes, UFO wilds included (they pay once)
        if spin_win + step >= cap_left:
            step = cap_left - spin_win
            capped = True
        spin_win += step
        events.append({'type': 'clusterWin', 'wins': wins, 'step': step, 'spinWin': spin_win, 'total': running + spin_win})
        if cows is not None:
            n = sum(1 for w in wins if w['symbol'] == 'H3' for p in w['positions'] if board[p[0]][p[1]] == 'H3')
            if n:
                cows.append(n)
        if capped:
            break
        for p in removed:
            if p in sticky:
                sticky.discard(p)
                wmult.pop(p, None)
        board, fill = tumble(board, removed, sticky, reels, rng)
        for p in list(wmult):            # plain (base-game) wilds are consumed by a win and fall with the tumble
            if p not in sticky:
                del wmult[p]
        for c in range(COLS):
            for r in range(ROWS):
                if board[c][r] == 'W' and (c, r) not in sticky:
                    wmult[(c, r)] = 1
        events.append({'type': 'tumble', 'removed': sorted([list(p) for p in removed]), 'fill': fill, 'board': board_str(board)})
    return board, spin_win, capped


def crop_patch(board, rng, size):
    """A connected patch of `size` non-scatter cells grown from a random seed cell."""
    cells = [(c, r) for c in range(COLS) for r in range(ROWS) if board[c][r] != 'S']
    patch = [rng.choice(cells)]
    got = set(patch)
    while len(patch) < size:
        frontier = [(x + dx, y + dy) for x, y in patch for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                    if 0 <= x + dx < COLS and 0 <= y + dy < ROWS and (x + dx, y + dy) not in got and board[x + dx][y + dy] != 'S']
        if not frontier:
            break
        p = rng.choice(frontier)
        got.add(p)
        patch.append(p)
    return sorted(patch)


def count_scatters(board):
    return [[c, r] for c in range(COLS) for r in range(ROWS) if board[c][r] == 'S']


def set_pays(low, high):
    for sym, row in PAYX.items():
        k = low if sym[0] == 'L' else high
        PAY[sym] = [int(round(v * k * 10)) * 10 for v in row]     # keep every pay a multiple of 0.1x


class Game:
    def __init__(self, cfg):
        self.cfg = cfg
        ps = cfg.get('payScale')
        if ps:
            set_pays(ps['low'], ps['high'])
        global COMBINE
        COMBINE = cfg['free'].get('combine', 'sum')
        self.base_reels = Reels(cfg['baseWeights'])
        self.fs_reels = Reels(cfg['fsWeights'])

    def fresh_board(self, reels, rng, sticky=None, wmult=None):
        b = [[reels.draw(rng) for _ in range(ROWS)] for _ in range(COLS)]
        if sticky:
            for p in sticky:
                b[p[0]][p[1]] = 'W'
        return b

    # ------------------------------------------------------------------ base game
    def play_base(self, rng, force_scatters=None, luck=None):
        cfg = self.cfg
        events = []
        board = self.fresh_board(self.base_reels, rng)
        if force_scatters:
            cells = [(c, r) for c in range(COLS) for r in range(ROWS)]
            for c, r in rng.sample(cells, force_scatters):
                board[c][r] = 'S'
        events.append({'type': 'reveal', 'board': board_str(board), 'gameType': 'basegame'})
        wmult = {}
        cc = cfg.get('crop')
        if cc and not force_scatters and rng.random() < cc['chance']:
            size = rng.choices(cc['sizes'], cc['sizeWeights'])[0]
            sym = rng.choices(PAYING, cc['symWeights'])[0]
            patch = crop_patch(board, rng, size)
            for c, r in patch:
                board[c][r] = sym
            events.append({'type': 'cropCircle', 'symbol': sym, 'cells': [list(p) for p in patch], 'board': board_str(board)})
        g = cfg['grasp']
        if not force_scatters and rng.random() < g['chance']:
            k = rng.choices(g['counts'], g['countWeights'])[0]
            free = [(c, r) for c in range(COLS) for r in range(ROWS) if board[c][r] != 'S']
            pts = rng.sample(free, k)
            for p in pts:
                board[p[0]][p[1]] = 'W'
                wmult[p] = 1
            events.append({'type': 'ufoWilds', 'wilds': [{'reel': p[0], 'row': p[1], 'mult': 1} for p in pts],
                           'sticky': False, 'board': board_str(board)})
        board, win, capped = resolve(board, set(), wmult, self.base_reels, rng, events, 0, 0, WINCAP)
        if win:
            events.append({'type': 'setWin', 'amount': win})
        total = win
        fs_total = 0
        played = False
        sc = count_scatters(board)
        tier = tier_of(len(sc))
        if not capped and tier:
            played = True
            spins = cfg[tier]['buy']['spins']
            events.append({'type': 'fsTrigger', 'spins': spins, 'positions': sc, 'bonus': tier})
            fs_total, capped = self._free_spins(rng, spins, events, total, luck, cfg[tier].get('free'))
            total += fs_total
        if capped:
            events.append({'type': 'wincap', 'amount': WINCAP})
            total = WINCAP
        events.append({'type': 'finalWin', 'amount': total})
        return events, total, {'fs': played, 'tier': tier if played else None, 'capped': capped, 'baseWin': win, 'fsWin': fs_total}

    # ------------------------------------------------------------------ bonus (buy)
    def play_bonus(self, rng, luck=None, fcfg=None, buy=None):
        cfg = self.cfg
        events = []
        buy = buy or {}
        n = buy['scatters'] if 'scatters' in buy else rng.choices([4, 5, 6], cfg['buyScatterWeights'])[0]
        if luck and luck.get('scatters') and 'scatters' not in buy:
            n = luck['scatters']
        board = self.fresh_board(self.base_reels, rng)
        cells = [(c, r) for c in range(COLS) for r in range(ROWS)]
        for c in range(COLS):
            for r in range(ROWS):
                if board[c][r] == 'S':
                    board[c][r] = 'L1'
        for c, r in rng.sample(cells, n):
            board[c][r] = 'S'
        # the trigger screen pays nothing: break any cluster it holds by swapping in scatter-free fillers
        while find_clusters(board, {}):
            c, r = rng.choice(cells)
            if board[c][r] != 'S':
                board[c][r] = rng.choice(PAYING)
        events.append({'type': 'reveal', 'board': board_str(board), 'gameType': 'basegame'})
        sc = count_scatters(board)
        spins = buy.get('spins') or FS_AWARD[min(7, len(sc))]
        events.append({'type': 'fsTrigger', 'spins': spins, 'positions': sc, 'bonus': buy.get('name', 'bonus')})
        total, capped = self._free_spins(rng, spins, events, 0, luck, fcfg)
        if capped:
            events.append({'type': 'wincap', 'amount': WINCAP})
            total = WINCAP
        events.append({'type': 'finalWin', 'amount': total})
        return events, total, {'fs': True, 'capped': capped, 'fsWin': total}

    # ------------------------------------------------------------------ free spins
    def _free_spins(self, rng, spins, events, running, luck, fcfg=None):
        cfg = dict(self.cfg['free'], **(fcfg or {}))
        sticky = {}          # (c,r) -> mult
        cows = 0             # Cow Collector count
        left = spins
        done = 0
        fs_total = 0
        capped = False
        tw = cfg['throwWeights']
        mw = cfg['multWeights']
        reels = self.fs_reels
        if luck:
            tw = luck.get('throwWeights', tw)
            mw = luck.get('multWeights', mw)
            if luck.get('fsWeights'):
                reels = Reels(luck['fsWeights'])
        while left > 0 and not capped:
            left -= 1
            done += 1
            events.append({'type': 'fsSpin', 'spin': done, 'left': left, 'total': running + fs_total})
            if sticky and done > 1:
                for p in sticky:
                    sticky[p] = min(cfg['maxMult'], sticky[p] + cfg['charge'])
                events.append({'type': 'wildsCharge', 'wilds': [{'reel': p[0], 'row': p[1], 'mult': m} for p, m in sorted(sticky.items())]})
                if cfg.get('walk'):          # Warp Storm: every sticky wild hops one cell to a free neighbour
                    moves = []
                    order = sorted(sticky)
                    rng.shuffle(order)
                    for p in order:
                        opts = [(p[0] + dx, p[1] + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))
                                if 0 <= p[0] + dx < COLS and 0 <= p[1] + dy < ROWS and (p[0] + dx, p[1] + dy) not in sticky]
                        if opts:
                            q = rng.choice(opts)
                            sticky[q] = sticky.pop(p)
                            moves.append({'from': list(p), 'to': list(q), 'mult': sticky[q]})
                    if moves:
                        events.append({'type': 'wildsWalk', 'moves': moves})
            board = self.fresh_board(reels, rng, sticky)
            events.append({'type': 'reveal', 'board': board_str(board), 'gameType': 'freegame'})
            # the UFO beams down sticky wilds
            k = rng.choices([0, 1, 2, 3], tw)[0]
            k = min(k, cfg['maxSticky'] - len(sticky))
            if k > 0:
                free = [(c, r) for c in range(COLS) for r in range(ROWS) if board[c][r] != 'S' and (c, r) not in sticky]
                pts = rng.sample(free, k)
                new = []
                for p in pts:
                    m = rng.choices(cfg['mults'], mw)[0]
                    sticky[p] = m
                    board[p[0]][p[1]] = 'W'
                    new.append({'reel': p[0], 'row': p[1], 'mult': m})
                events.append({'type': 'ufoWilds', 'wilds': new, 'sticky': True, 'board': board_str(board)})
            # Mothership Finale: a quiet bonus gets extra wilds on its last spin
            if cfg.get('finale') and left == 0 and fs_total < cfg['finale']['under'] * U:   # under is in x bet
                k = rng.choices(cfg['finale']['counts'], cfg['finale']['countWeights'])[0]
                free = [(c, r) for c in range(COLS) for r in range(ROWS) if board[c][r] != 'S' and (c, r) not in sticky]
                new = []
                for p in rng.sample(free, min(k, len(free))):
                    m = rng.choices(cfg['mults'], mw)[0]
                    sticky[p] = m
                    board[p[0]][p[1]] = 'W'
                    new.append({'reel': p[0], 'row': p[1], 'mult': m})
                if new:
                    events.append({'type': 'ufoWilds', 'wilds': new, 'sticky': True, 'finale': True, 'board': board_str(board)})
            wmult = dict(sticky)
            live = set(sticky)
            cow_bonus = 0
            if cfg.get('cows'):              # Cow Collector: every cow that lands is counted
                got = [[c, r] for c in range(COLS) for r in range(ROWS) if board[c][r] == 'H3']
                if got:
                    before = cows
                    cows += len(got)
                    cow_bonus = cows // COW_EVERY - before // COW_EVERY
                    events.append({'type': 'cowCollect', 'positions': got, 'add': len(got), 'cows': cows, 'every': COW_EVERY})
            board, win, capped = resolve(board, live, wmult, reels, rng, events,
                                         running + fs_total, 0, WINCAP - running - fs_total)
            sticky = {p: m for p, m in sticky.items() if p in live}
            fs_total += win
            if win:
                events.append({'type': 'setWin', 'amount': win, 'total': running + fs_total})
            if capped:
                break
            if cow_bonus:                    # Cow Collector: +1 spin (not in the hunt) and +1x to every sticky wild per 15 cows
                for p in sticky:
                    sticky[p] = min(cfg['maxMult'], sticky[p] + cow_bonus)
                add = 0 if cfg['cows'] == 'mult' else cow_bonus
                left += add
                events.append({'type': 'cowBonus', 'times': cow_bonus, 'add': add, 'left': left,
                               'wilds': [{'reel': p[0], 'row': p[1], 'mult': m} for p, m in sorted(sticky.items())]})
            sc = count_scatters(board)
            if len(sc) >= 3 and not cfg.get('noRetrigger'):
                left += FS_RETRIGGER
                events.append({'type': 'fsRetrigger', 'add': FS_RETRIGGER, 'positions': sc, 'left': left})
        events.append({'type': 'fsEnd', 'total': fs_total, 'spins': done})
        return fs_total, capped
