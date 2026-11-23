"""Starts a new game folder from the kit, so it builds and runs on day one.

    python new_game.py <folder-name> "<Game Name>" --family burst --unit <word> --buys a,b,c,d --organic <name>
    python new_game.py <folder-name> "<Game Name>" --family slot
    python new_game.py <folder-name> "<Game Name>" --family slot-engine      (default for new slot math, Slot Engine 0.4)

burst: copies the burst base (Loot Goblin engine frontend) into _base/ and frontend/, the math sources and config with
every mode renamed (<unit>, <unit>_2/3/5/10, <unit>_boost, the four buys, the organic bonus), and art/source/ with
kit_build.py, a theme.py and the four art modules (Claw's, renamed, as a working starting point).
slot:  copies the slot base (Cosmic framework, via Blood Moon Ball) into _base/, frontend/ and math/, and art/source/
with reskin.py and the art files (Blood Moon Ball's, as a working starting point).
slot-engine: math in TypeScript on Slot Engine 0.4 (slot-engine/template: 7x5 cluster pays, cascades, free spins with
sticky wilds, 100x buy, optimizer targets, `npm run publish` -> upload/Math + checks) plus a starter frontend
(slot-engine/template/frontend: plain tiles, plays every book event, Stake approval rules built in). Installs its packages. Play it with
the shared local server: `cd games/_slot-engine && npm run lgs`. Guide: slot-engine/README.md.

Both get the Stake compliance modules (shared/kit -> frontend/kit/stake-kit.js): currency, Space, bet restore, resume,
balance guard, replay, social wording, rules boilerplate, bonus click. See shared/README.md.
It only ever writes inside the new folder, refuses to touch an existing non-empty folder (unless --force) and never
writes to the protected games.
"""
import argparse, json, re, shutil, sys
from pathlib import Path
KIT = Path(__file__).resolve().parent
GAMES = KIT.parent
PROTECTED = {'cosmic-abduction', 'loot-goblin'}
# the burst template's names (Claw Machine Frenzy)
T_NAME, T_ID, T_SLUG, T_UNIT, T_ABBR = 'Claw Machine Frenzy', 'claw_machine_frenzy', 'claw-machine-frenzy', 'grab', 'claw'
T_BUYS = ['prize_wall', 'golden_claw', 'capsule_rain', 'jackpot_crane']; T_ORG = 'bonus_ticket'
# the slot template's names (Blood Moon Ball)
S_NAME, S_ID, S_SLUG = 'Blood Moon Ball', 'blood_moon_ball', 'blood-moon-ball'

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('folder'); ap.add_argument('name')
ap.add_argument('--family', choices=['burst', 'slot', 'slot-engine'], required=True)
ap.add_argument('--unit', help='burst: what one bet buys, lower case (grab, cast, drop, stack)')
ap.add_argument('--buys', help='burst: the four bonus-buy mode names, comma separated, cheapest first')
ap.add_argument('--organic', help='burst: the name of the bonus that a normal spin can find')
ap.add_argument('--force', action='store_true', help='allow writing into an existing non-empty folder')
ap.add_argument('--no-install', action='store_true', help='slot-engine: skip npm install')
ap.add_argument('--dest', help='make the game folder inside this folder instead of games/ (for trying the kit out)')
a = ap.parse_args()

slug = a.folder.strip().lower()
assert re.fullmatch(r'[a-z0-9][a-z0-9-]*', slug), 'folder name: lower case letters, digits and dashes'
assert slug not in PROTECTED, slug + ' is protected: it is never changed'
gid = slug.replace('-', '_'); NAME = a.name.strip()
DEST = (Path(a.dest).resolve() if a.dest else GAMES) / slug
if DEST.exists() and any(DEST.iterdir()) and not a.force:
    sys.exit(f'{DEST} already has files. Pick another name, or pass --force to add the kit files to it.')

def copytree(src, dst):
    shutil.copytree(src, dst, dirs_exist_ok=True, ignore=shutil.ignore_patterns('__pycache__', '*.pyc', 'out', 'stake_upload', 'books_*', 'lookUpTable_*', 'force*.json'))

def sync_kit(*dirs):
    """The Stake compliance modules (shared/kit, KR-1..KR-19) -> <dir>/kit/stake-kit.js for every frontend copy."""
    import importlib.util
    spec = importlib.util.spec_from_file_location('sync_kit', KIT / 'shared/sync_kit.py'); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)
    for d in dirs: m.sync(d)

def rewrite(p, pairs, regex=()):
    t = p.read_text(encoding='utf-8')
    for o, n in pairs: t = t.replace(o, n)
    for o, n in regex: t = re.sub(o, n, t)
    p.write_text(t, encoding='utf-8')

def burst():
    unit = (a.unit or '').strip().lower(); buys = [b.strip().lower() for b in (a.buys or '').split(',') if b.strip()]; org = (a.organic or '').strip().lower()
    assert re.fullmatch(r'[a-z][a-z0-9]*', unit), '--unit: one lower-case word, e.g. stack'
    assert len(buys) == 4 and all(re.fullmatch(r'[a-z][a-z0-9_]*', b) for b in buys), '--buys: four names, e.g. perfect_streak,glass_tower,skyscraper,gold_bricks'
    assert re.fullmatch(r'[a-z][a-z0-9_]*', org) and org not in buys, '--organic: one name, not one of the buys'
    B = KIT / 'burst'
    for d in ('_base/frontend', 'frontend', 'math', 'art/source'): (DEST / d).mkdir(parents=True, exist_ok=True)
    copytree(B / 'base/frontend', DEST / '_base/frontend'); copytree(B / 'base/frontend', DEST / 'frontend')
    sync_kit(DEST / '_base/frontend', DEST / 'frontend')
    copytree(B / 'math', DEST / 'math')
    names = dict(zip(T_BUYS, buys)); names[T_ORG] = org
    label = lambda n: n.replace('_', ' ').upper()
    pairs = [(T_NAME, NAME), (T_NAME.upper(), NAME.upper()), (T_ID, gid), (T_SLUG, slug)]
    rx = [(r'\b' + o + r'\b', n) for o, n in names.items()] + [(r"\bgrab(?=_\d+\b|_boost\b)", unit), (r"(['\"])grab\1", r"\g<1>" + unit + r"\g<1>")]
    for p in (DEST / 'math').glob('*.py'): rewrite(p, pairs, rx)
    cfg = json.loads((DEST / 'math/game_config.json').read_text(encoding='utf-8'))
    cfg['gameID'] = gid; cfg['workingName'] = NAME
    cfg['heistModes'] = {(unit if k == 'grab' else unit + k[4:]): v for k, v in cfg['heistModes'].items()}
    cfg['boostModes'] = {unit + '_boost': v for v in cfg['boostModes'].values()}
    R = cfg['raid']; R['tiers'] = {names[k]: v for k, v in R['tiers'].items()}; R['organicTier'] = org
    for k, v in R['tiers'].items():
        if k != org: v['label'] = label(k)
        if 'visual' in v: v['visual'] = names.get(v['visual'], v['visual'])
    R['tiers'][org]['label'] = label(buys[0])
    (DEST / 'math/game_config.json').write_text(json.dumps(cfg, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    # art/source: the kit builder, theme, modules (Claw's, renamed), logo, thumbnails, preview
    S = DEST / 'art/source'
    for f in ('kit_build.py', 'build_preview.py', 'preview_mock.html', 'make_logo.py', 'make_thumbnails.mjs', 'theme.py'):
        shutil.copy2(B / 'build' / f, S / f)
    for part in ('a', 'c', 'x', 'sfx'):            # Claw's modules, with the bonus and mode names swapped so every bonus still finds its scene
        shutil.copy2(B / 'build' / f'{T_ABBR}_{part}.js', S / f'{unit}_{part}.js')
        rewrite(S / f'{unit}_{part}.js', [], [(r'\b' + o + r'\b', n) for o, n in names.items()] + [(r"\bgrab(?=_\d+\b|_boost\b)", unit)])
    th = S / 'theme.py'
    rewrite(th, pairs + [(f"'{T_ABBR}_{p}.js'", f"'{unit}_{p}.js'") for p in ('a', 'c', 'x', 'sfx')],
            [(r'\b' + o + r'\b', n) for o, n in names.items()] + [(r"\bgrab(?=_\d+\b|_boost\b)", unit), (r"\['grab',1\]", "['" + unit + "',1]")])
    U = unit.upper(); t = th.read_text(encoding='utf-8')
    t = t.replace("UNIT='GRAB', UNITS='GRABS', Unit='Grab', Units='Grabs', unit='grab',\n    SPIN='GRAB',",
                  f"UNIT='{U}', UNITS='{U}S', Unit='{unit.title()}', Units='{unit.title()}s', unit='{unit}',\n    SPIN='{U}',")
    t = re.sub(r"T\['RAID_LABEL'\] = \{.*?\}\n", "T['RAID_LABEL'] = " + repr({**{b: label(b) for b in buys[:1]}, org: label(buys[0]), **{b: label(b) for b in buys[1:]}}) + "\n", t, flags=re.S)
    words = NAME.upper().split(); half = max(1, len(words) // 2)
    rows = [[16, [(w, ['#ffe0f4', '#ff8ad0', '#ff4aa8', '#c8207a']) for w in words[:half]]], [24, [(w, ['#fff8c0', '#ffe066', '#ffcc22', '#f0a020', '#c07010']) for w in words[half:]]]] if len(words) > 1 else [[24, [(words[0], ['#fff8c0', '#ffe066', '#ffcc22', '#f0a020', '#c07010'])]]]
    t = re.sub(r"T\['LOGO'\] = \{.*?\]\]\]\}\n", "T['LOGO'] = {'x': 4, 'rows': " + repr(rows) + "}\n", t, flags=re.S)
    t = t.replace("T['LOGO_EMBLEM'] = _emblem", "T['LOGO_EMBLEM'] = None          # write a def that draws your emblem (see the Claw example in the kit) and set it here")
    t = '# TODO for ' + NAME + ': this theme starts as Claw Machine Frenzy\'s with the names swapped. Rewrite the words, rules (INFO, BUY_INFO,\n# RULES_NOTE, BUY_BLURB), LOSS_CAP (one per lossGags entry in math/game_config.json), music and sounds for your game.\n' + t
    th.write_text(t, encoding='utf-8')
    readme(f"""
1. Math: edit `math/game_config.json` (win table `winTypes` names/prizes, `lossGags`, `saveGags`, raid `emptyGrabs`, bust causes),
   then `cd math && python run.py --out out && python gen_docs.py && python verify_math.py`. Re-theme the prose in `gen_docs.py`.
2. Words, rules, music, sounds: `art/source/theme.py` (guide: `_game-kit/burst/THEME_GUIDE.md`).
3. Art and animation: rewrite `art/source/{unit}_c.js` (scene), `{unit}_a.js` (sequences), `{unit}_x.js` (extras), `{unit}_sfx.js` (sounds).
   They start as Claw's. The names they must provide are in `_game-kit/burst/ENGINE.md`.
4. Build: `python art/source/kit_build.py` → `frontend/index.html`.
5. Logo `python art/source/make_logo.py`; lobby art `node art/source/make_thumbnails.mjs` (rewrite its scene for this game).
6. Test and deliver: `_game-kit/CHECKLIST.md`. Preview page: `python art/source/build_preview.py`.
""")

def slot():
    S = KIT / 'slot'
    for d in ('_base/frontend', 'frontend', 'math', 'art/source'): (DEST / d).mkdir(parents=True, exist_ok=True)
    copytree(S / 'base/frontend', DEST / '_base/frontend'); copytree(S / 'base/frontend', DEST / 'frontend'); copytree(S / 'base/math', DEST / 'math')
    sync_kit(DEST / '_base/frontend', DEST / 'frontend')
    for f in (S / 'build').iterdir():
        if f.is_file(): shutil.copy2(f, DEST / 'art/source' / f.name)
    copytree(S / 'build/assets', DEST / 'frontend/assets')        # the template's fonts and logo (rename them with the theme)
    pairs = [(S_NAME, NAME), (S_NAME.upper(), NAME.upper()), (S_ID, gid), (S_SLUG, slug)]
    for p in list((DEST / 'math').glob('*.py')) + [DEST / 'art/source/reskin.py']:
        if p.exists(): rewrite(p, pairs)
    readme("""
1. Math: tune `math/game_config.json` and rules in `math/game.py` if the game changes them (symbols, pays, features), then `cd math && python run.py`.
2. Theme: `art/source/reskin.py` holds every name, colour and line of text; `art_symbols.js`, `art_scene.js`, `art_cards.js` hold the art.
   They start as Blood Moon Ball's (the slot template). Guide: `_game-kit/slot/README.md`.
3. Build: `python art/source/reskin.py` → `frontend/index.html`.
4. Logo `python art/source/make_logo.py`; lobby art `node art/source/make_thumbnails.mjs`.
5. Test and deliver: `_game-kit/CHECKLIST.md`.
""")

def slot_engine():
    import subprocess, os, tempfile
    for d in ('math', 'frontend', 'art/source'): (DEST / d).mkdir(parents=True, exist_ok=True)
    shutil.copytree(KIT / 'slot-engine/template/math', DEST / 'math', dirs_exist_ok=True,
                    ignore=shutil.ignore_patterns('node_modules', '__build__', '*.log'))
    # the starter frontend (plain HTML/CSS/JS, plays the template's book events), then the compliance bundle next to it
    FE = KIT / 'slot-engine/template/frontend'
    if FE.is_dir():
        shutil.copytree(FE, DEST / 'frontend', dirs_exist_ok=True, ignore=shutil.ignore_patterns('kit', '*.log'))
        for p in (DEST / 'frontend').rglob('*'):
            if p.is_file() and p.suffix in ('.html', '.js', '.css', '.json') and 'kit' not in p.relative_to(DEST / 'frontend').parts:
                rewrite(p, [('{{GAME_ID}}', gid), ('{{GAME_NAME}}', NAME), ('{{GAME_FOLDER}}', slug)])
    sync_kit(DEST / 'frontend')
    for p in (DEST / 'math').rglob('*'):
        if p.is_file() and p.suffix in ('.ts', '.json', '.mjs'):
            rewrite(p, [('__GAME_ID__', gid), ('__GAME_NAME__', NAME), ('__GAME_FOLDER__', slug)])
    if not a.no_install:
        cache = Path(tempfile.gettempdir()) / 'stakegames-npm-cache'      # a private cache: the user's global npm cache can be jammed
        r = subprocess.run('npm install --no-audit --no-fund --prefer-offline --cache "%s"' % cache, cwd=DEST / 'math', shell=True)
        if r.returncode: print('npm install failed - run it yourself in', DEST / 'math')
    readme(f"""
1. Math: edit `math/index.ts` (symbols, pays, modes, optimizer targets), `math/src/reels.ts` (reel weights) and
   `math/src/flow.ts` (the game flow and book events). Shared mechanics: `games/_slot-engine/features`
   (cascade, expandSymbols, StickySymbols). Run `cd math && npm run math` (quick test: `npm run quick`).
2. Publish: `npm run publish` -> `upload/Math` (upload exactly that folder to Stake) + checks (RTP, ids from 0, Math SDK).
3. Play locally: `cd games/_slot-engine && npm run lgs`, open http://localhost:7772 and press PLAY on {NAME}.
4. Frontend: `frontend/` is the kit's starter (plain tiles, no art): it already plays every book event listed at the top
   of `math/src/flow.ts` in both modes. Edit `frontend/config.js` (RTP, max win, symbols, pays, mode costs: keep them
   equal to the math), then replace the look in `style.css` / `game.js`. The Stake compliance modules are in
   `frontend/kit/stake-kit.js`.
5. Test and deliver: `_game-kit/CHECKLIST.md`. Guide: `_game-kit/slot-engine/README.md`.
""")

def readme(steps):
    p = DEST / 'README.md'
    if p.exists() and p.stat().st_size: p = DEST / 'KIT_NEXT_STEPS.md'
    p.write_text(f"# {NAME}\n\nStarted from the game kit (`games/_game-kit`, family: {a.family}).\n\n## To do\n{steps}", encoding='utf-8')

{'burst': burst, 'slot': slot, 'slot-engine': slot_engine}[a.family]()
print('created', DEST)
for d in sorted(p.relative_to(DEST).as_posix() for p in DEST.rglob('*') if p.is_dir() and not {'assets', 'fonts', 'node_modules', '__build__'} & set(p.parts)):
    print('  ', d)
