
/* =====================================================================
   extras: the prize collection, rarity, claw colours, transitions, milestone
   wins, ambience, bonus cards and side panels
   (all presentation only; nothing here touches the book or the wallet)
   ===================================================================== */
const SAVE_KEY='clawMachineFrenzy.v1';
let save={caught:{},best:{},pb:0,pbFish:null,lure:'classic',total:0};
try{ const raw=localStorage.getItem(SAVE_KEY); if(raw) save=Object.assign(save,JSON.parse(raw)||{}); }catch(e){}
function persist(){ try{ localStorage.setItem(SAVE_KEY,JSON.stringify(save)); }catch(e){} }

/* every prize in the win table, smallest to biggest; the rank orders the collection and sets the rarity */
const SPECIES_NAME={keychain:'KEYCHAIN',sticker:'STICKER PACK',duck:'RUBBER DUCK',gumball:'GUMBALL CUP',ball:'BOUNCY BALL',yoyo:'YO-YO',bear_s:'MINI BEAR',bunny:'PLUSH BUNNY',cat:'PLUSH CAT',
  frog:'PLUSH FROG',penguin:'PLUSH PENGUIN',dino:'PLUSH DINO',capsule:'SURPRISE CAPSULE',octopus:'PLUSH OCTOPUS',panda:'PLUSH PANDA',shark:'PLUSH SHARK',capsule_r:'RAINBOW CAPSULE',
  unicorn:'PLUSH UNICORN',robot:'TOY ROBOT',rocket:'TOY ROCKET',pile:'PRIZE PILE',bear_l:'BIG BEAR',dragon:'PLUSH DRAGON',console:'GAME CONSOLE',duck_l:'MEGA DUCK',bear_g:'GOLDEN BEAR',
  whale:'GIANT PLUSH WHALE',crown:'CROWN PLUSH',pile_g:'GOLD PILE',ring:'DIAMOND RING',dragon_l:'JUMBO DRAGON',capsule_p:'PLATINUM CAPSULE',robot_g:'GOLDEN ROBOT',capsule_l:'LEGENDARY CAPSULE',
  mega:'THE MEGA PLUSH',capsule_g:'GIANT GOLDEN CAPSULE',machine:'THE WHOLE MACHINE'};
const SPECIES=Object.keys(SPECIES_NAME);
const FISH_CM={}; SPECIES.forEach((k,i)=>FISH_CM[k]=i+1);          // the rank (kept under the shared name the panels sort by)
const RARITY=['COMMON','UNCOMMON','RARE','EPIC','LEGENDARY'], RARITY_COL={COMMON:'#c8c0d0',UNCOMMON:'#7ae06a',RARE:'#6ac8ff',EPIC:'#d08aff',LEGENDARY:'#ffcc33'};
function rarityOf(it){ const r=FISH_CM[it]||1; return r>=34?'LEGENDARY':r>=26?'EPIC':r>=17?'RARE':r>=8?'UNCOMMON':'COMMON'; }
function fmtSize(r){ return typeof r==='string'?r:rarityOf(SPECIES[(r||1)-1]); }
function sizeCm(it){ return FISH_CM[it]||1; }

let cameo=null, shownPrize=null, toastT=null;
function toast(head,body){ const el=$('fishToast'); if(!el) return; el.querySelector('.th').textContent=head; el.querySelector('.tb').textContent=body; el.hidden=false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  clearTimeout(toastT); toastT=setTimeout(()=>{ el.hidden=true; },2600); }
function onFishShown(it){
  if(typeof bannerEl!=='undefined'&&!bannerEl.hidden&&bannerEl.classList.contains('climb')){ bTier.textContent='WON!'; if(typeof catchX==='number'&&catchX>0&&round){ bMult.textContent=fmtX(catchX); bAmt.textContent=''; } }
  if(!FISH_CM[it]) return;
  const rank=FISH_CM[it], replay=!!(round&&round.replay), rar=rarityOf(it);
  const pb=!replay&&rank>(save.pb||0)&&save.total>0;
  if(typeof catchX==='number'&&catchX>=100&&(roomTheme==='crypt'||roomTheme==='pavilion')&&it!=='machine'&&!(typeof maxEl!=='undefined'&&!maxEl.hidden)) trophy={it,cm:rank,t:0};
  if(typeof bannerEl!=='undefined'&&!bannerEl.hidden){ let sz=bannerEl.querySelector('.szt'); if(!sz){ sz=document.createElement('div'); sz.className='szt'; bannerEl.appendChild(sz); } sz.textContent=rar; sz.style.color=RARITY_COL[rar]; }
  if(!replay){
    const first=!save.caught[it]; save.caught[it]=(save.caught[it]||0)+1; save.total=(save.total||0)+1;
    save.best[it]=rank; if(rank>(save.pb||0)){ save.pb=rank; save.pbFish=it; }
    pendingRec.push({it,cm:rank,x:(typeof catchX==='number'&&catchX>0)?catchX:null,b:!(roomTheme==='crypt'||roomTheme==='pavilion')});
    persist();
    if((first||pb)&&(roomTheme==='crypt'||roomTheme==='pavilion')) setTimeout(()=>{ catchCard(it,rank,first,pb); sfx('chime'); },1100);
  }
  try{ buildPondPanel(); }catch(e){}
}
function drawRuler(){}
function drawCameo(){}

/* claw colours: purely cosmetic */
const LURES={
  classic:{name:'BUBBLEGUM',c:'#e83a7a'}, mint:{name:'MINT',c:'#3ac89a'}, sky:{name:'SKY BLUE',c:'#3a9ae8'},
  grape:{name:'GRAPE',c:'#8a4ae0'}, tangerine:{name:'TANGERINE',c:'#f08a2a'}, chrome:{name:'CHROME',c:'#9aa4b8'}};
function applySkin(){ const L=LURES[save.lure]||LURES.classic; gob.skin=L.c; }
applySkin();
function lureDraw(x,y,t){}
function lureIcon(k){ const c=document.createElement('canvas'); c.width=48; c.height=48; const keep=sx, ks=gob.skin, kx=gob.x, kb=bob; sx=c.getContext('2d'); sx.imageSmoothingEnabled=false;
  try{ sx.setTransform(1.5,0,0,1.5,0,0); sx.fillStyle='#24163a'; sx.fillRect(0,0,32,32); gob.skin=(LURES[k]||LURES.classic).c; const e=Object.assign({},gob,{x:12,mood:'happy',prize:null,pose:'rod',scale:1}); bob=null; sx.translate(4,-7); drawRig(e,0); }
  finally{ sx=keep; gob.skin=ks; gob.x=kx; bob=kb; } return c.toDataURL(); }
function buildLures(){
  $('lureGrid').innerHTML=Object.keys(LURES).map(k=>'<button class="lcard'+(save.lure===k?' on':'')+'" data-lure="'+k+'"><img alt="" src="'+lureIcon(k)+'"><span>'+LURES[k].name+'</span></button>').join('');
  $('lureGrid').querySelectorAll('.lcard').forEach(b=>b.addEventListener('click',()=>{ save.lure=b.dataset.lure; persist(); applySkin(); buildLures(); sfx('pop'); }));
  const rm=$('motionToggle'); if(rm){ rm.textContent='REDUCE MOTION: '+(reduceMotion?'ON':'OFF'); rm.classList.toggle('on',reduceMotion); rm.onclick=()=>{ reduceMotion=!reduceMotion; save.rm=reduceMotion; persist(); buildLures(); sfx('pop'); }; }
}
function buildJournal(){
  const got=SPECIES.filter(k=>save.caught[k]).length;
  $('journalCount').textContent=got+' / '+SPECIES.length+' PRIZES';
  $('journalPB').textContent=save.pbFish?'RAREST: '+SPECIES_NAME[save.pbFish]+' · '+rarityOf(save.pbFish):'RAREST: —';
  $('journalGrid').innerHTML=SPECIES.map(k=>{ const n=save.caught[k]||0, src=iconURL(k), r=rarityOf(k);
    return '<div class="jcard'+(n?' got':'')+'"><img class="ico'+(n?'':' sil')+'" alt="" src="'+src+'"><div class="jn">'+(n?SPECIES_NAME[k]:'???')+'</div><div class="js" style="color:'+RARITY_COL[r]+'">'+r+(n?' · ×'+n:'')+'</div>'+(n?'<div class="stamp">✓</div>':'')+'</div>'; }).join('');
}

/* =====================================================================
   themed screen transitions, one per mode
     prize_wall / bonus ticket : a cascade of coins pours down and drains away
     golden_claw               : velvet curtains close and part
     capsule_rain              : a wall of capsules rains down and bounces off
     jackpot_crane             : hazard-striped blast doors slam shut and open
     back home ('wave')        : a neon shutter rolls down and up
     grabs selector            : a row of prizes slides past (golden for Lucky Token)
   ===================================================================== */
const TRANS_OF={prize_wall:'coins',bonus_ticket:'coins',golden_claw:'curtain',capsule_rain:'capsules',jackpot_crane:'hazard'};
let trans=null;
function transStart(kind,dir,dur){ trans={kind,dir,t:0,dur:Math.max(.05,dur)}; }
function transTick(dt){ if(!trans) return; trans.t+=dt; if(trans.t>=trans.dur){ if(trans.dir==='in') trans.t=trans.dur; else trans=null; } }
function transCover(){ if(!trans) return 0; const u=Math.min(1,trans.t/trans.dur), e=u<.5?2*u*u:1-Math.pow(-2*u+2,2)/2; return trans.dir==='in'?e:trans.dir==='out'?1-e:u; }
function transSteps(kind,cover,swap,uncover){ return [Do(()=>{ transStart(kind,'in',cover); sfx(kind==='hazard'?'buzzer':kind==='curtain'?'whir':kind==='capsules'?'pop':'coins'); }), Wt(cover), Do(swap), Wt(.12), Do(()=>{ transStart(kind,'out',uncover); }), Wt(uncover*.6)]; }
function drawTrans(t){
  if(!trans) return; const c=transCover(), k=trans.kind; sx.setTransform(HR,0,0,HR,0,0); sx.imageSmoothingEnabled=false;
  if(reduceMotion){ if(k!=='school'&&k!=='goldschool'){ sx.globalAlpha=c; R('#0c0816',0,0,W,H); sx.globalAlpha=1; } return; }
  if(k==='coins'){ const fill=c*(H+30);
    R('#3a2408',0,H-fill,W,fill+2); for(let x=0;x<W;x+=6){ const y=H-fill+Math.sin(x*.5+t*8)*2; R('#5a3a08',x,y-1,6,3); }
    for(let i=0;i<40;i++){ const x=(i*47)%W, y=((i*29+t*140)%(H+40))-20; if(y>H-fill) continue; R(OK,x-2,y-2,5,5); R(i%3?'#f2b632':'#ffe27a',x-1,y-1,3,3); R('#ffffff',x-1,y-1,1,1); }
    for(let x=0;x<W;x+=7) for(let y=H-fill+4;y<H;y+=6){ R(((x+y)/7|0)%2?'#c88a18':'#f2b632',x+((y/6|0)%2)*3,y,4,3); } }
  else if(k==='curtain'){ const w=c*(W/2+8);
    for(const side of [0,1]){ const x0=side?W-w:0; R('#3a0a14',x0,0,w,H); for(let x=0;x<w;x+=6){ R(((x/6)|0)%2?'#7a1428':'#5a0e1e',x0+x,0,4,H); R('#a8203a',x0+x+1,0,1,H); } R('#ffcc33',side?W-w:w-2,0,2,H); }
    R('#ffcc33',0,0,W,3); R('#7a5418',0,3,W,1); }
  else if(k==='capsules'){ const rise=trans.dir==='out'?1+(1-c):c;
    sx.globalAlpha=trans.dir==='out'?c*c:Math.min(1,c*1.4); sx.fillStyle='#10163a'; sx.fillRect(0,0,W,H); sx.globalAlpha=1;
    const cols=['#ff5a8a','#60b0ff','#60e070','#ffb040','#c06aec','#ffcc22'];
    for(let col=0;col<11;col++) for(let row=0;row<9;row++){ const x=8+col*18+(row%2?9:0), y=row*14-10+(rise-1)*(H+40+((col*5)%7)*6)*(-1)+((col*7)%5)*2+Math.abs(Math.sin(t*6+col+row))*-1.5;
      if(y<-14||y>H+14) continue; disc(x,y,6,OK); disc(x,y,5,'#f4f4f8'); for(let dy=-5;dy<0;dy++){ const hw=Math.round(Math.sqrt(25-dy*dy)); R(cols[(col+row)%6],x-hw,y+dy,hw*2,1); } R(OK,x-5,y,11,1); R('#ffffff',x-3,y-3,1,1); } }
  else if(k==='hazard'){ const gap=(1-c)*(H/2+10), top=H/2-gap, bot=H/2+gap;
    if(c>.92){ sx.globalAlpha=(c-.92)/.08*.6; R('#fff0c0',0,0,W,H); sx.globalAlpha=1; }
    for(const [y0,y1] of [[top-H,top],[bot,bot+H]]){ R('#1a1a1c',-2,y0,W+4,y1-y0); R(OK,-2,y1===top?top-4:bot,W+4,4);
      for(let x=-12;x<W+12;x+=12){ sx.fillStyle='#ffb020'; sx.beginPath(); const yy=y1===top?top-12:bot+4; sx.moveTo(x,yy+8); sx.lineTo(x+6,yy+8); sx.lineTo(x+14,yy); sx.lineTo(x+8,yy); sx.fill(); } }
    R('#ff3a2a',W/2-3,top-3,6,2); R('#ff3a2a',W/2-3,bot+1,6,2); }
  else if(k==='wave'){ const h=c*(H+6);                              // a neon shutter rolls down over the glass, then up
    R('#1a0e2a',0,0,W,h); for(let y=0;y<h;y+=5){ R('#2a1640',0,y,W,1); R('#120a20',0,y+3,W,1); }
    R('#ff4aa8',0,h-3,W,2); R('#ffd0f0',0,h-2,W,1);
    if(c>.5){ sx.globalAlpha=Math.min(1,(c-.5)*2); sx.font='8px "Press Start 2P", monospace'; sx.textAlign='center'; sx.fillStyle='#ffd0f0'; sx.fillText('CLAW MACHINE',W/2,Math.min(h-12,H/2)); sx.textAlign='left'; sx.globalAlpha=1; } }
  else if(k==='school'||k==='goldschool'){ const p=c, gold=k==='goldschool';
    const list=gold?['bear_g','capsule_g','crown','pile_g','ring','robot_g']:['bunny','duck','cat','frog','capsule','penguin','dino','panda'];
    for(let i=0;i<12;i++){ const ky=30+((i*37)%70), kx=-30+p*(W+60)-((i*23)%60); sx.globalAlpha=Math.sin(Math.PI*p)*.95; drawPrize(list[i%list.length],kx,ky+Math.sin(t*8+i)*2,t); }
    sx.globalAlpha=1; }
}

/* =====================================================================
   milestone wins: 5,000x, 10,000x, 15,000x, 20,000x of the bet get their own celebration
     5k  GRAND PRIZE      prizes leap out of the pile, coin fountains
     10k LEGENDARY PRIZE  + fireworks over the cabinet
     15k MYTHIC PRIZE     + a giant golden capsule floats across
     20k ULTIMATE PRIZE   + the cabinet turns gold and capsules rise
   ===================================================================== */
const MILESTONES=[[5000,'GRAND PRIZE'],[10000,'LEGENDARY PRIZE'],[15000,'MYTHIC PRIZE'],[20000,'ULTIMATE PRIZE']];
function milestoneTier(m){ let t=-1; MILESTONES.forEach(([x],i)=>{ if(m>=x) t=i; }); return t; }
let mile=null, mileP=[];
function milestoneWin(t,m,win,then){
  const keep=!bannerEl.hidden; bannerEl.hidden=true; musicDuck(.3);
  maxEl.hidden=false; maxEl.className='maxfx'; mile={t,k:0,leapT:0,fwT:0,lanT:0}; mileP=[]; if(t>=3){ mx.confetti=true; } mx.cine=t>=2?.5:0;
  const labels=['BIG WIN','MEGA WIN','EPIC WIN'].concat(MILESTONES.slice(0,t+1).map(x=>x[1])), dur=3.0+t*.8; let lvl=-1;
  sfx('sting',2); flash(.25);
  play([Tw(dur,k=>{ mile.k=k;
      const l=Math.min(labels.length-1,Math.floor(k*labels.length*1.05)); if(l!==lvl){ lvl=l; mxTier.textContent=labels[l]; sfx(l>=3?'finale':'sting',Math.min(3,l)); shake(.3,Math.min(4,1+l)); if(l>=3) flash(.3); maxEl.classList.remove('pop'); void maxEl.offsetWidth; maxEl.classList.add('pop'); }
      const e=1-Math.pow(1-k,2); mxMult.textContent=fmtX(Math.round(m*e)); mxAmt.textContent='+'+money(Math.round(win*e*100)/100);
      if(Math.random()<.4) coin(arand(50,182),112,arand(-60,60),arand(-220,-140),arand(80,104),2); }),
    Do(()=>{ mxTier.textContent=MILESTONES[t][1]; mxMult.textContent=fmtX(m); mxAmt.textContent='+'+money(win); maxEl.classList.add('final'); sfx('coins'); sfx('finale'); gob.mood='happy'; hop(); }),
    Wt(1.6+t*.3), Do(()=>{ maxEl.hidden=true; mile=null; mileP=[]; mx.confetti=false; mx.cine=0; musicDuck(1); if(keep) bannerEl.hidden=false; then(); })]);
}
const LEAP=['bunny','bear_s','duck','capsule','frog','cat','unicorn','panda'];
function mileTick(dt){
  if(!mile) return; const t=mile.t;
  mile.leapT-=dt; if(mile.leapT<=0){ mile.leapT=(.28-t*.03)*(gfxQ<1?2:1); const x=arand(56,180), y=arand(84,100); parts.push({t:'jump',item:t>=2&&Math.random()<.3?'bear_g':LEAP[Math.floor(arand(0,LEAP.length))],x,y,dx:arand(-18,18),h:arand(18,34),life:.8,max:.8}); puff(x,y,4); }
  if(t>=1){ mile.fwT-=dt; if(mile.fwT<=0){ mile.fwT=.45-t*.06; const fx=arand(20,172), fy=arand(18,40), col=['#ffd050','#ff6a8a','#8ae0ff','#a8ff8a','#ffffff'][Math.floor(arand(0,5))]; for(let i=0;i<22;i++){ const a=i/22*Math.PI*2, sp=arand(18,34); mileP.push({k:'fw',x:fx,y:fy,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:1.1,c:col}); } sfx('pop'); } }
  if(t>=3){ mile.lanT-=dt; if(mile.lanT<=0){ mile.lanT=gfxQ<1?.18:.07; mileP.push({k:'cap',x:arand(14,180),y:H+6,vx:arand(-2,2),vy:arand(-16,-9),life:9,ph:arand(0,6),c:['#ff5a8a','#60b0ff','#ffcc22','#60e070'][Math.floor(arand(0,4))]}); } }
  for(const p of mileP){ p.life-=dt; p.x+=p.vx*dt; p.y+=p.vy*dt; if(p.k==='fw'){ p.vy+=20*dt; p.vx*=.98; } }
  mileP=mileP.filter(p=>p.life>0&&p.y>-12);
}
function drawMilestone(t){
  if(!mile) return; const T2=mile.t;
  if(T2>=3){ sx.globalAlpha=.24*Math.min(1,mile.k*3); R('#ffc040',0,0,W,H); sx.globalAlpha=1; }
  if(T2>=2){ const k=mile.k, x=-30+k*(W+60), y=48+Math.sin(k*9)*6; sx.globalAlpha=.25; disc(Math.round(x),Math.round(y-12),22,'#fff0a0'); sx.globalAlpha=1; drawPrize('capsule_g',x,y,t); }
  for(const p of mileP){
    if(p.k==='fw'){ sx.globalAlpha=Math.min(1,p.life*1.5); R(p.c,p.x,p.y,1,1); R('#ffffff',p.x-p.vx*.02,p.y-p.vy*.02,.5,.5); }
    else { const a=Math.min(1,p.life/2), x=p.x+Math.sin(t*1.5+p.ph)*1.5; sx.globalAlpha=a; disc(Math.round(x),Math.round(p.y),3,OK); disc(Math.round(x),Math.round(p.y),2,'#f4f4f8'); R(p.c,x-2,p.y-2,4,2); } }
  sx.globalAlpha=1;
}

/* =====================================================================
   adaptive quality and reduced motion
   ===================================================================== */
let gfxQ=2, qAcc=0, qN=0, qSlow=0;
if(save.rm) reduceMotion=true;
function qualityTick(dt){
  qAcc+=dt; qN++;
  if(qAcc>=2){ const avg=qAcc/qN; if(avg>1/38){ qSlow++; if(qSlow>=2&&gfxQ>0){ gfxQ--; qSlow=0; } } else if(avg<1/55){ qSlow=Math.max(0,qSlow-1); } qAcc=0; qN=0; }
}

/* =====================================================================
   ambience: an arcade hum shaped per cabinet, with distant bleeps and coin drops
   ===================================================================== */
let ambNode=null, ambF=null, ambG=null, ambScene='', ambT=0;
const AMB={crypt:[260,.014],pavilion:[300,.012],cellar:[340,.014],lair:[200,.011],throne:[420,.013],storm:[160,.03]};
function ambienceTick(dt){
  if(!AC||!master||AC.state!=='running') return;
  if(!ambNode){ try{ const len=AC.sampleRate*2, buf=AC.createBuffer(1,len,AC.sampleRate), ch=buf.getChannelData(0); let b=0; for(let i=0;i<len;i++){ b=b*.97+(Math.random()*2-1)*.03; ch[i]=b*6+(Math.random()*2-1)*.1; }
      ambNode=AC.createBufferSource(); ambNode.buffer=buf; ambNode.loop=true; ambF=AC.createBiquadFilter(); ambF.type='lowpass'; ambG=AC.createGain(); ambG.gain.value=0;
      ambNode.connect(ambF); ambF.connect(ambG); ambG.connect(master); ambNode.start(); }catch(e){ ambNode=null; return; } }
  const cfg=AMB[roomTheme]||AMB.crypt, on=soundOn?1:0, key=roomTheme+'|'+on;
  if(key!==ambScene){ ambScene=key; ambF.frequency.setTargetAtTime(cfg[0],AC.currentTime,.8); ambG.gain.setTargetAtTime(cfg[1]*on,AC.currentTime,.8); }
  if(!soundOn) return;
  ambT-=dt; if(ambT>0) return; ambT=.25;
  try{
    if(Math.random()<.05){ const f=600+Math.floor(Math.random()*6)*120; for(let k=0;k<3;k++) tone(f*(1+k*.25),.05,{type:'square',v:.004,at:k*.07}); }   // a distant cabinet's jingle
    if(Math.random()<.02){ for(let k=0;k<3;k++) tone(2200+k*300,.04,{type:'sine',v:.006,at:k*.06}); }                                       // coins dropping somewhere
    if(roomTheme==='storm'&&Math.random()<.03) noise(.8,{v:.04,f:140,type:'lowpass'});
  }catch(e){}
}

/* =====================================================================
   build-up before the drop: a glimmer in the pile before the bigger prizes,
   and now and then one that fades before an empty grab (presentation only)
   ===================================================================== */
let lurk=null, lineHint=null, catchX=null, lastRaid=null;
function lurkTick(dt){ if(!lurk) return; lurk.t+=dt; if(lurk.gone) lurk=null; else if(lurk.leave&&lurk.t>3) lurk=null; }

/* bonus start and end cards */
const BONUS_INFO={prize_wall:['PRIZE WALL','Three shelves of prizes behind the glass. Every other prize you grab raises the Prize Streak. The bin is banked at the end. A bust empties it.'],
  bonus_ticket:['BONUS TICKET','The ticket opened a free Prize Wall! Every other prize you grab raises the Prize Streak. A bust empties the bin.'],
  golden_claw:['GOLDEN CLAW','Grab from the gold row, then lift the Golden Token from its case: ×1 to ×10 on the whole bin. A bust (a coin jam, or the token slips) empties the bin.'],
  capsule_rain:['CAPSULE RAIN','Grab the floating capsules. Each golden capsule adds +1 to the multiplier after it. The bin is banked at the end. A bust empties it.'],
  jackpot_crane:['JACKPOT CRANE','The heavy-duty crane. Every grab is a big prize or nothing, and every other prize raises the crane multiplier. A bust empties the bin. The giant golden capsule waits at the back.']};
function showCard(html,cls){ const el=$('bonusCard'); if(!el) return; el.className='bonuscard '+(cls||''); el.innerHTML=html; el.hidden=false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
function hideCard(){ const el=$('bonusCard'); if(el) el.hidden=true; }
function bonusCardIntro(tier,n){ const I=BONUS_INFO[tier]||BONUS_INFO.prize_wall;
  showCard('<div class="bk">BONUS GAME</div><div class="bt">'+I[0]+'</div><p>'+I[1]+'</p><div class="bn">'+n+' '+(tier==='capsule_rain'?'CAPSULES':'GRABS')+'</div>','bc-intro'); bannerEl.hidden=true; sfx('chime'); }
function bonusCardSummary(total){
  if(!lastRaid) return; if(typeof maxEl!=='undefined'&&!maxEl.hidden) return; const got={}; let cnt=0;
  for(const g of lastRaid.gr.grabs){ if(!g.amount||g.levelUp) continue; const k=g.prize&&FISH_CM[g.prize]?g.prize:'bunny'; got[k]=(got[k]||0)+1; cnt++; }
  const rows=Object.keys(got).sort((a,b)=>(FISH_CM[b]||0)-(FISH_CM[a]||0)).slice(0,8).map(k=>'<div class="br"><img class="ico" alt="" src="'+iconURL(k)+'"><span>'+(SPECIES_NAME[k]||k)+'</span><b>×'+got[k]+'</b></div>').join('');
  showCard('<div class="bk">'+(BONUS_INFO[lastRaid.tier]||BONUS_INFO.prize_wall)[0]+' · YOUR BIN</div><div class="bl">'+(rows||'<p>no prizes this time</p>')+'</div><div class="bn">'+cnt+' PRIZES · TOTAL '+fmtX(total/U)+'</div>','bc-sum'); bannerEl.hidden=true; sfx('coins'); }

/* prize cards for new or rarer prizes */
let cardT=null;
let cardBlock=0;
function catchCard(it,cm,first,pb){
  const el=$('catchCard'); if(!el||performance.now()<cardBlock||(typeof maxEl!=='undefined'&&!maxEl.hidden)) return;
  if(PV.on&&(typeof bannerEl==='undefined'||bannerEl.hidden)) return;
  const r=rarityOf(it);
  if(typeof bannerEl!=='undefined'&&!bannerEl.hidden){ let tg=bannerEl.querySelector('.jtag'); if(!tg){ tg=document.createElement('div'); tg.className='jtag'; bannerEl.appendChild(tg); } tg.textContent=first?'★ NEW · COLLECTION '+Object.keys(save.caught).length+'/'+SPECIES.length:'★ RAREST YET · '+r; return; }
  el.innerHTML='<img alt="" src="'+iconURL(it)+'"><div><div class="cn">'+(SPECIES_NAME[it]||it)+(first?' <span class="new">NEW</span>':pb?' <span class="new pb">RAREST</span>':'')+'</div><div class="cs" style="color:'+RARITY_COL[r]+'">'+r+(catchX?' · '+fmtX(catchX):'')+'</div>'+(first?'<div class="cj">COLLECTION '+Object.keys(save.caught).length+'/'+SPECIES.length+'</div>':'')+'</div>';
  el.hidden=false; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); clearTimeout(cardT); cardT=setTimeout(()=>{ el.hidden=true; },2400);
}
const SEASONS={};
function seasonNow(){ return 'none'; }

/* loading-screen tips */
const TIPS=['TIP: Lucky Token doubles your chance of the Bonus Ticket.','TIP: bigger prizes pay more, and the heaviest ones make the claw strain.','TIP: a golden glimmer in the pile means something special is close.',
  'TIP: every new prize is stamped in your Prize Collection (menu).','TIP: pick a claw colour in Claw Colours (menu).','TIP: the Jackpot Crane is the wildest bonus: rare, huge prizes.',
  'TIP: in 3, 5 and 10-grab rounds empty grabs resolve quickly.','TIP: ×5,000 and up earns a Grand, Legendary, Mythic or Ultimate Prize.'];
{ let ti=0; setInterval(()=>{ const el=document.getElementById('introTip'); if(!el||!el.offsetParent) return; ti=(ti+1)%TIPS.length; el.textContent=TIPS[ti]; },3800); }

/* portrait phones: a rail of the biggest prizes under the controls */
function buildRail(){ const el=document.getElementById('catchRail'); if(!el) return;
  const top=[['machine',25000,'THE WHOLE MACHINE'],['capsule_g',10000,'GOLDEN CAPSULE'],['mega',5000,'THE MEGA PLUSH'],['capsule_l',1500,'LEGENDARY CAPSULE'],['robot_g',1000,'GOLDEN ROBOT']];
  const pay=k=>{ const w=(typeof PAYTABLE!=='undefined')?PAYTABLE.filter(p=>p[2]===k).map(p=>p[1]):[]; return w.length?Math.max(...w):null; };
  el.innerHTML='<div class="rt">TOP PRIZES<small>PAYS PER GRAB</small></div><div class="rr">'+top.map(([k,m,nm])=>{ const v=pay(k)||m; return '<div class="ri"><img alt="" src="'+bigIcon(k)+'"><span>'+nm+'</span><b>×'+v.toLocaleString()+'</b></div>'; }).join('')+'</div>'; }

/* desktop: "your prizes" panel on the right, balancing the prizes panel on the left */
function buildPondPanel(){ { const ri=document.getElementById('railInfo'); if(ri){ const n2=Object.keys(save.caught||{}).length; ri.innerHTML='<img src="assets/game-logo.png" alt="Claw Machine Frenzy"><span>COLLECTION <b>'+n2+'/'+SPECIES.length+'</b></span>'; } }
  const el=document.getElementById('pondPanel'); if(!el) return;
  const n=Object.keys(save.caught||{}).length, pct=Math.round(n/SPECIES.length*100), pf=save.pbFish, rec=(save.recent||[]).map(r=>typeof r==='string'?{it:r}:r).filter(r=>SPECIES_NAME[r.it]).slice(0,5);
  el.innerHTML='<div class="rt">YOUR PRIZES</div>'
    +'<div class="pp"><span>PRIZE COLLECTION</span><b>'+n+' / '+SPECIES.length+'</b><i style="--p:'+pct+'%"></i></div>'
    +'<div class="pp"><span>STILL TO WIN</span><div class="nf">'+SPECIES.filter(k=>!(save.caught||{})[k]).sort((a,b)=>(FISH_CM[b]||0)-(FISH_CM[a]||0)).slice(0,3).map(k=>'<div class="nfi"><img alt="" src="'+bigIcon(k)+'"><span>'+rarityOf(k)+'</span></div>').join('')+'</div></div>'
    +'<div class="pp"><span>RAREST PRIZE</span>'+(pf&&SPECIES_NAME[pf]?'<img alt="" src="'+bigIcon(pf)+'"><b>'+rarityOf(pf)+'</b>':'<em>NO PRIZES YET</em>')+'</div>'
    +'<div class="pp"><span>LAST PRIZES</span><div class="rc">'+(rec.length?rec.map(r=>'<div class="rci'+(r.b?' bon':'')+'"><img alt="" src="'+bigIcon(r.it)+'"><b>'+(r.x?(r.x>=1000?'x'+(Math.round(r.x/100)/10).toLocaleString()+'K':fmtX(r.x>=100?Math.round(r.x):r.x)):'')+'</b><em class="bt">'+(r.b?'BONUS':'')+'</em></div>').join(''):'<em>GRAB TO START</em>')+'</div></div>'; }

/* the whole machine goes into the collection the moment it is won */
function recordMonster(){ try{ const replay=!!(round&&round.replay); if(replay) return; const it=(typeof bob!=='undefined'&&bob&&bob.item==='capsule_g')||(big&&big.kind==='jackpot')?'capsule_g':'machine', cm=FISH_CM[it];
  save.caught[it]=(save.caught[it]||0)+1; save.total=(save.total||0)+1; save.best[it]=cm;
  if(cm>(save.pb||0)){ save.pb=cm; save.pbFish=it; } pendingRec.push({it,cm,x:25000,b:!(roomTheme==='crypt'||roomTheme==='pavilion')}); persist(); }catch(e){} }

/* larger, crisp prize icons for the side panels */
const BIGICON={};
function bigIcon(item){ if(BIGICON[item]) return BIGICON[item];
  const c=document.createElement('canvas'); c.width=96; c.height=44; const keep=sx; sx=c.getContext('2d');
  try{ const L=(FISH_L[item]||20)/2+4; let sc=Math.min(3,40/L); if(sc>=1) sc=Math.floor(sc); sx.imageSmoothingEnabled=false; sx.setTransform(sc,0,0,sc,48-9*sc,42-17*sc); drawPrize(item,9,17,0); sx.setTransform(1,0,0,1,0,0); }
  catch(e){} finally{ sx=keep; } return BIGICON[item]=c.toDataURL(); }
