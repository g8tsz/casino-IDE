"""Burst-family frontend builder: makes frontend/index.html from the burst engine base (_base/frontend/index.html).

Shared by every burst game (Loot Goblin engine). The game supplies only data and art:
  art/source/theme.py      names, words, modes text, labels, rules, music, sounds   (see THEME_GUIDE.md)
  art/source/<id>_a.js     the sequences  (replaces the engine's '/* ---------- the hoard' block)
  art/source/<id>_c.js     scene + art    (replaces 'const HR=2;' .. '/* ---------- game info / paytable')
  art/source/<id>_x.js     extras: collection, transitions, milestones, cards, rails
  art/source/<id>_sfx.js   synth sound effects
Run:  python art/source/kit_build.py            (from the game folder, or pass the game folder as the first argument)
The base engine frontend is never edited; the output is written to frontend/index.html.
"""
import json, re, sys, importlib.util
from pathlib import Path
HERE = Path(__file__).resolve().parent
ROOT = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE.parent.parent
_spec = importlib.util.spec_from_file_location('theme', HERE / 'theme.py'); _th = importlib.util.module_from_spec(_spec); _spec.loader.exec_module(_th)
T = _th.T
SRC = ROOT / '_base/frontend/index.html'
s = SRC.read_text(encoding='utf-8').replace('\r\n', '\n')
KA = (HERE / T['MODULES']['a']).read_text(encoding='utf-8')
KC = (HERE / T['MODULES']['c']).read_text(encoding='utf-8') + '\n' + (HERE / T['MODULES']['x']).read_text(encoding='utf-8')
for _m in T['MODULES'].get('more', []): KC += '\n' + (HERE / _m).read_text(encoding='utf-8')     # optional extra presentation modules (e.g. a 3D layer)
CFG = json.load(open(ROOT / 'math/game_config.json', encoding='utf-8'))
MP = next(iter(CFG['heistModes']))                      # mode prefix, e.g. 'grab' (the 1x mode name)
BOOST = next(iter(CFG['boostModes']))                   # e.g. 'grab_boost'
TIERS = CFG['raid']['tiers']; ORG = CFG['raid']['organicTier']
BUYN = [k for k in TIERS if k != ORG]
num = lambda v: repr(v) if isinstance(v, float) else str(v)
jsq = lambda v: "'" + str(v).replace('\\', '\\\\').replace("'", "\\'") + "'"
jsobj = lambda d: '{' + ','.join(k + ':' + jsq(v) for k, v in d.items()) + '}'
W = T['WORDS']
# Card types: a boost mode with "counts" (e.g. [1,2,3,5,10]) is a whole family of modes (<name>, <name>_2, ...), and
# the bet bar gets a second picker (plain / each card type) next to the draws-per-spin picker. Without "counts"
# the build is the classic one: a single 1.25x boost mode in the draws picker.
BOOSTS = CFG['boostModes']
CARDS = any('counts' in b for b in BOOSTS.values())
def bmodes(b, v): return [(b if n == 1 else f'{b}_{n}', n, round(v['cost'] * n, 6)) for n in v.get('counts', [1])]
CARD_ROOMS = {'plain': 'crypt', **{b: (T.get('CARD_ROOMS') or {}).get(b, 'pavilion') for b in BOOSTS}}
CARD_SHORT = {b: (T.get('CARD_SHORT') or {}).get(b, W['BOOST_SHORT']) for b in BOOSTS}
CARD_SPIN = {b: (T.get('CARD_SPIN') or {}).get(b, W['BOOST_SPIN']) for b in BOOSTS}
CARD_LABEL = {'plain': (T.get('CARD_PLAIN') or 'PLAIN CARD'), **{b: v.get('label', b.upper()) for b, v in BOOSTS.items()}}
def mode_table():
    t = {'plain': {str(v): k for k, v in CFG['heistModes'].items()}}
    for b, v in BOOSTS.items(): t[b] = {str(n): m for m, n, _ in bmodes(b, v)}
    return t
def mode_name(m):
    for c, tab in mode_table().items():
        for g, mm in tab.items():
            if mm == m: return (g + ' ' + (W['UNIT'] if g == '1' else W['UNITS'])) if c == 'plain' else CARD_LABEL[c] + (' ×' + g if g != '1' else '')
    return m.upper()
WINCAP = int(CFG['wincap']); CAPTXT = '{:,}'.format(WINCAP); RTPTXT = '{:.2f}%'.format(CFG['rtp'] * 100)


def must(a, b, count=1):
    global s
    assert a in s, 'missing: ' + a[:100]
    s = s.replace(a, b) if count == 0 else s.replace(a, b, count)


def span(src, head):
    i = src.index(head); j = src.index('{', i); d = 0
    for k in range(j, len(src)):
        if src[k] == '{': d += 1
        elif src[k] == '}':
            d -= 1
            if d == 0: return i, k + 1
    raise ValueError(head)


def swap_fn(head, new):
    global s
    a, b = span(s, head); s = s[:a] + new + s[b:]


# KR-17: the controls guide (kit/stake-kit.js controlsGuide). A theme can replace it with T['CONTROLS'].
KIT_CONTROLS_DEFAULT = r'''const KIT_CONTROLS={id:'infoControls',replace:{
  spin:['Spin arrow','Starts one round at the shown bet. While a round plays, pressing it again speeds up the animation; during a bonus it only finishes the current @@unit@@, never the whole bonus. During autoplay it shows a square that stops future rounds.'],
  bet:['Amount arrows','Step through the bet amounts the casino allows. The price beside the @@unit@@ picker shows the total for the selected mode.'],
  turbo:['Rabbit (turbo)','Plays rounds faster. The results are the same.'],
  auto:['Circular arrow (autoplay)','Opens the autoplay settings: choose a number of rounds and optional limits, then press Start autoplay. Its square, or the spin square, stops autoplay after the current round.'],
  buy:['BONUS','Opens the bonus options. Each shows its price; press Buy, then Confirm. Close, Escape or a tap outside cancels before you confirm.'],
  menu:['Menu','The menu button opens game info, music and sound. Close it with Close menu, Escape, or a tap outside.'],
  sound:['Speaker and music note','The speaker turns all sound on or off; the music note turns only the music on or off.']},
 add:[['mode','@@Units@@ per spin','Choose 1, 2, 3, 5 or 10 @@unit@@s per spin, or @@Boost@@. Each @@unit@@ plays at the base bet; the total is shown beside it. On small screens one button cycles through them.'],
  ['intro','Loading screen','Tap, or press Space or Enter, to enter once the game has loaded. Click or press any key to skip the studio intro.']]};'''

# ---------- 1. the presentation blocks ----------
a = s.index('/* ---------- the hoard ----------'); b = s.index('/* ---------- play a round')
s = s[:a] + KA + s[b:]
a = s.index('const HR=2;'); b = s.index('/* ---------- game info / paytable')
s = s[:a] + KC + '\n\n' + s[b:]

# ---------- 2. modes, labels, losses ----------
if CARDS:
    must("let MODE_COST={heist:1,heist_2:2,heist_3:3,heist_5:5,heist_10:10,heist_boost:1.25,vault_raid:50,dragon_lair:100,royal_hoard:150};",
         "let MODE_COST={" + ','.join(k + ':' + num(v) for k, v in CFG['heistModes'].items()) + ',' + ','.join(m + ':' + num(c) for b, v in BOOSTS.items() for m, _, c in bmodes(b, v)) + ',' + ','.join(k + ':' + num(TIERS[k]['cost']) for k in BUYN) + "};")
    MT = mode_table()
    must("const GANG_MODE={1:'heist',2:'heist_2',3:'heist_3',5:'heist_5',10:'heist_10',B:'heist_boost'};",
         "const GANG_MODE={" + ','.join(str(v) + ':' + jsq(k) for k, v in CFG['heistModes'].items()) + "};\n"
         "const CARD_MODES={" + ','.join(c + ':{' + ','.join(g + ':' + jsq(m) for g, m in tab.items()) + '}' for c, tab in MT.items()) + "};\n"
         "const CARD_LABEL=" + jsobj(CARD_LABEL) + ", CARD_SHORT=" + jsobj(CARD_SHORT) + ", CARD_SPIN=" + jsobj(CARD_SPIN) + ", CARD_ROOM=" + jsobj(CARD_ROOMS) + ";\n"
         "let card='plain';\n"
         "function modeFor(g,c){ return (CARD_MODES[c||card]||{})[g]; }\n"
         "function cardGangOf(m){ for(const c in CARD_MODES) for(const g in CARD_MODES[c]) if(CARD_MODES[c][g]===m) return [c,+g]; return null; }\n"
         "function cardOf(m){ const cg=cardGangOf(m); return cg?cg[0]:'plain'; }\n"
         "function homeRoom(m){ return CARD_ROOM[cardOf(m)]||'crypt'; }")
else:
    must("let MODE_COST={heist:1,heist_2:2,heist_3:3,heist_5:5,heist_10:10,heist_boost:1.25,vault_raid:50,dragon_lair:100,royal_hoard:150};",
         "let MODE_COST={" + ','.join(k + ':' + num(v) for k, v in CFG['heistModes'].items()) + ',' + BOOST + ':' + num(CFG['boostModes'][BOOST]['cost']) + ',' + ','.join(k + ':' + num(TIERS[k]['cost']) for k in BUYN) + "};")
    must("const GANG_MODE={1:'heist',2:'heist_2',3:'heist_3',5:'heist_5',10:'heist_10',B:'heist_boost'};", "const GANG_MODE={" + ','.join(str(v) + ':' + jsq(k) for k, v in CFG['heistModes'].items()) + ",B:" + jsq(BOOST) + "};")
a = s.index('const BUYS=['); b = s.index('];', a) + 2
s = s[:a] + 'const BUYS=[\n' + ',\n'.join('  {name:' + jsq(n) + ',label:' + jsq(TIERS[n]['label']) + ',blurb:' + jsq(T['BUY_BLURB'][n]) + '}' for n in BUYN) + '];' + s[b:]
must("const RAID_LABEL={vault_raid:'VAULT RAID',dragon_lair:'DRAGON LAIR',royal_hoard:'ROYAL HOARD'};", "const RAID_LABEL=" + jsobj(T['RAID_LABEL']) + ";")
a = s.index('const LOSS_CAP={'); b = s.index('\n', a)
s = s[:a] + "const LOSS_CAP=" + jsobj(T['LOSS_CAP']) + ";" + s[b:]
if CARDS:
    must("function modeName(m){ return ({heist:'1 GOBLIN',heist_2:'2 GOBLINS',heist_3:'3 GOBLINS',heist_5:'5 GOBLINS',heist_10:'10 GOBLINS',heist_boost:'GOBLIN BOOST'})[m]",
         "function modeName(m){ return ({" + ','.join(m + ':' + jsq(mode_name(m)) for tab in MT.values() for m in tab.values()) + "})[m]")
else:
    must("function modeName(m){ return ({heist:'1 GOBLIN',heist_2:'2 GOBLINS',heist_3:'3 GOBLINS',heist_5:'5 GOBLINS',heist_10:'10 GOBLINS',heist_boost:'GOBLIN BOOST'})[m]",
         "function modeName(m){ return ({" + ','.join(k + ':' + jsq(str(v) + ' ' + (W['UNIT'] if v == 1 else W['UNITS'])) for k, v in CFG['heistModes'].items()) + ',' + BOOST + ':' + jsq(W['BOOST']) + "})[m]")
s = s.replace("mode:'heist',tm:0", "mode:'@@MP@@',tm:0").replace("const mode=d.round.mode||'heist'", "const mode=d.round.mode||'@@MP@@'").replace("lastMode='heist'", "lastMode='@@MP@@'")
if CARDS:
    must("$('gangCycle').textContent=boost?'BOOST':'×'+gang+' GOB';", "$('gangCycle').textContent=(boost?CARD_SHORT[card]+' ':'')+'×'+gang+' @@UNIT@@';")
    must("auto?'STOP AUTO':boost?'BOOST SPIN':gang>1?'SPIN ×'+gang:'SPIN'", "auto?'STOP AUTO':boost?CARD_SPIN[card]+(gang>1?' ×'+gang:''):gang>1?'@@SPIN@@ ×'+gang:'@@SPIN@@'")
    # the whole platform: the card type is a second axis next to the draws-per-spin count
    must("function currentMode(){ return GANG_MODE[gang]; }", "function currentMode(){ return modeFor(gang,card); }")
    must("const cost=shown?shown.cost:costOf(currentMode()),auto=autoOn(),boost=gang==='B';", "const cost=shown?shown.cost:costOf(currentMode()),auto=autoOn(),boost=card!=='plain';")
    must("    const restoreGang=Object.keys(GANG_MODE).find(g=>GANG_MODE[g]===mode);\n    if(restoreGang!==undefined) gang=restoreGang==='B'?'B':+restoreGang;",
         "    { const cg=cardGangOf(mode); if(cg){ card=cg[0]; gang=cg[1]; } }")
    must("    const option=Object.keys(GANG_MODE).find(g=>modeAvailable(GANG_MODE[g]));\n    if(option!==undefined) gang=option==='B'?'B':+option;",
         "    for(const c in CARD_MODES){ const g=Object.keys(CARD_MODES[c]).find(g=>modeAvailable(CARD_MODES[c][g])); if(g!==undefined){ card=c; gang=+g; break; } }")
    must("  for(const option of $('modePick').options) option.disabled=!modeAvailable(GANG_MODE[option.value]);",
         "  for(const option of $('modePick').options) option.disabled=!modeAvailable(modeFor(option.value,card));\n  { const cp=$('cardPick'); if(cp){ cp.disabled=$('modePick').disabled; cp.value=card; for(const o of cp.options) o.disabled=!modeAvailable(modeFor(gang,o.value)); } }")
    must("$('gangCycle').addEventListener('click',()=>{ const G=[1,2,3,5,10,'B']; const next=G.filter(g=>modeAvailable(GANG_MODE[g]));",
         "$('gangCycle').addEventListener('click',()=>{ const G=[1,2,3,5,10]; const next=G.filter(g=>modeAvailable(modeFor(g,card)));")
    must("  document.querySelectorAll('#gang button').forEach(b=>b.disabled=b.disabled||!modeAvailable(GANG_MODE[b.dataset.n]));",
         "  document.querySelectorAll('#gang button').forEach(b=>b.disabled=b.disabled||!modeAvailable(modeFor(b.dataset.n,card)));")
else:
    must("$('gangCycle').textContent=boost?'BOOST':'×'+gang+' GOB';", "$('gangCycle').textContent=boost?'@@BOOST_SHORT@@':'×'+gang+' @@UNIT@@';")
    must("auto?'STOP AUTO':boost?'BOOST SPIN':gang>1?'SPIN ×'+gang:'SPIN'", "auto?'STOP AUTO':boost?'@@BOOST_SPIN@@':gang>1?'@@SPIN@@ ×'+gang:'@@SPIN@@'")

# ---------- 3. the round player: grabs instead of heists ----------
NEW_START = r"""function startHeist(i){
  const h=round.heists[i], n=round.n, pre=(round.replay?'REPLAY · ':'')+(n>1?'@@UNIT@@ '+(i+1)+' · ':'');
  const iw=irisK; resetProps(); irisK=iw; bannerEl.hidden=true; count=null;
  { const home=@@HOME_ROUND@@; if(roomTheme!==home){ setRoom(home); musicTheme(home); transStart('wave','out',1.0); } }
  fxr=mulberry32(h.start.seed>>>0);
  { const sd=h.start.seed>>>0; room={torch:(sd>>>4)%3,cobweb:false,cat:false,scatter:0}; }
  gob.x=HOME.x; gob.y=HOME.y; gob.facing='right';
  const m=h.amount/U, tier=tierOf(m), win=round.bet*m;
  const lossRun=tier==='loss'&&n>=3;
  speedMul=Math.max(userFast?4:turbo?2.6:1, i===0?(lossRun?1.6:1):lossRun?3.2:n>=5?2.2:1.6); round.stepSpeed=speedMul;
  const trapEv=h.events.find(e=>e.type==='trap'&&!e.survived), lootEv=h.events.find(e=>e.type==='loot');
  const rs=h.events.find(e=>e.type==='raidStart'), rg=h.events.find(e=>e.type==='raidGrabs');
  const isMax=!!(lootEv&&lootEv.variant==='maxwin');
  const raidLabel=rs?(RAID_LABEL[rs.feature]||'@@ORG_LABEL@@'):'';
  round.label=rs?raidLabel+'!':lootEv?lootEv.winType:'';
  if(n>1) hud('@@UNIT@@ '+(i+1)+'/'+n,'TOTAL '+fmtX(round.run/U));
  const ST=[['BIG WIN',0],['MEGA WIN',1000],['EPIC WIN',5000],['MAX WIN',@@WINCAP@@]];
  const ladder=ST.filter(s=>s[1]<=m||s===ST[0]);
  const ui={
    showMult:v=>{ if(isMax) return; showBanner('climb',pre+'GOT ONE!',fmtX(v/U),''); },
    featureStep:(label,calculation)=>{ showBanner('climb featurecalc',pre+label,calculation,''); },
    raidHud:(a,b)=>{ hud((n>1?'C'+(i+1)+' · ':'')+a,b); bannerEl.hidden=true; musicAccel(); },
    raidIntro:organic=>{ showBanner('vault',pre+(organic?'@@ORG_INTRO@@':'BONUS BUY'),raidLabel,rg?rg.grabs.length+' @@UNITS@@':''); sfx('win','vault'); },
    grab:(g,k)=>{ if(KIT_SKIP.stepBoundary()) speedMul=Math.max(turbo?2.6:1,round.stepSpeed||1); hud((n>1?'C'+(i+1)+' · ':'')+raidLabel+' · @@UNIT@@ '+(k+1)+'/'+rg.grabs.length, g.amount?'+'+fmtX(g.amount/U).slice(1)+'x  ▸ '+fmtX(g.total/U):g.item+'  ▸ '+fmtX(g.total/U)); bannerEl.hidden=true; },
    maxStart:()=>{ round.cine=true; musicDuck(.25); bannerEl.hidden=true; maxEl.hidden=false; maxEl.className='maxfx'; maxIdx=-1; maxCas=-1; mx.rain=true; },
    maxTick:k=>{
      const kk=Math.min(1,k*1.1), L=ladder.length, idx=Math.min(L-1,Math.floor(kk*L)), loc=Math.min(1,(kk*L-idx)*1.25);
      const v=m*Math.min(1,(idx+loc)/L);
      if(idx!==maxIdx){ maxIdx=idx; mxTier.textContent=pre+ladder[idx][0]; sfx('tier',idx+(4-L)); shake(.3,idx>=L-1?3:2); if(idx===L-1) flash(.3);
        maxEl.classList.remove('pop'); void maxEl.offsetWidth; maxEl.classList.add('pop'); }
      mxMult.textContent='x'+(v>=10?Math.round(v).toLocaleString():v.toFixed(1));
      mxAmt.textContent='+'+money(round.bet*v);
      const c=Math.floor(k*12); if(c!==maxCas && k<.95){ maxCas=c; sfx('cascade'); }
      if(k>=1){ mx.rain=false; mxMult.textContent=fmtX(m); mxAmt.textContent='+'+money(win); maxEl.classList.add('final'); }
    },
    reveal:()=>{
      if(isMax) return;
      if(tier==='loss'){ if(charmFx){ charmFx.held=false; charmFx.x=gob.x; charmFx.y=RAIL_Y+20; charmFx.vy=-40; charmFx.lost=.001; } punch(1.06,gob.x,RAIL_Y+24,.5); hitStop=.05;
        const bf=rg&&rg.finale&&rg.finale.kind==='bust'?rg.finale:null;
        showBanner('loss',pre+(bf?(BUST_CAP[bf.cause]||'BUSTED!'):LOSS_CAP[trapEv?trapEv.gag:'slip']),'x0',bf?'@@BUST_SUB@@':'@@LOSS_SUB@@'); return; }
      const cap=rs?raidLabel+'!':lootEv.winType+(tier==='armful'?'!':tier==='vault'?'!!':'');
      showBanner(tier==='vault'||rs?'vault':'',pre+cap,fmtX(m),'+0');
      count={t:0,dur:{handful:.8,armful:1.3,vault:2.4}[tier],to:win};
      if(tier==='armful'||tier==='vault'||rs){ punch(tier==='vault'||rs?1.14:1.08,SHOW.x+20,SHOW.y-22,tier==='vault'?1.1:.7); hitStop=tier==='vault'?.1:.06; }
      sfx('win',tier);
    },
    done:()=>{
      round.run+=h.amount;
      if(count) count.t=count.dur;
      if(n>1) hud('@@UNIT@@ '+(i+1)+'/'+n,'TOTAL '+fmtX((round.capped?Math.min(round.run,round.pay):round.run)/U));
      const fade=isMax||(rs&&m>=250); if(fade) round.cine=true;
      if(i+1<n){ play([Wt(fade?1.2:.3), ...(fade?[]:[Do(()=>{ irisX=gob.x; irisY=RAIL_Y+16; }), Tw(.2,k=>{ irisK=k; })]), Do(()=>{ if(fade){ mx.fade=1; mx.fadeOut=true; } startHeist(i+1); })]); return; }
      endRound(isMax||fade);
    }
  };
  const steps=[];
  if(irisK>0) steps.push(Do(()=>{ irisX=HOME.x; irisY=RAIL_Y+16; }), Tw(.25,k=>{ irisK=Math.min(irisK,1-k); }));
  if(!(rs&&rs.trigger==='buy')) steps.push(...seqIntro(h.start));
  for(const e of h.events){
    if(e.type==='trap'){ if(!e.survived && e.tease) steps.push(...seqCharm(e.tease.mult), Do(()=>{ bubble('@@TEASE@@',.8); gob.mood=null; }), Wt(.3));
      steps.push(...(e.survived?seqSave(e.gag):seqLoss(e.gag,ui))); }
    else if(e.type==='loot') steps.push(...(e.feature&&e.variant!=='maxwin'?seqFeature(e,m,ui):seqLoot(e,m,ui)));
    else if(e.type==='raidGrabs') steps.push(...seqRaid(rs,e,ui));
  }
  play(steps);
}"""
swap_fn('function startHeist(i){', NEW_START)
must("  resetProps(); gob.x=96; gob.y=126; up(); regrow=true; fxr=Math.random; count=null;", "  resetProps(); gob.x=HOME.x; gob.y=HOME.y; regrow=true; fxr=Math.random; count=null;")
must("    hud(R.n+' GOBLINS','TOTAL '+fmtX(m));", "    hud(R.n+' @@UNITS@@','TOTAL '+fmtX(m));")
must("(R.capped?'MAX WIN':R.n+' GOBLINS')", "(R.capped?'MAX WIN':R.n+' @@UNITS@@')")
must("'ALL CAUGHT','x0','NO LOOT'", "'@@ALL_LOST@@','x0','@@ALL_LOST_SUB@@'")
must("status('Round has no heist events')", "status('Round has no @@unit@@ events')")
s = s.replace("coin(arand(70,122),112,arand(-70,70),arand(-230,-150),arand(70,104),2);", "coin(arand(70,122),112,arand(-70,70),arand(-230,-150),arand(70,104),2); if(Math.random()<.3) sparks(arand(50,180),arand(60,100),3);")

# ---------- 4. sound: arcade chiptunes and claw machine effects ----------
a = s.index('const THEMES={'); b = s.index('const MUSIC={on:true')
s = s[:a] + T['MUSIC_THEMES'] + s[b:]
swap_fn('function musicStep(th,i,t,dt){', """function mKoto(m,t,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain(), fl=a.createBiquadFilter(), o=a.createOscillator();   // a short square-wave chip pluck
  o.type='square'; o.frequency.setValueAtTime(f,t); fl.type='lowpass'; fl.frequency.setValueAtTime(f*8,t); fl.frequency.exponentialRampToValueAtTime(f*2,t+.18); o.connect(fl); fl.connect(g);
  g.gain.setValueAtTime(vol*.7,t); g.gain.exponentialRampToValueAtTime(.0001,t+.32); g.connect(MUSIC.bus); o.start(t); o.stop(t+.35); }
function mFlute(m,t,dur,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain(), o=a.createOscillator(), lfo=a.createOscillator(), lg=a.createGain(), fl=a.createBiquadFilter();   // the pulse lead
  o.type='square'; o.frequency.setValueAtTime(f,t); lfo.frequency.value=6; lg.gain.value=f*.004; lfo.connect(lg); lg.connect(o.frequency); fl.type='lowpass'; fl.frequency.value=f*5;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol,t+.01); g.gain.setValueAtTime(vol*.7,t+Math.min(dur*.6,.18)); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(fl); fl.connect(g); g.connect(MUSIC.bus); o.start(t); lfo.start(t); o.stop(t+dur+.05); lfo.stop(t+dur+.05); }
function musicStep(th,i,t,dt){
  const len=th.lead.length, s=i%len, bar=Math.floor(s/th.steps), inBar=s%th.steps, d=MUSIC.duck, taiko=th.drums==='taiko';
  const lead=th.lead[s];
  if(lead!==null && lead!=='-'){ let n=1; while(th.lead[(s+n)%len]==='-' && n<12) n++; mFlute(lead,t,dt*n*.95,th.leadVol*d); }
  const root=N(th.bass[bar%th.bass.length]), ch=th.chord[bar%th.chord.length];
  if(inBar===0) mKoto(root+12,t,th.bassVol*d);
  const arp=[0,1,2,1,0,2,1,2][inBar]; if(inBar%2===0||taiko) mKoto(N(ch[arp])+12,t,th.chordVol*(inBar%2?.6:1)*d);
  if(taiko){ if(inBar===0||inBar===3||inBar===6) mKick(t,(inBar===0?.2:.12)*d); if(inBar===4) mNoise(t,.08,.03*d,3000,'bandpass'); }
  else { if(inBar===0&&bar%2===0) mKick(t,.06*d); if(s%64===0) mNote('sine',N('A6'),t,3.5,.007*d,.3); }
}""")
s = s.replace("/* ---------- music: synthesised dungeon-crawler chiptune (no audio files) ----------", "/* ---------- music: synthesised " + T['MUSIC_STYLE'] + " (no audio files) ----------")
s = s.replace("'crypt' = the base game (A minor, slow and creepy), 'raid' = bonus games (driving, harmonic minor).", T['MUSIC_NOTE'])
a = s.index('/* ---------- the hoard') if '/* ---------- the hoard' in s else s.index(KA)          # the sounds go just before the sequence module
s = s[:a] + T['SFX_INLINE'] + (HERE / T['MODULES']['sfx']).read_text(encoding='utf-8') + '\n' + s[a:]

# ---------- 5. text and identity ----------
must('<title>Goblin Vault Caper</title>', '<title>@@NAME@@</title>')
must('<h2 id="introTitle" class="sr-only">Goblin Vault Caper</h2>', '<h2 id="introTitle" class="sr-only">@@NAME@@</h2>')
must("<p class=\"introsub\">Send goblins into the dragon's vault and see what they bring back.</p>", '<p class="introsub">@@INTRO_SUB@@</p>')
s = re.sub(r'aria-label="Top-down vault room\. Each spin, the goblin attempts a heist\."', 'aria-label="@@SCENE_ARIA@@"', s)
if CARDS:
    must('<span>GOBLINS</span><select id="modePick" aria-label="Goblins per spin"><option value="1">1 Goblin</option><option value="2">2 Goblins</option><option value="3">3 Goblins</option><option value="5">5 Goblins</option><option value="10">10 Goblins</option><option value="B">Goblin Boost</option></select>',
         '<span>@@UNITS@@</span><select id="modePick" aria-label="@@Units@@ per spin"><option value="1">1 @@Unit@@</option><option value="2">2 @@Units@@</option><option value="3">3 @@Units@@</option><option value="5">5 @@Units@@</option><option value="10">10 @@Units@@</option></select>'
         '<select id="cardPick" data-kit-bet aria-label="Card type">' + ''.join('<option value="' + c + '">' + CARD_LABEL[c] + '</option>' for c in CARD_ROOMS) + '</select>')
else:
    must('<span>GOBLINS</span><select id="modePick" aria-label="Goblins per spin"><option value="1">1 Goblin</option><option value="2">2 Goblins</option><option value="3">3 Goblins</option><option value="5">5 Goblins</option><option value="10">10 Goblins</option><option value="B">Goblin Boost</option></select>',
         '<span>@@UNITS@@</span><select id="modePick" aria-label="@@Units@@ per spin"><option value="1">1 @@Unit@@</option><option value="2">2 @@Units@@</option><option value="3">3 @@Units@@</option><option value="5">5 @@Units@@</option><option value="10">10 @@Units@@</option><option value="B">@@Boost@@</option></select>')
s = re.sub(r'(<button id="buyBtn" class="game-icon" type="button" aria-label="Open bonus modes" title="Open bonus modes" >)<svg.*?</svg><span class="sr-only control-label">Open bonus modes</span>',
           r'\1<span class="bonus-word">BONUS</span>', s, count=1, flags=re.S)
must('</style>', '.operations #buyBtn,#buyBtn{width:auto!important;min-width:0;padding:0 12px}#buyBtn .bonus-word{font-family:"Press Start 2P",monospace;font-size:11px;letter-spacing:.04em;line-height:1}\n</style>')
s = re.sub(r'<p class="note" hidden>RTP 96\.70%.*?</p>', lambda _m: T['RULES_NOTE'], s, flags=re.S)
s = s.replace('--goblin:#7bc043; --goblin-d:#4e8a2a;', '--goblin:' + T['ACCENT'][0] + '; --goblin-d:' + T['ACCENT'][1] + ';')
s = s.replace('#b4e57f}', T['ACCENT'][2] + '}', 1)
s = s.replace('/* Desktop control bar: preserve the supplied Goblin Vault Caper reference composition. */', '/* Desktop control bar: the studio-standard composition. */')
s = s.replace('/* mini floating settings + goblin cycle button (small screens only) */', '/* mini floating settings + @@unit@@-count cycle button (small screens only) */')
s = s.replace('// seeded per book while a heist plays', '// seeded per book while a @@unit@@ plays').replace('// ambient only, never part of a heist', '// ambient only, never part of a @@unit@@')

# the win table, bonus info and rules
names = [w['name'] for w in CFG['winTypes']]; pays = [w['pays'] for w in CFG['winTypes']]; prizes = [w.get('prize') for w in CFG['winTypes']]
a = s.index('const PAYTABLE=['); b = s.index('];', a) + 2
s = s[:a] + 'const PAYTABLE=[' + ','.join("[%s,%s,%s]" % (json.dumps(n), json.dumps(p), json.dumps(z)) for n, p, z in zip(names, pays, prizes)) + '];' + s[b:]
a = s.index('const BUY_INFO={'); b = s.index('};', a) + 2
s = s[:a] + T['BUY_INFO'] + s[b:]
INFO = T['INFO']
# KR-16/KR-17: whatever the theme wrote, the rules page shows the kit's full disclaimer and controls guide
INFO, n_ctl = re.subn(r'<section id="infoControls">.*?</section>', '${StakeKit.controlsGuide(KIT_CONTROLS)}', INFO, flags=re.S)
INFO, n_disc = re.subn(r'<p class="disc">.*?</p>', '${StakeKit.disclaimerHtml()}', INFO, flags=re.S)
if 'StakeKit.controlsGuide(' not in INFO or 'StakeKit.disclaimerHtml(' not in INFO:
    j = INFO.rindex('`;')            # no section to replace: add them at the end of the page
    add_ctl = '' if 'StakeKit.controlsGuide(' in INFO else '\n  ${StakeKit.controlsGuide(KIT_CONTROLS)}'
    add_disc = '' if 'StakeKit.disclaimerHtml(' in INFO else '\n  <section><h3>DISCLAIMER</h3>${StakeKit.disclaimerHtml()}</section>'
    INFO = INFO[:j] + add_ctl + add_disc + INFO[j:]
swap_fn('function buildInfo(){', INFO)
a = s.index('const KIT_CONTROLS={'); b = s.index('};', a) + 2
s = s[:a] + T.get('CONTROLS', KIT_CONTROLS_DEFAULT) + s[b:]
# the title-screen badge: a row of prizes instead of goblins
i = s.index("[0,3,1,4,2].forEach((o,i)=>drawGoblin(newGob(")
j = s.index("finally { sx=keep; }", i)
s = s[:i] + "[" + ','.join(jsq(x) for x in T['BADGE']) + "].forEach((it,i)=>drawPrize(it,12+i*24,35,0)); } " + s[j:]
s = s.replace("['crypt','cellar','lair','throne'].forEach((th,i)=>setTimeout(()=>roomLayers(th),i*120))", "['crypt','cellar','lair','throne'].forEach((th,i)=>setTimeout(()=>roomLayers(th),i*120))")
s = s.replace('Open Goblin Vault Caper from the casino lobby','Open @@NAME@@ from the casino lobby')
s = s.replace('Base game = crypt; Vault Raid = cellar; Dragon Lair = lava cave; Royal Hoard = throne room',T['ROOMS_NOTE'])
s = s.replace("mxAmt.textContent='+'+money(round.bet*v);","mxAmt.textContent='+'+money(Math.round(round.bet*v*100)/100);")
s = s.replace("money(count.t===count.dur?count.to:v)","money(count.t===count.dur?count.to:Math.round(v*100)/100)")
s = s.replace("mxAmt.textContent='+'+money(win*e);","mxAmt.textContent='+'+money(Math.round(win*e*100)/100);")
s = s.replace("  try{ if(item) drawPrize(item,9,17,0); else { goldCoin(4,11); goldCoin(9,8); goldCoin(11,13); } } finally { sx=keep; }",
  "  try{ if(item){ const L=(typeof FISH_L!=='undefined'&&FISH_L[item])||20, sc=Math.min(2.4,32/(L/2+3)); sx.setTransform(sc,0,0,sc,18-9*sc,34-17*sc); drawPrize(item,9,17,0); sx.setTransform(1,0,0,1,0,0); } else { sx.setTransform(2,0,0,2,0,0); goldCoin(4,11); goldCoin(9,8); goldCoin(11,13); } } finally { sx=keep; }")
s = s.replace("const c=document.createElement('canvas'); c.width=18; c.height=20;","const c=document.createElement('canvas'); c.width=36; c.height=40;")
s = s.replace(".ico{width:27px;height:30px;",".ico{width:36px;height:40px;")
s = s.replace('.buycards{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:12px}','.buycards{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:12px}')
s = s.replace('.buycards{grid-template-columns:repeat(3,1fr)!important;','.buycards{grid-template-columns:repeat(4,1fr)!important;')
if CARDS:
    s = s.replace("$('modePick').addEventListener('change',()=>{if($('modePick').disabled)return;gang=$('modePick').value==='B'?'B':+$('modePick').value;displayedRound=null;updateUI();});",
      "function modeSwitch(){ displayedRound=null; updateUI(); const home=homeRoom(currentMode()); if(phase==='idle'&&roomTheme!==home){ transStart('wave','in',.45); setTimeout(()=>{ setRoom(home); musicTheme(home); transStart('wave','out',.7); },460); } else transStart(card!=='plain'?'goldschool':'school','sweep',1.1); sfx('@@MODE_SFX@@'); }\n"
      "$('modePick').addEventListener('change',()=>{ if($('modePick').disabled) return; gang=+$('modePick').value; modeSwitch(); });\n"
      "$('cardPick').addEventListener('change',()=>{ if($('cardPick').disabled) return; card=$('cardPick').value; if(!modeAvailable(currentMode())){ const g=Object.keys(CARD_MODES[card]).find(g=>modeAvailable(CARD_MODES[card][g])); if(g!==undefined) gang=+g; } modeSwitch(); });")
else:
    s = s.replace("$('modePick').addEventListener('change',()=>{if($('modePick').disabled)return;gang=$('modePick').value==='B'?'B':+$('modePick').value;displayedRound=null;updateUI();});",
      "$('modePick').addEventListener('change',()=>{if($('modePick').disabled)return;gang=$('modePick').value==='B'?'B':+$('modePick').value;displayedRound=null;updateUI(); const home=gang==='B'?'pavilion':'crypt'; if(phase==='idle'&&roomTheme!==home){ transStart('wave','in',.45); setTimeout(()=>{ setRoom(home); musicTheme(home); transStart('wave','out',.7); },460); } else transStart(gang==='B'?'goldschool':'school','sweep',1.1); sfx('@@MODE_SFX@@');});")
s = s.replace("  if(faded){ mx.fade=1; mx.fadeOut=true; }","  if(faded){ mx.fade=0; mx.fadeOut=false; transStart('wave','out',1.1); }",1)
s = s.replace("  if(roomTheme!=='crypt'){ setRoom('crypt'); faded=true; }","  { const home=" + ("homeRoom(R.mode)" if CARDS else "R.mode==='@@MP@@_boost'?'pavilion':'crypt'") + "; if(roomTheme!==home){ setRoom(home); faded=true; } }",1)
s = s.replace("  const next=()=>R.capped&&R.n>1?gangMax(R.n,m,win,finish):bw>=0?bigWin(bw,m,win,finish):finish();",
  "  const mt=R.capped?-1:milestoneTier(m);\n  const next=()=>R.capped&&R.n>1?gangMax(R.n,m,win,finish):mt>=0?milestoneWin(mt,m,win,finish):bw>=0?bigWin(bw,m,win,finish):finish();",1)
s = s.replace("  if(!(rs&&rs.trigger==='buy')) steps.push(...seqIntro(h.start));",
  "  const quick=n>=3&&!rs&&(tier==='loss'&&!(trapEv&&trapEv.tease)||tier==='handful'&&lootEv&&!lootEv.feature);\n  if(quick){ speedMul=Math.max(speedMul,userFast?4:1.7); play(seqQuick(tier,trapEv,lootEv,ui)); return; }\n  if(!(rs&&rs.trigger==='buy')) steps.push(...seqIntro(h.start));",1)
s = s.replace("if(i+1<n){ play([Wt(fade?1.2:.3), ...(fade?[]:[Do(()=>{ irisX=gob.x+6; irisY=gob.y-24; }), Tw(.2,k=>{ irisK=k; })]),",
  "if(i+1<n){ const qk=n>=3&&tier!=='vault'&&!rs; play([Wt(fade?1.2:qk?.08:.3), ...(fade||qk?[]:[Do(()=>{ irisX=gob.x+6; irisY=gob.y-24; }), Tw(.2,k=>{ irisK=k; })]),",1)
s = s.replace("const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;","let reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;",1)
# ---- music: a theme per landscape, extra instruments and drum styles ----
s = s.replace("const MUSIC={on:true", T['MUSIC_EXTRA'],1)
s = s.replace("function musicStep(th,i,t,dt){", """function mErhu(m,t,dur,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain(), o=a.createOscillator(), fl=a.createBiquadFilter(), lfo=a.createOscillator(), lg=a.createGain();
  o.type='sawtooth'; o.frequency.setValueAtTime(f*.97,t); o.frequency.exponentialRampToValueAtTime(f,t+.09); lfo.frequency.value=5.5; lg.gain.value=f*.012; lfo.connect(lg); lg.connect(o.frequency);
  fl.type='bandpass'; fl.frequency.value=f*2.2; fl.Q.value=1.4; g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(vol*1.4,t+.1); g.gain.setValueAtTime(vol*1.1,t+dur*.75); g.gain.exponentialRampToValueAtTime(.0001,t+dur);
  o.connect(fl); fl.connect(g); g.connect(MUSIC.bus); o.start(t); lfo.start(t); o.stop(t+dur+.05); lfo.stop(t+dur+.05); }
function mBell(m,t,dur,vol){ const a=AC, f=440*Math.pow(2,(m-69)/12), g=a.createGain(), o=a.createOscillator(), o2=a.createOscillator(), g2=a.createGain();
  o.type='sine'; o2.type='sine'; o.frequency.value=f; o2.frequency.value=f*2.76; g2.gain.value=.35; o2.connect(g2); g2.connect(g); o.connect(g);
  g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.0001,t+Math.max(.6,dur*1.5)); g.connect(MUSIC.bus); o.start(t); o2.start(t); o.stop(t+Math.max(.6,dur*1.5)+.05); o2.stop(t+Math.max(.6,dur*1.5)+.05); }
function musicStep(th,i,t,dt){""",1)
s = s.replace("mFlute(lead,t,dt*n*.95,th.leadVol*d); }","(th.inst==='erhu'?mErhu:th.inst==='bell'?mBell:mFlute)(lead,t,dt*n*.95,th.leadVol*d); if(th.inst2==='bell'&&inBar===0) mBell(lead+12,t,dt*2,th.leadVol*.45*d); }",1)
s = s.replace("ch=th.chord[bar%th.chord.length];","ch=th.chord?th.chord[bar%th.chord.length]:[root,root+7,root+12]; const nn=x=>typeof x==='number'?x:N(x);",1)
s = s.replace("mKoto(N(ch[arp])+12,t,","mKoto(nn(ch[arp])+12,t,",1)
s = s.replace("  else { if(inBar===0&&bar%2===0) mKick(t,.06*d); if(s%64===0) mNote('sine',N('A6'),t,3.5,.007*d,.3); }",
 "  else if(th.drums==='festival'){ if(inBar===0) mKick(t,.16*d); if(inBar%2===1) mNoise(t,.04,.04*d,4200,'highpass'); if(inBar===4) mNoise(t,.09,.05*d,1800,'bandpass'); if(s%32===0) mBell(N('C5'),t,1.6,.02*d); }\n  else if(th.drums==='storm'){ if(inBar===0||inBar===5) mKick(t,.24*d); if(inBar===2||inBar===7) mKick(t,.12*d); if(s%16===8) mNoise(t,.6,.025*d,220,'lowpass'); }\n  else { if(inBar===0&&bar%2===0) mKick(t,.06*d); if(s%64===0) mNote('sine',N('A6'),t,3.5,.007*d,.3); }",1)
s = s.replace("        if(MUSIC.theme==='crypt'){ MUSIC.tempo=MUSIC.tempoTarget=1; }","        if(!isBonusTheme(MUSIC.theme)){ MUSIC.tempo=MUSIC.tempoTarget=1; }",1)
s = s.replace("""  if(MUSIC.theme===name && !MUSIC.pending){ if(name==='raid') MUSIC.tempoTarget=1; return; }
  MUSIC.pending=(MUSIC.theme===name)?null:name; MUSIC.quick=name==='raid';
  if(name==='raid'){ MUSIC.tempoTarget=1; if(MUSIC.theme!=='raid') MUSIC.tempo=1; }""","""  if(!THEMES[name]) name='raid';
  if(MUSIC.theme===name && !MUSIC.pending){ if(isBonusTheme(name)) MUSIC.tempoTarget=1; return; }
  MUSIC.pending=(MUSIC.theme===name)?null:name; MUSIC.quick=isBonusTheme(name);
  if(isBonusTheme(name)){ MUSIC.tempoTarget=1; if(MUSIC.theme!==name) MUSIC.tempo=1; }""",1)
s = s.replace("function musicAccel(step=.04,cap=1.35){ if(MUSIC.theme==='raid'||MUSIC.pending==='raid')","function musicAccel(step=.04,cap=1.35){ if(isBonusTheme(MUSIC.theme)||(MUSIC.pending&&isBonusTheme(MUSIC.pending)))",1)
s = s.replace("  musicTheme('crypt'); musicDuck(1);\n  const R=round,","  musicTheme(" + ("round?homeRoom(round.mode):'crypt'" if CARDS else "round&&round.mode==='@@MP@@_boost'?'pavilion':'crypt'") + "); musicDuck(1);\n  const R=round,",1)
# ---- polish: line hint, catch value, cards, seasons UI, loading tips ----
s = s.replace("  const quick=n>=3&&!rs&&", "  lineHint={shadow:(tier==='armful'&&m>=15)||tier==='vault'||(!!rs&&rs.trigger!=='buy'), size:tier==='vault'||rs?58:36, near:tier==='loss'&&!(trapEv&&trapEv.tease)&&((h.start.seed>>>3)%7===0)}; catchX=lootEv?lootEv.amount/U:null; nextPrize=lootEv&&lootEv.feature&&lootEv.feature.kind==='map'?'@@MAP_ITEM@@':lootEv&&lootEv.variant!=='dragon'&&lootEv.variant!=='maxwin'?(lootEv.prize||null):(tier==='loss'&&!rs?LOSS_ITEM[(h.start.seed>>>5)%LOSS_ITEM.length]:null);\n  const quick=n>=3&&!rs&&",1)
s = s.replace('<p class="introsub">@@INTRO_SUB@@</p>', '<p class="introsub">@@INTRO_SUB@@</p><p class="introtip" id="introTip">@@INTRO_TIP@@</p>',1)
# ---- extras: menu buttons, Prize Collection + claw colour panels, toast, styles ----
s = s.replace('<span class="sr-only control-label">Game info</span></button>', '<span class="sr-only control-label">Game info</span></button><button id="journalBtn" class="game-icon" type="button" aria-label="@@COLLECTION@@" title="@@COLLECTION@@" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9h16v11H4z"/><path d="M12 9v11M4 9l2-4h12l2 4M9 5c0-2 3-2 3 4 0-6 3-6 3-4"/></svg><span class="sr-only control-label">@@COLLECTION@@</span></button><button id="lureBtn" class="game-icon" type="button" aria-label="@@SKINS@@" title="@@SKINS@@" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2v6M8 8h8v3H8zM9 11l-3 5 2 3M15 11l3 5-2 3"/></svg><span class="sr-only control-label">@@SKINS@@</span></button>',1)
PANELS = """<div class="buypanel" id="journalPanel" role="dialog" aria-modal="true" aria-labelledby="journalTitle" hidden>
  <div class="buybox infobox"><div class="buyhead"><span id="journalTitle">@@COLLECTION_UP@@</span><button id="journalClose" aria-label="Close">✕</button></div>
    <p class="jhead"><b id="journalCount"></b><span id="journalPB"></span></p><div id="journalGrid" class="jgrid"></div>
    <p class="note">@@COLLECTION_NOTE@@ The collection is saved on this device only and has no effect on wins.</p></div></div>
<div class="buypanel" id="lurePanel" role="dialog" aria-modal="true" aria-labelledby="lureTitle" hidden>
  <div class="buybox"><div class="buyhead"><span id="lureTitle">@@SKINS_UP@@</span><button id="lureClose" aria-label="Close">✕</button></div>
    <div id="lureGrid" class="lgrid"></div><h4 class="lsub">COMFORT</h4><button id="motionToggle" class="scard"></button><p class="note">@@SKINS_NOTE@@</p></div></div>
<div id="fishToast" class="fishtoast" hidden role="status" aria-live="polite"><span class="th"></span><span class="tb"></span></div>
<div id="bonusCard" class="bonuscard" hidden role="status" aria-live="polite"></div>
<div id="catchCard" class="catchcard" hidden role="status" aria-live="polite"></div>
"""
a = s.index('<div class="buypanel" id="infoPanel"')
s = s[:a] + PANELS + s[a:]
s = s.replace('</style>', """.jhead{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin:4px 0 10px;font-size:14px;color:#efe3c2}.jhead b{color:#ffd050}
.jgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.jcard{position:relative;background:#141018;border:1px solid #2e2636;padding:8px;display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center}
.jcard.got{border-color:#8a6a2a;background:#1c1610}.jcard .ico.sil{filter:brightness(0) opacity(.45)}.jn{font-size:12px;color:#efe3c2;letter-spacing:.04em}.jcard:not(.got) .jn{color:#6a6070}.js{font-size:11px;color:#b8a888}
.stamp{position:absolute;top:4px;right:6px;width:20px;height:20px;border:2px solid #c83a3a;border-radius:50%;color:#c83a3a;font-size:12px;line-height:16px;transform:rotate(-12deg)}
.lgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:8px}.lcard{display:flex;flex-direction:column;align-items:center;gap:6px;padding:10px;background:#141018;border:2px solid #2e2636;color:#efe3c2;font:inherit;font-size:12px;cursor:pointer}
.lcard img{width:56px;height:56px;image-rendering:pixelated}.lcard.on{border-color:#ffd050;background:#241c10}
.fishtoast{position:absolute;left:50%;top:12%;transform:translateX(-50%);z-index:40;background:#f6ead8;color:#121016;border:3px solid #121016;box-shadow:0 4px 0 #8a6a2a;padding:8px 14px;display:flex;flex-direction:column;align-items:center;pointer-events:none;font-family:"Press Start 2P",monospace}
.fishtoast[hidden]{display:none}.fishtoast .th{font-size:9px;color:#c83a3a;letter-spacing:.06em}.fishtoast .tb{font-size:12px;margin-top:4px}.fishtoast.pop{animation:toastpop .35s ease-out}
.bonuscard{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:39;min-width:min(420px,86vw);max-width:92vw;background:rgba(18,14,24,.94);border:3px solid #ffd050;box-shadow:0 0 0 3px #121016,0 6px 0 #8a6a2a;padding:16px 20px;color:#efe3c2;text-align:center;font-family:"VT323",monospace;pointer-events:none}
.bonuscard[hidden]{display:none}.bonuscard .bk{font-family:"Press Start 2P",monospace;font-size:10px;color:#ff9ec0;letter-spacing:.08em}.bonuscard .bt{font-family:"Press Start 2P",monospace;font-size:22px;color:#ffd050;margin:10px 0 8px;text-shadow:0 3px 0 #6a3a10}
.bonuscard p{font-size:20px;margin:6px 0 10px;line-height:1.15}.bonuscard .bn{font-family:"Press Start 2P",monospace;font-size:12px;color:#fff6d0;margin-top:6px}.bonuscard .bl{display:grid;grid-template-columns:repeat(2,1fr);gap:4px 14px;margin:10px 0;text-align:left}
.bonuscard .br{display:flex;align-items:center;gap:6px;font-size:18px}.bonuscard .br span{flex:1}.bonuscard .br b{color:#ffd050}.bonuscard.pop{animation:cardpop .35s ease-out}
@keyframes cardpop{0%{transform:translate(-50%,-50%) scale(.7);opacity:0}100%{transform:translate(-50%,-50%) scale(1);opacity:1}}
.catchcard{position:absolute;right:3%;top:56%;z-index:38;display:flex;align-items:center;gap:10px;background:#f6ead8;color:#121016;border:3px solid #121016;box-shadow:0 4px 0 #8a6a2a;padding:8px 12px;pointer-events:none;font-family:"VT323",monospace}
.catchcard[hidden]{display:none}.catchcard img{width:64px;height:72px;image-rendering:pixelated}.catchcard .cn{font-family:"Press Start 2P",monospace;font-size:10px}.catchcard .cs{font-size:20px;margin-top:4px}.catchcard .new{background:#c83a3a;color:#fff;padding:1px 4px;font-size:8px}
.catchcard.pop{animation:ccpop .3s ease-out}@keyframes ccpop{0%{transform:translateX(30px);opacity:0}100%{transform:none;opacity:1}}
.lsub{font-family:"Press Start 2P",monospace;font-size:10px;color:#ffd050;margin:14px 0 6px}.sgrid{display:flex;flex-wrap:wrap;gap:6px}.scard{background:#141018;border:2px solid #2e2636;color:#efe3c2;font:inherit;font-size:13px;padding:8px 10px;cursor:pointer}.scard.on{border-color:#ffd050;background:#241c10}
.introtip{font-family:"VT323",monospace;font-size:18px;color:#c8b888;margin:6px 0 0;min-height:22px}
@keyframes toastpop{0%{transform:translateX(-50%) scale(.6);opacity:0}70%{transform:translateX(-50%) scale(1.08);opacity:1}100%{transform:translateX(-50%) scale(1)}}
</style>""",1)
s = s.replace("$('infoBtn').addEventListener('click',", """$('journalBtn').addEventListener('click',()=>{ closeMenu(); buildJournal(); $('journalPanel').hidden=false; $('journalClose').focus(); });
$('journalClose').addEventListener('click',()=>{ $('journalPanel').hidden=true; $('journalBtn').focus(); });
$('journalPanel').addEventListener('keydown',e=>{ if(e.key==='Escape'){ $('journalPanel').hidden=true; $('journalBtn').focus(); } });
$('lureBtn').addEventListener('click',()=>{ closeMenu(); buildLures(); $('lurePanel').hidden=false; $('lureClose').focus(); });
$('lureClose').addEventListener('click',()=>{ $('lurePanel').hidden=true; $('lureBtn').focus(); });
$('lurePanel').addEventListener('keydown',e=>{ if(e.key==='Escape'){ $('lurePanel').hidden=true; $('lureBtn').focus(); } });
$('infoBtn').addEventListener('click',""",1)
# ---------- v8: live WIN readout, overlays inside the scene frame, pixel-styled grabs picker ----------
must("if(count){ count.t=Math.min(count.dur,count.t+sdt);const v=count.to*count.t/count.dur;bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); }",
     "if(count){ count.t=Math.min(count.dur,count.t+sdt);const v=count.to*count.t/count.dur;bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); if(round&&!round.cine) liveWin(round.bet*round.run/U+(count.t===count.dur?count.to:v)); }")
# (bonus grabs no longer move WIN: the bin is at risk until banked)
must("  gob.x=HOME.x; gob.y=HOME.y; gob.facing='right';\n  const m=h.amount/U, tier=tierOf(m), win=round.bet*m;",
     "  gob.x=HOME.x; gob.y=HOME.y; gob.facing='right';\n  if(i===0){ lastWin=0; $('stripWin').textContent=money(0); $('winStrip').classList.remove('won'); }\n  const m=h.amount/U, tier=tierOf(m), win=round.bet*m;")
must("function endRound(faded){", """function liveWin(v){ if(!round) return; v=Math.min(v,round.bet*round.pay/U); $('stripWin').textContent=money(Math.round(v*100)/100); $('winStrip').classList.toggle('won',v>0); }
function endRound(faded){""")
s = s.replace('</style>', """#modePick{appearance:none;-webkit-appearance:none;border-radius:0;background:#1a1420 url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6'%3E%3Cpath d='M0 0h10L5 6z' fill='%23f2c14e'/%3E%3C/svg%3E") no-repeat right 9px center;border:2px solid #b8862b;box-shadow:0 3px 0 #000;color:#f2c14e;font-family:"Press Start 2P",monospace;font-size:10px;padding:9px 28px 9px 10px;cursor:pointer}
#modePick:hover,#modePick:focus-visible{border-color:#f2c14e;outline:none;background-color:#241a2a}
#modePick option{background:#1a1420;color:#efe3c2}
.mode-price{font-family:"Press Start 2P",monospace!important;font-size:9px!important;color:#c8b888!important;letter-spacing:.04em}
.catchcard{right:2%!important;top:auto!important;bottom:5%}.catchcard .new.pb{background:#2a8a3a}.catchcard .cj{font-family:"Press Start 2P",monospace;font-size:8px;color:#8a6a2a;margin-top:4px}
@media (max-width:700px){.catchcard{gap:6px;padding:5px 8px}.catchcard img{width:40px;height:44px}.catchcard .cn{font-size:8px}.catchcard .cs{font-size:16px}}
</style>""", 1)
s = s.replace("$('infoBtn').addEventListener('click',", "for(const id of ['catchCard','fishToast','bonusCard']){ const e=$(id); if(e&&$('sceneBox')) $('sceneBox').appendChild(e); }\n$('infoBtn').addEventListener('click',", 1)
# ---------- v8: portrait phones get the logo on top and a full-width scene ----------
must('<div class="scene" id="sceneBox">','<img class="plogo" src="assets/game-logo.png" alt="@@NAME@@"><div class="scene" id="sceneBox">')
must("const sh=(operations?operations.offsetHeight+10:0)+(!message.hidden?message.offsetHeight+8:0);",
     "const lg=document.querySelector('.plogo'), sh=(operations?operations.offsetHeight+10:0)+(!message.hidden?message.offsetHeight+8:0)+(lg&&lg.offsetParent?lg.offsetHeight+10:0);")
must("const st=$('stage'), r=st.getBoundingClientRect(), pad=Math.min(16,r.width*.02)","const st=$('stage'), r=st.getBoundingClientRect(), pad=(innerHeight>innerWidth&&innerWidth<=760)?0:Math.min(16,r.width*.02)")
s = s.replace('</style>', """.plogo{display:none}
@media (orientation:portrait) and (max-width:760px){.plogo{display:block;width:min(84vw,340px);height:auto;image-rendering:pixelated;filter:drop-shadow(0 4px 0 #100b17);flex-shrink:0}.stage{padding-left:0!important;padding-right:0!important}.operations{flex-wrap:wrap;row-gap:6px}.mode-price{order:3;flex-basis:100%;text-align:center}}
</style>""", 1)
# ---------- v8b: review fixes: max-win takeover is clean and counts into WIN, portrait crop, grab row ----------
must("maxStart:()=>{ round.cine=true; musicDuck(.25); bannerEl.hidden=true;", "maxStart:()=>{ round.cine=true; musicDuck(.25); bannerEl.hidden=true; hudEl.hidden=true; bubbles.length=0;")
must("      mxMult.textContent='x'+(v>=10?Math.round(v).toLocaleString():v.toFixed(1));\n      mxAmt.textContent='+'+money(Math.round(round.bet*v*100)/100);",
     "      const vs=v>=10?Math.round(v):Math.round(v*10)/10; mxMult.textContent='x'+(v>=10?vs.toLocaleString():vs.toFixed(1));\n      mxAmt.textContent='+'+money(Math.round(round.bet*vs*100)/100); liveWin(round.bet*(round.run/U+vs));")
must("<li>MAX WIN ×25,000</li><li>3 BONUS GAMES</li><li>RTP 96.70%</li>", "<li>MAX WIN ×" + CAPTXT + "</li><li>" + str(len(BUYN)) + " BONUS GAMES</li><li>RTP " + RTPTXT + "</li>")
must("  const b=$('sceneBox'); b.style.width=Math.floor(192*u)+'px'; b.style.height=Math.floor(112*u)+'px';",
"""  const b=$('sceneBox'), cv=$('scene'), port=innerHeight>innerWidth&&innerWidth<=760;
  if(port){ const bw=Math.floor(r.width), bh=Math.floor(Math.min(r.height-sh-pad*2,bw/1.42)), sc=bh/112, cw=192*sc, off=Math.max(0,(cw-bw)*.3);
    b.style.width=bw+'px'; b.style.height=bh+'px'; b.style.overflow='hidden'; cv.style.width=cw+'px'; cv.style.height=bh+'px'; cv.style.marginLeft=(-off)+'px'; cv.style.maxWidth='none';
    VIEW.x0=off/sc; VIEW.x1=Math.min(192,(off+bw)/sc); }
  else { b.style.width=Math.floor(192*u)+'px'; b.style.height=Math.floor(112*u)+'px'; b.style.overflow=''; cv.style.width=''; cv.style.height=''; cv.style.marginLeft=''; cv.style.maxWidth=''; VIEW.x0=0; VIEW.x1=192; }""")
s = s.replace('</style>', """.mode-control>span{display:none}
.mode-price{display:inline-block;min-width:21ch;text-align:left}
#buyBtn:disabled{opacity:.38;filter:grayscale(.6)}
.stage::before{opacity:.18!important;filter:brightness(.5) blur(6px)!important;transform:scale(1.06)}
@media (orientation:portrait) and (max-width:760px){.mode-price{min-width:0;text-align:center}.plogo{width:min(70vw,290px)}}
</style>""", 1)
# ---------- v8c: second review: meter chip, max-win plate, money on every climb, live WIN in bonuses ----------
must('''      <div class="maxfx" id="maxfx" hidden aria-live="polite">
        <div class="mx-tier" id="mxTier"></div>
        <div class="mx-mult" id="mxMult"></div>
        <div class="mx-amt" id="mxAmt"></div>
      </div>''', '''      <div class="meterchip" id="meterChip" hidden aria-live="polite"></div>
      <div class="maxfx" id="maxfx" hidden aria-live="polite"><div class="mx-plate">
        <div class="mx-tier" id="mxTier"></div>
        <div class="mx-mult" id="mxMult"></div>
        <div class="mx-amt" id="mxAmt"></div>
      </div></div>''')
must("    showMult:v=>{ if(isMax) return; showBanner('climb',pre+'GOT ONE!',fmtX(v/U),''); },",
     "    showMult:v=>{ if(isMax) return; showBanner('climb',pre+'GOT ONE!',fmtX(v/U),'+'+money(Math.round(round.bet*v/U*100)/100)); },")
must("    raidHud:(a,b)=>{ hud((n>1?'C'+(i+1)+' · ':'')+a,b);",
     "    raidHud:(a,b)=>{ { const mt=/TOTAL x([\\d,.]+)/.exec(b); if(mt) liveWin(round.bet*(round.run/U+parseFloat(mt[1].replace(/,/g,'')))); } hud((n>1?'C'+(i+1)+' · ':'')+a,b);")
for o, nw in (('1 @@Unit@@', '1 @@UNIT@@'), ('2 @@Units@@', '2 @@UNITS@@'), ('3 @@Units@@', '3 @@UNITS@@'), ('5 @@Units@@', '5 @@UNITS@@'), ('10 @@Units@@', '10 @@UNITS@@')) + (() if CARDS else (('@@Boost@@', '@@BOOST@@'),)):
    must('>' + o + '</option>', '>' + nw + '</option>')
s = s.replace('</style>', """.meterchip{position:absolute;right:calc(var(--u)*2.5px);top:calc(var(--u)*2.5px);z-index:12;display:grid;grid-template-columns:auto auto;align-items:center;gap:calc(var(--u)*.8px) calc(var(--u)*2.5px);background:rgba(14,10,20,.86);border:2px solid var(--mc,#f2c14e);box-shadow:0 0 0 2px #121016;padding:calc(var(--u)*1.4px) calc(var(--u)*2.4px);font-family:"Press Start 2P",monospace;pointer-events:none}
.meterchip[hidden]{display:none}.meterchip .ml{font-size:max(7px,calc(var(--u)*2.6px));color:#efe3c2;letter-spacing:.04em}.meterchip b{font-size:max(10px,calc(var(--u)*4.2px));color:var(--mc,#f2c14e);text-align:right}
.meterchip .mp{grid-column:1/-1;display:flex;gap:calc(var(--u)*.6px)}.meterchip .mp i{flex:1;min-width:4px;height:max(4px,calc(var(--u)*1.6px));background:#2a2230;box-shadow:inset 0 0 0 1px #000}.meterchip .mp i.on{background:var(--mc,#f2c14e)}
.meterchip .mh{grid-column:1/-1;font-size:max(6px,calc(var(--u)*2px));color:#c8b888}.meterchip.bump{animation:chipbump .3s ease-out}@keyframes chipbump{0%{transform:scale(1.12)}100%{transform:scale(1)}}
.mx-plate{display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*1.6px);background:rgba(10,8,18,.78);border:3px solid #f2c14e;box-shadow:0 0 0 3px #121016,0 0 calc(var(--u)*14px) rgba(242,193,78,.55);padding:calc(var(--u)*4px) calc(var(--u)*9px)}
.mx-amt{font-family:'Press Start 2P',monospace!important;font-size:max(14px,calc(var(--u)*6.6px))!important}
.mx-mult{color:#fff6d0!important}
.introbox p{text-wrap:balance}
@media (orientation:portrait) and (max-width:760px){.catchcard{transform-origin:right bottom;scale:.72}.meterchip .mh{display:none}}
</style>""", 1)
# portrait rail of the biggest catches
must('<button id="gangCycle" hidden></button></div>', '<button id="gangCycle" hidden></button></div><div class="catchrail" id="catchRail" aria-label="@@RAIL_ARIA@@"></div>')
must("const lg=document.querySelector('.plogo'), sh=", "const rl=$('catchRail'), lg=document.querySelector('.plogo'), sh=(rl&&rl.offsetParent?rl.offsetHeight+10:0)+")
s = s.replace("$('infoBtn').addEventListener('click',", "try{ buildRail(); }catch(e){}\n$('infoBtn').addEventListener('click',", 1)
s = s.replace('</style>', """.catchrail{display:none}
@media (orientation:portrait) and (max-width:760px) and (min-height:640px){.catchrail{display:block;width:calc(100% - 16px);max-width:420px;background:rgba(14,10,20,.7);border:2px solid #3a2e44;padding:8px 6px 6px;flex-shrink:0}
.catchrail .rt{font-family:"Press Start 2P",monospace;font-size:8px;color:#f2c14e;text-align:center;letter-spacing:.08em;margin-bottom:6px}
.catchrail .rr{display:grid;grid-template-columns:repeat(5,1fr);gap:4px}.catchrail .ri{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0}
.catchrail img{width:54px;height:36px;object-fit:contain;image-rendering:pixelated}.catchrail span{font-family:"VT323",monospace;font-size:14px;color:#c8b888;text-align:center;line-height:1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.catchrail b{font-family:"Press Start 2P",monospace;font-size:7px;color:#efe3c2}}
</style>""", 1)
# ---------- v8d: third review ----------
# WIN follows every paid moment; the capped total waits for the max-win reveal
must("    showMult:v=>{ if(isMax) return; showBanner('climb',pre+'GOT ONE!',fmtX(v/U),'+'+money(Math.round(round.bet*v/U*100)/100)); },",
     "    showMult:v=>{ if(isMax) return; showBanner('climb'+(v/U<20?' bsmall':''),pre+'GOT ONE!',fmtX(v/U),'+'+money(Math.round(round.bet*v/U*100)/100)); liveWin(round.bet*(round.run+v)/U); },")
must("{ const mt=/TOTAL x([\\d,.]+)/.exec(b); if(mt) liveWin(round.bet*(round.run/U+parseFloat(mt[1].replace(/,/g,'')))); } ", "")   # the basket is at risk until banked, so WIN waits
must("      showBanner(tier==='vault'||rs?'vault':'',pre+cap,fmtX(m),'+0');", "      showBanner(tier==='vault'||rs?'vault':tier==='handful'?'bsmall':'',pre+cap,fmtX(m),'+0');")
# the max win gets its own plate, caption and fisherman reaction
must('''        <div class="mx-amt" id="mxAmt"></div>
      </div></div>''', '''        <div class="mx-amt" id="mxAmt"></div>
        <div class="mx-sub" id="mxSub"></div>
      </div></div>''')
must("hudEl.hidden=true; bubbles.length=0;", "hudEl.hidden=true; bubbles.length=0; maxEl.classList.remove('ismax'); $('mxSub').textContent='';")
must("      if(idx!==maxIdx){ maxIdx=idx; mxTier.textContent=pre+ladder[idx][0];",
     "      if(idx!==maxIdx){ maxIdx=idx; mxTier.textContent=pre+ladder[idx][0]; if(ladder[idx][0]==='MAX WIN'){ requestAnimationFrame(()=>maxEl.classList.add('ismax')); $('mxSub').textContent=isMax?'@@MAX_SUB@@':'@@MAX_SUB_BONUS@@'; gob.crown=true; gob.mood='happy'; }")
must("      const c=Math.floor(k*12); if(c!==maxCas && k<.95){ maxCas=c; sfx('cascade'); }",
     "      const c=Math.floor(k*12); if(c!==maxCas && k<.95){ maxCas=c; sfx('cascade'); if(maxEl.classList.contains('ismax')) hop(); }")
# portrait: the bonus HUD and meter dock in a rail above the scene
must('<img class="plogo" src="assets/game-logo.png" alt="@@NAME@@">', '<img class="plogo" src="assets/game-logo.png" alt="@@NAME@@"><div class="hudrail" id="hudRail"></div>')
must("const rl=$('catchRail'), lg=document.querySelector('.plogo'), sh=(rl&&rl.offsetParent?rl.offsetHeight+10:0)+",
     "const port0=innerHeight>innerWidth&&innerWidth<=760, hr=$('hudRail'); if(hr){ const box=$('sceneBox'); for(const id of ['hud','meterChip']){ const e=$(id); if(!e) continue; if(port0&&e.parentElement!==hr) hr.appendChild(e); else if(!port0&&e.parentElement!==box) box.appendChild(e); } }\n  const rl=$('catchRail'), lg=document.querySelector('.plogo'), sh=(hr&&hr.offsetParent?hr.offsetHeight+8:0)+(rl&&rl.offsetParent&&!rl.classList.contains('side')?rl.offsetHeight+10:0)+")
must("  fitBar();\n  document.documentElement.style.setProperty('--u',u.toFixed(3));",
     "  { const rl2=$('catchRail'); if(rl2) rl2.classList.toggle('side',!port&&(r.width-192*u)/2>=134&&r.height>=420); }\n  fitBar();\n  document.documentElement.style.setProperty('--u',u.toFixed(3));")
s = s.replace('</style>', """.banner.bsmall{transform:scale(.7);transform-origin:right center}
.banner .amt{font-family:'Press Start 2P',monospace!important;font-size:max(9px,calc(var(--u)*3.6px))!important;margin-top:calc(var(--u)*2px)!important}
.catchcard .cs{font-family:"Press Start 2P",monospace;font-size:9px!important;margin-top:6px!important}
.mx-sub{font-family:'Press Start 2P',monospace;font-size:max(7px,calc(var(--u)*2.6px));color:#ffd8a0;letter-spacing:.1em}.mx-sub:empty{display:none}
.maxfx.ismax .mx-plate{border-width:4px;border-color:#fff6c8;background:radial-gradient(ellipse at center,rgba(70,40,8,.92),rgba(14,8,4,.9));box-shadow:0 0 0 4px #121016,0 0 0 8px #b8862b,0 0 calc(var(--u)*30px) rgba(255,214,96,.85);padding:calc(var(--u)*6px) calc(var(--u)*12px);animation:maxplate .6s ease-out}
.maxfx.ismax .mx-tier{font-size:max(18px,calc(var(--u)*12px));color:#fff;text-shadow:0 3px 0 #e0a030,0 6px 0 #6a3a10,0 0 30px #ffd050}
@keyframes maxplate{0%{transform:scale(.6) rotate(-2deg);opacity:0}70%{transform:scale(1.08)}100%{transform:scale(1)}}
.mode-price{color:#efe3c2!important;font-size:10px!important}
.hudrail{display:none}
@media (orientation:portrait) and (max-width:760px){.hudrail{display:flex;width:calc(100% - 12px);min-height:44px;gap:6px;align-items:stretch;justify-content:space-between;flex-shrink:0}
.hudrail .hud{position:static;transform:none;font-size:9px;line-height:1.8;flex:1;min-width:0;white-space:normal;border-width:2px;padding:6px 8px}.hudrail .meterchip{position:static;flex:0 0 auto}.hudrail .meterchip .ml{font-size:8px}.hudrail .meterchip b{font-size:12px}
.plogo{width:min(56vw,230px)!important}}
@media (orientation:landscape){.catchrail.side{display:block;position:absolute;left:12px;top:50%;transform:translateY(-50%);width:118px;background:rgba(14,10,20,.78);border:2px solid #3a2e44;padding:10px 8px;z-index:2}
.catchrail.side .rt{font-family:"Press Start 2P",monospace;font-size:8px;color:#f2c14e;text-align:center;letter-spacing:.06em;margin-bottom:10px;line-height:1.6}
.catchrail.side .rr{display:flex;flex-direction:column;gap:10px}.catchrail.side .ri{display:flex;flex-direction:column;align-items:center;gap:3px}
.catchrail.side img{width:72px;height:40px;object-fit:contain;image-rendering:pixelated}.catchrail.side span{font-family:"Press Start 2P",monospace;font-size:7px;color:#c8b888}.catchrail.side b{font-family:"Press Start 2P",monospace;font-size:9px;color:#efe3c2}}
</style>""", 1)
# ---------- v8e: fourth review ----------
# small wins float a "+x2" over the catch instead of opening a big box
must("      showBanner(tier==='vault'||rs?'vault':tier==='handful'?'bsmall':'',pre+cap,fmtX(m),'+0');",
     "      showBanner(tier==='vault'||rs?'vault':tier==='handful'?'bsmall':'',pre+cap,fmtX(m),'+0'); if(tier==='handful') parts.push({t:'txt',text:'+'+fmtX(m),x:gob.x+6,y:gob.y-50,vx:0,vy:0,life:1.4,max:1.4});")
# the max-win plate grows with each tier: big, mega, epic, max
must("      if(idx!==maxIdx){ maxIdx=idx; mxTier.textContent=pre+ladder[idx][0];", "      if(idx!==maxIdx){ maxIdx=idx; mxTier.textContent=pre+ladder[idx][0]; maxEl.dataset.tier=ST.indexOf(ladder[idx]);")
# cost shown once: the dropdown says how many casts, the label says the price (or the bonus name)
must("  $('modePrice').textContent=modeName(shown?shown.mode:currentMode())+' · '+money(bet*cost);",
     "  { const mn=shown?shown.mode:currentMode(); $('modePrice').textContent=(BUYS.some(q=>q.name===mn)?modeName(mn)+' · ':'COST ')+money(bet*cost); }")
# the desktop catches panel hangs off the frame's left edge, aligned with its top
must("  { const rl2=$('catchRail'); if(rl2) rl2.classList.toggle('side',!port&&(r.width-192*u)/2>=134&&r.height>=420); }",
     "  { const rl2=$('catchRail'); if(rl2){ const side=!port&&(r.width-192*u)/2>=142&&r.height>=420; rl2.classList.toggle('side',side); if(side){ const sb=b.getBoundingClientRect(), so=st.getBoundingClientRect(); rl2.style.left=Math.round(sb.left-so.left-rl2.offsetWidth-12)+'px'; rl2.style.top=Math.round(sb.top-so.top)+'px'; rl2.style.height=Math.round(sb.height)+'px'; } else { rl2.style.left=rl2.style.top=rl2.style.height=''; } } }")
# portrait: a taller scene (crop 21 game px left, keep everything up to x172), smaller logo
must("bh=Math.floor(Math.min(r.height-sh-pad*2,bw/1.42)), sc=bh/112, cw=192*sc, off=Math.max(0,(cw-bw)*.3);",
     "bh=Math.floor(Math.min(r.height-sh-pad*2,bw/1.15)), sc=bh/112, cw=192*sc, off=0; PV.on=true; PV.sc=sc; PV.vis=bw/sc; PV.max=Math.max(0,192-PV.vis);")
must("cv.style.marginLeft=(-off)+'px'; cv.style.maxWidth='none';\n    VIEW.x0=off/sc; VIEW.x1=Math.min(192,(off+bw)/sc); }",
     "cv.style.marginLeft='0px'; cv.style.maxWidth='none'; panTick(); }")
must("cv.style.marginLeft=''; cv.style.maxWidth=''; VIEW.x0=0; VIEW.x1=192; }", "cv.style.marginLeft=''; cv.style.maxWidth=''; cv.style.transform=''; PV.on=false; VIEW.x0=0; VIEW.x1=192; }")
s = s.replace('</style>', """.maxfx[data-tier="0"] .mx-plate{transform:scale(.82)}.maxfx[data-tier="1"] .mx-plate{transform:scale(.94);border-color:#ffb060}.maxfx[data-tier="2"] .mx-plate{transform:scale(1.06);border-color:#ff7aa8;box-shadow:0 0 0 3px #121016,0 0 calc(var(--u)*20px) rgba(255,122,168,.6)}
.maxfx[data-tier="1"] .mx-tier{color:#ffd8a0}.maxfx[data-tier="2"] .mx-tier{color:#ffc8e0;font-size:max(16px,calc(var(--u)*10.6px))}
.mx-plate{transition:transform .35s cubic-bezier(.2,1.6,.4,1)}
.catchrail.side{transform:none!important;display:flex!important;flex-direction:column;justify-content:space-between;border:2px solid #65506d!important;box-shadow:0 0 0 3px #24172e,0 0 0 5px #a5834b;background:rgba(18,12,24,.9)!important}
.catchrail.side .rr{flex:1;justify-content:space-around}
.catchrail.side img{width:84px!important;height:46px!important}.catchrail.side span{font-size:8px!important}.catchrail.side b{font-size:10px!important;color:#ffd050!important}
.mode-price{min-width:27ch!important;text-align:center!important}
@media (orientation:portrait) and (max-width:760px){.plogo{width:min(46vw,190px)!important}.mode-price{min-width:0!important}}
</style>""", 1)
# ---------- v8f: fifth review ----------
must('<div class="catchrail" id="catchRail" aria-label="@@RAIL_ARIA@@"></div>', '<div class="catchrail" id="catchRail" aria-label="@@RAIL_ARIA@@"></div><div class="pondpanel" id="pondPanel" aria-label="@@PANEL_ARIA@@"></div>')
s = s.replace("try{ buildRail(); }catch(e){}", "try{ buildRail(); buildPondPanel(); }catch(e){}", 1)
must("rl2.style.left=Math.round(sb.left-so.left-rl2.offsetWidth-12)+'px'; rl2.style.top=Math.round(sb.top-so.top)+'px'; rl2.style.height=Math.round(sb.height)+'px'; } else { rl2.style.left=rl2.style.top=rl2.style.height=''; } } }",
     "rl2.style.left=Math.round(sb.left-so.left-rl2.offsetWidth-12)+'px'; rl2.style.top=Math.round(sb.top-so.top)+'px'; rl2.style.height=Math.round(sb.height)+'px'; } else { rl2.style.left=rl2.style.top=rl2.style.height=''; }\n    const pp=$('pondPanel'); if(pp){ pp.classList.toggle('side',side); if(side){ const sb=b.getBoundingClientRect(), so=st.getBoundingClientRect(); pp.style.left=Math.round(sb.right-so.left+12)+'px'; pp.style.top=Math.round(sb.top-so.top)+'px'; pp.style.height=Math.round(sb.height)+'px'; } } } }")
s = s.replace('</style>', """.pondpanel{display:none}
.pondpanel.side{display:flex;flex-direction:column;justify-content:space-between;position:absolute;width:118px;padding:10px 8px;z-index:2;background:rgba(18,12,24,.9);border:2px solid #65506d;box-shadow:0 0 0 3px #24172e,0 0 0 5px #a5834b;font-family:"Press Start 2P",monospace;color:#efe3c2}
.pondpanel .rt{font-size:8px;color:#f2c14e;text-align:center;letter-spacing:.06em}
.pondpanel .pp{display:flex;flex-direction:column;align-items:center;gap:6px;text-align:center}.pondpanel .pp span{font-size:7px;color:#c8b888}.pondpanel .pp b{font-size:10px;color:#ffd050}
.pondpanel .pp em{font-style:normal;font-size:6px;color:#efe3c2;line-height:1.5}.pondpanel .pp i{display:block;width:100%;height:6px;background:linear-gradient(90deg,#ffd050 var(--p),#2a2230 var(--p));box-shadow:inset 0 0 0 1px #000}
.pondpanel .pp img{width:84px;height:46px;object-fit:contain;image-rendering:pixelated}.pondpanel .rc{display:grid;grid-template-columns:repeat(2,1fr);gap:4px}.pondpanel .rc img{width:46px;height:28px}
.introbox p,.bonuscard p{font-family:"Press Start 2P",monospace!important;font-size:10px!important;line-height:1.7!important}
.catchrail span{font-family:"Press Start 2P",monospace!important;font-size:6px!important;line-height:1.4!important}
.catchcard{font-family:"Press Start 2P",monospace!important}
#buyBtn:disabled{opacity:.6!important;filter:grayscale(.4)!important}
#modePick{border-color:#d8a840!important;color:#ffd060!important}
</style>""", 1)
# ---------- v8g: sixth review ----------
must("if(tier==='handful') parts.push({t:'txt',text:'+'+fmtX(m),x:gob.x+6,y:gob.y-50,vx:0,vy:0,life:1.4,max:1.4});",
     "if(tier==='handful') parts.push({t:'txt',text:'+'+fmtX(m)+' '+String((lootEv&&lootEv.winType)||'').split(' ').slice(-1)[0],x:Math.max(VIEW.x0+30,Math.min(VIEW.x1-30,gob.x+8)),y:gob.y-52,vx:0,vy:0,life:2.4,max:2.4});")
must("    raidHud:(a,b)=>{ ", "    raidHud:(a,b)=>{ if(/^@@POT@@ x/.test(b)&&!/AT RISK/.test(b)) b+=' · AT RISK'; ")
must("bh=Math.floor(Math.min(r.height-sh-pad*2,bw/1.15)), sc=bh/112,", "bh=Math.floor(Math.min(r.height-sh-pad*2,bw/((roomTheme==='crypt'||roomTheme==='pavilion')?1.0:1.32))), sc=bh/112,")
s = s.replace('</style>', """.mx-plate{background:rgba(10,8,18,.96)!important}
.operations #buyBtn:not(:disabled){background:linear-gradient(#ffd866,#e0a030)!important;border-color:#fff1a8!important;color:#2a1608!important;box-shadow:0 3px 0 #7a4a10,0 0 14px rgba(255,208,80,.45)!important}
.operations #buyBtn:not(:disabled):hover{filter:brightness(1.08)}
#modePick{background-color:#2a1c34!important;box-shadow:0 3px 0 #000,inset 0 1px 0 rgba(255,255,255,.12)!important}
.catchcard{background:#141018!important;color:#efe3c2!important;border:2px solid #f2c14e!important;box-shadow:0 0 0 2px #121016,0 4px 0 #000!important}.catchcard .cn{color:#ffd050}.catchcard .cj{color:#c8b888!important}
.catchrail.side img{width:100px!important;height:54px!important}.catchrail.side span{font-size:8px!important}.catchrail.side b{font-size:11px!important}.catchrail.side .rt{font-size:9px!important}
.pondpanel .rt{font-size:9px!important}.pondpanel .pp span{font-size:8px!important}.pondpanel .pp b{font-size:11px!important}.pondpanel .pp em{font-size:7px!important}
.pondpanel .rc{display:flex!important;flex-direction:column;gap:6px}.pondpanel .rci{display:flex;align-items:center;gap:4px;justify-content:space-between}.pondpanel .rci img{width:52px!important;height:30px!important}.pondpanel .rci b{font-size:8px!important;color:#efe3c2!important}
@media (orientation:portrait) and (max-width:760px){.plogo{width:min(40vw,160px)!important}.catchrail{padding:5px 4px 4px!important}.catchrail .rt{display:none}.catchrail img{width:40px!important;height:24px!important}.catchrail span{display:none}.catchrail b{font-size:7px!important}}
</style>""", 1)
# ---------- v8h: seventh review ----------
must("  bTier.textContent=tier; bMult.textContent=mult; bAmt.textContent=amt;", "  bTier.textContent=tier; bMult.textContent=mult; bAmt.textContent=amt; { const jt=bannerEl.querySelector('.jtag'); if(jt) jt.remove(); }")
# phones: the scene takes all the free height (camera pans inside it); HUD stays on the sky
must("bh=Math.floor(Math.min(r.height-sh-pad*2,bw/((roomTheme==='crypt'||roomTheme==='pavilion')?1.0:1.32))), sc=bh/112,",
     "bh=Math.floor(Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.86))), sc=bh/112,")
must("const port0=innerHeight>innerWidth&&innerWidth<=760, hr=$('hudRail');", "const port0=false, hr=$('hudRail');")
# each win tier escalates: colour, size, camera push-in and a shake
must("maxEl.dataset.tier=ST.indexOf(ladder[idx]);", "maxEl.dataset.tier=ST.indexOf(ladder[idx]); { const ti=ST.indexOf(ladder[idx]); if(ti>=1){ cam.tz=1+.06*ti; cam.fx=gob.x+30; cam.fy=gob.y-30; cam.hold=1.2; shake(.4+.2*ti,1+ti); gob.mood='happy'; hop(); } }")
s = s.replace('</style>', """.maxfx{justify-content:flex-start!important;padding-top:3%!important}
.maxfx[data-tier="0"] .mx-plate{border-color:#f2c14e}
.maxfx[data-tier="1"] .mx-plate{border-color:#ff9a3c!important;background:linear-gradient(180deg,rgba(60,22,6,.97),rgba(14,8,6,.97))!important;box-shadow:0 0 0 3px #121016,0 0 0 6px #8a3a10,0 0 calc(var(--u)*16px) rgba(255,154,60,.6)!important}
.maxfx[data-tier="2"] .mx-plate{border-color:#ff6ad0!important;background:linear-gradient(180deg,rgba(48,10,52,.97),rgba(12,6,20,.97))!important;box-shadow:0 0 0 3px #121016,0 0 0 6px #6a1a7a,0 0 calc(var(--u)*24px) rgba(255,106,208,.65)!important}
.maxfx[data-tier="1"] .mx-tier{color:#ffb060!important}.maxfx[data-tier="2"] .mx-tier{color:#ff9ae8!important}
.banner .jtag{font-family:"Press Start 2P",monospace;font-size:max(7px,calc(var(--u)*2.2px));color:#ffd050;margin-top:calc(var(--u)*1.6px);letter-spacing:.04em}
.operations{background:rgba(20,14,28,.88);border:2px solid #3a2e44;box-shadow:0 0 0 2px #121016;padding:5px 12px!important;gap:14px!important}
@media (orientation:portrait) and (max-width:760px){.operations{padding:4px 6px!important;gap:6px!important;width:calc(100% - 12px)}.plogo{width:min(36vw,150px)!important}.catchrail{width:calc(100% - 12px)!important}}
</style>""", 1)
must("  fitBar();\n  document.documentElement.style.setProperty('--u',u.toFixed(3));", "  fitBar();\n  document.documentElement.style.setProperty('--u',(PV.on?Math.min(3.4,PV.sc*.8):u).toFixed(3));")
s = s.replace('</style>', ".pondpanel .rci b{white-space:nowrap}\n</style>", 1)
s = s.replace('</style>', "@media (orientation:portrait) and (max-width:760px){#sceneBox .hud{max-width:60%;white-space:normal;font-size:8px!important;line-height:1.6!important}#sceneBox .meterchip{max-width:36%}#sceneBox .meterchip .ml{font-size:7px!important}#sceneBox .meterchip b{font-size:11px!important}}\n</style>", 1)
# ---------- v8i: eighth review ----------
must("      if(l!==lvl){ lvl=l; mxTier.textContent=BIG[l][0];", "      if(l!==lvl){ lvl=l; mxTier.textContent=BIG[l][0]; maxEl.dataset.tier=l; if(l>=1){ cam.tz=1+.05*l; cam.fx=gob.x+24; cam.fy=gob.y-28; cam.hold=1; } gob.mood='happy'; hop();")
must("  maxEl.hidden=false; maxEl.className='maxfx'; let lvl=-1;", "  maxEl.hidden=false; maxEl.className='maxfx'; maxEl.dataset.tier='0'; let lvl=-1;")
must("hudEl.hidden=true; bubbles.length=0; maxEl.classList.remove('ismax'); $('mxSub').textContent='';", "hudEl.hidden=true; bubbles.length=0; maxEl.classList.remove('ismax'); maxEl.dataset.tier='0'; $('mxSub').textContent=''; $('mxIcon').hidden=true;")
must('''        <div class="mx-tier" id="mxTier"></div>
        <div class="mx-mult" id="mxMult"></div>''', '''        <img class="mx-icon" id="mxIcon" alt="" hidden>
        <div class="mx-tier" id="mxTier"></div>
        <div class="mx-mult" id="mxMult"></div>''')
must("$('mxSub').textContent=isMax?'@@MAX_SUB@@':'@@MAX_SUB_BONUS@@';", "$('mxSub').textContent=isMax?'@@MAX_SUB@@':'@@MAX_SUB_BONUS@@'; { const ic=$('mxIcon'); ic.src=iconURL('@@MAX_ICON@@'); ic.hidden=false; } mx.dark=Math.max(mx.dark,.6);")
must("    raidHud:(a,b)=>{ if(/^@@POT@@ x/.test(b)&&!/AT RISK/.test(b)) b+=' · AT RISK'; ", "    raidHud:(a,b)=>{ b=b.replace(' · AT RISK',''); if(/^@@POT@@ x/.test(b)) b+=' (AT RISK)'; ")
# phones: integer device-pixel scale for the scene, so the pixel art stays crisp
must("bh=Math.floor(Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.86))), sc=bh/112,",
     "bh0=Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.86)), dpr0=window.devicePixelRatio||1, bh=Math.max(112,Math.floor(Math.max(1,Math.floor(bh0*dpr0/224))*224/dpr0)), sc=bh/112,")
s = s.replace('</style>', """.mx-icon{width:calc(var(--u)*34px);height:calc(var(--u)*18px);object-fit:contain;image-rendering:pixelated;filter:drop-shadow(0 0 calc(var(--u)*3px) rgba(255,214,96,.8))}.mx-icon[hidden]{display:none}
.maxfx.ismax{background:radial-gradient(ellipse at 50% 30%,rgba(255,214,96,.22),rgba(4,2,10,.62) 70%)}
@media (orientation:portrait) and (max-width:760px){.catchcard{scale:1!important}.catchcard img{width:46px!important;height:30px!important}.catchcard .cn{font-size:9px!important}.catchcard .cs{font-size:9px!important}.catchcard .cj{font-size:8px!important}}
</style>""", 1)
# ---------- v8j: ninth review ----------
must("    showMult:v=>{ if(isMax) return; showBanner('climb'+(v/U<20?' bsmall':''),pre+'GOT ONE!',", "    showMult:v=>{ if(isMax) return; showBanner('climb'+(v/U<20?' bsmall':''),pre+'@@IN_HAND@@',")
must("    raidHud:(a,b)=>{ b=b.replace(' · AT RISK',''); if(/^@@POT@@ x/.test(b)) b+=' (AT RISK)'; ",
     "    raidHud:(a,b)=>{ b=b.replace(' · AT RISK',''); const bk=/^@@POT@@ x([\\d,.]+)/.exec(b); if(bk) b=b.replace(bk[0],bk[0]+' = '+money(Math.round(round.bet*parseFloat(bk[1].replace(/,/g,''))*100)/100)); ")
must("hud((n>1?'C'+(i+1)+' · ':'')+a,b); bannerEl.hidden=true; musicAccel(); },",
     "hud((n>1?'C'+(i+1)+' · ':'')+a,b); if(bk) hudB.insertAdjacentHTML('beforeend',' <span class=\"risk\">AT RISK</span>'); bannerEl.hidden=true; musicAccel(); },")
must("const port0=false, hr=$('hudRail');", "const port0=innerHeight>innerWidth&&innerWidth<=760, hr=$('hudRail');")
s = s.replace('</style>', """.hud .risk{display:inline-block;background:#c8302e;color:#fff;padding:1px 4px;margin-left:4px;font-size:.8em;vertical-align:middle}
.maxfx.ismax{background:radial-gradient(ellipse at 50% 30%,rgba(255,214,96,.25),rgba(4,2,10,.35) 75%)!important}
.maxfx.ismax .mx-plate{transform:scale(.9)}.mx-icon{width:calc(var(--u)*48px)!important;height:calc(var(--u)*24px)!important}
@media (orientation:portrait) and (max-width:760px){.plogo{display:none!important}.hudrail{min-height:58px}.hudrail .hud{font-size:9px!important;line-height:1.7!important;white-space:normal}.hudrail:empty::before,.hudrail:not(:has(#hud:not([hidden]))):not(:has(#meterChip:not([hidden])))::before{content:'@@NAME_UP@@';display:flex;align-items:center;justify-content:center;width:100%;font-family:'Press Start 2P',monospace;font-size:14px;color:#ffb060;text-shadow:0 2px 0 #6a2a10,0 4px 0 #100b17;letter-spacing:.06em}}
</style>""", 1)
# ---------- v8k: tenth review ----------
must("      const cap=rs?raidLabel+'!':lootEv.winType+(tier==='armful'?'!':tier==='vault'?'!!':'');",
     "      const cap=(m>=500?'EPIC PRIZE · ':m>=100?'MEGA PRIZE · ':m>=20?'BIG PRIZE · ':'')+(rs?raidLabel+'!':lootEv.winType+(tier==='armful'?'!':tier==='vault'?'!!':''));")
must("bh0=Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.86)), dpr0=window.devicePixelRatio||1, bh=Math.max(112,Math.floor(Math.max(1,Math.floor(bh0*dpr0/224))*224/dpr0)), sc=bh/112,",
     "bh0=Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.74)), dpr0=window.devicePixelRatio||1, bi=Math.floor(bh0*dpr0/224)*224/dpr0, bh=Math.floor(bi>=bh0*.94?bi:bh0), sc=bh/112,")
s = s.replace('</style>', """.maxfx.ismax{padding-top:1.5%!important}.maxfx.ismax .mx-plate{transform:scale(.78)!important;background:rgba(10,6,4,.84)!important;transform-origin:top center}.maxfx.ismax .mx-tier{font-size:max(16px,calc(var(--u)*10px))!important}
.pondpanel .rci sup{display:block;font-size:5px;color:#ff9ae8;letter-spacing:.04em}
@media (orientation:portrait) and (max-width:760px){.hudrail{flex-direction:column;gap:4px}.hudrail .hud{flex:none;width:100%;box-sizing:border-box}.hudrail .meterchip{width:100%;box-sizing:border-box;grid-template-columns:auto auto 1fr;align-items:center}.hudrail .meterchip .mp{grid-column:auto}.hudrail .meterchip .mh{display:block!important;grid-column:1/-1}}
</style>""", 1)
must("  resetProps(); gob.x=HOME.x; gob.y=HOME.y; regrow=true; fxr=Math.random; count=null;", "  resetProps(); gob.x=HOME.x; gob.y=HOME.y; regrow=true; fxr=Math.random; count=null; mx.cine=0;")
# ---------- v8l: eleventh review ----------
must("      count={t:0,dur:{handful:.8,armful:1.3,vault:2.4}[tier],to:win};", "      count={t:0,dur:{handful:.8,armful:1.3,vault:2.4}[tier],to:win,m};")
must("bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100);", "bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); if(count.m) bMult.textContent=fmtX(count.t===count.dur?count.m:(count.m>=100?Math.round(count.m*count.t/count.dur):Math.round(count.m*count.t/count.dur*10)/10));")
must('<div class="hudrail" id="hudRail"></div>', '<div class="hudrail" id="hudRail"><div class="railinfo" id="railInfo"></div></div>')
s = s.replace('</style>', """.banner{top:12%!important}
.maxfx.ismax .mx-plate{background:transparent!important;border:none!important;box-shadow:none!important;transform:none!important}
.maxfx.ismax .mx-tier{font-size:max(22px,calc(var(--u)*15px))!important;-webkit-text-stroke:2px #3a1a04;text-shadow:0 4px 0 #e0a030,0 8px 0 #6a3a10,0 0 40px #ffd050,0 0 80px rgba(255,200,80,.8)!important}
.maxfx.ismax .mx-mult,.maxfx.ismax .mx-amt,.maxfx.ismax .mx-sub{text-shadow:0 2px 0 #000,0 0 12px #000,0 0 3px #000!important}.maxfx.ismax .mx-amt{font-size:max(16px,calc(var(--u)*8px))!important}
.maxfx.ismax .mx-icon{display:none!important}
.pondpanel .rci.bon b{color:#ff9ae8!important}
.railinfo{display:none}
@media (orientation:portrait) and (max-width:760px){.hudrail{min-height:64px!important;flex-direction:row!important;align-items:stretch}.hudrail:not(:has(#hud:not([hidden])))::before{content:none!important}
.hudrail .railinfo{display:flex;flex:1;align-items:center;justify-content:space-around;font-family:'Press Start 2P',monospace;font-size:8px;color:#c8b888;background:rgba(14,10,20,.7);border:2px solid #3a2e44}.hudrail .railinfo b{color:#ffd050;margin-left:4px}
.hudrail:has(#hud:not([hidden])) .railinfo{display:none}
.hudrail .hud{flex:1 1 auto!important;width:auto!important;font-size:8px!important;line-height:1.6!important}.hudrail .meterchip{width:auto!important;flex:0 0 auto;display:flex!important;flex-direction:column;justify-content:center;gap:3px}.hudrail .meterchip .mp,.hudrail .meterchip .mh{display:none!important}}
</style>""", 1)
s = s.replace('</style>', ".hudrail .meterchip[hidden],#meterChip[hidden]{display:none!important}\n</style>", 1)
# ---------- v8m: twelfth review ----------
must("if(bk) b=b.replace(bk[0],bk[0]+' = '+money(", "if(bk) b=b.replace(bk[0],bk[0]+' · '+money(")
s = s.replace('</style>', """.maxfx.ismax .mx-plate{background:radial-gradient(ellipse at center,rgba(0,0,0,.72) 0%,rgba(0,0,0,.45) 55%,rgba(0,0,0,0) 75%)!important;padding:calc(var(--u)*5px) calc(var(--u)*16px)!important}
.pondpanel .jg{display:grid;grid-template-columns:repeat(5,1fr);gap:2px 3px;padding:4px 0}.pondpanel .jg img{width:100%;height:12px;object-fit:contain;image-rendering:pixelated;filter:brightness(0) opacity(.35)}.pondpanel .jg img.got{filter:none}
.pondpanel .rci.bon b{color:#ffb060!important}
body.playing #modePick{opacity:.45;filter:grayscale(.7);pointer-events:none}
@media (orientation:portrait) and (max-width:760px){.hudrail{min-height:46px!important}.hudrail .hud{padding:4px 8px!important;line-height:1.5!important}.catchrail img{width:56px!important;height:30px!important}.catchrail b{font-size:8px!important}}
</style>""", 1)
# ---------- v8n: thirteenth review ----------
must("      const cap=(m>=500?'EPIC PRIZE · ':m>=100?'MEGA PRIZE · ':m>=20?'BIG PRIZE · ':'')+", "      const cap=(m>=500?'@@CAP3@@ · ':m>=100?'@@CAP2@@ · ':m>=20?'@@CAP1@@ · ':'')+")
must("if(count.m) bMult.textContent=fmtX(count.t===count.dur?count.m:(count.m>=100?Math.round(count.m*count.t/count.dur):Math.round(count.m*count.t/count.dur*10)/10));",
     "if(count.m) bMult.textContent=fmtX(count.t===count.dur?count.m:(count.m>=100?Math.round(count.m*count.t/count.dur):Math.round(count.m*count.t/count.dur*100)/100));")
must("if(bk) hudB.insertAdjacentHTML('beforeend',' <span class=\"risk\">AT RISK</span>');", "if(bk){ if(PV.on) hudB.innerHTML=hudB.textContent.replace(' · ','<br>'); hudB.insertAdjacentHTML('beforeend',' <span class=\"risk\">AT RISK</span>'); }")
s = s.replace('</style>', """.pondpanel .jg{grid-template-columns:repeat(4,1fr)!important;gap:3px!important}.pondpanel .jg i{display:flex;align-items:center;justify-content:center;height:20px;background:#1a1420;box-shadow:inset 0 0 0 1px #2e2636}
.pondpanel .jg i img{width:90%!important;height:16px!important;filter:brightness(0) invert(.25)!important}.pondpanel .jg i.got{background:#2a1c10;box-shadow:inset 0 0 0 1px #8a6a2a}.pondpanel .jg i.got img{filter:none!important}
body.maxwin .catchrail,body.maxwin .pondpanel,body.maxwin .operations,body.maxwin .standard-betbar{filter:brightness(.35) saturate(.6);transition:filter .4s}
.maxfx.ismax .mx-plate{background:rgba(12,8,4,.74)!important;border:3px solid #ffe08a!important;box-shadow:0 0 0 3px #3a1a04,0 0 0 6px #b8862b,0 0 calc(var(--u)*30px) rgba(255,214,96,.7)!important;padding:calc(var(--u)*3px) calc(var(--u)*10px)!important;animation:maxplate .7s cubic-bezier(.2,1.6,.4,1)}
@media (orientation:portrait) and (max-width:760px){.catchrail span{display:block!important;font-size:5px!important;line-height:1.2!important;margin-top:2px}.hudrail .railinfo{font-size:7px!important}}
</style>""", 1)
# ---------- v8o: fourteenth review ----------
must("if(count.m) bMult.textContent=fmtX(count.t===count.dur?count.m:(count.m>=100?Math.round(count.m*count.t/count.dur):Math.round(count.m*count.t/count.dur*100)/100));", "if(count.m) bMult.textContent=fmtX(count.m);")
must("{ const ic=$('mxIcon'); ic.src=iconURL('@@MAX_ICON@@'); ic.hidden=false; } mx.dark=Math.max(mx.dark,.6);", "{ const ic=$('mxIcon'); ic.src=iconURL('@@MAX_ICON@@'); ic.hidden=false; } mx.dark=.12;")
must("      if(Math.random()<.5+t*.2) coin(arand(70,122),112,arand(-70,70),arand(-230,-150),arand(70,104),2);", "      for(let q=0;q<1+t;q++) if(Math.random()<.6+t*.15) coin(arand(60,132),112,arand(-80,80),arand(-240,-150),arand(70,104),2);")
must("<span>@@UNITS@@</span><select id=\"modePick\"", "<span class=\"cpl\">@@UNITS@@ PER SPIN</span><select id=\"modePick\"")
must("  { const rl2=$('catchRail');", "  { const op=document.querySelector('.operations'); if(op) op.style.width=(!port&&192*u>=640)?Math.round(192*u)+'px':''; }\n  { const rl2=$('catchRail');")
s = s.replace('</style>', """.mode-control>span.cpl{display:inline!important;font-family:'Press Start 2P',monospace;font-size:7px;color:#c8b888;margin-right:8px;letter-spacing:.04em}
.operations{box-sizing:border-box;justify-content:space-between!important;margin-top:-2px;border-top:none!important}
body.playing #modePick{opacity:.7!important}
.pondpanel.side{overflow:hidden;gap:6px}.pondpanel .jg{grid-template-columns:repeat(6,1fr)!important;gap:2px!important}.pondpanel .jg i{height:13px!important}.pondpanel .jg i img{height:11px!important}
.pondpanel .rci b{display:flex;flex-direction:column;align-items:flex-end}.pondpanel .rci .bt{font-style:normal;font-size:6px!important;color:#ffb060;letter-spacing:.04em}
.hudrail .railinfo img{height:26px;width:auto;image-rendering:pixelated}
@media (orientation:portrait) and (max-width:760px){.mode-control>span.cpl{display:none!important}.catchrail span{display:none!important}.catchrail img{width:60px!important;height:32px!important}.catchrail b{font-size:9px!important}.operations{justify-content:center!important}}
</style>""", 1)
# ---------- v8p: fifteenth review ----------
must("  bTier.textContent=tier; bMult.textContent=mult; bAmt.textContent=amt; { const jt=bannerEl.querySelector('.jtag'); if(jt) jt.remove(); }", "  bTier.textContent=tier; bMult.textContent=mult; bAmt.textContent=amt; { const jt=bannerEl.querySelector('.jtag'); if(jt) jt.remove(); }")
s = s.replace('</style>', """.pondpanel .nf{display:flex;flex-direction:column;gap:6px;align-items:center}.pondpanel .nf img{width:84px!important;height:34px!important;object-fit:contain;filter:brightness(0) invert(.32) drop-shadow(0 0 1px #8a7a9a)}
.pondpanel .rci{display:grid!important;grid-template-columns:44px 1fr;grid-template-rows:auto auto;align-items:center;column-gap:4px}.pondpanel .rci img{grid-row:1/3;width:44px!important;height:24px!important}
.pondpanel .rci b{display:block!important;text-align:right;font-size:8px!important;white-space:nowrap}.pondpanel .rci .bt{display:block;text-align:right;font-style:normal;font-size:6px!important;color:#ffb060;min-height:7px}
.banner .szt{font-family:'Press Start 2P',monospace;font-size:max(6px,calc(var(--u)*1.8px));color:#c8b888;margin-top:calc(var(--u)*1px)}
.catchrail img{filter:drop-shadow(0 0 1px rgba(255,255,255,.7)) drop-shadow(0 1px 0 #000)}.catchrail .ri:first-child img{filter:drop-shadow(0 0 1px #fff) drop-shadow(0 0 6px rgba(255,214,96,.9))!important}
@media (orientation:portrait) and (max-width:760px){.hudrail .meterchip .mp{display:flex!important;width:100%}.hudrail .meterchip .mp i{height:4px}}
</style>""", 1)

must("  if(i===0){ lastWin=0; $('stripWin').textContent=money(0); $('winStrip').classList.remove('won'); }", "  if(i===0){ lastWin=0; $('stripWin').textContent=money(0); $('winStrip').classList.remove('won'); const sz0=bannerEl.querySelector('.szt'); if(sz0) sz0.remove(); }")
must("    raidHud:(a,b)=>{ b=b.replace(' · AT RISK',''); const bk=/^@@POT@@ x([\\d,.]+)/.exec(b);", "    raidHud:(a,b)=>{ b=b.replace(' · AT RISK',''); { const cb=/^@@POT@@ x([\\d,.]+)/.exec(b); if(cb&&parseFloat(cb[1].replace(/,/g,''))>=@@WINCAP@@){ hudA.textContent=(n>1?'C'+(i+1)+' · ':'')+a; return; } } const bk=/^@@POT@@ x([\\d,.]+)/.exec(b);")
# ---------- v8q: sixteenth review ----------
must("{ const ic=$('mxIcon'); ic.src=iconURL('@@MAX_ICON@@'); ic.hidden=false; } mx.dark=.12;", "{ const ic=$('mxIcon'); ic.src=iconURL('@@MAX_ICON@@'); ic.hidden=false; } mx.dark=.12; if(big){ cam.tz=1.18; cam.fx=big.x; cam.fy=big.y-6; cam.hold=2.5; }")
must("      if(k>=1){ mx.rain=false; mxMult.textContent=fmtX(m); mxAmt.textContent='+'+money(win); maxEl.classList.add('final'); }",
     "      if(k>=1){ mx.rain=false; mxMult.textContent=fmtX(m); mxAmt.textContent='+'+money(win); maxEl.classList.add('final'); if(maxEl.classList.contains('ismax')) $('mxSub').textContent='@@MAX_SUB@@ · ×@@CAPTXT@@ MAX'; }")
s = s.replace('</style>', """.maxfx.ismax .mx-plate{position:relative;border-color:#ff5a3a!important;box-shadow:0 0 0 3px #3a0a04,0 0 0 7px #ffd050,0 0 0 10px #3a0a04,0 0 calc(var(--u)*34px) rgba(255,120,60,.75)!important}
.maxfx.ismax .mx-plate::before,.maxfx.ismax .mx-plate::after{content:'';position:absolute;top:50%;width:calc(var(--u)*10px);height:calc(var(--u)*10px);margin-top:calc(var(--u)*-5px);background:#ffd050;box-shadow:0 0 0 3px #3a0a04;transform:rotate(45deg)}
.maxfx.ismax .mx-plate::before{left:calc(var(--u)*-7px)}.maxfx.ismax .mx-plate::after{right:calc(var(--u)*-7px)}
.maxfx.ismax .mx-tier{background:linear-gradient(180deg,#fff8d0 0%,#ffd050 45%,#ff8a2a 100%);-webkit-background-clip:text;background-clip:text;color:transparent!important;-webkit-text-stroke:0!important;filter:drop-shadow(0 3px 0 #6a2a08) drop-shadow(0 0 12px rgba(255,180,60,.9))}
.catchrail .rt small{display:block;font-size:6px;color:#c8b888;margin-top:4px;letter-spacing:.04em}
.catchrail.side .ri{display:grid!important;grid-template-rows:auto auto auto;justify-items:center;text-align:center}.catchrail.side span{min-height:2.6em;display:flex;align-items:center;justify-content:center;line-height:1.3}
.pondpanel .nf{flex-direction:row!important;justify-content:center;gap:4px!important}.pondpanel .nfi{position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;background:#1a1420;box-shadow:inset 0 0 0 1px #3a2e44}.pondpanel .nfi img{width:32px!important;height:18px!important}.pondpanel .nfi span{position:absolute;right:2px;bottom:1px;font-size:7px;color:#ffd050}
</style>""", 1)
# ---------- v8r: seventeenth review ----------
must("    if(!step && !queue.length){ idleNext-=dt; if(idleNext<=0 && !replayStart && !autoOn()){ idleNext=arand(4.5,8); play(idleAction()); } }",
     "    if(!step && !queue.length){ idleNext-=dt; if(idleNext<=0 && !replayStart && !autoOn()){ idleNext=arand(4.5,8); const ia=idleAction(); play(PV.on?ia.filter(st=>!/bubble\\(/.test(String(st&&st.fn||''))):ia); } }")
s = s.replace("try{ buildRail(); buildPondPanel(); }catch(e){}", "try{ buildRail(); buildPondPanel(); const rl=$('catchRail'); if(rl&&!rl.querySelector('.fullpt')){ const bt=document.createElement('button'); bt.className='fullpt'; bt.type='button'; bt.textContent='FULL PAYTABLE ▸'; bt.addEventListener('click',()=>$('infoBtn').click()); rl.appendChild(bt); } }catch(e){}", 1)
s = s.replace('</style>', """.banner,.banner.vault,.banner.climb{right:3%!important;left:auto!important;top:10%!important;transform-origin:right top}
.banner .jtag,.banner .szt{font-size:max(9px,calc(var(--u)*2.6px))!important}
.catchrail .fullpt{display:block;width:100%;margin-top:6px;background:#2a1c34;border:1px solid #d8a840;color:#ffd060;font-family:'Press Start 2P',monospace;font-size:7px;padding:6px 2px;cursor:pointer}.catchrail .fullpt:hover{background:#3a2644}
.catchrail .rt small{font-size:7px!important}
.pondpanel.side{justify-content:flex-start!important;gap:14px!important}.pondpanel .nfi{width:100%!important;height:40px!important}.pondpanel .nfi img{width:72px!important;height:30px!important}.pondpanel .nf{flex-direction:column!important}
@media (orientation:portrait) and (max-width:760px){.catchrail .fullpt{display:none}}
</style>""", 1)
s = s.replace('</style>', """.catchrail.side{padding:8px 6px!important}.catchrail.side .rt{margin-bottom:4px!important}.catchrail.side .rr{gap:2px!important}.catchrail.side img{width:84px!important;height:40px!important}.catchrail.side span{min-height:0!important;font-size:7px!important}.catchrail.side b{font-size:10px!important}
.catchrail .fullpt{margin-top:4px!important;padding:5px 2px!important}
</style>""", 1)
s = s.replace('</style>', "@media (max-width:900px),(max-height:500px){.mode-control>span.cpl{display:none!important}.operations{justify-content:center!important}}\n</style>", 1)
# ---------- v8s: final review: landscape phones, trophy timing, legible panels ----------
must("  const st=$('stage'), r=st.getBoundingClientRect(), pad=", "  document.body.classList.toggle('shortland',innerWidth>innerHeight&&innerHeight<=500);\n  const st=$('stage'), r=st.getBoundingClientRect(), pad=")
must("const operations=document.querySelector('.operations'),message=$('status');", "const operations=document.querySelector('.operations'),message=$('status'), sideOps=document.body.classList.contains('shortland');")
must("const rl=$('catchRail'), lg=document.querySelector('.plogo'), sh=", "const rl=$('catchRail'), lg=document.querySelector('.plogo'), sh=sideOps?0:")
must("  const u=Math.max(.25,Math.min((r.width-pad*2)/192,(r.height-pad*2-sh)/112));", "  const u=Math.max(.25,Math.min((r.width-pad*2-(sideOps?150:0))/192,(r.height-pad*2-sh)/112));")
s = s.replace('</style>', """body.shortland .stage{flex-direction:row!important;gap:10px!important;padding:4px 8px!important}
body.shortland .operations{flex-direction:column!important;width:auto!important;padding:8px!important;gap:8px!important;align-self:center}
body.shortland .mode-price{min-width:0!important;font-size:8px!important;text-align:center!important;max-width:130px}
body.shortland #sceneBox .hud{font-size:7px!important;max-width:58%;white-space:normal;line-height:1.5!important}body.shortland #sceneBox .meterchip{max-width:38%}body.shortland #sceneBox .meterchip .mh{display:none!important}
body.shortland .catchrail,body.shortland .pondpanel{display:none!important}
.pondpanel.side{width:128px!important}.pondpanel .rt{font-size:10px!important}.pondpanel .pp span{font-size:8px!important}.pondpanel .pp b{font-size:12px!important}
.pondpanel .rci b{font-size:10px!important}.pondpanel .rci .bt{font-size:7px!important}.pondpanel .nfi span{font-size:6px!important;color:#c8b888!important;right:3px!important}
.catchrail .fullpt::after{content:none}
</style>""", 1)
# ---------- v8t: round 20 ----------
must("if(bk) b=b.replace(bk[0],bk[0]+' · '+money(", "if(bk){ const bv=parseFloat(bk[1].replace(/,/g,'')); if(bv>=100) b=b.replace(bk[0],'@@POT@@ x'+Math.round(bv).toLocaleString()); } if(bk) b=b.replace(/^@@POT@@ x[\\d,.]+/,m0=>m0+' · '+money(")
s = s.replace('</style>', """body.shortland .operations{max-width:160px}body.shortland .mode-price{white-space:normal!important;line-height:1.5}
.catchrail .fullpt{line-height:1.2;overflow:hidden;white-space:nowrap}
</style>""", 1)
# claw: the max-win plate shows the tier alone (the grab number lives in the HUD), so it never wraps
s = s.replace("mxTier.textContent=pre+ladder[idx][0]", "mxTier.textContent=ladder[idx][0]")
# claw: portrait phones show nearly the whole cabinet (a gentle pan instead of a deep crop)
must("bh0=Math.max(bw/1.25,Math.min(r.height-sh-pad*2,bw/.74))", "bh0=Math.min(r.height-sh-pad*2,bw/1.45)")
# portrait phones: the scene's width:height cap comes from the theme (PORTRAIT_ASPECT, default 1.45); a lower value
# gives a taller scene with a gentle pan. When there is still spare height, the bounty rail grows (body.roomy) so the
# page fills the screen instead of leaving empty bands above and below.
must("bh0=Math.min(r.height-sh-pad*2,bw/1.45)", "bh0=Math.min(r.height-sh-pad*2,bw/" + str(T.get('PORTRAIT_ASPECT', 1.45)) + ")")
must("    b.style.width=bw+'px'; b.style.height=bh+'px'; b.style.overflow='hidden';",
     "    { const spare=r.height-sh-pad*2-bh, rm=document.body.classList.contains('roomy'); if(!rm&&spare>150) document.body.classList.add('roomy'); else if(rm&&spare<10) document.body.classList.remove('roomy'); }\n    b.style.width=bw+'px'; b.style.height=bh+'px'; b.style.overflow='hidden';")
s = s.replace('</style>', """@media (orientation:portrait) and (max-width:760px){body.roomy .catchrail{padding:10px 6px 8px!important}body.roomy .catchrail img{width:60px!important;height:38px!important}body.roomy .catchrail b{font-size:10px!important}
body.roomy .operations{padding:8px 8px!important}body.roomy .plogo{width:min(48vw,200px)!important}body.roomy #stage{justify-content:space-evenly}}
</style>""", 1)
# claw: the win counter starts from the amount already shown in the claw, and the multiplier counts with the money
must("showBanner('climb'+(v/U<20?' bsmall':''),pre+'@@IN_HAND@@',fmtX(v/U),'+'+money(Math.round(round.bet*v/U*100)/100)); liveWin(round.bet*(round.run+v)/U); },",
     "showBanner('climb'+(v/U<20?' bsmall':''),pre+'@@IN_HAND@@',fmtX(v/U),'+'+money(Math.round(round.bet*v/U*100)/100)); round.climbAmt=Math.round(round.bet*v/U*100)/100; },")
must("count={t:0,dur:{handful:.8,armful:1.3,vault:2.4}[tier],to:win,m};", "count={t:0,dur:{handful:.8,armful:1.3,vault:2.4}[tier],to:win,m,from:Math.min(win,round.climbAmt||0)}; round.climbAmt=0;")
must("const v=count.to*count.t/count.dur;bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); if(count.m) bMult.textContent=fmtX(count.m);",
     "const v=(count.from||0)+(count.to-(count.from||0))*count.t/count.dur;bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); if(count.m) bMult.textContent=count.t===count.dur?fmtX(count.m):fmtX(Math.max(.1,Math.round(v/round.bet*(v/round.bet>=10?1:10))/(v/round.bet>=10?1:10)));")
s = s.replace('</style>', """.ismax .mx-tier{-webkit-text-stroke:0!important;text-shadow:2px 0 0 #3a1a04,-2px 0 0 #3a1a04,0 2px 0 #3a1a04,0 -2px 0 #3a1a04,0 5px 0 #6a3a10!important;filter:none!important}
.ismax .mx-mult{font-size:max(24px,calc(var(--u)*14px))!important}
</style>""", 1)
# claw: during the whole-machine max win the plate sits low, so the lifted cabinet stays in view
s = s.replace('</style>', """.maxfx.lowplate{justify-content:flex-end!important;padding-top:0!important;padding-bottom:1.5%!important}
.maxfx.lowplate .mx-plate{transform:scale(.82)!important;transform-origin:bottom center}
</style>""", 1)
# claw: the bin multiplier is never rounded on its own, so it always agrees with the money beside it
s = s.replace("if(bv>=100) b=b.replace(bk[0],'@@POT@@ x'+Math.round(bv).toLocaleString());", "")
# claw: during the count-up the multiplier is shown to 0.1 and the money is derived from it
must("bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(v*100)/100); if(count.m) bMult.textContent=count.t===count.dur?fmtX(count.m):fmtX(Math.max(.1,Math.round(v/round.bet*(v/round.bet>=10?1:10))/(v/round.bet>=10?1:10)));",
     "const md=Math.max(.1,Math.round(v/round.bet*10)/10); bAmt.textContent='+'+money(count.t===count.dur?count.to:Math.round(md*round.bet*100)/100); if(count.m) bMult.textContent=count.t===count.dur?fmtX(count.m):'x'+md.toLocaleString(undefined,{minimumFractionDigits:1,maximumFractionDigits:1});")

# the platform's own seqIntro etc. referenced the goblin's 'heist' words in comments only
for bad in ('Goblin', 'GOBLIN', 'goblin', 'Vault Raid', 'VAULT RAID', 'Dragon Lair', 'DRAGON LAIR', 'Royal Hoard', 'ROYAL HOARD', 'Secret Door', 'SECRET DOOR', 'loot'):
    hits = [m.start() for m in re.finditer(re.escape(bad), s)]
    vis = [s[max(0, h - 50):h + 40].replace('\n', ' ') for h in hits]
    if vis and T.get('VERBOSE'): print('note: remaining', bad, len(vis), vis[:3])
for a_, b_, *rest in T.get('EXTRA_PATCHES', []):    # optional game-specific must() pairs, applied last; a third element 0 replaces every occurrence
    must(a_, b_, *rest)
TOK = dict(W, NAME=T['NAME'], NAME_UP=T['NAME'].upper(), MP=MP, ORG_LABEL=T['RAID_LABEL'].get(ORG, ''), WINCAP=WINCAP, CAPTXT=CAPTXT,
           HOME_ROUND="homeRoom(round.mode)" if CARDS else "round.mode==='" + MP + "_boost'?'pavilion':'crypt'")
for k_, v_ in TOK.items(): s = s.replace('@@' + k_ + '@@', str(v_))
left = sorted(set(re.findall(r'@@\w+@@', s)))
assert not left, 'theme is missing words: ' + ', '.join(left)
(ROOT / 'frontend/index.html').write_text(s, encoding='utf-8')
# the Stake compliance modules: refresh frontend/kit from the kit when it is reachable, else keep the game's own copy
_sync = ROOT.parent / '_game-kit/shared/sync_kit.py'
if _sync.exists():
    _spec2 = importlib.util.spec_from_file_location('sync_kit', _sync); _sk = importlib.util.module_from_spec(_spec2); _spec2.loader.exec_module(_sk)
    _sk.sync(ROOT / 'frontend'); print('kit modules ->', ROOT / 'frontend/kit')
elif not (ROOT / 'frontend/kit/stake-kit.js').exists():
    import shutil; shutil.copytree(ROOT / '_base/frontend/kit', ROOT / 'frontend/kit', dirs_exist_ok=True)
print('wrote', len(s))
