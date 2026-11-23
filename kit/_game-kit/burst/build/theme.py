"""Claw Machine Frenzy theme for the burst kit builder (kit_build.py).
Everything the player reads, plus music and sound, lives here. Art and animation live in the claw_*.js modules.
"""
T = {}
T['NAME'] = 'Claw Machine Frenzy'
T['MODULES'] = {'a': 'claw_a.js', 'c': 'claw_c.js', 'x': 'claw_x.js', 'sfx': 'claw_sfx.js'}
# words: UNIT is what one bet buys (a grab, a cast, a drop); BOOST is the 1.25x mode
T['WORDS'] = dict(
    UNIT='GRAB', UNITS='GRABS', Unit='Grab', Units='Grabs', unit='grab',
    SPIN='GRAB', BOOST='LUCKY TOKEN', Boost='Lucky Token', BOOST_SHORT='TOKEN', BOOST_SPIN='TOKEN GRAB',
    ORG_INTRO='BONUS TICKET!', TEASE='lucky token!', IN_HAND='IN THE CLAW', POT='BIN',
    BUST_SUB='THE BIN IS EMPTY', LOSS_SUB='NO PRIZE', ALL_LOST='NO PRIZES', ALL_LOST_SUB='TRY AGAIN',
    CAP1='NICE PRIZE', CAP2='TROPHY PRIZE', CAP3='RECORD PRIZE',
    MAX_SUB='THE WHOLE MACHINE IS YOURS', MAX_SUB_BONUS='THE JACKPOT IS YOURS', MAX_ICON='machine', MAP_ITEM='capsule',
    INTRO_SUB='Drop the claw into the prize machine and see what it grabs.',
    INTRO_TIP='TIP: Lucky Token doubles your chance of the Bonus Ticket.',
    SCENE_ARIA='A glass arcade claw machine full of plush prizes. Each spin, the claw drops and tries to grab a prize.',
    COLLECTION='Prize collection', COLLECTION_UP='PRIZE COLLECTION', COLLECTION_NOTE='Every prize you win is stamped here, with its rarity.',
    SKINS='Claw colours', SKINS_UP='CLAW COLOURS', SKINS_NOTE='Claw colours and motion settings are cosmetic. They change how the machine looks, never what you win.',
    RAIL_ARIA='Biggest prizes', PANEL_ARIA='Your prizes', MODE_SFX='whir')
T['ACCENT'] = ['#ff4aa8', '#a01a60', '#ffb0dc']        # brand colour, its dark shade, its light tint
T['BADGE'] = ['bunny', 'capsule_r', 'bear_g', 'duck', 'unicorn']   # five drawPrize items on the title badge
T['RAID_LABEL'] = {'prize_wall': 'PRIZE WALL', 'bonus_ticket': 'PRIZE WALL', 'golden_claw': 'GOLDEN CLAW', 'capsule_rain': 'CAPSULE RAIN', 'jackpot_crane': 'JACKPOT CRANE'}
T['LOSS_CAP'] = {'slip': 'IT SLIPPED!', 'drop': 'DROPPED IT!', 'whiff': 'WHIFF!', 'wobble': 'WOBBLED OFF!', 'snag': 'TAG TORE!', 'swing': 'SWUNG LOOSE!', 'weak': 'WEAK CLAW!', 'topple': 'TOPPLED!', 'timeout': 'TIME UP!', 'jam': 'JAMMED!', 'bounce': 'BOUNCED OUT!', 'tangle': 'TANGLED!', 'nudge': 'SO CLOSE!', 'chute': 'ON THE LEDGE!', 'flicker': 'POWER BLIP!'}
T['BUY_BLURB'] = {
    'prize_wall': 'Prize Streak: every other paying grab raises the multiplier.',
    'golden_claw': 'Grab from the gold row, then lift the Golden Token from its case. The token reveals a x1 to x10 multiplier.',
    'capsule_rain': 'Grab floating capsules. Every golden capsule adds +1 to the multiplier for the capsules after it.',
    'jackpot_crane': 'The heavy-duty crane. Every grab is a big prize or nothing, every other prize raises the crane multiplier, and the giant golden capsule waits at the back.'}
T['ROOMS_NOTE'] = 'Base game = neon arcade cabinet; Prize Wall and Bonus Ticket = prize shelves; Golden Claw = velvet vault; Capsule Rain = capsule dome; Jackpot Crane = industrial bay'
T['MUSIC_STYLE'] = 'arcade chiptune'
T['MUSIC_NOTE'] = "'crypt' = the base game (a bouncy C major arcade loop), 'raid' = bonus games (faster, A minor)."

# ---- RULES_NOTE
T['RULES_NOTE'] = """<p class="note" hidden>RTP 96.70% in every mode. Max win x25,000 of the bet. Each spin makes 1, 2, 3, 5 or 10 grabs in the claw machine; the total bet is the bet times the number of grabs. A grab either comes up empty or wins a prize from the win table. A Bonus Ticket can open the Prize Wall bonus. Bonus buys start a bonus game straight away: Prize Wall (Prize Streak multiplier), Golden Claw (the Golden Token multiplier), Capsule Rain (golden capsules) or Jackpot Crane (crane multiplier). Every mode can reach the max win. Every outcome is decided by the game server before the animation starts. Press SPACE to spin, or to speed up a grab in progress.</p>"""

# ---- BUY_INFO
T['BUY_INFO'] = """const BUY_INFO={
  prize_wall:{game:'PRIZE STREAK',mults:'Streak ×1 to ×4',text:'The server chooses 5–8 prize and dud grabs for the whole bonus. The counter shows grabs unlocked so far; a secret shelf can reveal more of the same round. Every other paying grab raises the Prize Streak multiplier (×1, ×1, ×2, ×2, ×3 …), and each prize wins its value × the streak multiplier. Duds (a dust bunny, a price tag, a button, a wrapper) win nothing.'},
  golden_claw:{game:'GOLDEN TOKEN',mults:'Token ×1 to ×10',text:'Grab from the gold row for 2–9 prize and dud grabs. The grab counter shows the exact number unlocked in this round; the VIP case can reveal the next level. Then the claw lifts the Golden Token from its case, which reveals ×1, ×2, ×3, ×4, ×5 or ×10 that is applied to everything in the bin.'},
  capsule_rain:{game:'GOLDEN CAPSULES',mults:'Capsules ×1 to ×4',text:'Each capsule dome holds twelve floating capsules. The server determines 4–12 capsules to grab for the whole bonus, including prizes, duds and up to three golden capsules. The counter shows the exact number unlocked so far; it can exceed nine when golden capsules are included. Each golden capsule adds +1 to the multiplier for every capsule grabbed after it; a prize wins its value × the current multiplier.'},
  jackpot_crane:{game:'HEAVY GRABS',mults:'Crane ×1 to ×4',text:'The heavy-duty crane. The server chooses 4–6 grabs for the whole bonus; each one is a big prize or an empty claw. Every other prize won raises the crane multiplier (×1, ×1, ×2, ×2, ×3 …), and each prize wins its value × the multiplier. A secret shelf can reveal the next level. This bonus is the most volatile: most runs win less than their price, while about 1 in 20 lands ×1,000 or more.'}};"""

# ---- MUSIC_THEMES
T['MUSIC_THEMES'] = """const THEMES={            // Claw Machine Frenzy: original bouncy arcade chiptunes (square pluck chords, pulse lead)
  crypt:{ bpm:128, steps:8, style:'chip',
    lead:bars(`C5 - E5 G5 - E5 C6 - | B4 - D5 G5 - D5 B5 - | A4 - C5 E5 - C5 A5 - | G5 - F5 - E5 - D5 - |
               C5 - E5 G5 - E5 C6 - | D6 - C6 - B5 - G5 - | A5 - G5 - F5 - E5 - | D5 - - - G4 - - - |
               E5 - E5 - G5 - E5 - | F5 - F5 - A5 - F5 - | E5 - G5 - C6 - B5 - | A5 - G5 - - - - - |
               F5 - A5 - C6 - A5 - | G5 - E5 - C5 - E5 - | D5 - F5 - B5 - G5 - | C6 - - - - - - -`),
    bass:['C2','G1','A1','E2','C2','G1','F2','G1','C2','D2','C2','F2','F2','C2','G1','C2'],
    chord:[['C4','E4','G4'],['G3','B3','D4'],['A3','C4','E4'],['E3','G3','B3'],['C4','E4','G4'],['G3','B3','D4'],['F3','A3','C4'],['G3','B3','D4'],
           ['C4','E4','G4'],['D4','F4','A4'],['C4','E4','G4'],['F3','A3','C4'],['F3','A3','C4'],['C4','E4','G4'],['G3','B3','D4'],['C4','E4','G4']],
    leadVol:.018, bassVol:.05, chordVol:.012, drums:'calm' },
  raid:{ bpm:150, steps:8, style:'chip',
    lead:bars(`E5 G5 A5 - E5 G5 B5 - | A5 - G5 - E5 - D5 - | E5 G5 A5 - E5 G5 C6 - | B5 - A5 - G5 - - - |
               A5 - C6 - E6 - C6 - | D6 - B5 - G5 - B5 - | C6 - A5 - E5 - A5 - | B5 - - - E5 - - - |`),
    bass:['A1','A1','C2','G1','A1','A1','F1','E2'],
    chord:[['A3','C4','E4'],['A3','C4','E4'],['C4','E4','G4'],['G3','B3','D4'],['A3','C4','E4'],['G3','B3','D4'],['F3','A3','C4'],['E3','G#3','B3']],
    leadVol:.02, bassVol:.06, chordVol:.012, drums:'taiko' }
};
"""

# ---- MUSIC_EXTRA
T['MUSIC_EXTRA'] = """Object.assign(THEMES,{
  pavilion:{ bpm:132, steps:8, style:'chip', inst2:'bell',
    lead:bars(`G5 - B5 - D6 - B5 - | C6 - A5 - F5 - A5 - | G5 - E5 - C5 - E5 - | D5 - - - G5 - - - | B5 - D6 - G6 - D6 - | E6 - C6 - A5 - C6 - | D6 - B5 - G5 - A5 - | G5 - - - - - - - |`),
    bass:['G1','F2','C2','D2','G1','A1','D2','G1'], leadVol:.018, bassVol:.05, chordVol:.012, drums:'calm' },
  wall:{ bpm:144, steps:8, style:'chip',
    lead:bars(`D5 F#5 A5 - D6 - A5 - | B5 - G5 - E5 - G5 - | A5 - F#5 - D5 - F#5 - | E5 - - - A4 - - - | D6 - C#6 - B5 - A5 - | G5 - B5 - D6 - B5 - | A5 - G5 - F#5 - E5 - | D5 - - - - - - - |`),
    bass:['D2','G1','D2','A1','D2','G1','A1','D2'], leadVol:.02, bassVol:.06, chordVol:.012, drums:'taiko' },
  vault:{ bpm:104, steps:8, style:'chip', inst:'bell',
    lead:bars(`E5 - - G5 - B5 - - | A5 - - - G5 - - - | F5 - - A5 - C6 - - | B5 - - - - - - - | E5 - G5 - B5 - E6 - | D6 - - - C6 - - - | B5 - A5 - G5 - F#5 - | E5 - - - - - - - |`),
    bass:['E2','A1','F2','B1','E2','D2','B1','E2'], leadVol:.024, bassVol:.05, chordVol:.012, drums:'calm' },
  dome:{ bpm:156, steps:8, style:'chip', inst2:'bell',
    lead:bars(`C6 - E6 - G6 - E6 - | F6 - D6 - B5 - D6 - | E6 - C6 - A5 - C6 - | B5 - G5 - - - - - | A5 - C6 - F6 - C6 - | G5 - B5 - E6 - B5 - | A5 - C6 - D6 - B5 - | C6 - - - - - - - |`),
    bass:['C2','G1','A1','E2','F2','E2','F2','C2'], leadVol:.018, bassVol:.06, chordVol:.012, drums:'festival' },
  crane:{ bpm:120, steps:8, style:'chip', inst:'erhu',
    lead:bars(`D5 - - F5 E5 - D5 - | A4 - - - C5 - D5 - | F5 - E5 - D5 - C5 - | A4 - - - - - - - | D5 - F5 - A5 - G5 - | F5 - E5 - D5 - - - | C5 - D5 - E5 - F5 - | D5 - - - - - - - |`),
    bass:['D2','A1','A#1','A1','D2','A#1','C2','D2'], leadVol:.022, bassVol:.07, chordVol:.014, drums:'storm' } });
const MUSIC_OF={prize_wall:'wall',bonus_ticket:'wall',golden_claw:'vault',capsule_rain:'dome',jackpot_crane:'crane'};
const HOME_THEMES=['crypt','pavilion'], isBonusTheme=n=>!HOME_THEMES.includes(n);
const MUSIC={on:true"""

# ---- SFX_INLINE
T['SFX_INLINE'] = """Object.assign(SFX,{
  whir:()=>{ tone(180,.35,{type:'sawtooth',v:.018,to:240}); tone(90,.35,{type:'square',v:.01,to:120}); },
  drop:()=>{ tone(520,.3,{type:'square',v:.025,to:160}); },
  clunk:()=>{ tone(110,.08,{type:'square',v:.06,to:60}); noise(.06,{v:.06,f:900,type:'bandpass'}); },
  grab:()=>{ tone(300,.06,{type:'square',v:.04,to:600}); tone(640,.05,{type:'square',v:.03,at:.06}); noise(.04,{v:.04,f:3000,type:'highpass',at:.03}); },
  buzzer:()=>{ tone(110,.45,{type:'square',v:.05}); tone(116,.45,{type:'square',v:.04}); },
  strain:()=>tone(150,.5,{type:'sawtooth',v:.03,to:210}),
  strike:()=>{ tone(300,.06,{type:'square',v:.04,to:600}); },
  nib:()=>tone(900,.04,{type:'square',v:.02,to:700}),
  reel:()=>{ for(let i=0;i<6;i++) tone(400+i*60,.03,{type:'square',v:.015,at:i*.05}); },
  splash:()=>{ noise(.2,{v:.06,f:1800,type:'bandpass'}); },
  bigsplash:()=>{ noise(.5,{v:.12,f:700,to:200}); tone(120,.4,{type:'square',v:.05,to:50}); },
  crack:()=>{ noise(.12,{v:.12,f:4000,type:'highpass'}); tone(1800,.05,{type:'square',v:.03,to:600}); },
  step:()=>{ noise(.05,{v:.04,f:500,type:'lowpass'}); noise(.05,{v:.04,f:500,type:'lowpass',at:.25}); },
  wind:()=>noise(1.2,{v:.06,f:400,to:1600,type:'bandpass'})
});
"""

# ---- INFO: the game-info page (buildInfo)
# The controls guide and the disclaimer come from the kit (kit/stake-kit.js, KR-16/KR-17): keep the two
# ${StakeKit...} lines. To change the controls guide, set T['CONTROLS'] to a `const KIT_CONTROLS={...};` (see
# KIT_CONTROLS_DEFAULT in kit_build.py and DEFAULT_CONTROLS in _game-kit/shared/kit/rules.js).
T['INFO'] = r"""function buildInfo(){
  const bet=displayedRound?displayedRound.bet:selectedBet(),cur=money;
  const icon=p=>{ const k=p||'coins'; ICONS[k]=ICONS[k]||iconURL(p); return '<img class="ico" alt="" src="'+ICONS[k]+'">'; };
  const lv=RGS.levels&&RGS.levels.length?RGS.levels:AMOUNTS;
  const modes=[['grab',1],['grab_2',2],['grab_3',3],['grab_5',5],['grab_10',10],['grab_boost',1]];
  const devEl=document.querySelector('#infoPanel .devonly');
  $('infoBody').innerHTML=`
  <nav class="toc">${['ABOUT','FEATURES','WIN TABLE','SPECIAL','WAYS TO WIN','BONUS BUY','RULES','MORE INFO','CONTROLS'].map((t,i)=>'<a href="#'+(t==='CONTROLS'?'infoControls':'info'+i)+'">'+t+'</a>').join('')}</nav>
  <section id="info0"><h3>ABOUT THE GAME</h3>
    <p>Claw Machine Frenzy is a burst game. Every spin, the claw rides the gantry over an arcade prize machine, drops into the pile and tries to grab a prize. Each grab either comes up empty, or wins a prize from the win table: 40 prizes from a tiny keychain up to the giant golden capsule, and the whole machine itself. The bigger the prize, the bigger the multiplier. You choose the bet and how many grabs to make; everything else plays out on its own.</p>
    <p class="kv"><span>RTP</span><b>96.70%</b><span>MAX WIN</span><b>×25,000 the bet</b><span>YOUR BET</span><b>${cur(bet)}</b></p></section>
  <section id="info1"><h3>FEATURES</h3><ul>
    <li><b>Grabs per spin (1, 2, 3, 5 or 10).</b> Each grab is independent. The total bet is the bet × the number of grabs, and the round wins the sum of every grab's prize.</li>
    <li><b>Empty grabs.</b> Fifteen mishaps can spoil a grab: the prize slips, is dropped on the way, the claw closes on nothing, the prize wobbles off, only the tag comes up, the prize swings loose, a weak grip, the prize topples, the timer runs out, the gantry jams, the prize bounces off the chute rim, the claw tangles, a nudge that falls short, the prize stops on the chute ledge, or a power blip. An empty grab wins nothing. Sometimes the claw rides out a wobble and still wins the prize.</li>
    <li><b>Lucky Token (1.25× bet).</b> Choose LUCKY TOKEN to make one grab that is twice as likely to find the Bonus Ticket and its free Prize Wall bonus. Prizes win the same multiples of the bet. RTP 96.70%, max win ×25,000.</li>
    <li><b>Prizes.</b> A successful grab wins one of the 40 prizes in the win table, from ×1.5 to ×25,000. Bigger prizes pay more, and the heaviest make the claw strain.</li>
    <li><b>Just for fun (no effect on wins).</b> Every new prize is stamped in the <b>Prize Collection</b> (menu) with its rarity, and you can pick a cosmetic <b>claw colour</b>. Wins of ×5,000, ×10,000, ×15,000 and ×20,000 or more get their own celebration (Grand, Legendary, Mythic and Ultimate Prize). Every mode has its own cabinet: the neon arcade machine, a golden cabinet for Lucky Token, the shelves of the Prize Wall, the velvet vault of the Golden Claw, the capsule dome of Capsule Rain and the industrial bay of the Jackpot Crane. The collection is saved on this device only.</li>
    <li><b>Grab features.</b> Grab features build one final prize award per grab. A <b>Lucky Token</b> multiplies a starting amount by ×2, ×3, ×4 or ×5. A <b>Double Grab</b> lifts two prizes at once that make one award together. A <b>Prize Upgrade</b> swaps the capsule in the claw for better ones in stages. The win table lists the final awards.</li>
    <li><b>Bonus Ticket.</b> Any grab can find the Bonus Ticket, which opens a free Prize Wall bonus game.</li>
    <li><b>Bonus games.</b> Prize Wall, Golden Claw, Capsule Rain and Jackpot Crane, each with its own multiplier mechanic (see Bonus Buy).</li>
    <li><b>Bonus levels.</b> A bonus can go up to three levels deep, with at most two level transitions. A secret shelf, the VIP case or more capsules unlock the next level; its exact awarded count is shown as +N GRABS before play continues.</li>
    <li><b>Cabinet dressing.</b> The pile, the marquee lights, the glimmers and the attendant strolling past change from grab to grab. These are cosmetic and do not affect results.</li></ul></section>
  <section id="info2"><h3>WIN TABLE</h3>
    <p>The win table lists final prize awards as multiples of the base bet, per grab. The last column shows the final award at your current bet of ${cur(bet)}. Feature starting amounts, shares and intermediate totals are not separate win table awards; bonus game totals follow the bonus rules.</p>
    <div class="ptable">${PAYTABLE.map(([n,m,p])=>'<div class="prow">'+icon(p)+'<span class="pn">'+n+'</span><span class="pm">×'+m.toLocaleString()+'</span><span class="pw">'+cur(bet*m)+'</span></div>').join('')}</div>
    <p>With several grabs, every grab's wins are added together. Example: 3 grabs at ${cur(bet)} each (total bet ${cur(bet*3)}) with wins of ×2, nothing and ×10 have a total win of ${cur(bet*12)}.</p></section>
  <section id="info3"><h3>SPECIAL SYMBOLS</h3><ul>
    <li>${icon('token')}<b>Lucky Token.</b> Starting amount × token multiplier = final prize award. The starting amount can be below ×1.5 and need not appear in the win table. Examples: ×0.9 × 2 = ×1.8, ×0.5 × 3 = ×1.5 and ×1 × 2 = ×2.</li>
    <li><b>Double Grab.</b> First prize + second prize = one final prize award. For example, ×0.6 + ×0.9 = ×1.5. The second prize is part of the same grab and does not award another full prize.</li>
    <li><b>Bonus Ticket.</b> Opens the Prize Wall bonus for free during a normal spin.</li>
    <li>${icon(null)}<b>Prize Streak (Prize Wall) and crane multiplier (Jackpot Crane).</b> Multiplies each paying grab. It rises every other paying grab and does not go down.</li>
    <li>${icon('token')}<b>Golden Token (Golden Claw).</b> Reveals ×1, ×2, ×3, ×4, ×5 or ×10 and multiplies everything in the bin.</li>
    <li>${icon('capsule_g')}<b>Golden Capsule (Capsule Rain).</b> Each golden capsule adds +1 to the multiplier for every capsule grabbed after it.</li>
    <li><b>Duds.</b> A dust bunny, a price tag, a button or a wrapper win nothing.</li></ul></section>
  <section id="info4"><h3>WAYS TO WIN</h3><ul>
    <li>Each selected grab wins at most one final prize (or one bonus game total). Lucky Token starting amounts and Double Grab shares build that result and are not added again. There are no lines or reels.</li>
    <li>The round win is the sum of all grabs in the round, shown at the end of the spin.</li>
    <li>In bonus games, every prize wins its value × the multiplier shown, and the bonus wins the total at the end.</li>
    <li>All wins are multiples of the bet (the base bet for bonus features), not of the total bet.</li></ul></section>
  <section id="info5"><h3>BONUS BUY</h3>
    <p>Press BONUS to start a bonus game straight away. The bonus game can be played for your bet amount × the bonus multiplier, taken when you confirm. Every bonus game can reach the ×25,000 max win.</p>
    <div class="bgrid">${BUYS.map(b=>{ const I=BUY_INFO[b.name], c=costOf(b.name); return '<div class="bcard"><div class="bname">'+b.label+' · '+I.game+'</div><p class="kv"><span>PRICE</span><b>'+c+'× bet = '+cur(bet*c)+'</b><span>RTP</span><b>96.70%</b><span>MULTIPLIERS</span><b>'+I.mults+'</b></p><p>'+I.text+'</p></div>'; }).join('')}</div>
    <p>A bought bonus is a single round: it plays out in full and wins its total. Buying a bonus does not change the odds of any other spin.</p>
    <p><b>A bonus can end with no win.</b> Sometimes the claw fills the prize bin and then loses all of it, and the bonus wins nothing:</p>
    <ul><li><b>Prize Wall</b> (and the Bonus Ticket): the machine TILTs and the bin spills, or a power cut resets the bin.</li>
    <li><b>Golden Claw:</b> a coin jam puts the machine out of order, or the Golden Token slips and smashes the bin.</li>
    <li><b>Capsule Rain:</b> the bin cracks and the prizes roll away, or the alarm rings and the attendant takes them back.</li>
    <li><b>Jackpot Crane:</b> the cable snaps and the claw falls into the bin, or the machine overloads.</li></ul>
    <p><b>Max win.</b> Every mode can award ×25,000, and each has its own max-win finale:</p>
    <ul><li>Base game: the claw won't let go, and a giant claw pulls the whole machine out of the arcade.</li>
    <li>Multi-grab modes: a parade of claws carries golden prizes along the gantry.</li>
    <li>Prize Wall: the whole wall bursts into coins.</li>
    <li>Golden Claw: the token case opens and showers the cabinet with gold.</li>
    <li>Capsule Rain: the claw is crowned and every capsule turns gold.</li>
    <li>Jackpot Crane: the claw lifts the giant golden capsule.</li></ul></section>
  ${StakeKit.controlsGuide(KIT_CONTROLS)}
  <section id="info6"><h3>GENERAL RULES</h3><ul>
    <li>Bets range from ${cur(lv[0])} to ${cur(lv[lv.length-1])} per grab. Use − and + to change the bet.</li>
    <li>The maximum win is ×25,000 the bet per round. If a round would award more, the win is capped at ×25,000 the bet.</li>
    <li>All prize amounts and feature calculations use the base bet, not the total bet for all grabs. The final prize award matches the win table. Starting amounts and shares may be smaller than its minimum; the animation labels these separately. Prize pictures and the bin do not determine the award.</li>
    <li>Every outcome is decided by the game server when the spin starts. The animation only shows that outcome; speeding it up or closing the game does not change it.</li>
    <li>SPIN (or the SPACE key) starts a round. Pressing it again during a round speeds up the animation. On compact screens, tap the grab-count button to cycle through 1, 2, 3, 5, 10 and Lucky Token.</li>
    <li>TURBO plays every round faster. It changes only the animation speed, never the result.</li>
    <li>AUTO plays 10, 25, 50, 100 or unlimited rounds in a row at the current bet and grab count. It stops when the rounds run out, when you press STOP (or SPIN), and, if you set them, when a bonus game starts, when one win reaches your win limit, or when your losses reach your loss limit. Unlimited autoplay needs a loss limit. Limits are multiples of the total bet.</li>
    <li>Big wins of 20×, 100× and 500× the total bet or more are celebrated as BIG, MEGA and EPIC WIN. SESSION BEST shows your biggest win since the game was opened.</li>
    <li>SOUND turns all audio on or off; MUSIC turns only the background music on or off.</li>
    <li>If you are disconnected during a round, reload the game to see the round finish. The result is already settled.</li></ul></section>
  <section id="info7"><h3>MORE INFO</h3>
    <table class="mtable"><thead><tr><th>MODE</th><th>GRABS</th><th>TOTAL BET</th><th>RTP</th><th>MAX WIN</th></tr></thead><tbody>
    ${modes.map(([m,n])=>{ const c=costOf(m); return '<tr><td>'+modeName(m)+'</td><td>'+n+'</td><td>'+c+'× bet = '+cur(bet*c)+'</td><td>96.70%</td><td>×25,000</td></tr>'; }).join('')}
    ${BUYS.map(b=>'<tr><td>'+b.label+'</td><td>bonus</td><td>'+costOf(b.name)+'× bet = '+cur(bet*costOf(b.name))+'</td><td>96.70%</td><td>×25,000</td></tr>').join('')}
    </tbody></table>
    <p>The theoretical return to player (RTP) is 96.70% in every mode. It is a long-term average over a very large number of rounds; results over a short session can differ a lot.</p>
    ${StakeKit.disclaimerHtml()}</section>`;
  if(devEl) $('infoBody').appendChild(devEl);
}"""

# ---- logo (make_logo.py): rows of words, each with a top-to-bottom colour ramp; the emblem is optional
T['LOGO'] = {'x': 46, 'indent': [0, 16], 'rows': [
    [16, [('CLAW', ['#ffe0f4', '#ff8ad0', '#ff4aa8', '#c8207a']), ('MACHINE', ['#e0fbff', '#8ae8ff', '#3ac0f0', '#1a7ab8'])]],
    [24, [('FRENZY!', ['#fff8c0', '#ffe066', '#ffcc22', '#f0a020', '#c07010'])]]]}
def _emblem(d):                     # the claw holding a gold capsule
    rect, disc, line, px = d['rect'], d['disc'], d['line'], d['px']; cx = 22
    rect(cx-1, 0, 2, 14, '#a8acb8'); rect(cx-8, 14, 16, 6, '#c8ccd8'); rect(cx-8, 14, 16, 1, '#ffffff'); rect(cx-8, 18, 16, 2, '#6a6e80'); rect(cx-2, 15, 4, 2, '#ff4aa8')
    line(cx-7, 20, cx-13, 30, '#d8dce8', 2); line(cx-13, 30, cx-8, 40, '#a8acb8', 2); line(cx+6, 20, cx+12, 30, '#d8dce8', 2); line(cx+12, 30, cx+7, 40, '#a8acb8', 2)
    rect(cx-1, 20, 2, 10, '#6a6e80'); disc(cx, 40, 9, '#fff0a0', top='#ffcc22'); rect(cx-9, 40, 19, 1, '#ffffff')
    for (x, y) in [(6, 46), (38, 44), (10, 56), (34, 58), (22, 62)]:
        px[(x, y)] = '#fff6a0'; px[(x-1, y)] = '#ffcc33'; px[(x+1, y)] = '#ffcc33'; px[(x, y-1)] = '#ffcc33'; px[(x, y+1)] = '#ffcc33'
T['LOGO_EMBLEM'] = _emblem
