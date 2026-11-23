/* ---------- the claw machine: a claw mascot rides the gantry and grabs prizes (presentation only; every outcome comes from the book) ---------- */
const MOTES=Array.from({length:14},()=>({x:arand(12,180),y:arand(20,100),ph:arand(0,6.28)}));

/* ---------- state ---------- */
let balance=0;
let phase='idle', speedMul=1, lastBook=null;
const HOME={x:26,y:12};                 // the carriage parks over the prize chute (game px; y is the rail)
const BASKET={x:26,y:108};              // the prize bin at the bottom of the chute
function newGob(extra){ return Object.assign({x:HOME.x,y:HOME.y,facing:'right',moving:false,mood:null,moodT:0,hop:0,scale:1,look:0,pose:'rod',rodA:0,bend:0,prize:null,present:0,hidden:false,wet:0,hatOff:false,stepRate:6,loot:0,carry:null},extra||{}); }
const gob=newGob();
let buddy=null, guard=null, thrown=null, big=null, sackProp=null, meter=null, royal=null, egg=null, bob=null, catchFx=null, lure=null, heldFish=null, netFx=null, weedsOn=0, hatFx=null, rainK=0, critter=null;
function freshMx(){ return {cine:0,dark:0,glow:0,torch:0,hole:0,float:false,vac:false,debris:false,rain:false,confetti:false,snore:false,breath:0,sea:H+10,fade:0,fadeOut:false,out:null,tilt:0}; }
let mx=freshMx(); const mxv={cine:0,dark:0,glow:0,torch:0,hole:0};
let pile=1, regrow=true, tellT=0, nextTell=6;
let room={torch:0,cobweb:true,cat:false};
function resetProps(){
  bust=null; parade=null; charmFx=null; mapFx=null; portal=null; roomDepth=1; irisK=0;
  buddy=null; guard=null; thrown=null; big=null; sackProp=null; meter=null; royal=null; egg=null; bob=null; catchFx=null; lure=null; heldFish=null; netFx=null; weedsOn=0; hatFx=null; rainK=0; critter=null;
  mx=freshMx(); $('maxfx').hidden=true; if(typeof applySkin==='function') applySkin();
  Object.assign(gob,{hidden:false,scale:1,pose:'rod',rodA:0,bend:0,prize:null,present:0,mood:null,look:0,hop:0,wet:0,hatOff:false,crown:false,loot:0,carry:null,facing:'right',gold:false,heavy:false,noHead:false,grip:null,x:HOME.x,y:HOME.y});
}
let parts=[], bubbles=[], glints=[], shakeT=0, shakeMag=0, flashT=0, idleT=0;
let emberAcc=0, glintAcc=0, slideAcc=0, sweatAcc=0, zAcc=0;

/* ---------- sequence engine ---------- */
let queue=[], step=null;
const M=(x,y,sp,o={})=>Object.assign({k:'m',x,y,sp},o);
const Wt=t=>({k:'w',t});
const Do=fn=>({k:'f',fn});
const Tw=(dur,fn)=>({k:'tw',dur,fn});
function play(steps){ queue=steps.slice(); step=null; }
function tickSeq(dt){
  for(let guard=0;guard<30;guard++){
    if(!step){ step=queue.shift(); if(!step){ gob.moving=false; return; } }
    if(step.k==='f'){ step.fn(); step=null; continue; }
    if(step.k==='w'){ step.t-=dt; if(step.t<=0){ step=null; dt=0; continue; } return; }
    if(step.k==='tw'){ step.el=(step.el||0)+dt; const k=Math.min(1,step.el/step.dur); step.fn(k); if(k>=1){ step=null; dt=0; continue; } return; }
    step.el=(step.el||0)+dt;
    const dx=step.x-gob.x, dy=step.y-gob.y, d=Math.hypot(dx,dy), v=step.sp*dt;
    gob.moving=true; if(Math.abs(dx)>.5) gob.facing=dx<0?'left':'right';
    if(step.every){ step.acc=(step.acc||0)+dt; if(step.acc>=step.every){ step.acc=0; step.on(); } }
    const ox=gob.x;
    if(d<=v){ gob.x=step.x; gob.y=step.y; if(bob) bob.x+=gob.x-ox; step=null; gob.moving=false; dt=0; continue; }
    gob.x+=dx/d*v; gob.y+=dy/d*v; if(bob) bob.x+=gob.x-ox; return;     // the claw head rides along with the carriage
  }
}

/* ---------- fx helpers ---------- */
let idleNext=5;
function idleAction(){                               // little bits of life between grabs
  const r=Math.floor(Math.random()*5);
  if(r===0) return [M(HOME.x+10,HOME.y,30),Wt(.3),M(HOME.x,HOME.y,30),Wt(.2)];
  if(r===1) return [Do(()=>{ gob.mood='happy'; bubble('insert coin!',.9,true); }),Wt(1.1),Do(()=>{ gob.mood=null; })];
  if(r===2) return [Do(()=>{ gob.pose='cast'; sfx('clunk'); }),Wt(.5),Do(()=>{ gob.pose='reel'; }),Wt(.3),Do(()=>{ gob.pose='rod'; hop(); }),Wt(.3)];
  if(r===3) return [Do(()=>{ bubble('so many prizes...',.9,true); gob.mood='happy'; }),Wt(1.1),Do(()=>gob.mood=null)];
  return [Do(()=>{ bubble('*whirr*',.9,true); gob.mood='sleepy'; }),Wt(1.1),Do(()=>gob.mood=null)];
}
function bubble(text,t=.9,quiet){ bubbles.push({text,life:t}); if(!quiet && /[a-z]/i.test(text)) gibber(text.length); }
function shake(t,m){ if(reduceMotion) m=Math.min(m,1); shakeT=Math.max(shakeT,t); shakeMag=Math.max(shakeMag,m); }
function flash(t=.18){ if(!reduceMotion) flashT=t; }
function hop(){ gob.hop=.32; }
function coin(x,y,vx,vy,floor,life=2.2){ parts.push({t:'coin',x,y,vx,vy,floor,life}); }
function coinBurst(x,y,n,spread=45){ for(let i=0;i<n;i++) coin(x,y,rand(-spread,spread),rand(-100,-40),y+rand(8,20)); }
function dropCoin(){ coin(gob.x+rand(-4,4),RAIL_Y+6,rand(-30,30),rand(-40,-20),RAIL_Y+30); }
function coinRain(n){ for(let i=0;i<n;i++) coin(rand(14,178),rand(-64,-4),0,rand(0,20),rand(80,104),rand(3,4)); }
function sparks(x,y,n){ for(let i=0;i<n;i++){ const a=rand(0,6.28), s=rand(20,60); parts.push({t:'spark',x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,life:.45}); } }
function smoke(x,y,n){ for(let i=0;i<n;i++) parts.push({t:'smoke',x:x+rand(-4,4),y,vx:rand(-4,4),vy:rand(-20,-10),life:1.1}); }
function dust(x,y){ parts.push({t:'dust',x:x+rand(-3,3),y,vx:rand(-8,8),vy:rand(-6,-2),life:.35}); }
function blast(x,y){ parts.push({t:'blast',x,y,life:.55,max:.55}); smoke(x,y+2,12); }
function puff(x,y,n=6){ for(let i=0;i<n;i++) dust(x+rand(-4,4),y+rand(-1,2)); }
function splash(x,y,n=10,big2){ puff(x,y,Math.min(10,Math.ceil(n/2))); if(big2) sparks(x,y-2,Math.min(16,n)); }   // the old pond calls: a puff of plush fluff
function ripple(x,y,big2){ parts.push({t:'ring',x,y,life:.6,max:.6,r:big2?12:6}); }
function petals(n){ for(let i=0;i<n;i++) parts.push({t:'conf',x:rand(0,W),y:rand(-30,-2),vx:rand(-8,8),vy:rand(14,26),life:4,c:['#ff7ac8','#6ae0ff','#ffe066'][i%3]}); }
function fall(item,x0,y0,x1,y1,dur=.5,arc=0,land){ parts.push({t:'item',item,x0,y0,x1,y1,life:dur,max:dur,arc,land}); }
function plinkTxt(text,x,y,c){ parts.push({t:'txt',text,x:Math.max(VIEW.x0+24,Math.min(VIEW.x1-24,x)),y,vx:0,vy:0,life:1.1,max:1.1,c:c||'#fff6d0'}); }
const up=()=>{}, down=()=>{};

/* ---------- claw actions ---------- */
function tipXY(){ return bob?[bob.x,bob.y+8]:[gob.x,REST_Y+8]; }
function heldBottom(it){ return HELD_GAP+heldH(it)/2; }          // game px from the hub to the bottom of a held prize
/* aim: find the top prize under the claw, turn it into the prize this grab really wins, and return the claw height that
   puts the hub just above it. The same sprite, at the same size and spot, is what the claw then lifts. */
let pileTarget=null, nextPrize=null;
const DUDS=['dust','tag','button','wrapper'];
function aim(x,item,fallbackY){
  pileTarget=null; const pl=PILES[roomTheme]; if(!pl) return fallbackY;
  let best=null, top=1e9;
  for(const o of pl.items){ if(Math.abs(o.x-x)>11) continue; const t=o.y-(FISH_L[o.it]||14)/2; if(t<top){ top=t; best=o; } }
  if(!best) return fallbackY;
  if(item&&FISH_L[item]&&!DUDS.includes(item)){ best.it=item; best.x=x; renderPile(roomTheme); pileTarget=best; return Math.max(REST_Y+6,best.y-heldBottom(item)); }
  return Math.max(REST_Y+6,best.y-(FISH_L[best.it]||14)/2-HELD_GAP-2);
}
function moveTo(x,sp=110){ return [Do(()=>{ sfx('whir'); }), M(Math.round(x),HOME.y,sp)]; }
function dropTo(y,o={}){                              // y may be a function, so the claw can aim when it gets there
  let ty=0;
  return [Do(()=>{ ty=typeof y==='function'?y():y; gob.pose='cast'; if(!bob) bob={state:'drop',x:gob.x,y:REST_Y,item:null}; bob.y0=bob.y; sfx('drop'); }),
    Tw(.16,k=>{ gob.grip=.55+.45*k; }),                                                    // the prongs spread before the drop
    Tw(o.dur||.55,k=>{ if(!bob) return; const e=k<.85?Math.pow(k/.85,1.6)*1.04:1.04-.04*((k-.85)/.15); bob.y=bob.y0+(ty-bob.y0)*Math.min(1.04,e); }),
    Do(()=>{ if(!bob) return; bob.y=ty; bob.state='down'; sfx('clunk'); puff(bob.x,ty+heldBottom(pileTarget?pileTarget.it:'bunny'),o.quiet?2:5); if(!o.quiet) shake(.08,1); }),
    Tw(.12,k=>{ if(bob) bob.y=ty+Math.sin(Math.PI*k)*1.2; })];                            // a little settle into the pile
}
function castTo(x,y,o={}){ return [...moveTo(x,o.sp||(o.dur?140:110)), Wt(o.dur?.05:.15), ...dropTo(y,{dur:o.dur||.55,quiet:o.quiet})]; }
function castAim(x,item,y0,o={}){ return castTo(x,()=>aim(x,item,y0),o); }
function closeClaw(){ return [Do(()=>{ gob.pose='reel'; gob.bend=.6; sfx('grab'); }), Tw(.32,k=>{ gob.grip=1-k*k; }), Do(()=>{ gob.grip=0; if(bob) puff(bob.x,bob.y+heldBottom('bunny')-2,3); }), Wt(.08)]; }
function hold(it){ return Do(()=>{ if(bob&&it){ takeFromPile(bob.x,bob.y,it); bob.item=it; } }); }
function release(){ return [Tw(.14,k=>{ gob.grip=k; })]; }
function strike(){ return [Do(()=>{ if(lurk) lurk.gone=true; }), ...closeClaw(), Do(()=>{ gob.bend=0; })]; }
function liftUp(item,o={}){                           // the cable reels the claw back up, with whatever it caught
  return [Do(()=>{ if(!bob) bob={state:'up',x:gob.x,y:o.from||80}; gob.grip=0; if(item&&!bob.item&&!o.nopile) takeFromPile(bob.x,bob.y,item); bob.item=item||null; bob.y0=bob.y; gob.pose='reel'; gob.bend=o.heavy?1.4:.6; sfx('whir'); }),
    Tw(o.heavy?.3:.14,k=>{ if(bob) bob.y=bob.y0-Math.sin(Math.PI*k)*.8; }),                 // the cable takes the weight first
    Do(()=>{ if(bob&&bob.item) puff(bob.x,bob.y+heldBottom(bob.item),4); gob.bend=o.heavy?1.2:.3; }),
    Tw(o.dur||.7,k=>{ if(!bob) return; const to=o.to!=null?o.to:REST_Y, e=k*k*(3-2*k); bob.y=bob.y0+(to-bob.y0)*e; if(o.heavy){ bob.x=gob.x+Math.sin(k*30)*.8; gob.bend=1.1+.5*Math.abs(Math.sin(k*14)); } })];
}
function carryHome(o={}){ return [Do(()=>{ gob.pose='reel'; }), M(HOME.x,HOME.y,o.sp||100,{keep:true})]; }
function dropChute(item,o={}){                      // open over the chute: the prize tumbles down to the prize window
  return [Do(()=>{ gob.bend=0; }), Tw(.18,k=>{ if(bob) bob.y+= .3; }), ...release(),
    Do(()=>{ const x=gob.x, y=bob?bob.y+heldBottom(item):RAIL_Y+20; if(bob) bob.item=null; gob.pose='cast'; sfx('drop_prize'); fall(item,x,y,SHOW.x,SHOW.y-1,o.dur||.38,0); }),
    Wt(o.dur||.38),
    Do(()=>{ sfx('thunk'); puff(SHOW.x,SHOW.y-2,4); bob=null; gob.grip=null; gob.pose='hold'; gob.prize=item; gob.present=1.2; hop(); sparks(SHOW.x,SHOW.y-8,o.quiet?5:12); if(!o.quiet){ flash(.1); sfx('tier',1); } }),
    Wt(o.hold||.7)];
}
function liftOut(item,o={}){ return [...liftUp(item,{heavy:o.big,dur:o.dur}), ...carryHome({sp:o.big?80:110}), ...dropChute(item,o)]; }
function toBasket(n){
  return [Do(()=>{ const it=gob.prize; gob.prize=null; gob.pose='rod'; if(it) fall(it,SHOW.x,SHOW.y-2,BASKET.x,BASKET.y-2,.3,4); basketFill(n||1); sfx('pop'); }), Wt(.35)];
}
function basketFill(n){ if(!sackProp) sackProp={x:BASKET.x,y:BASKET.y,size:.1}; sackProp.size=Math.min(1,sackProp.size+.05*n); }
function climbWord(x,i){ return x<4?['WIGGLE','IT MOVED!','GRIP!'][i%3]:x<15?['GOOD GRAB!','BIGGER!','HOLD IT!'][i%3]:x<80?['BIG ONE!','HEAVY!','DON\'T DROP IT!'][i%3]:x<400?['HUGE!','WHOA!','IT KEEPS COMING!'][i%3]:['WHAT IS THIS?!','HOLD ON!','SO HEAVY!'][i%3]; }
function climbTrips(climb,ui,whisper){            // the claw tugs at a prize buried in the pile: each tug digs out something bigger
  const s=[];
  climb.forEach((v,i)=>{
    s.push(
      Do(()=>{ gob.pose='reel'; gob.bend=1; if(bob){ puff(bob.x,bob.y+12,whisper?2:6); bob.y-=2; } shake(whisper?.05:.15,1); sfx(whisper?'grab':'strain'); }), Wt(.22),
      Do(()=>{ if(bob) bob.y+=2; ui.showMult(v); sfx('climb',i); if(whisper) bubble('easy...',.55); if(!whisper) hop(); }),
      Wt(.42));
  });
  return s;
}
function fishL(it){ return (typeof FISH_L!=='undefined'&&FISH_L[it])||20; }
function fightLine(item,rounds){                 // a heavy prize: the claw strains, the cable shudders, the prize swings
  const L=fishL(item), s=[];
  for(let r=0;r<rounds;r++){
    s.push(Do(()=>{ gob.pose='reel'; gob.bend=1.5; gob.mood='strain'; sfx('strain'); shake(.3,1+(L>=40?1:0)); bubble(['HNNG!','so heavy...','HOLD!','GRRR!!'][r%4],.5); }),
      Tw(.45,k=>{ if(bob){ bob.x=gob.x+Math.sin(k*18)*2; bob.y-=.15; } gob.bend=1.2+.4*Math.sin(k*20); if(Math.random()<.3) sparks(gob.x+rand(-8,8),RAIL_Y+2,1); }),
      Do(()=>{ sfx('whir'); }), Tw(.35,k=>{ if(bob) bob.x=gob.x; gob.bend=1.1; }));
  }
  return s;
}
/* ---------- shared intro (every grab) ---------- */
function castSpot(){ return [Math.round(rand(PV.on?60:64,PV.on?Math.min(172,PV.vis-12):172)), Math.round(rand(52,58))]; }
function seqIntro(ev){
  const [x,y]=castSpot();
  const s=[Do(()=>{ gob.mood=null; gob.pose='rod'; btnT=0; repile((ev.seed>>>0)||1); sfx('insert'); }), Wt(.25)];
  if(ev.guard) s.push(
    Do(()=>{ guard={x:-12,y:H}; gob.mood='freeze'; bubble('the attendant...',.6); sfx('step'); }),
    Tw(1.5,k=>{ guard.x=-12+k*216; }),
    Do(()=>{ guard=null; gob.mood=null; bubble('phew',.5); }), Wt(.2));
  s.push(...moveTo(x), Do(()=>{ gob.mood='freeze'; }), Tw(.35,k=>{ gob.x=x+Math.sin(k*Math.PI*2)*2; }), Do(()=>{ gob.x=x; gob.mood=null; btnT=.3; sfx('button'); }));
  const H2=typeof lineHint!=='undefined'?lineHint:null;
  if(H2&&(H2.shadow||H2.near)) s.push(Do(()=>{ lurk={x:x,y:y+24,cx:x,cy:y+20,L:H2.size||40,t:0,gone:false,leave:false}; sfx('chime'); }), Wt(.3),
    Do(()=>{ gob.mood='freeze'; bubble(H2.size>=50?'...that\'s SHINY':'...something good',.6); }), Wt(.35));
  s.push(...dropTo(()=>aim(x,nextPrize,y)), Wt(.1));
  if(H2&&H2.near) s.push(Do(()=>{ if(lurk) lurk.leave=true; gob.mood='sad'; bubble('so close...',.6); }), Wt(.45), Do(()=>{ gob.mood=null; }));
  return s;
}

/* ---------- quick grabs: in 3-10 grab rounds, empty grabs and small prizes resolve in about a second ---------- */
const QUICK_LOSS=['nothing...','whiff','empty','hmm','next!','slipped'];
function seqQuick(tier,trapEv,lootEv,ui){
  const [x,y]=castSpot(), s=[...castAim(x,(lootEv&&lootEv.prize)||nextPrize,y,{dur:.3,sp:200,quiet:true}), ...closeClaw()];
  if(tier==='loss') s.push(...liftUp(null,{dur:.3}),
    Do(()=>{ gob.mood='sad'; gob.pose='rod'; bubble(QUICK_LOSS[Math.floor(rand(0,QUICK_LOSS.length))],.4,true); ui.reveal(); }), Wt(.3), Do(()=>{ bob=null; gob.mood=null; ui.done(); }), M(HOME.x,HOME.y,220));
  else { const it=(lootEv&&lootEv.prize)||'keychain';
    s.push(...liftUp(it,{dur:.3}), ...carryHome({sp:220}), ...dropChute(it,{quiet:true,dur:.25,hold:.2}),
      Do(()=>{ gob.mood='happy'; ui.reveal(); }), Wt(.25), ...toBasket(1), Do(()=>{ gob.mood=null; ui.done(); })); }
  return s;
}
/* ---------- loss gags (the grab comes back empty) ---------- */
const LOSS_TXT={slip:'IT SLIPPED!',drop:'DROPPED IT!',whiff:'WHIFF!',wobble:'WOBBLED OFF!',snag:'TAG TORE!',swing:'SWUNG LOOSE!',weak:'WEAK CLAW!',topple:'TOPPLED!',timeout:'TIME UP!',jam:'JAMMED!',bounce:'BOUNCED OUT!',tangle:'TANGLED!',nudge:'SO CLOSE!',chute:'STUCK ON THE LEDGE!',flicker:'POWER BLIP!'};
const LOSS_ITEM=['bear_s','bunny','cat','frog','penguin','duck','capsule','dino','panda','octopus'];
function seqLoss(g,ui){
  const done=()=>{ ui.done(); };
  const it=nextPrize||LOSS_ITEM[Math.floor(rand(0,LOSS_ITEM.length))];
  const home=[Do(()=>{ gob.pose='rod'; }), ...liftUp(null,{dur:.45}), Do(()=>{ bob=null; }), M(HOME.x,HOME.y,120)];
  const end=(mood,t=.8)=>[Do(()=>{ gob.mood=mood||'sad'; }), Wt(t), Do(()=>{ gob.mood=null; gob.pose='rod'; gob.prize=null; critter=null; }), Do(done)];
  const reveal=()=>{ ui.reveal(); sfx('lose'); };
  const dropFrom=(x,y,tx,ty,arc=6)=>{ if(bob) bob.item=null; gob.pose='cast'; gob.grip=.8; fall(it,x,y,tx,ty,.45,arc,true); sfx('drop_prize'); setTimeout(()=>sfx('thunk'),400/Math.max(1,speedMul)); };
  if(g==='slip') return [...strike(), ...liftUp(it,{to:44,dur:.6}),
    Do(()=>{ gob.mood='freeze'; bubble('...',.4); }), Tw(.35,k=>{ if(bob) bob.x=gob.x+Math.sin(k*40)*1; }),
    Do(()=>{ dropFrom(bob.x,bob.y+12,bob.x+rand(-6,6),84); reveal(); }), Wt(.5), Do(()=>{ puff(bob?bob.x:gob.x,84,6); sfx('thunk'); }), ...home, ...end('sad')];
  if(g==='drop') return [...strike(), ...liftUp(it,{dur:.6}), Do(()=>{ gob.mood='happy'; bubble('got it!',.5); }), M(62,HOME.y,90,{keep:true}),
    Do(()=>{ dropFrom(gob.x,REST_Y+12,56,86,4); gob.mood='panic'; bubble('NO NO NO',.6); reveal(); }), Wt(.5), Do(()=>{ puff(56,86,6); sfx('thunk'); bob=null; }), M(HOME.x,HOME.y,120), ...end('sad')];
  if(g==='whiff') return [...strike(), Do(()=>{ bubble('?',.4); }), ...liftUp(null,{dur:.55}), Do(()=>{ gob.mood='sad'; bubble('nothing!',.6); reveal(); }), Wt(.3), Do(()=>{ bob=null; }), M(HOME.x,HOME.y,120), ...end('sad',.5)];
  if(g==='wobble') return [...strike(), ...liftUp(it,{to:36,dur:.7}),
    Do(()=>{ gob.mood='freeze'; sfx('strain'); }), Tw(.8,k=>{ if(bob) bob.x=gob.x+Math.sin(k*20)*(1+k*3); gob.bend=1+k; }),
    Do(()=>{ dropFrom(bob.x,bob.y+12,bob.x+10,86,10); gob.mood='panic'; bubble('WOBBLE...',.6); reveal(); }), Wt(.5), Do(()=>{ puff(bob?bob.x+10:gob.x,86,6); sfx('thunk'); }), ...home, ...end('sad')];
  if(g==='snag') return [...strike(), ...liftUp('tag',{to:50,dur:.5}), Do(()=>{ bubble('just the tag?!',.6); sfx('snap'); reveal(); }), Wt(.4),
    Do(()=>{ if(bob) bob.item=null; fall('tag',bob.x,bob.y+12,bob.x+4,88,.5,2); gob.mood='sad'; }), ...home, ...end('sad',.5)];
  if(g==='swing') return [...strike(), ...liftUp(it,{dur:.6}), M(80,HOME.y,150,{keep:true}),
    Do(()=>{ sfx('buzzer'); shake(.2,1); gob.mood='panic'; bubble('WHOA',.5); }), Tw(.4,k=>{ if(bob) bob.x=gob.x+Math.sin(k*14)*6*(1-k*.3); }),
    Do(()=>{ dropFrom(bob.x,bob.y+12,bob.x+18,84,12); reveal(); }), Wt(.5), Do(()=>{ puff(bob?bob.x+18:98,84,6); sfx('thunk'); bob=null; }), M(HOME.x,HOME.y,120), ...end('sad')];
  if(g==='weak') return [...strike(), Do(()=>{ gob.grip=.2; }), ...liftUp(it,{to:40,dur:.7}),
    Do(()=>{ bubble('weak grip...',.6); }), Tw(.6,k=>{ gob.grip=.2+k*.6; }),
    Do(()=>{ dropFrom(bob.x,bob.y+12,bob.x,84); gob.grip=null; reveal(); }), Wt(.5), Do(()=>{ puff(bob?bob.x:gob.x,84,6); sfx('thunk'); }), ...home, ...end('sad')];
  if(g==='topple') return [...strike(), ...liftUp(it,{dur:.7}), Do(()=>{ gob.mood='happy'; }), Tw(.4,k=>{ if(bob) bob.x=gob.x+k*2; }),
    Do(()=>{ dropFrom(bob.x+2,bob.y+12,bob.x-14,82,18); bubble('it TIPPED',.6); gob.mood='panic'; reveal(); }), Wt(.5), Do(()=>{ puff(gob.x-14,82,6); sfx('thunk'); bob=null; }), M(HOME.x,HOME.y,120), ...end('sad')];
  if(g==='timeout') return [Do(()=>{ critter={kind:'sign',x:110,y:40,text:'TIME!'}; sfx('buzzer'); gob.mood='panic'; bubble('WAIT!',.5); }), Wt(.4),
    ...closeClaw(), Do(()=>{ reveal(); }), ...liftUp(null,{dur:.5}), Do(()=>{ critter=null; bob=null; }), M(HOME.x,HOME.y,120), ...end('sad',.5)];
  if(g==='jam') return [...strike(), ...liftUp(it,{dur:.6}), M(70,HOME.y,80,{keep:true}),
    Do(()=>{ sfx('buzzer'); shake(.3,1); gob.mood='dizzy'; bubble('*clank*',.5); critter={kind:'spark',x:gob.x,y:RAIL_Y}; }), Wt(.6),
    Do(()=>{ dropFrom(gob.x,REST_Y+12,gob.x+3,86,2); critter=null; reveal(); }), Wt(.5), Do(()=>{ bob=null; puff(gob.x+3,86,5); }), M(HOME.x,HOME.y,60), ...end('sad')];
  if(g==='bounce') return [...strike(), ...liftUp(it,{dur:.6}), ...carryHome(),
    Do(()=>{ if(bob) bob.item=null; gob.pose='cast'; fall(it,gob.x,REST_Y+12,40,CHUTE.top-2,.32,0); sfx('drop'); }), Wt(.32),
    Do(()=>{ sfx('thunk'); shake(.15,1); fall(it,40,CHUTE.top-2,58,86,.45,16,true); bubble('the RIM!',.6); gob.mood='panic'; reveal(); }), Wt(.5), Do(()=>{ bob=null; puff(58,86,6); }), ...end('sad')];
  if(g==='tangle') return [...strike(), Do(()=>{ gob.bend=1.5; gob.mood='strain'; sfx('strain'); bubble('stuck!',.5); }), Tw(.8,k=>{ if(bob) bob.y-=Math.sin(k*30)*.3; gob.bend=1.2+.5*Math.sin(k*24); }),
    Do(()=>{ gob.pose='cast'; gob.bend=0; reveal(); bubble('let go...',.5); }), ...home, ...end('sad',.5)];
  if(g==='nudge') return [...strike(), Do(()=>{ bubble('closer...',.5); }), Tw(.5,k=>{ if(bob) bob.y-=.2; }),
    Do(()=>{ gob.pose='cast'; fall(it,bob.x,bob.y+12,bob.x-6,86,.35,4,true); bubble('SO CLOSE',.6); reveal(); }), ...home, ...end('sad',.5)];
  if(g==='chute') return [...strike(), ...liftUp(it,{dur:.6}), M(44,HOME.y,100,{keep:true}),
    Do(()=>{ dropFrom(gob.x,REST_Y+12,45,CHUTE.top-1,0); }), Wt(.45), Do(()=>{ critter={kind:'ledge',item:it,x:45,y:CHUTE.top-1}; sfx('thunk'); gob.mood='freeze'; bubble('...on the edge',.7); }), Wt(.7),
    Do(()=>{ critter=null; fall(it,45,CHUTE.top-1,52,86,.4,6,true); gob.mood='sad'; reveal(); }), Wt(.4), Do(()=>{ bob=null; }), M(HOME.x,HOME.y,100), ...end('sad',.5)];
  // flicker: the lights blink and the claw lets go
  return [...strike(), ...liftUp(it,{to:40,dur:.5}),
    Do(()=>{ mx.dark=1; sfx('buzzer'); gob.mood='freeze'; }), Wt(.18), Do(()=>{ mx.dark=0; }), Wt(.1), Do(()=>{ mx.dark=1; }), Wt(.2),
    Do(()=>{ mx.dark=0; dropFrom(bob.x,bob.y+12,bob.x,84); bubble('POWER BLIP!',.6); reveal(); }), Wt(.5), ...home, ...end('dizzy')];
}
function seqSave(g){                 // a near-miss before the prize holds
  if(g==='wobble') return [...liftUp(LOSS_ITEM[0],{to:58,dur:.3}), Tw(.6,k=>{ if(bob) bob.x=gob.x+Math.sin(k*20)*2; }), Do(()=>{ if(bob){ bob.x=gob.x; bob.item=null; } bubble('it held!',.5); hop(); }), ...dropTo(64,{dur:.2,quiet:true})];
  if(g==='swing') return [Do(()=>{ gob.mood='freeze'; bubble('steady...',.5); }), Tw(.5,k=>{ if(bob) bob.x=gob.x+Math.sin(k*12)*3*(1-k); }), Do(()=>{ gob.mood=null; })];
  if(g==='snag') return [Do(()=>{ bubble('caught on something',.5); gob.bend=1.2; sfx('strain'); }), Wt(.45), Do(()=>{ gob.bend=0; bubble('free!',.5); hop(); })];
  if(g==='weak') return [Do(()=>{ gob.grip=.6; bubble('grip...',.4); }), Wt(.35), Do(()=>{ gob.grip=null; bubble('GRIP!',.5); sfx('grab'); hop(); }), Wt(.15)];
  return [Do(()=>{ gob.mood='freeze'; bubble('slipping...',.5); }), Tw(.4,k=>{ if(bob) bob.y+=.2; }), Do(()=>{ gob.mood=null; bubble('phew!',.5); hop(); })];   // slip
}

/* ---------- prizes ---------- */
function seqLoot(ev,m,ui){
  const done=ui.done, v=ev.variant, P=ev.prize;
  const item=P||(m<2?'keychain':m<5?'duck':m<20?'bunny':m<50?'unicorn':'bear_g');
  const leave=[Wt(.25), Do(()=>{ gob.mood=null; }), Do(done)];
  if(ev.tier==='tiny'||ev.tier==='handful'){
    const s=[...strike(), hold(item), ...liftOut(item,{quiet:m<3})];
    if(v==='juggle') s.push(Do(()=>{ gob.pose='juggle'; gob.mood='happy'; bubble('ta-da',.6); ui.reveal(); }), Wt(.8));
    else if(v==='hood') s.push(Do(()=>{ gob.mood='happy'; bubble('two!',.6); ui.reveal(); fall(item,SHOW.x+6,CHUTE.top+4,SHOW.x+5,SHOW.y-2,.35,0); }), Wt(.6));
    else if(v==='overhead') s.push(Do(()=>{ gob.mood='happy'; hop(); bubble('BONK!',.6); sfx('pop'); ui.reveal(); }), Wt(.5));
    else s.push(Do(()=>{ gob.mood='happy'; bubble(m>=3?'yay!':'nice',.6); ui.reveal(); }), Wt(.5));
    return [...s, ...toBasket(1), ...leave];
  }
  if(ev.tier==='armful'){
    if(v==='goblet') return [...strike(), hold(item), ...climbTrips(ev.climb,ui), ...liftUp(item,{dur:.6}), ...carryHome(),
      ...dropChute(item,{hold:.3}), Do(()=>{ gob.mood='happy'; bubble('POP!',.6); sfx('pop'); flash(.12); sparks(SHOW.x,SHOW.y-10,14); coinBurst(SHOW.x,SHOW.y-10,8,30); ui.reveal(); }), Wt(.8), ...toBasket(2), ...leave];
    if(v==='fight') return [...strike(), hold(item), ...climbTrips(ev.climb,ui), ...fightLine(item,2), ...liftOut(item,{big:true,dur:.9}),
      Do(()=>{ gob.mood=fishL(item)>=28?'strain':'happy'; hop(); bubble(fishL(item)>=28?'SO HEAVY!':'what a prize!',.8); ui.reveal(); }), Wt(.9), ...toBasket(3), ...leave];
    if(v==='sack') return seqScoop(ev,item,ui,done,leave);
    return [...strike(), hold(item), ...climbTrips(ev.climb,ui), ...liftOut(item,{big:m>=20}),
      Do(()=>{ gob.mood='happy'; bubble(m>=20?'WHAT A GRAB!':'got it!',.7); ui.reveal(); }), Wt(.6), ...toBasket(2), ...leave];
  }
  if(v==='fight') return [...strike(), hold(item), Do(()=>{ bubble('BIG ONE!',.5); }), ...climbTrips(ev.climb,ui), ...fightLine(item,3), ...liftOut(item,{big:true,dur:1,hold:.5}),
    Do(()=>{ gob.mood='strain'; flash(.2); shake(.4,2); coinRain(18); sfx('coins'); bubble('WHAT A PRIZE!',.9); ui.reveal(); }), Wt(1.0), Do(()=>{ gob.mood='happy'; hop(); }), Wt(.3), ...toBasket(6), ...leave];
  if(v==='maxwin') return seqMonster(ui,done);
  if(v==='dragon') return [                        // legendary: the pile parts and something glowing rises to meet the claw
    ...strike(), Do(()=>{ gob.bend=1.3; shake(1.0,1); sfx('rumble'); bubble('?!',.5); mx.glow=.7; }), Wt(.6),
    Do(()=>{ catchFx={item:P,x0:bob.x,y0:100,x1:bob.x,y1:bob.y+heldBottom(P)-2,k:0,big:true,arc:0}; flash(.3); shake(.8,3); sfx('chime'); sfx('rumble'); gob.mood='freeze'; bubble('!!',.6); }),
    Tw(1.1,k=>{ catchFx.k=k; if(Math.random()<.5) sparks(catchFx.x0+rand(-10,10),100-30*k,1); }),
    ...climbTrips(ev.climb,ui,true),
    Do(()=>{ catchFx=null; bubble('come here, you!',.8); }), ...liftUp(P,{heavy:true,dur:1.1}), ...carryHome({sp:70}),
    ...dropChute(P,{hold:.3}), Do(()=>{ gob.mood='strain'; flash(.3); sparks(SHOW.x,SHOW.y-10,24); hop(); bubble('LEGENDARY!!',.9); coinRain(36); sfx('coins'); ui.reveal(); }),
    Wt(1.1), Do(()=>{ gob.mood='happy'; mx.glow=0; }), Wt(.3), ...toBasket(6), ...leave];
  if(v==='buddy') return [                         // a second mini-claw rolls in to help lift
    ...strike(), hold(item), Do(()=>{ gob.bend=1.4; gob.mood='strain'; bubble('HELP!',.6); sfx('strain'); shake(.5,1); }), Wt(.35),
    Do(()=>{ buddy=newGob({x:200,y:HOME.y,scale:1,skin:'#3ac8e8',mood:'happy',restY:REST_Y}); sfx('whir'); }), Tw(.8,k=>{ buddy.x=200-(200-(bob.x+16))*k; }),
    Tw(.4,k=>{ buddy.restY=REST_Y+(bob.y-REST_Y)*k; }), Do(()=>{ buddy.grip=0; sfx('grab'); bubble('together!',.6); }),
    ...climbTrips(ev.climb,ui),
    Do(()=>{ bob.item=item; bob.y0=bob.y; gob.pose='reel'; gob.bend=1.2; sfx('whir'); puff(bob.x,bob.y+14,6); }),
    Tw(.9,k=>{ bob.y=bob.y0+(REST_Y-bob.y0)*k; buddy.restY=bob.y; bob.x=gob.x+Math.sin(k*20)*.6; }),
    Do(()=>{ buddy.x0=buddy.x; gob.x0=gob.x; sfx('whir'); }), Tw(.9,k=>{ gob.x=gob.x0+(HOME.x-gob.x0)*k; if(bob) bob.x=gob.x; buddy.x=buddy.x0+(HOME.x+18-buddy.x0)*k; }),
    ...dropChute(item,{hold:.3}),
    Do(()=>{ gob.mood='happy'; buddy.mood='happy'; flash(.2); shake(.4,2); coinRain(20); sfx('coins'); bubble('DOUBLE GRAB!',.8); ui.reveal(); }), Wt(.9),
    ...toBasket(6), Do(()=>{ buddy.grip=null; }), Tw(.8,k=>{ buddy.x+= (200-buddy.x)*k*.2; }), Do(()=>{ buddy=null; }), ...leave];
  return seqScoop(ev,item,ui,done,leave);
}
function seqScoop(ev,P,ui,done,leave){            // sack: the claw scoops a whole heap and it pours into the chute
  return [
    ...strike(), hold(P||'pile'), ...climbTrips(ev.climb,ui), Do(()=>{ gob.mood='happy'; bubble('A WHOLE PILE!',.6); }), Wt(.2),
    ...liftUp(P||'pile',{heavy:true,dur:.9}), ...carryHome({sp:80}),
    Do(()=>{ if(bob) bob.item=null; gob.pose='cast'; sfx('drop'); for(let i=0;i<10;i++) fall(LOSS_ITEM[i%LOSS_ITEM.length],gob.x+rand(-4,4),REST_Y+12,BASKET.x+rand(-8,8),BASKET.y-rand(0,8),.35+i*.04,0); }), Wt(.7),
    ...(P?[Do(()=>{ gob.prize=P; gob.pose='hold'; gob.present=1.2; bob=null; })]:[Do(()=>{ bob=null; })]),
    Do(()=>{ basketFill(14); flash(.2); shake(.5,2); coinRain(24); sfx('coins'); gob.mood='happy'; bubble('THE WHOLE HEAP!',.9); ui.reveal(); }), Wt(1.0),
    Do(()=>{ gob.prize=null; gob.pose='rod'; }), ...leave];
}

/* ---------- max win: the claw pulls out the whole machine ---------- */
function clearForReveal(){ if(typeof hudEl!=='undefined'&&!hudEl.hidden){ hudA.textContent=((round&&RAID_LABEL[round.mode])||'FINAL GRAB')+' · THE WHOLE MACHINE!'; hudB.textContent=(hudB.textContent.match(/BIN x[\d,.]+/)||['BIN'])[0]+' + THE WHOLE MACHINE'; } const cc=$('catchCard'); if(cc) cc.hidden=true; cardBlock=performance.now()+9000; bubbles.length=0; }
function seqMonster(ui,done){
  return [
    ...strike(), Do(()=>{ gob.bend=1.6; shake(1.0,1); sfx('rumble'); bubble('?!',.5); mx.glow=.4; }), Wt(.6),
    Do(()=>{ gob.mood='strain'; bubble("IT WON'T BUDGE...",.7); sfx('strain'); }), Tw(1.0,k=>{ gob.bend=1.4+.5*Math.abs(Math.sin(k*20)); if(Math.random()<.4) sparks(gob.x+rand(-8,8),RAIL_Y+2,1); }),
    Do(()=>{ bubble('...the WHOLE floor is lifting',.8); sfx('rumble'); shake(1.0,2); mx.cine=1; mx.dark=.5; }), Tw(1.0,k=>{ mx.tilt=Math.sin(k*30)*.01; }),
    Do(()=>{ mx.tilt=0; gob.mood='panic'; bubble('HOLD ON!!',.6); sfx('strain'); }), Tw(.6,k=>{ mx.fade=k; }),
    // cut outside: the arcade floor, and the giant claw comes down for the cabinet
    Do(()=>{ clearForReveal(); mx.out={lift:0,clawY:-40,open:1}; mx.fade=1; mx.fadeOut=true; mx.dark=0; mx.cine=0; sfx('drop'); }),
    Tw(1.1,k=>{ mx.out.clawY=-40+(outTop(0)-6+40)*k*k; }),
    Do(()=>{ mx.out.open=0; sfx('grab'); sfx('clunk'); shake(.8,3); flash(.2); bubble('THE WHOLE MACHINE?!',1.1); for(let i=0;i<14;i++) parts.push({t:'dust',x:arand(10,182),y:arand(0,6),vx:0,vy:arand(20,40),life:1.5}); }), Wt(.5),
    Tw(1.6,k=>{ mx.out.lift=k*.12; mx.out.clawY=outTop(mx.out.lift)-6; shake(.1,1+k*2); if(Math.random()<.5) coin(96+rand(-40,40),outTop(mx.out.lift)+84,rand(-60,60),rand(-30,10),106,2); if(Math.random()<.2) sfx('coins'); }),
    Do(()=>{ recordMonster(); shake(1.4,4); flash(.4); sfx('finale'); ui.maxStart(); maxEl.classList.add('lowplate'); }),
    Tw(4.6,k=>{ mx.sea=H+10-(H+10-100)*Math.min(1,k*1.15); ui.maxTick(k); if(mx.out){ mx.out.lift=.12+Math.sin(k*6)*.012; mx.out.clawY=outTop(mx.out.lift)-6; if(!maxEl.classList.contains('lowplate')) maxEl.classList.add('lowplate'); } if(mx.out&&Math.random()<.07){ const bx=96+rand(-40,40); fall(LOSS_ITEM[Math.floor(rand(0,LOSS_ITEM.length))],bx,outTop(mx.out.lift)+84,bx+rand(-20,20),108,.7,8); } }),
    Do(()=>{ mx.confetti=true; mx.cine=.6; gob.crown=true; bubble('JACKPOT OF JACKPOTS!',1.2); }), Wt(3), Tw(.7,k=>{ mx.fade=k; }), Do(()=>{ mx.out=null; mx.fadeOut=true; }), Do(done)];
}
/* ---------- in-grab features (from the book: loot.feature and trap.tease) ---------- */
let charmFx=null, mapFx=null;
function seqCharm(mult){                           // a lucky token rolls down the coin slot and lands on the carriage
  return [Do(()=>{ charmFx={x:gob.x,y:-12,held:false,lost:0,vy:0,mult}; sfx('chime'); bubble('?!',.4); }),
    Tw(.75,k=>{ charmFx.x=gob.x+9; charmFx.y=-12+(RAIL_Y-1+12)*(1-Math.pow(1-k,3)); if(Math.random()<.5) parts.push({t:'dot',x:charmFx.x+rand(-3,3),y:charmFx.y+rand(-3,3),vx:0,vy:8,life:.5,c:'#ffe07a'}); }),
    Do(()=>{ charmFx.held=true; gob.gold=true; flash(.18); shake(.25,1); sparks(charmFx.x,RAIL_Y-4,18); hop(); gob.mood='happy'; sfx('tier',2); punch(1.12,gob.x,RAIL_Y+20,.9); hitStop=.06; bubble('LUCKY TOKEN ×'+mult+'!',.9); }),
    Wt(.55)];
}
function seqFeature(ev,m,ui){
  const f=ev.feature, done=ui.done, P=ev.prize, item=P||(m<5?'duck':m<20?'bunny':'unicorn');
  const leave=[Wt(.3), Do(()=>{ charmFx=null; mapFx=null; gob.gold=false; gob.mood=null; done(); })];
  if(f.kind==='charm') return [...seqCharm(f.mult), ...strike(), hold(item),
    Do(()=>{ ui.featureStep('LUCKY TOKEN · PRIZE',fmtX(f.base/U)); bubble(fmtX(f.base/U),.6); sfx('coin'); }), Wt(.6),
    Do(()=>{ ui.featureStep('LUCKY TOKEN',fmtX(f.base/U)+' × '+f.mult+' = '+fmtX(ev.amount/U)); }),
    ...liftOut(item,{big:m>=20}), Do(()=>{ ui.reveal(); }), Wt(.5), ...toBasket(3), ...leave];
  if(f.kind==='friend'){ const [a,b]=f.split; return [...strike(), ...liftUp(item,{to:44,dur:.5}),
    Do(()=>{ ui.featureStep('DOUBLE GRAB · FIRST PRIZE',fmtX(a/U)); bubble('+'+xs(a)+'x',.6); sfx('coin'); }), Wt(.4),
    Do(()=>{ heldFish={item:LOSS_ITEM[Math.floor(rand(0,LOSS_ITEM.length))]}; puff(bob.x+6,bob.y+14,6); bubble('TWO AT ONCE!',.7); sfx('grab'); }), Wt(.7),
    Do(()=>{ ui.featureStep('DOUBLE GRAB',fmtX(a/U)+' + '+fmtX(b/U)+' = '+fmtX(ev.amount/U)); flash(.1); punch(1.08,gob.x,40,.6); }), Wt(.9),
    ...liftUp(item,{dur:.3}), ...carryHome(), Do(()=>{ const h=heldFish; heldFish=null; if(h) fall(h.item,gob.x+6,REST_Y+16,BASKET.x+4,BASKET.y-2,.4,0); }), ...dropChute(item,{}), Do(()=>{ ui.reveal(); }), Wt(.4), ...toBasket(4), ...leave]; }
  const [p0,p1]=f.path;      // prize upgrade: the capsule in the claw changes twice
  return [...strike(), ...liftUp('capsule',{to:46,dur:.5}),
    Do(()=>{ ui.showMult(p0); mapFx={g:0}; bubble('+'+xs(p0)+'x',.6); sfx('coin'); }), Wt(.5),
    Do(()=>{ mapFx.g=1; sparks(bob.x,bob.y+16,12); flash(.12); ui.showMult(p1); bubble('UPGRADE!',.6); sfx('tier',1); hop(); }), Wt(.7),
    Do(()=>{ mapFx.g=2; sparks(bob.x,bob.y+16,20); flash(.25); shake(.5,2); punch(1.15,bob.x,bob.y+14,.9); hitStop=.08; bubble('BETTER!!',.6); sfx('tier',2); }), Wt(.6),
    Do(()=>{ mapFx=null; if(bob) bob.item=item; sparks(bob.x,bob.y+16,10); }), ...carryHome(), ...dropChute(item,{}), Do(()=>{ ui.reveal(); }), Wt(.5), ...toBasket(5), ...leave];
}

/* ---------- bonus games: one book event stream, three different games ----------
   PRIZE WALL / JACKPOT CRANE (greed) : every other paying grab raises the PRIZE STREAK multiplier (x1, x1, x2, x2, x3 ...)
   GOLDEN CLAW  (egg)    : grab from the gold row, then lift the Golden Token from its case; it reveals a multiplier
   CAPSULE RAIN (crowns) : grab floating capsules; every GOLDEN CAPSULE adds +1 to the multiplier for the capsules after it
   Every number shown comes from the book (base, mult, amount, total, finale). */
const RAID_SPOTS=[[70,56],[132,54],[100,58],[160,56],[84,54],[146,58],[118,54],[172,56],[60,58]];
const WALL_SPOTS=[[57,30],[97,30],[137,30],[77,50],[117,50],[157,50],[57,70],[97,70],[137,70],[117,30],[177,50]];
const LAIR_SPOTS=[[66,78],[172,76],[86,80],[158,80],[100,78],[150,76],[74,76],[166,80]];
const CRANE_SPOTS=[[70,62],[120,60],[96,64],[132,62],[84,60],[108,64],[64,62],[126,60],[100,62]];
const CHEST_XY=(()=>{ const a=[]; let i=0; for(const [y,o] of [[44,0],[60,10],[76,0]]) for(const x of [70,98,126,154]){ a.push([x+o+((i*37)%5)-2,y+((i*53)%5)-2]); i++; } return a; })();
function raidFlavor(tier){
  roomDepth=1; musicTheme(MUSIC_OF[tier]||'raid'); setRoom(RAID_ROOM[tier]||'cellar'); repile(Math.floor(Math.random()*1e9)+1);
  if(tier==='golden_claw'){ egg={x:126,y:70,crack:0,shake:0,held:false,show:false}; gob.gold=true; meter={val:0,max:8,col:'#ffcc33',dim:'#4a3a10',label:'GOLD ROW',kind:'count',hint:'THEN THE GOLDEN TOKEN'}; }
  else if(tier==='capsule_rain'){ royal={chests:CHEST_XY.map(([x,y])=>({x,y,open:0,show:null}))}; meter={val:1,max:6,col:'#7ad0ff',dim:'#1a2a5a',label:'CAPSULE MULTI',hint:'GOLD CAPSULES ADD +1'}; }
  else if(tier==='jackpot_crane'){ big={kind:'jackpot',x:156,y:86}; gob.skin='#ffb020'; gob.heavy=true; meter={val:1,max:6,col:'#ffb020',dim:'#4a3410',label:'CRANE MULTI',hint:'EVERY 2ND PRIZE +1'}; }
  else meter={val:1,max:6,col:'#38e0d0',dim:'#0e3a3a',label:'PRIZE STREAK',hint:'EVERY 2ND PRIZE +1'};
  sackProp={x:BASKET.x,y:BASKET.y,size:.08};
}
const DUD_TXT={dust:'DUST BUNNY',tag:'A PRICE TAG',button:'A BUTTON',wrapper:'A WRAPPER'};
function dudFx(e,x,y){ gob.mood='sad'; bubble(DUD_TXT[e]||'nothing',.6); sfx('thunk'); }
const xs=u=>fmtX(u/U).slice(1);            // '12.5' from units
function grabAt(x,y,item,o={}){            // move, drop, close and lift: the claw ends at the top holding the item
  return [...castAim(x,item,y,{dur:o.dur||.4,sp:o.sp||170,quiet:true}), ...closeClaw(), ...liftUp(item,{dur:o.lift||.45})];
}
function payFx(g,x,y,i,k){
  const huge=g.amount>=500*U, bigger=g.amount>=50*U, it=g.prize!=='coins'?g.prize:(g.amount>=20*U?'unicorn':'bunny');
  return [
    ...carryHome({sp:190}),
    Do(()=>{ if(bob) bob.item=null; gob.pose='cast'; fall(it,gob.x,REST_Y+12,SHOW.x,SHOW.y-2,.28,0); sfx('drop'); }), Wt(.28),
    Do(()=>{ bob=null; catchX=(g.base||g.amount)/U; gob.prize=it; gob.pose='hold'; gob.present=.9; hop(); gob.mood='happy';
      sparks(SHOW.x,SHOW.y-10,huge?22:bigger?14:7); if(huge){ flash(.25); shake(.5,3); sfx('roar'); } else if(bigger){ flash(.1); shake(.2,1); }
      sfx('climb',Math.min(5,i)); plinkTxt('+'+fmtX(g.amount/U)+(g.mult>1?' (×'+g.mult+')':''),66,CHUTE.top-4,g.amount>=50*U?'#ffe27a':'#fff6d0'); k&&k(); }),
    Wt(bigger?.7:.5),
    Do(()=>{ gob.prize=null; gob.pose='rod'; gob.mood=null; fall(it,SHOW.x,SHOW.y-2,BASKET.x,BASKET.y-2,.25,3); basketFill(Math.min(6,1+g.mult)); }),
    Wt(.15)];
}
function dudGrab(g,x,y,hudf){                // the claw comes up with dust, a tag, a button or a wrapper
  return [Do(()=>{ dudFx(g.prize,x,y); hudf&&hudf(); }), Wt(.35), Do(()=>{ if(bob){ bob.item=null; fall(g.prize,bob.x,bob.y+12,bob.x,y+18,.4,0); } gob.pose='cast'; }), Wt(.25), Do(()=>{ bob=null; gob.mood=null; gob.pose='rod'; })];
}
/* ---------- bonus levels: a hatch opens to the next row of the cabinet and grants more grabs ---------- */
let portal=null, roomDepth=1;
function levelUpSeq(g,mech,ui){
  const px=118, py=56;
  const word={greed:'a secret shelf!',egg:'the VIP case!',crowns:'more capsules!'}[mech]||'next level!';
  return [
    Do(()=>{ gob.mood='freeze'; bubble('!',.4); sfx('rumble'); shake(.6,2); portal={x:px,y:py,k:0,kind:mech}; }),
    Tw(.7,k=>{ portal.k=k; if(Math.random()<.4) sparks(px+rand(-14,14),py+rand(-5,5),1); }),
    Do(()=>{ gob.mood='happy'; hop(); bubble(word,.6); sfx('door'); punch(1.1,px,py,.6); }), Wt(.35),
    Do(()=>{ irisX=px; irisY=py; }), Tw(.3,k=>{ irisK=k; }),
    Do(()=>{ roomDepth=g.levelUp; portal=null; bob=null; gob.x=HOME.x; if(royal) royal.chests.forEach(c=>{ c.open=0; c.show=null; c.gone=false; }); if(meter) meter.val=Math.max(meter.val,1); irisX=gob.x; irisY=RAIL_Y+10; }),
    Tw(.35,k=>{ irisK=1-k; }),
    Do(()=>{ showBanner('vault','LEVEL '+g.levelUp,g.item,'+'+g.extraGrabs+' GRABS'); bannerEl.hidden=false;
      sfx('tier',2); sfx('chime'); musicAccel(.12); flash(.2); gob.mood='happy'; hop(); sparks(gob.x,RAIL_Y+10,20); punch(1.08,96,60,.8); }),
    Wt(1.1), Do(()=>{ bannerEl.hidden=true; gob.mood=null; })];
}
/* ---------- camera punch-ins, hit-stop and iris wipes ---------- */
let cam={z:1,tz:1,fx:96,fy:56,hold:0}, hitStop=0, irisK=0, irisX=96, irisY=60;
function punch(z,x,y,dur){ }                 // no zoom: everything keeps its size on screen
function drawIris(){ if(irisK<=0) return; const r=Math.max(0,(1-irisK)*150);
  sx.fillStyle='#000'; sx.beginPath(); sx.rect(-8,-8,W+16,H+16); if(r>.5) sx.arc(irisX,irisY,r,0,Math.PI*2,true); sx.fill('evenodd'); }
/* ---------- bonus bust: the bin was full, then it was all lost (book finale {kind:'bust', cause, subtotal, mult:0}) ---------- */
const BUST_CAP={tilt:'TILT!',powercut:'POWER CUT!',coinjam:'COIN JAM!',slipclaw:'THE TOKEN SLIPPED!',crack:'CAPSULE CRACK!',alarm:'THE ALARM!',snapcable:'THE CABLE SNAPPED!',overload:'OVERLOAD!'};
let bust=null;
function spillBin(n=10,tx){ for(let i=0;i<n;i++) fall(LOSS_ITEM[i%LOSS_ITEM.length],BASKET.x+rand(-6,6),BASKET.y-4,tx!=null?Math.max(50,tx+rand(-20,20)):rand(50,170),rand(84,100),.5+i*.04,rand(14,30),true); }
function raidBust(f,ui,s){
  const lost=()=>{ ui.raidHud(BUST_CAP[f.cause]||'BUSTED','BIN LOST '+fmtX(f.subtotal/U)); ui.reveal(); sfx('lose'); };
  s.push(Do(()=>{ meter=null; bob=null; gob.mood='happy'; bubble('what a haul...',.8); ui.raidHud('BIN '+fmtX(f.subtotal/U),'CASHING OUT…'); }), M(HOME.x,HOME.y,120), Wt(.6));
  const exit=mood=>[Do(()=>{ gob.mood=mood; }), Wt(1.0), Do(()=>{ bust=null; critter=null; mx.tilt=0; mx.dark=0; ui.done(); })];
  if(f.cause==='tilt') s.push(
    Do(()=>{ critter={kind:'sign',x:110,y:46,text:'TILT'}; sfx('buzzer'); shake(1,3); gob.mood='panic'; bubble('TILT?!',.6); }), Tw(.9,k=>{ mx.tilt=Math.sin(k*24)*.03*(1-k); }),
    Do(()=>{ mx.tilt=0; spillBin(10); sackProp=null; lost(); }), ...exit('dizzy'));
  else if(f.cause==='powercut') s.push(
    Do(()=>{ sfx('buzzer'); mx.dark=1; gob.mood='freeze'; }), Wt(.25), Do(()=>{ mx.dark=0; }), Wt(.1), Do(()=>{ mx.dark=1; bubble('...lights?',.7); }), Wt(.9),
    Do(()=>{ sackProp=null; mx.dark=0; gob.mood='sad'; bubble('the bin reset...',.8); lost(); }), ...exit('sad'));
  else if(f.cause==='coinjam') s.push(
    Do(()=>{ critter={kind:'spark',x:150,y:PANEL_Y+3}; sfx('buzzer'); shake(.5,2); gob.mood='freeze'; bubble('coin jam!',.6); }), Wt(.6),
    Do(()=>{ critter={kind:'sign',x:110,y:46,text:'OUT OF ORDER'}; sfx('thunk'); sackProp=null; lost(); }), Wt(.6), ...exit('sad'));
  else if(f.cause==='slipclaw') s.push(
    ...castTo(egg?egg.x:126,egg?egg.y-15:55,{dur:.5}), ...closeClaw(), ...liftUp('token',{to:32,dur:.5}),
    Do(()=>{ gob.mood='freeze'; bubble('careful...',.5); }), M(70,HOME.y,80,{keep:true}),
    Do(()=>{ if(bob) bob.item=null; fall('token',gob.x,REST_Y+12,BASKET.x+6,BASKET.y-4,.55,20); gob.mood='panic'; bubble('NOT THE BIN!',.6); }), Wt(.55),
    Do(()=>{ shake(.8,3); flash(.2); spillBin(10); sackProp=null; bob=null; lost(); }), M(HOME.x,HOME.y,100), ...exit('sad'));
  else if(f.cause==='crack') s.push(
    Do(()=>{ sfx('crack'); shake(.4,2); bubble('crack?',.5); critter={kind:'sign',x:CHUTE.x1-6,y:CHUTE.top+20,text:'CRACK'}; }), Wt(.6),
    Do(()=>{ spillBin(12,BASKET.x+40); sackProp=null; gob.mood='panic'; bubble('the bin broke!',.8); lost(); }), ...exit('sad'));
  else if(f.cause==='alarm') s.push(
    Do(()=>{ critter={kind:'alarm'}; sfx('buzzer'); gob.mood='panic'; bubble('ALARM!',.6); }), Wt(.6),
    Do(()=>{ guard={x:-12,y:H}; }), Tw(.8,k=>{ guard.x=-12+(BASKET.x+16)*k; }),
    Do(()=>{ sackProp=null; bubble('they took it back!',.8); lost(); }), Tw(.8,k=>{ guard.x=BASKET.x+4-40*k; }), Do(()=>{ guard=null; }), ...exit('sad'));
  else if(f.cause==='snapcable') s.push(
    Do(()=>{ bob={state:'down',x:gob.x,y:REST_Y}; gob.pose='reel'; gob.bend=1.9; gob.mood='strain'; sfx('strain'); bubble('one MORE...',.6); }), Tw(.8,k=>{ gob.bend=1.6+.3*Math.sin(k*40); }),
    Do(()=>{ sfx('snap'); bob=null; gob.noHead=true; gob.bend=0; gob.mood='panic'; shake(.6,3); flash(.15); sparks(gob.x,RAIL_Y+10,14); fall('clawhead',gob.x,REST_Y+12,BASKET.x+2,BASKET.y-4,.5,10); }), Wt(.5),
    Do(()=>{ blast(BASKET.x,BASKET.y-10); spillBin(10); sackProp=null; bob=null; gob.mood='sad'; bubble('the claw fell in the bin...',.9); lost(); }), ...exit('sad'));
  else s.push(  // overload
    Do(()=>{ sfx('rumble'); bubble('too many prizes?',.6); critter={kind:'spark',x:96,y:RAIL_Y}; }), Tw(1.0,k=>{ if(Math.random()<.4) sparks(rand(20,170),RAIL_Y+rand(-2,2),2); shake(.1,1+k*2); }),
    Do(()=>{ blast(BASKET.x,BASKET.y-14); mx.dark=.6; spillBin(12); sackProp=null; gob.mood='dizzy'; bubble('OVERLOAD!',.8); lost(); }), ...exit('dizzy'));
}
/* ---------- themed max-win intros for the bonus cabinets (the tally that follows is shared) ---------- */
function raidMaxIntro(tier){
  if(tier==='golden_claw') return [
    Do(()=>{ gob.mood='freeze'; bubble('the case is opening...',.6); }), Wt(.6),
    Do(()=>{ sfx('chime'); shake(1,3); flash(.35); bubble('GOLDEN JACKPOT',1.2); gob.mood='happy'; }),
    Tw(1.8,k=>{ for(let j=0;j<4;j++) coin(126+rand(-6,6),60,rand(-90,90),rand(-60,10),rand(80,104),rand(2,3)); if(Math.random()<.4) sfx('coins'); }), Wt(.3)];
  if(tier==='jackpot_crane') return [
    Do(()=>{ if(!big) big={kind:'jackpot',x:156,y:86}; bubble("THE BIG ONE!!",.8); sfx('rumble'); }), ...grabAt(156,66,null,{lift:.01}),
    Do(()=>{ clearForReveal(); if(big) big.held=true; if(bob) bob.item='capsule_g'; gob.mood='strain'; flash(.22); shake(1.2,4); sfx('strain'); }), ...liftUp('capsule_g',{heavy:true,dur:1.4}),
    ...carryHome({sp:60}), ...dropChute('capsule_g',{hold:.4}), Do(()=>{ recordMonster(); gob.crown=true; gob.mood='happy'; hop(); sfx('finale'); bubble('GIANT GOLDEN CAPSULE!',1.2); coinRain(30); }), Wt(.8)];
  if(tier==='capsule_rain') return [
    Do(()=>{ bubble('ALL GOLD…',.8); sfx('chime'); gob.crown=true; }), Wt(.5),
    ...[0,1,2,3,4,5,6,7,8,9,10,11].map(i=>Do(()=>{ if(!royal) return; const c=royal.chests[i]; if(!c) return; c.gone=false; c.open=1; c.show='crown'; coinBurst(c.x,c.y-6,6,40); sparks(c.x,c.y-8,6); sfx('greed',i%8); })),
    Do(()=>{ flash(.35); shake(.8,3); mx.confetti=true; bubble('CAPSULE KING!',1.2); gob.mood='happy'; hop(); sfx('sting',2); }), Wt(1.2)];
  return [
    Do(()=>{ bubble('the wall is shaking...',.6); sfx('rumble'); shake(.6,1); }), Wt(.5),
    ...[[57,24],[97,24],[137,24],[77,48],[157,48]].map(([x,y])=>Do(()=>{ sparks(x,y,10); coinBurst(x,y-6,16,60); sfx('coins'); shake(.4,2); })),
    Do(()=>{ flash(.3); bubble('THE WHOLE WALL!',1.2); gob.mood='happy'; hop(); sfx('sting',2); }),
    Tw(1.2,k=>{ if(Math.random()<.6) for(const [x,y] of [[60,30],[110,40],[150,30]]) coin(x,y,rand(-40,40),rand(-160,-90),y+rand(40,60),2); }), Wt(.2)];
}
/* ---------- multi-grab max win: a parade of claws carries prizes along the gantry ---------- */
let parade=null;
function gangMax(n,m,win,then){
  const k=Math.min(n,10); parade=[]; const ps=['bear_g','capsule_g','crown','robot_g','mega','ring','pile_g','capsule_l','dragon_l','whale'];
  for(let i=0;i<k;i++) parade.push(newGob({x:-14-i*22,y:HOME.y,facing:'right',mood:'happy',pose:'carry',prize:ps[i%ps.length],moving:true,gold:i%2===0,scale:1}));
  musicDuck(.3); maxEl.hidden=false; maxEl.className='maxfx'; mxTier.textContent='FULL BIN MAX WIN'; mxMult.textContent=''; mxAmt.textContent='';
  bannerEl.hidden=true; mx.confetti=true; sfx('sting',2);
  play([Tw(4.2,q=>{ parade.forEach((g,i)=>{ g.x=-14-i*22+q*(210+k*22); }); if(Math.random()<.5) coin(arand(10,182),arand(-8,-2),0,arand(0,30),arand(80,104),1.6);
      const e=1-Math.pow(1-q,2); mxMult.textContent=fmtX(Math.round(m*e)); mxAmt.textContent='+'+money(Math.round(win*e*100)/100); if(Math.random()<.08) sfx('coins'); }),
    Do(()=>{ mxMult.textContent=fmtX(m); mxAmt.textContent='+'+money(win); maxEl.classList.add('final'); sfx('finale'); }), Wt(1.6),
    Do(()=>{ parade=null; mx.confetti=false; maxEl.hidden=true; musicDuck(1); showBanner('vault',(round&&round.replay?'REPLAY · ':'')+'MAX WIN',fmtX(m),'+'+money(win)); then(); })]);
}
function raidFinish(total,ui,s,dragon,tier){
  const bigWin=total>=250*U;
  if(total>=25000*U) s.push(...raidMaxIntro(tier));
  s.push(Do(()=>{ meter=null; bob=null; if(sackProp){ sackProp.size=Math.max(sackProp.size,.35+Math.min(.65,Math.log10(total/U+1)/4)); sackProp.tied=true; } bubble('what a haul!',.6); sfx('thunk'); shake(.2,1); }), M(HOME.x,HOME.y,140), Wt(.35),
    Do(()=>{ gob.mood='happy'; hop(); coinRain(bigWin?40:12); sfx('coins'); if(!bigWin) ui.reveal(); }), Wt(.4));
  if(bigWin) s.push(Do(()=>{ mx.dark=.45; if(total>=25000*U){ mx.confetti=true; mx.cine=1; } ui.maxStart(); }), Tw(total>=25000*U?5:4,k=>{ mx.sea=H+10-(H+10-78)*Math.min(1,k*1.2); ui.maxTick(k); }), Wt(.8));
  s.push(Do(()=>{ bubble(total>=250*U?'FULL BIN!':'nice haul',.8); }), Wt(.9), Do(()=>{ bonusCardSummary(total); }), Wt(2.6), Do(()=>{ hideCard(); egg=null; gob.gold=false; big=null; }), Do(ui.done));
}
function raidLevels(grabs){       // per grab: real-grab counter, grabs unlocked so far, level
  const c=[], t=[], L=[]; let k=0; const per={};
  grabs.forEach(g=>{ const l=g.level||1; if(!g.levelUp) per[l]=(per[l]||0)+1; });
  grabs.forEach(g=>{ const l=g.level||1; if(!g.levelUp) k++; let tot=0; for(let j=1;j<=l;j++) tot+=per[j]||0; c.push(k); t.push(tot); L.push(l); });
  return {c,t,L,first:per[1]||0};
}
function seqRaid(st,gr,ui){
  const tier=st.feature, mech=gr.mechanic||st.mechanic||'greed', total=gr.totalWin, s=[], LV=raidLevels(gr.grabs), n=LV.first;
  const lvTag=i=>LV.L[i]>1?' · L'+LV.L[i]:'';
  const label=(RAID_LABEL&&RAID_LABEL[tier])||'BONUS';
  if(st.trigger==='secretDoor') s.push(
    Do(()=>{ portal={x:bob?bob.x:120,y:bob?bob.y+10:72,k:0,kind:'lotus'}; gob.mood='freeze'; bubble('a bonus ticket?!',.6); sfx('chime'); }),
    Tw(.9,k=>{ portal.k=k; if(Math.random()<.3) sparks(portal.x+rand(-6,6),portal.y-4,1); }),
    Do(()=>{ shake(.5,2); flash(.3); sfx('door'); sfx('tier',2); gob.mood='happy'; hop(); ui.raidIntro(true); }), Wt(1.1),
    ...transSteps(TRANS_OF[tier]||'coins',.8,()=>{ portal=null; bob=null; raidFlavor(tier); gob.x=HOME.x; gob.y=HOME.y; gob.pose='rod'; },.9));
  else s.push(Do(()=>{ ui.raidIntro(false); }), ...transSteps(TRANS_OF[tier]||'coins',.8,()=>{ raidFlavor(tier); gob.x=HOME.x; gob.y=HOME.y; gob.pose='rod'; },.9));
  s.push(Do(()=>{ bonusCardIntro(tier,n); }), Wt(2.1), Do(()=>{ hideCard(); }));
  lastRaid={gr,tier};

  if(mech==='egg'){
    s.push(Do(()=>{ gob.mood='sneak'; bubble('the gold row...',.7); ui.raidHud('GOLDEN CLAW · GRAB 0/'+n,'BIN x0 · AT RISK'); if(meter) meter.max=n; }), Wt(.5));
    gr.grabs.forEach((g,i)=>{
      if(g.levelUp){ s.push(...levelUpSeq(g,mech,ui)); return; }
      const [x,y]=LAIR_SPOTS[i%LAIR_SPOTS.length];
      const after=()=>{ if(meter){ meter.max=Math.max(meter.max,LV.t[i]); meter.val=LV.c[i]; } ui.raidHud('GOLDEN CLAW · GRAB '+LV.c[i]+'/'+LV.t[i]+lvTag(i),'BIN '+fmtX(g.total/U)+' · AT RISK'); };
      if(g.amount) s.push(...grabAt(x,y,g.prize!=='coins'?g.prize:'bear_g'), ...payFx(g,x,y,i,after), Do(()=>{ gob.mood='sneak'; }));
      else s.push(...grabAt(x,y,g.prize), ...dudGrab(g,x,y,after), Wt(.1));
    });
    const f=gr.finale||{subtotal:total,mult:1};
    if(f.kind==='bust'){ raidBust(f,ui,s); return s; }
    s.push(Do(()=>{ gob.mood='sneak'; bubble('the GOLDEN TOKEN...',.8); egg.show=true; }), Wt(.5),
      ...castTo(126,55,{dur:.6}), ...closeClaw(), Do(()=>{ egg.held=true; }), ...liftUp('token',{to:34,dur:.8}),
      Do(()=>{ gob.mood='freeze'; bubble('!!',.5); sfx('chime'); }), Wt(.4),
      Tw(1.1,k=>{ if(bob) bob.x=gob.x+Math.sin(k*40)*k*1.5; if(Math.random()<k*.5) sparks(gob.x,REST_Y+14,1); }),
      Do(()=>{ if(bob) bob.x=gob.x; flash(.35); shake(.6,3); sparks(gob.x,bob?bob.y+14:40,26); musicAccel(.2); sfx('eggcrack'); sfx('tier',f.mult>=5?3:f.mult>=3?2:1); gob.mood='happy'; hop();
        bubble('TOKEN ×'+f.mult+'!',1.2); ui.raidHud('GOLDEN TOKEN ×'+f.mult, fmtX(f.subtotal/U)+' × '+f.mult+' = '+fmtX(total/U)); }),
      Wt(1.2), ...carryHome({sp:120}), ...dropChute('token',{hold:.4,quiet:true}), Do(()=>{ gob.prize=null; gob.pose='rod'; }));
    raidFinish(total,ui,s,true,tier);
    return s;
  }

  if(mech==='crowns'){
    s.push(Do(()=>{ gob.mood='happy'; bubble('capsules everywhere',.8); ui.raidHud('CAPSULE RAIN · CAPSULE 0/'+n,'BIN x0'); }), Wt(.6), Do(()=>{ gob.mood=null; }));
    gr.grabs.forEach((g,i)=>{
      if(g.levelUp){ s.push(...levelUpSeq(g,mech,ui)); return; }
      const c=g.chest!=null?g.chest:i%12, [cx,cy]=CHEST_XY[c];
      const hud=()=>{ ui.raidHud('CAPSULE RAIN · CAPSULE '+LV.c[i]+'/'+LV.t[i]+lvTag(i),'BIN '+fmtX(g.total/U)); if(meter) meter.val=Math.min(meter.max,g.mult); };
      s.push(...castTo(cx,cy-14,{dur:.4,sp:170,quiet:true}), ...closeClaw(), Do(()=>{ sfx('pop'); }), Tw(.3,k=>{ royal.chests[c].open=k; }));
      if(g.crown) s.push(
        Do(()=>{ royal.chests[c].show='crown'; flash(.2); shake(.3,2); sparks(cx,cy-6,20); musicAccel(.06); sfx('chime'); sfx('tier',Math.min(3,g.mult-1)); meter.val=Math.min(meter.max,g.mult); }), Wt(.5),
        Do(()=>{ gob.crown=true; hop(); gob.mood='happy'; bubble('GOLDEN CAPSULE ×'+g.mult,.9); ui.raidHud('CAPSULE RAIN · GOLDEN CAPSULE!','BIN '+fmtX(g.total/U)); if(meter) meter.val=Math.min(meter.max,g.mult); }), Wt(.7),
        ...liftUp(null,{dur:.3}), Do(()=>{ bob=null; gob.mood=null; }));
      else if(!g.amount) s.push(Do(()=>{ royal.chests[c].show='dud'; }), ...liftUp(g.prize,{dur:.3,nopile:true}), ...dudGrab(g,cx,cy,hud));
      else s.push(Do(()=>{ royal.chests[c].show='gold'; royal.chests[c].gone=true; }), ...liftUp(g.prize!=='coins'?g.prize:'capsule',{dur:.35,nopile:true}), ...payFx(g,cx,cy,i,hud));
    });
    if(gr.finale&&gr.finale.kind==='bust') raidBust(gr.finale,ui,s); else raidFinish(total,ui,s,false,tier);
    return s;
  }

  // greed: Prize Wall, the Bonus Ticket's Prize Wall, and the Jackpot Crane
  const wall=tier!=='jackpot_crane', name=tier==='jackpot_crane'?'JACKPOT CRANE':'PRIZE WALL', spots=wall?WALL_SPOTS:CRANE_SPOTS;
  s.push(Do(()=>{ gob.mood='happy'; bubble(wall?'shelf by shelf!':'heavy machinery!',.7); ui.raidHud(name+' · GRAB 0/'+n,'BIN x0'); }), Wt(.5), Do(()=>{ gob.mood=null; }));
  let last=1;
  gr.grabs.forEach((g,i)=>{
    if(g.levelUp){ s.push(...levelUpSeq(g,mech,ui)); return; }
    const [x,y]=spots[i%spots.length];
    const up2=g.amount&&g.mult>last; if(g.amount) last=g.mult;
    const hudf=()=>{ ui.raidHud(name+' · GRAB '+LV.c[i]+'/'+LV.t[i]+lvTag(i),'BIN '+fmtX(g.total/U)); meter.val=Math.min(meter.max,g.mult);
      if(up2){ flash(.15); musicAccel(.05); sfx('greed',g.mult); for(let j=0;j<6;j++) parts.push({t:'spark',x:177,y:86-(g.mult/meter.max)*62,vx:rand(-30,30),vy:rand(-40,10),life:.5}); } };
    if(g.amount){ const it=g.prize!=='coins'?g.prize:(g.amount>=20*U?'unicorn':'bunny');
      s.push(...grabAt(x,y,it,{lift:wall?.3:.6}), ...(tier==='jackpot_crane'&&g.amount>=20*U?fightLine(it,1):[]), ...(up2?[Do(()=>{ meter.val=Math.min(meter.max,g.mult); gob.mood='happy'; hop(); sfx('tier',1); bubble('STREAK ×'+g.mult+'!',.6); })]:[]), ...payFx(g,x,y,i,hudf)); }
    else s.push(...grabAt(x,y,g.prize,{lift:.3}), ...dudGrab(g,x,y,hudf), Wt(.1));
  });
  if(gr.finale&&gr.finale.kind==='bust') raidBust(gr.finale,ui,s); else raidFinish(total,ui,s,false,tier);
  return s;
}
