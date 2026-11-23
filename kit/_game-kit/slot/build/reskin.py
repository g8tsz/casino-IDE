"""Builds Blood Moon Ball's frontend/index.html from a copy of the Cosmic Abduction frontend (_base/frontend/index.html).

The game engine (book playback, RGS, controls, rules logic) is unchanged; this swaps the theme: art, names, text,
colours, sounds and music. Cosmic Abduction itself is never touched.
    python art/source/reskin.py        (from the game folder)
"""
import re
from pathlib import Path
HERE = Path(__file__).resolve().parent            # art/source
ROOT = HERE.parent.parent                          # the game folder
SRC = ROOT / '_base/frontend/index.html'
s = SRC.read_text(encoding='utf-8').replace('\r\n', '\n')
ART_SYM = (HERE / 'art_symbols.js').read_text(encoding='utf-8')
ART_SCENE = (HERE / 'art_scene.js').read_text(encoding='utf-8')
ART_CARDS = (HERE / 'art_cards.js').read_text(encoding='utf-8')


def must(a, b, count=1):
    global s
    assert a in s, 'missing: ' + a[:90]
    s = s.replace(a, b) if count == 0 else s.replace(a, b, count)


def span(src, head):
    """[start, end) of the function that starts with `head`, braces matched."""
    i = src.index(head)
    j = src.index('{', i)
    depth = 0
    for k in range(j, len(src)):
        c = src[k]
        if c == '{':
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0:
                return i, k + 1
    raise ValueError(head)


def take(src, head):
    a, b = span(src, head)
    return src[a:b]


def swap_fn(head, new_src=None, new_head=None):
    global s
    a, b = span(s, head)
    s = s[:a] + take(new_src, new_head or head) + s[b:]


# ---------- 1. symbols ----------
a = s.index('/* every symbol has 32 hand-built frames'); b = s.index('/* chunky 2-px-stroke letters')
s = s[:a] + ART_SYM + '\n' + s[b:]
must("    line(x0,y0,x1,y1,L,r){", "    cut(fn2){ for(const k of [...m.keys()]){ const i=k.indexOf(','), x=+k.slice(0,i), y=+k.slice(i+1); if(fn2(x,y)) m.delete(k); } return p; },\n    line(x0,y0,x1,y1,L,r){")

# ---------- 2. colours: mint/cyan space palette -> crimson, rose and gold ----------
CMAP = {'#8eefd0': '#e8a0b4', '#5af0ff': '#e0284a', '#7af0ff': '#ff6a8a', '#a8f8ff': '#ffc0cc', '#7af0b0': '#ff7090', '#c8ffe0': '#ffd6de',
        '#baffd8': '#ffc6d2', '#e8fff4': '#fff0f3', '#9affcf': '#ff9ab0', '#e3ffe8': '#ffe8ee', '#06243a': '#24060e', '#062030': '#20040c',
        '#35515b': '#5b3540', '#101e27': '#1e1016', '#091720': '#170910', '#587079': '#79586a', '#050c12': '#120508', '#080f18': '#14080c',
        '#182c35': '#2c1820', '#0b1b25': '#1b0b12', '#25404a': '#4a2530', '#04080e': '#0e0406', '#3a9a80': '#9a3a50', '#e3fff4': '#fff0f4',
        '#e3f6f0': '#f6e3e8', '#07141c': '#1c0710', '#55766d': '#76555f', '#32624c': '#62324a', '#dfffea': '#ffe0e6', '#d6ffe9': '#ffd6de',
        '#b8f0d5': '#f0b8c4', '#f0fff2': '#fff0f2', '#e8fbff': '#fff0f3', '#c8f0ff': '#ffd0d8', '#2a8a6a': '#8a2a3a', '#1a4a3a': '#4a1a24',
        '#2a8a3a': '#8a1a2a', '#85d4de': '#de8598', '#447267': '#724450', '#0a1923': '#1c0710', '#8eefd0;': '#e8a0b4;', '#36c2d0': '#d0364e',
        '#1d7f8e': '#8e1d34', '#14303a': '#3a1420', '#2a5a70': '#702a40', '#5a9ab8': '#b85a78', '#1a3a4a': '#4a1a2a', '#16264a': '#4a1626',
        '#527c83': '#835260', '#0e2034': '#341020', '#78e0ff': '#ff9ab0', '#5a8ad0': '#d05a7a', '#c8e4ff': '#ffc8d4', '#4a74b8': '#b84a64',
        '#2a3a66': '#662a3a'}
for k, v in CMAP.items():
    s = s.replace(k, v).replace(k.upper(), v)
for k, v in {'rgba(120,240,255': 'rgba(255,110,140', 'rgba(90,240,255': 'rgba(255,90,120', 'rgba(122,240,176': 'rgba(255,100,130',
             "'140,234,208'": "'200,24,56'", "'246,166,207'": "'255,90,120'", 'rgba(216,255,234': 'rgba(255,214,222', 'rgba(236,255,240': 'rgba(255,236,240',
             "'142,239,208'": "'255,138,168'", 'rgba(4,10,20': 'rgba(18,4,10', 'rgba(5,14,24': 'rgba(18,4,12', 'rgba(6,8,24': 'rgba(14,4,10',
             "'#1a6a8a',x,y,2,(VHg-OYg)*2-y); A('#e0284a'": "'#6a0a1a',x,y,2,(VHg-OYg)*2-y); A('#e0284a'"}.items():
    s = s.replace(k, v)

# ---------- 3. the scene, mascot, intros, ambient, bat swarm, title cards ----------
swap_fn('function paintBg(storm){', ART_SCENE)
swap_fn('function paintFrame(){', ART_SCENE)
a = s.index("const UP={"); b = s.index('\n', a); s = s[:a] + ART_SCENE[ART_SCENE.index('const UP={'):ART_SCENE.index('\n', ART_SCENE.index('const UP={'))] + s[b:]
swap_fn('function drawUfo(t){', ART_SCENE, 'function drawUfo(t){')
a, b = span(s, 'function drawUfo(t){')
s = s[:b] + '\n' + take(ART_SCENE, 'function polyA(') + '\n' + take(ART_SCENE, 'function polyO(') + '\n' + take(ART_SCENE, 'function segA(') + '\n' + take(ART_SCENE, 'function drawBat(') + s[b:]
swap_fn('function drawIntro(t){', ART_SCENE)
a = s.index('const TWINK='); b0, b = span(s, 'function drawAmbient(t){')
s = s[:a] + ART_SCENE[ART_SCENE.index('const TWINK='):ART_SCENE.index('function drawAmbient(t){')] + take(ART_SCENE, 'function drawAmbient(t){') + s[b:]
swap_fn('function drawCrop(t){', ART_SCENE)
for n in ('card1', 'card2', 'card3'):
    swap_fn('  function %s(g,t){' % n, ART_CARDS)
must("R(g, edge?OUT : d>12.5?'#e0417f' : d>11.5?OUT : (x+y<34?'#ffe48a':'#f2c14e'), x,y,1,1); }", "R(g, edge?OUT : d>12.5?'#b81e38' : d>11.5?OUT : (x+y<34?'#ffe48a':'#f2c14e'), x,y,1,1); }")
must("R(g,(i%2)?'#fff4c8':'#ff9ac0',", "R(g,(i%2)?'#fff4c8':'#ff6a7a',")
must("R(g,(Math.floor(t*2+i)%7===0)?'#ffd0d8':pal.star,sx,sy,1,1); }", "R(g,(Math.floor(t*2+i)%7===0)?'#ffd0d8':pal.star,sx,sy,1,1); }")

# ---------- 4. names, text and identity ----------
must("const SYM_NAME={L1:'Moon',L2:'Ringed Planet',L3:'Comet',L4:'Alien Crystal',H1:'Rocket',H2:'Robot',H3:'Space Cow',H4:'Alien Boss',W:'UFO Wild',S:'FS Orb (Free Spins)'};",
     "const SYM_NAME={L1:'Candle',L2:'Ruby Ring',L3:'Pocket Watch',L4:'Masquerade Mask',H1:'Coffin',H2:'Black Cat',H3:'Blood Goblet',H4:'The Count',W:'Blood Rose Wild',S:'Invitation (Free Spins)'};")
a = s.index('const BONUS_STYLE={'); b = s.index('\n', a)
s = s[:a] + "const BONUS_STYLE={bonus:{color:'#ff8aa8',rgb:'255,138,168',label:'MIDNIGHT WALTZ',emblem:'WALTZ'},bonus_fury:{color:'#b48aff',rgb:'180,138,255',label:'BAT SWARM',emblem:'SWARM'},bonus_wrath:{color:'#ff5a4a',rgb:'255,90,74',label:'BLOOD MOON',emblem:'MOON'},hunt:{color:'#efc77b',rgb:'239,199,123',label:'MAX WIN HUNT',emblem:'HUNT'}};" + s[b:]
a = s.index("const BUYS=["); b = s.index("];", a) + 2
s = s[:a] + """const BUYS=[{name:'bonus',label:'MIDNIGHT WALTZ',blurb:'Lands 3 invitations for 10 free spins. The Count flings sticky x2 to x25 blood-rose wilds that charge +2 each spin until they win.'},
  {name:'bonus_fury',label:'BAT SWARM',blurb:'Lands 5 invitations for 12 free spins with bigger wilds: x5 to x50, charging +4 each spin (up to x100). Bats carry the wilds one cell before every spin.'},
  {name:'bonus_wrath',label:'BLOOD MOON',blurb:'Lands 6 invitations for 15 free spins with the biggest wilds: x10 to x100, charging +6 each spin (up to x250).'},
  {name:'hunt',label:'MAX WIN HUNT',blurb:'No invitations needed: 4 free spins where the Count flings 1 to 3 big wilds every spin, x15 to x200, charging +10 each spin (up to x300). A small chance at the x25,000 max win.'}];""" + s[b:]
must("'+e.add+' FREE SPINS','ORB BOUNTY'", "'+e.add+' FREE SPINS','ENCORE'")
must("showBanner('climb','MOTHERSHIP FINALE','LAST SPIN BOOST','')", "showBanner('climb','BLOOD MOON FINALE','LAST SPIN BOOST','')")
must("showBanner('climb','MISSED','LOST IN SPACE','')", "showBanner('climb','MISSED','LOST IN THE MIST','')")
must("const BN={bonus:'TRACTOR BEAM',bonus_fury:'WARP STORM',bonus_wrath:'MOTHERSHIP',hunt:'MAX WIN HUNT'};", "const BN={bonus:'MIDNIGHT WALTZ',bonus_fury:'BAT SWARM',bonus_wrath:'BLOOD MOON',hunt:'MAX WIN HUNT'};")
must("e.positions.length?e.positions.length+' FS ORBS':'THE UFO HUNTS'", "e.positions.length?e.positions.length+' INVITATIONS':'THE COUNTESS HUNTS'")
must("showBanner('climb','COW BONUS',", "showBanner('climb','GOBLET BONUS',")
must("bonus:'TRACTOR BEAM',bonus_fury:'WARP STORM',bonus_wrath:'MOTHERSHIP'", "bonus:'MIDNIGHT WALTZ',bonus_fury:'BAT SWARM',bonus_wrath:'BLOOD MOON'")
must("<title>Cosmic Abduction</title>", "<title>Blood Moon Ball</title>")
must('<h1 class="sr-only">COSMIC ABDUCTION</h1>', '<h1 class="sr-only">BLOOD MOON BALL</h1>')
must('<h2 id="introTitle">COSMIC ABDUCTION</h2>', '<h2 id="introTitle">BLOOD MOON BALL</h2>')
must('aria-label="A 7 by 5 grid of space symbols beside an alien in a hovering UFO above a cratered moon. Clusters of 5 or more matching symbols win and tumble away."',
     'aria-label="A 7 by 5 grid of gothic ballroom symbols beside a vampire Count on a castle terrace under a blood moon. Clusters of 5 or more matching symbols win and tumble away."')
must('<b>CLUSTER TUMBLES</b><span>Clusters of 5+ win, then tumble away for more. Crop Circles strike at random!</span>', '<b>CLUSTER TUMBLES</b><span>Clusters of 5+ win, then tumble away for more. Bat Swarms strike at random!</span>')
must('<b>STICKY UFO WILDS</b><span>3+ FS orbs start free spins with sticky wilds that charge up!</span>', '<b>STICKY ROSE WILDS</b><span>3+ invitations start free spins with sticky wilds that charge up!</span>')
must('<b>COW COLLECTOR</b><span>Every 15 Space Cows in free spins add a spin and charge all sticky wilds!</span>', '<b>GOBLET COLLECTOR</b><span>Every 15 Blood Goblets in free spins add a spin and charge all sticky wilds!</span>')
must('aria-label="Volatility: high, 4 of 5"><span>VOLATILITY</span><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i></i>',
     'aria-label="Volatility: high, 4 of 5"><span>VOLATILITY</span><i class="on"></i><i class="on"></i><i class="on"></i><i class="on"></i><i></i>')
must(""".lvol{--ufo:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 7 4' shape-rendering='crispEdges'%3E%3Crect x='2' y='0' width='3' height='1'/%3E%3Crect x='1' y='1' width='5' height='1'/%3E%3Crect x='0' y='2' width='7' height='1'/%3E%3Crect x='1' y='3' width='1' height='1'/%3E%3Crect x='5' y='3' width='1' height='1'/%3E%3C/svg%3E")}""",
     """.lvol{--ufo:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 4' shape-rendering='crispEdges'%3E%3Crect x='0' y='0' width='1' height='2'/%3E%3Crect x='8' y='0' width='1' height='2'/%3E%3Crect x='1' y='1' width='7' height='2'/%3E%3Crect x='3' y='0' width='1' height='1'/%3E%3Crect x='5' y='0' width='1' height='1'/%3E%3Crect x='3' y='3' width='3' height='1'/%3E%3C/svg%3E")}""")
s = re.sub(r'<p class="note" hidden>RTP 96\.50%\. Max win x25,000 of the bet\. A 7 by 5 cluster-pays slot with tumbles\..*?</p>',
           '<p class="note" hidden>RTP 96.50%. Max win x25,000 of the bet. A 7 by 5 cluster-pays slot with tumbles. Three or more invitation scatters award free spins, in which the vampire Count flings sticky multiplier blood-rose wilds. Four bonus games can be bought, from 100 to 600 times the bet, and Double Chance doubles the free-spins rate for 1.5 times the bet. Every outcome is decided by the game server before the animation starts. Press SPACE to spin.</p>', s, flags=re.S)
must("status('Open Cosmic Abduction from the casino lobby to play.'); introReady('TAP TO CONTINUE','Open Cosmic Abduction from the casino lobby to play for real.');",
     "status('Open Blood Moon Ball from the casino lobby to play.'); introReady('TAP TO CONTINUE','Open Blood Moon Ball from the casino lobby to play for real.');")
must("localStorage.setItem('ca_vol'", "localStorage.setItem('bmb_vol'")
s = s.replace("localStorage.getItem('ca_vol')", "localStorage.getItem('bmb_vol')")
# fonts and logo live in assets/ under Blood Moon Ball's own names
s = s.replace('AbductionDisplay', 'BMBDisplay').replace('AbductionConsole', 'BMBConsole')
s = s.replace('assets/abduction-display.ttf', 'assets/bmb-display.ttf').replace('assets/abduction-console.ttf', 'assets/bmb-console.ttf').replace('assets/cosmic-logo.svg', 'assets/bmb-logo.svg')
s = s.replace('COSMIC ABDUCTION — presentation of cluster-pays books', 'BLOOD MOON BALL — presentation of cluster-pays books')

# ---------- 5. rules page ----------
a = s.index('<section id="info0"><h3>ABOUT THE GAME</h3>'); b = s.index('<section id="info5"><h3>GENERAL RULES</h3>')
s = s[:a] + """<section id="info0"><h3>ABOUT THE GAME</h3>
    <p>Blood Moon Ball is a 7 × 5 cluster-pays slot. Symbols that touch horizontally or vertically in groups of 5 or more pay, then vanish and tumble away: the symbols above fall down, new ones drop in, and new clusters keep paying until none are left. The vampire Count watches from the castle terrace under the blood moon and joins in.</p>
    <p class="kv"><span>RTP</span><b>96.50%</b><span>MAX WIN</span><b>×25,000 the bet</b><span>YOUR BET</span><b>${cur(bet)}</b></p></section>
  <section id="info1"><h3>PAYTABLE</h3>
    <p>Pays for a cluster of each size at your current bet of ${cur(bet)}.</p>
    <div class="prow2"><span class="h">SIZE</span>${sizes.map(z=>'<span class="h">'+z+'</span>').join('')}</div>${rows}
    <p>Every cluster on the board pays. A win with blood-rose wilds in it is multiplied by the wilds' multipliers added together.</p></section>
  <section id="info2"><h3>WILDS &amp; SCATTERS</h3><ul>
    <li><img class="ico" alt="" src="${iconURL('W')}"><b>Blood Rose Wild.</b> Joins any cluster as any paying symbol. In the base game the Count sometimes flings 1 to 3 wilds onto the board (Rose Toss). Base-game wilds are ×1 each, so a cluster holding two of them pays ×2.</li>
    <li><b>Bat Swarm</b> (base game): on some spins a swarm of bats covers a connected patch of 3 to 9 cells, and every cell in it turns into the same paying symbol before the board pays. Invitations are never changed.</li>
    <li><img class="ico" alt="" src="${iconURL('S')}"><b>Invitation (scatter).</b> 3 or more anywhere after the tumbles open free spins. The more invitations, the bigger the game: 3 or 4 open Midnight Waltz (10 spins), 5 open Bat Swarm (12 spins), 6 or more open Blood Moon (15 spins).</li></ul></section>
  <section id="info3"><h3>FREE SPINS</h3><ul>
    <li>Before each free spin the Count may fling 1 to 3 <b>sticky multiplier wilds</b> onto the board: ×2 to ×25 in Midnight Waltz, ×5 to ×50 in Bat Swarm, ×10 to ×100 in Blood Moon.</li>
    <li>A sticky wild stays in place until it is part of a win. It pays once, and then it leaves.</li>
    <li>Every free spin a wild sits unused, its multiplier <b>charges up</b>: +2 (up to ×50), +4 (up to ×100) or +6 (up to ×250) depending on the game.</li>
    <li>A cluster with several wilds uses the sum of their multipliers.</li>
    <li>3 or more invitations during free spins award 5 more spins (not in Max Win Hunt, which always plays exactly 4 spins).</li>
    <li><b>Goblet Collector:</b> every Blood Goblet that lands during free spins is collected beside the board. Every 15 goblets award +1 free spin and charge every sticky wild on the board +1×. In Max Win Hunt the goblets charge the wilds only.</li>
    <li><b>Bat Flight</b> (Bat Swarm only): before each spin, bats carry every sticky wild one cell up, down, left or right.</li>
    <li><b>Blood Moon Finale</b> (Midnight Waltz, Bat Swarm, Blood Moon): if the bonus has paid less than 40% of its buy price (40×, 120× or 240× the bet) when its last spin starts, the blood moon sends 2 to 4 extra sticky wilds onto the board for that spin.</li>
    <li>During free spins the <b>WILDS</b> sign beside the board shows the total of the sticky wild multipliers on the board.</li></ul></section>
  <section id="info4"><h3>BONUS BUY &amp; DOUBLE CHANCE</h3>
    <p>Press BONUS (right of the reels) to pick a bonus game. Each one takes two taps: BUY, then CONFIRM. All have RTP 96.50% and a max win of ×25,000.</p><ul>
    <li><b>MIDNIGHT WALTZ</b> (100× bet = ${cur(bet*100)}): lands 3 invitations and awards 10 free spins with x2 to x25 sticky wilds that charge +2 each spin (up to x50).</li>
    <li><b>BAT SWARM</b> (300× bet = ${cur(bet*300)}): lands 5 invitations and awards 12 free spins with x5 to x50 sticky wilds that charge +4 each spin (up to x100).</li>
    <li><b>BLOOD MOON</b> (600× bet = ${cur(bet*600)}): lands 6 invitations and awards 15 free spins with x10 to x100 sticky wilds that charge +6 each spin (up to x250).</li>
    <li><b>MAX WIN HUNT</b> (500× bet = ${cur(bet*500)}): starts straight away on a board with no invitations and awards 4 free spins. Every spin the Count flings 1 to 3 sticky wilds, x15 to x200, that charge +10 each spin (up to x300). It gives a small chance at the ×25,000 max win.</li></ul>
    <p><b>DOUBLE CHANCE</b> (the 2X DOUBLE button right of the reels, shows ON or OFF): when switched on, each spin costs 1.5× the bet (${cur(bet*1.5)}) and free spins trigger about twice as often. Everything else plays as normal.</p></section>
  """ + s[b:]
must("<tr><td>TRACTOR BEAM</td>", "<tr><td>MIDNIGHT WALTZ</td>")
must("<tr><td>WARP STORM</td>", "<tr><td>BAT SWARM</td>")
must("<tr><td>MOTHERSHIP</td>", "<tr><td>BLOOD MOON</td>")
must("The rocket button (TURBO) plays every round faster.", "The turbo button (lightning, right of SPIN) plays every round faster.")
must("The autoplay button (circular arrows, under the rocket)", "The autoplay button (circular arrows, under the turbo button)")

# ---------- 6. sound: gothic effects and a waltz ----------
a = s.index("const THEMES={"); b = s.index("const MUSIC={on:true")
s = s[:a] + """const THEMES={            // Blood Moon Ball: an original gothic waltz in D minor, 3/4 with 6 steps to the bar
  crypt:{ bpm:84, steps:6, style:'waltz',
    lead:bars(`A5 - - - F5 - | E5 - - - D5 - | C#5 - - - E5 - | A4 - - - - - |
               D5 - - - F5 - | A5 - G5 - F5 - | E5 - - - G5 - | A5 - - - - - |
               A#5 - - - A5 - | G5 - - - F5 - | E5 - - - D5 - | C#5 - - - E5 - |
               F5 - - - E5 - | D5 - - - C#5 - | D5 - - - A4 - | D5 - - - - -`),
    bass:['D2','A1','A1','D2','D2','F2','C2','F2','G1','G1','A1','A1','D2','A1','D2','D2'],
    chord:[['D3','F3','A3'],['C#3','E3','A3'],['C#3','E3','G3'],['D3','F3','A3'],['D3','F3','A3'],['F3','A3','C4'],['C3','E3','G3'],['F3','A3','C4'],
           ['G3','A#3','D4'],['G3','A#3','D4'],['A3','C#4','E4'],['A3','C#4','E4'],['D3','F3','A3'],['A3','C#4','E4'],['D3','F3','A3'],['D3','F3','A3']],
    leadVol:.024, bassVol:.06, chordVol:.016, drums:'soft' },
  raid:{ bpm:112, steps:6, style:'waltz',
    lead:bars(`D6 - A5 - F5 - | E5 F5 E5 D5 C#5 - | D5 - F5 - A5 - | D6 - - - - - |
               A#5 - G5 - D5 - | A5 - F5 - D5 - | G5 - E5 - C#5 - | E5 - - - A5 - |
               D6 C#6 D6 E6 F6 - | E6 D6 C#6 A#5 A5 - | G5 A5 A#5 A5 G5 F5 | E5 - - - A4 - |
               D5 E5 F5 G5 A5 A#5 | A5 G5 F5 E5 D5 C#5 | D5 - A5 - F5 - | D5 - - - - -`),
    bass:['D2','A1','D2','D2','G1','D2','A1','A1','D2','A1','G1','A1','D2','A1','D2','D2'],
    chord:[['D3','F3','A3'],['C#3','E3','A3'],['D3','F3','A3'],['D3','F3','A3'],['G3','A#3','D4'],['D3','F3','A3'],['C#3','E3','G3'],['A3','C#4','E4'],
           ['D3','F3','A3'],['A3','C#4','E4'],['G3','A#3','D4'],['A3','C#4','E4'],['D3','F3','A3'],['A3','C#4','E4'],['D3','F3','A3'],['D3','F3','A3']],
    leadVol:.026, bassVol:.07, chordVol:.018, drums:'ball' }
};
""" + s[b:]
must("function musicStep(th,i,t,dt){ if(th.style==='synth') return synthStep(th,i,t,dt);", """function mOrgan(m,t,dur,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain();
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.04); g.gain.setValueAtTime(vol*.85,t+dur*.7); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  for(const [mul,lv,ty] of [[1,1,'sine'],[2,.5,'sine'],[3,.22,'triangle'],[4,.12,'sine']]){ const o=a.createOscillator(), og=a.createGain(); o.type=ty; o.frequency.setValueAtTime(f*mul,t); og.gain.value=lv; o.connect(og); og.connect(g); o.start(t); o.stop(t+dur+.03); }
  g.connect(MUSIC.bus); }
function mHarpsi(m,t,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain(), fl=a.createBiquadFilter(), o=a.createOscillator(), o2=a.createOscillator();
  o.type='sawtooth'; o2.type='square'; o.frequency.setValueAtTime(f,t); o2.frequency.setValueAtTime(f*2,t); fl.type='bandpass'; fl.frequency.value=f*3; fl.Q.value=1.2;
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0001,t+.35); o.connect(fl); o2.connect(fl); fl.connect(g); g.connect(MUSIC.bus); o.start(t); o2.start(t); o.stop(t+.4); o2.stop(t+.4); }
function waltzStep(th,i,t,dt){
  const len=th.lead.length, s=i%len, bar=Math.floor(s/th.steps), inBar=s%th.steps, d=MUSIC.duck, ball=th.drums==='ball';
  const lead=th.lead[s];
  if(lead!==null && lead!=='-'){ let n=1; while(th.lead[(s+n)%len]==='-' && n<12) n++;
    mSynth(lead,t,dt*n*.95,th.leadVol*d,'triangle',1800); mNote('sine',lead+12,t,dt*n*.8,th.leadVol*.3*d,.6); }   // a violin-ish lead with a high shimmer
  const root=N(th.bass[bar%th.bass.length]), ch=th.chord[bar%th.chord.length];
  if(inBar===0){ mOrgan(root+12,t,dt*th.steps*.98,th.bassVol*.7*d); ch.forEach(c=>mOrgan(N(c),t,dt*th.steps*.95,th.chordVol*.55*d)); }   // the organ holds the bar
  if(inBar===0) mHarpsi(root,t,th.bassVol*1.2*d);                                                               // oom
  if(inBar===2||inBar===4) ch.forEach(c=>mHarpsi(N(c)+12,t,th.chordVol*1.3*d));                                // pah pah
  if(ball&&inBar%2===1) mHarpsi(N(ch[(inBar>>1)%3])+24,t,th.chordVol*d);
  if(ball){ if(inBar===0) mKick(t,.18*d); if(inBar===2||inBar===4) mNoise(t,.05,.03*d,6000,'highpass'); if(bar%4===3&&inBar===4) mNoise(t,.4,.05*d,1200,'bandpass'); }
  else { if(inBar===0) mKick(t,.1*d); if(s%96===0) mNote('sine',N('D6'),t,3,.008*d,.3); }                    // a far-off bell
}
function musicStep(th,i,t,dt){ if(th.style==='waltz') return waltzStep(th,i,t,dt); if(th.style==='synth') return synthStep(th,i,t,dt);""")
s = s.replace("/* ---------- music: synthesised space synth theme (no audio files) ----------", "/* ---------- music: synthesised gothic waltz (no audio files) ----------")
s = s.replace("'crypt' = the base game (a floaty A-minor synth theme), 'raid' = bonus games (a driving red-alert version).", "'crypt' = the base game (a slow D-minor waltz on organ and harpsichord), 'raid' = bonus games (the grand ball, faster and fuller).")
a = s.index("/* =====================================================================================================\n   BLOOD MOON BALL — presentation")
s = s[:a] + """Object.assign(SFX,{
  roar:()=>{ for(let i=0;i<5;i++) tone(520-i*40+(i%2)*90,.11,{type:'triangle',v:.04,at:i*.09,to:420-i*30}); tone(260,.6,{type:'sawtooth',v:.02,at:.1,to:180}); },     // the Count laughs
  throw:()=>{ noise(.18,{v:.05,f:2600,to:900,type:'bandpass'}); tone(700,.16,{type:'sine',v:.03,to:300}); },                                                  // a rose whips through the air
  splat:()=>{ tone(110,.12,{type:'sine',v:.06,to:60}); noise(.08,{v:.04,f:1200,type:'lowpass'}); tone(1400,.08,{type:'sine',v:.015,to:2200,at:.02}); },          // the rose lands
  thunder:()=>{ noise(1.8,{v:.12,f:260,to:60}); tone(55,1.6,{type:'sawtooth',v:.05,to:42}); [147,175,220].forEach((f,i)=>tone(f,1.6,{type:'sine',v:.025,at:.1})); },  // thunder and an organ chord
  whoosh:()=>{ noise(.3,{v:.05,f:500,to:2600,type:'bandpass'}); },
  crop:()=>{ for(let i=0;i<14;i++) noise(.04,{v:.05,f:2200+Math.random()*1500,type:'bandpass',at:i*.06}); tone(900,.5,{type:'square',v:.012,at:.2,to:1400}); },   // a flutter of bats
  beamup:()=>{ noise(.35,{v:.04,f:800,to:3000,type:'bandpass'}); tone(400,.3,{type:'sine',v:.02,to:900}); },                                                   // drawn into the mist
  scatter:()=>{ [587,740,880,1175].forEach((f,i)=>tone(f,.5,{type:'triangle',v:.05,at:i*.1})); tone(1480,.9,{type:'sine',v:.03,at:.45}); },                    // the invitation chime
  whirl:()=>{ for(let i=0;i<30;i++) noise(.03,{v:.04,f:1800+Math.random()*2400,type:'bandpass',at:i*.05}); },                                                  // the swarm
  charge:()=>{ tone(294,.2,{type:'triangle',v:.03,to:587}); tone(587,.2,{type:'sine',v:.025,to:880,at:.08}); },
  sym:s=>{ ({
    L1:()=>{ noise(.2,{v:.04,f:1200,type:'bandpass'}); tone(660,.2,{type:'sine',v:.03,to:880}); },                                                            // a candle flares
    L2:()=>{ [1760,2349,2637].forEach((f,i)=>tone(f,.35,{type:'sine',v:.03,at:i*.06})); },                                                                   // ruby glint
    L3:()=>{ for(let i=0;i<4;i++) tone(2200,.03,{type:'square',v:.02,at:i*.12}); tone(1320,.5,{type:'sine',v:.03,at:.48}); },                               // tick-tock and a chime
    L4:()=>{ [988,1175,1480].forEach((f,i)=>tone(f,.18,{type:'triangle',v:.03,at:i*.07})); },                                                                // masquerade flourish
    H1:()=>{ tone(180,.6,{type:'sawtooth',v:.04,to:240}); noise(.4,{v:.05,f:400,type:'bandpass',at:.1}); },                                                  // the coffin lid creaks
    H2:()=>{ tone(700,.35,{type:'sawtooth',v:.03,to:1100}); tone(1100,.3,{type:'triangle',v:.02,at:.2,to:600}); },                                          // a cat yowl
    H3:()=>{ tone(1568,.4,{type:'sine',v:.03}); tone(2093,.4,{type:'sine',v:.02,at:.04}); noise(.2,{v:.03,f:900,type:'lowpass',at:.15}); },                 // goblets clink, wine pours
    H4:()=>{ for(let i=0;i<4;i++) tone([196,247,294,392][i],.18,{type:'sawtooth',v:.035,at:i*.12}); tone(147,.8,{type:'sine',v:.04,at:.45}); }               // the Count's laugh
  })[s]?.(); }
});
""" + s[a:]

# ---------- 7. leftovers from space ----------
must("  drawCombo(t);\n  drawGrid(t);", "  drawCombo(t);\n  drawRisingMoon(t);\n  drawGrid(t);")
a, b = span(s, 'function drawUfo(t){')
s = s[:b] + '\n' + take(ART_SCENE, 'function drawRisingMoon(') + s[b:]
must("  sx.setTransform(HR,0,0,HR,OXg*HR,OYg*HR); sx.imageSmoothingEnabled=false;\n  sx.save(); if(shakeT>0)", "  sx.setTransform(HR,0,0,HR,OXg*HR,OYg*HR); sx.imageSmoothingEnabled=false; document.body.classList.toggle('infs',!!fs);\n  sx.save(); if(shakeT>0)")
must("</style>", "body.infs .sidebuys{visibility:hidden}\n.sidebuys .buy{font-size:clamp(13px,calc(var(--u)*5.2px),24px);letter-spacing:.06em}\n</style>")
must("const shape=kind==='bonus_fury'?['0011000','0110000','1111110','0001100','0011000','0110000','0100000']:kind==='hunt'?['1100011','1000001','0010100','0001000','0010100','1000001','1100011']:kind==='bonus_wrath'?['0011100','0111110','1111111','0111110','0010100','0101010','1000001']:['0011100','0111110','1111111','0011100','0011100','0101010','1000001'];",
     "const shape=kind==='bonus_fury'?['1000001','1100011','1111111','0111110','0011100','0010100','0000000']:kind==='hunt'?['0011100','0100010','1001001','1011101','1001001','0100010','0011100']:kind==='bonus_wrath'?['0011100','0111110','1111111','1111111','1111111','0111110','0011100']:['0110110','1111111','1111111','0111110','0011100','0001000','0011100'];")
s = re.sub(r'(<button id="turbo" class="ico" aria-pressed="false" aria-label="Turbo">)<svg.*?</svg>', r'\1<svg viewBox="0 0 12 12" aria-hidden="true" fill="currentColor" shape-rendering="crispEdges"><rect x="6" y="0" width="3" height="1"/><rect x="5" y="1" width="3" height="1"/><rect x="4" y="2" width="3" height="1"/><rect x="3" y="3" width="3" height="1"/><rect x="2" y="4" width="7" height="1"/><rect x="5" y="5" width="3" height="1"/><rect x="4" y="6" width="3" height="1"/><rect x="3" y="7" width="3" height="1"/><rect x="2" y="8" width="3" height="1"/><rect x="1" y="9" width="3" height="1"/></svg>', s, count=1, flags=re.S)
s = s.replace("A('#6a0a1a',x,y,2,(VHg-OYg)*2-y); A('#e0284a',x,y,2,2); if((x+Math.floor(t*20))%14===0) A('#fff0f3',x,y+4,2,2);", "A('#5a0a18',x,y,2,(VHg-OYg)*2-y); A('#e0284a',x,y,2,2); if((x+Math.floor(t*20))%14===0) A('#ffd0d8',x,y+4,2,2);")
s = s.replace("else if(p.t==='ink') R(p.life>.25?'#8a1a2a':'#ff7090'", "else if(p.t==='ink') R(p.life>.25?'#8a1a2a':'#ff7090'")
s = s.replace("/* the laser zap (5th cascade of a spin): the UFO charges up and fires a laser down onto the board */", "/* the blood bolt (5th cascade of a spin): the Count gathers a crimson charge and hurls it down onto the board */")
s = s.replace("/* the alien boss pops up and laughs on a big win */", "/* the Count pops up and laughs on a big win */")
s = s.replace("/* beam-up wins: each winning symbol is lifted out of the grid and into the UFO */", "/* winning symbols are drawn out of the grid in a crimson mist and into the Count's hand */")
s = s.replace("/* Cow Collector (free spins) */", "/* Goblet Collector (free spins) */").replace("/* Wild Walk (Warp Storm) */", "/* Bat Flight (Bat Swarm): bats carry the sticky wilds one cell */")
must('<button class="sbtn buy" id="buyBtn" aria-label="Bonus games"><span class="sb-ico" aria-hidden="true"></span>BONUS</button>', '<button class="sbtn buy" id="buyBtn" aria-label="Bonus games">BONUS</button>')
for bad in ('Cosmic', 'COSMIC', 'Tractor', 'TRACTOR', 'Mothership', 'MOTHERSHIP', 'WARP STORM', 'FS orb', 'FS Orb', 'Space Cow', 'UFO Wild', 'abduction-'):
    hits = [m.start() for m in re.finditer(re.escape(bad), s)]
    vis = [s[max(0, h - 60):h + 40].replace('\n', ' ') for h in hits]
    if vis:
        print('note: remaining', bad, len(vis), vis[:2])
s = s.replace('/* Cosmic Abduction */', '/* Blood Moon Ball */')
(ROOT / 'frontend/index.html').write_text(s, encoding='utf-8')
print('wrote', len(s))
# the Stake compliance modules: refresh frontend/kit from the kit when it is reachable, else keep the game's own copy
_sync = ROOT.parent / '_game-kit/shared/sync_kit.py'
if _sync.exists():
    import importlib.util
    _spec = importlib.util.spec_from_file_location('sync_kit', _sync); _sk = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_sk)
    _sk.sync(ROOT / 'frontend'); print('kit modules ->', ROOT / 'frontend/kit')
elif not (ROOT / 'frontend/kit/stake-kit.js').exists():
    import shutil; shutil.copytree(ROOT / '_base/frontend/kit', ROOT / 'frontend/kit', dirs_exist_ok=True)
