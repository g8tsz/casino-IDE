"""Copies the kit's Stake compliance modules into a game's frontend as one file, kit/stake-kit.js.

    python _game-kit/shared/sync_kit.py <frontend dir> [<frontend dir> ...]
    python _game-kit/shared/sync_kit.py games/stack-up/_base/frontend games/stack-up/frontend

new_game.py and the burst/slot builders call this, so a new game always has the current modules. Run it by hand
to bring an existing kit game up to date (then rebuild it and re-run the engine-review checks).
Writes only <dir>/kit/stake-kit.js and <dir>/kit/sweeps_en.json.
"""
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE / 'kit'
# load order: each module only uses the ones above it
MODULES = ['currency.js', 'sweeps_en.js', 'social.js', 'modal.js', 'space.js', 'bet.js', 'resume.js', 'replay.js',
           'rules.js', 'bonus_click.js']


def bundle():
    parts = ['/* stake-kit.js: the game kit\'s Stake compliance modules (KR-1..KR-19), bundled by _game-kit/shared/sync_kit.py.\n'
             '   Do not edit here: change _game-kit/shared/kit/*.js, run the tests (node --test "_game-kit/shared/test/*.test.js")\n'
             '   and sync again. Everything is on window.StakeKit. */\n']
    for m in MODULES:
        parts.append(f'/* ---- {m} ---- */\n' + (SRC / m).read_text(encoding='utf-8').rstrip() + '\n')
    return '\n'.join(parts)


def sweeps_json():
    text = (SRC / 'sweeps_en.js').read_text(encoding='utf-8')
    pairs = re.findall(r'^\s*(\[".*?", ".*?"\]),$', text, flags=re.M)
    return json.dumps({'language': 'en', 'note': 'Stake.us / Stake.eu social-mode wording. Applied at runtime by kit/stake-kit.js '
                       '(StakeKit.socialText). Generated from engine-review social_words.py.',
                       'replacements': {json.loads(p)[0]: json.loads(p)[1] for p in pairs}}, indent=1, ensure_ascii=False) + '\n'


def sync(frontend_dir):
    d = Path(frontend_dir) / 'kit'
    d.mkdir(parents=True, exist_ok=True)
    (d / 'stake-kit.js').write_text(bundle(), encoding='utf-8', newline='\n')
    (d / 'sweeps_en.json').write_text(sweeps_json(), encoding='utf-8', newline='\n')
    return d


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    for arg in sys.argv[1:]:
        print('kit ->', sync(arg))
