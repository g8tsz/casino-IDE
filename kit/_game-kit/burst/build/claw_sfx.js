/* ---------- claw machine sound design: synthesised, no audio files ----------
   A small toolkit (enveloped oscillators with filters and vibrato, filtered noise, inharmonic metal partials) feeds a
   sound-effects bus with a short, dark echo, so everything sounds like it happens inside one glass cabinet. */
let SB=null, SNB=null;
function sbus(){ const A=audio(); if(!A) return null; if(SB) return SB;
  SB=A.createGain(); SB.gain.value=1; SB.connect(master);
  const d=A.createDelay(.3), fb=A.createGain(), lp=A.createBiquadFilter(), wet=A.createGain();
  d.delayTime.value=.052; fb.gain.value=.24; lp.type='lowpass'; lp.frequency.value=2400; wet.gain.value=.26;
  SB.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(wet); wet.connect(master); return SB; }
function osc({type='sine',f=440,to=null,d=.2,v=.05,at=0,a=.004,lp=null,lpTo=null,bp=null,q=null,vib=0,vibF=6}={}){
  const A=audio(), out=sbus(); if(!A||!out) return; const t0=A.currentTime+at, o=A.createOscillator(), g=A.createGain();
  o.type=type; o.frequency.setValueAtTime(f,t0); if(to) o.frequency.exponentialRampToValueAtTime(Math.max(1,to),t0+d);
  if(vib){ const l=A.createOscillator(), lg=A.createGain(); l.frequency.value=vibF; lg.gain.value=vib; l.connect(lg); lg.connect(o.frequency); l.start(t0); l.stop(t0+d+.05); }
  let node=o; if(lp||bp){ const fl=A.createBiquadFilter(); fl.type=bp?'bandpass':'lowpass'; fl.frequency.setValueAtTime(bp||lp,t0); if(lpTo) fl.frequency.exponentialRampToValueAtTime(lpTo,t0+d); if(q) fl.Q.value=q; node.connect(fl); node=fl; }
  g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(v,t0+a); g.gain.exponentialRampToValueAtTime(.0001,t0+d);
  node.connect(g); g.connect(out); o.start(t0); o.stop(t0+d+.06); }
function nz({d=.1,v=.1,at=0,f=1200,to=null,type='bandpass',q=1,a=.002}={}){
  const A=audio(), out=sbus(); if(!A||!out) return;
  if(!SNB){ SNB=A.createBuffer(1,A.sampleRate,A.sampleRate); const ch=SNB.getChannelData(0); for(let i=0;i<ch.length;i++) ch[i]=Math.random()*2-1; }
  const t0=A.currentTime+at, s2=A.createBufferSource(), fl=A.createBiquadFilter(), g=A.createGain();
  s2.buffer=SNB; s2.loop=true; s2.playbackRate.value=.8+Math.random()*.4; fl.type=type; fl.Q.value=q; fl.frequency.setValueAtTime(f,t0); if(to) fl.frequency.exponentialRampToValueAtTime(to,t0+d);
  g.gain.setValueAtTime(0,t0); g.gain.linearRampToValueAtTime(v,t0+a); g.gain.exponentialRampToValueAtTime(.0001,t0+d);
  s2.connect(fl); fl.connect(g); g.connect(out); s2.start(t0,Math.random()*.5); s2.stop(t0+d+.05); }
function metal(f,d,v,at=0){ [1,2.76,5.4,8.93].forEach((r,i)=>osc({f:f*r*(1+(Math.random()-.5)*.01),d:d/(1+i*.7),v:v/(1+i*1.3),at,a:.001})); }
function clink(at=0,v=.03){ const f=arand(2600,3600); metal(f,.12,v,at); nz({d:.02,v:v*1.2,f:7000,type:'highpass',at}); }
function plushHit(at=0,v=.12){ nz({d:.14,v,f:420,type:'lowpass',at,a:.004}); osc({f:150,to:70,d:.14,v:v*.6,at}); }
function bell(f,at=0,v=.04,d=.9){ osc({f,d,v,at,a:.002}); osc({f:f*2.4,d:d*.5,v:v*.4,at,a:.002}); osc({f:f*4.1,d:d*.25,v:v*.2,at,a:.002}); }
function chip(seq,step=.07,v=.04,type='square',len=.12){ seq.forEach((f,i)=>{ if(f) osc({type,f,d:len,v,at:i*step,lp:f*6}); }); }
const NOTE=n=>440*Math.pow(2,(n-69)/12);
Object.assign(SFX,{
  // the gantry: a relay clicks and the motor spins up (the motor itself then hums continuously, see motorTick)
  whir:()=>{ nz({d:.03,v:.12,f:2400,q:4}); osc({type:'sawtooth',f:90,to:160,d:.24,v:.05,lp:900,a:.03}); osc({type:'square',f:45,to:80,d:.24,v:.025,lp:400,a:.03}); },
  // the cable lets go: a ratchet ticks down while the claw falls
  drop:()=>{ for(let i=0;i<7;i++) nz({d:.022,v:.16-i*.012,f:3200-i*200,q:5,at:i*.045+i*i*.004}); nz({d:.35,v:.07,f:1800,to:500,type:'bandpass',q:1.5,a:.05}); osc({type:'triangle',f:420,to:180,d:.4,v:.015,a:.05}); },
  // the claw lands in the pile: a soft plush bump with the head's metal clank on top
  clunk:()=>{ plushHit(0,.1); metal(320,.18,.035,.005); nz({d:.04,v:.05,f:5000,type:'highpass',at:.005}); },
  // the prongs close: a servo zip and three quick metal clacks as the fingers meet the prize
  grab:()=>{ osc({type:'sawtooth',f:220,to:520,d:.16,v:.04,lp:1600,a:.01}); [0,.05,.09].forEach((t,i)=>{ metal(900+i*140,.08,.045,.12+t); nz({d:.018,v:.09,f:4200,q:3,at:.12+t}); }); },
  // a prize lands in the chute or the bin: plush thump plus a plastic rattle in the chute
  thunk:()=>{ plushHit(0,.14); nz({d:.12,v:.04,f:2600,q:3,at:.03}); for(let i=0;i<3;i++) nz({d:.02,v:.03,f:3400,q:5,at:.05+i*.05}); },
  pop:()=>{ osc({f:520,to:1300,d:.08,v:.06,a:.002}); nz({d:.03,v:.05,f:3000,q:2}); osc({type:'triangle',f:1560,d:.15,v:.025,at:.04}); },
  // the motor strains on a heavy prize: a groaning, wobbling saw under a whining cable
  strain:()=>{ osc({type:'sawtooth',f:70,to:95,d:.6,v:.05,lp:500,vib:6,vibF:9,a:.05}); osc({type:'square',f:1100,to:1400,d:.5,v:.006,vib:20,vibF:13,a:.1}); nz({d:.5,v:.02,f:900,q:6,a:.1}); },
  // a real arcade buzzer
  buzzer:()=>{ for(let k=0;k<2;k++){ osc({type:'sawtooth',f:118,d:.28,v:.06,lp:1400,at:k*.34,a:.005,vib:10,vibF:30}); osc({type:'square',f:59,d:.28,v:.03,lp:600,at:k*.34,a:.005}); } },
  snap:()=>{ nz({d:.06,v:.2,f:3500,type:'highpass'}); osc({type:'sawtooth',f:900,to:80,d:.45,v:.05,lp:3000,lpTo:300,vib:30,vibF:24}); metal(700,.3,.03,.02); },
  crack:()=>{ nz({d:.07,v:.16,f:4200,type:'highpass'}); nz({d:.25,v:.06,f:1400,q:3,at:.05}); for(let i=0;i<5;i++) clink(.06+i*.04,.02); },
  rumble:()=>{ nz({d:1.2,v:.16,f:180,type:'lowpass',a:.15}); osc({type:'sawtooth',f:42,to:36,d:1.1,v:.04,lp:200,a:.2}); },
  step:()=>{ for(let i=0;i<4;i++) nz({d:.07,v:.12,f:380,type:'lowpass',at:i*.32}); },
  whoosh:()=>nz({d:.3,v:.07,f:2400,to:500,q:1.2,a:.06}),
  door:()=>{ metal(140,.6,.04); nz({d:.7,v:.1,f:600,to:150,type:'lowpass',a:.05}); osc({type:'square',f:NOTE(67),d:.12,v:.03,at:.25}); osc({type:'square',f:NOTE(72),d:.2,v:.03,at:.36}); },
  // money: coins clink like coins, the prize bell rings like a bell
  coin:()=>{ clink(0,.035); clink(.06,.025); },
  coins:()=>{ for(let i=0;i<9;i++) clink(i*.035+Math.random()*.03,.02+Math.random()*.015); },
  chime:()=>{ [84,88,91,96].forEach((n,i)=>bell(NOTE(n),i*.07,.03,.7)); },
  climb:i=>{ const n=72+[0,2,4,7,9,12,14,16][Math.min(7,i||0)]; chip([NOTE(n),NOTE(n+7)],.06,.035); osc({type:'triangle',f:NOTE(n+12),d:.2,v:.02,at:.12}); },
  greed:i=>{ const n=67+[0,4,7,12,16,19,24][Math.min(6,i||0)]; chip([NOTE(n),NOTE(n+4),NOTE(n+7),NOTE(n+12)],.045,.032); bell(NOTE(n+24),.18,.02,.5); },
  tier:i=>{ const r=[60,64,67,72][i]||60; chip([r,r+4,r+7,r+12,r+16].map(NOTE),.055,.04); bell(NOTE(r+24),.28,.03,.8); for(let k=0;k<4;k++) clink(.3+k*.06,.02); },
  cascade:()=>{ for(let i=0;i<6;i++) clink(i*.05,.018); },
  win:t=>{ const seqs={tiny:[72],handful:[72,76,79],armful:[72,76,79,84],vault:[72,76,79,84,88,91]}, sq=seqs[t]||[];
    chip(sq.map(NOTE),.08,t==='tiny'?.02:.04); if(t==='armful'||t==='vault'){ bell(NOTE(sq[sq.length-1]+12),sq.length*.08,.03,1); for(let k=0;k<(t==='vault'?10:5);k++) clink(.2+k*.05,.02); } },
  sting:i=>{ const r=[67,72,76][i||0]; chip([r,r+4,r+7,r+12].map(NOTE),.08,.045); osc({type:'triangle',f:NOTE(r-12),d:.9,v:.06,at:.32}); bell(NOTE(r+24),.32,.03,1.2); },
  finale:()=>{ [72,76,79,84,88].forEach((n,i)=>osc({type:'triangle',f:NOTE(n),d:1.8,v:.035,at:i*.03})); chip([84,88,91,96].map(NOTE),.1,.035); for(let k=0;k<14;k++) clink(.4+k*.07,.022); bell(NOTE(96),.5,.04,1.6); },
  // losing: the classic arcade wah-wah, quiet enough not to sting
  lose:()=>{ [67,66,65].forEach((n,i)=>osc({type:'square',f:NOTE(n),d:.26,v:.03,at:i*.24,lp:1400,vib:i===2?8:0,vibF:7})); osc({type:'square',f:NOTE(64),to:NOTE(60),d:.7,v:.03,at:.72,lp:1200,vib:12,vibF:7}); },
  // the jackpot siren for the biggest moments
  roar:()=>{ for(let k=0;k<3;k++) osc({type:'square',f:660,to:990,d:.3,v:.03,at:k*.3,lp:2400}); nz({d:.6,v:.05,f:300,type:'lowpass'}); },
  eggcrack:()=>{ metal(1200,.4,.04); nz({d:.08,v:.12,f:4000,type:'highpass',at:.02}); bell(NOTE(91),.1,.04,1.2); bell(NOTE(96),.2,.03,1.2); },
  // a coin goes in the slot at the start of a grab: clink, roll, and the credit blip
  insert:()=>{ clink(0,.04); for(let i=0;i<4;i++) nz({d:.03,v:.025,f:2600-i*200,q:4,at:.06+i*.035}); chip([NOTE(84),NOTE(91)],.06,.03,'square',.08); },
  button:()=>{ nz({d:.025,v:.16,f:1800,q:3}); osc({type:'square',f:240,d:.06,v:.035,lp:900}); metal(1500,.06,.015,.01); },
  drop_prize:()=>{ nz({d:.18,v:.08,f:1800,to:500,q:1.2}); },
  bonk:()=>{ osc({type:'square',f:240,to:120,d:.12,v:.05,lp:1200}); metal(1800,.25,.02,.02); },
  splat:()=>plushHit(0,.12), splash:()=>plushHit(0,.08), bigsplash:()=>{ plushHit(0,.18); nz({d:.4,v:.06,f:500,type:'lowpass'}); },
  nib:()=>osc({type:'square',f:900,to:700,d:.04,v:.015}), reel:()=>{ for(let i=0;i<6;i++) nz({d:.022,v:.1,f:2800,q:5,at:i*.05}); },
  strike:()=>SFX.grab(), wind:()=>nz({d:1.2,v:.05,f:400,to:1600,q:1}), creak:()=>osc({type:'sawtooth',f:140,to:200,d:.3,v:.02,lp:700})
});
/* the robot's speech bubbles: little chirps instead of a voice */
function gibber(len){ if(!soundOn) return; const n=Math.min(4,Math.ceil(len/2)); for(let i=0;i<n;i++) osc({type:'square',f:arand(700,1300),to:arand(600,1500),d:.05,v:.012,at:i*.07,lp:3000}); }
/* the gantry motor and the winch: a continuous hum whose loudness and pitch follow how fast the carriage and the cable move */
let MOT=null;
function motorTick(dt){
  const A=AC; if(!A||!master||A.state!=='running'||!soundOn){ if(MOT&&A) MOT.g.gain.setTargetAtTime(0,A.currentTime,.05); return; }
  if(!MOT){ try{ const g=A.createGain(); g.gain.value=0; const lp=A.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=700; lp.Q.value=2;
      const o1=A.createOscillator(); o1.type='sawtooth'; o1.frequency.value=60; const o2=A.createOscillator(); o2.type='square'; o2.frequency.value=30; const g2=A.createGain(); g2.gain.value=.4;
      const w=A.createOscillator(); w.type='sine'; w.frequency.value=900; const wg=A.createGain(); wg.gain.value=0;
      o1.connect(lp); o2.connect(g2); g2.connect(lp); lp.connect(g); w.connect(wg); wg.connect(g); g.connect(sbus()||master); o1.start(); o2.start(); w.start();
      MOT={g,lp,o1,o2,w,wg,px:null,py:null}; }catch(e){ return; } }
  const t=A.currentTime, x=gob.x, y=(typeof bob!=='undefined'&&bob)?bob.y:REST_Y, d=Math.max(1/120,dt);
  const vx=MOT.px==null?0:Math.abs(x-MOT.px)/d, vy=MOT.py==null?0:Math.abs(y-MOT.py)/d; MOT.px=x; MOT.py=y;
  const strain=(gob.bend||0)>1?1:0, live=phase==='playing'||vx>1||vy>1;
  const lvl=live?Math.min(1,vx/140)*.75+Math.min(1,vy/70)*.6+strain*.5:0;
  MOT.g.gain.setTargetAtTime(Math.min(.05,lvl*.045),t,.05);
  const f=55+Math.min(140,vx*.5+vy*1.1)-strain*12+(strain?Math.sin(t*40)*3:0);
  MOT.o1.frequency.setTargetAtTime(f,t,.06); MOT.o2.frequency.setTargetAtTime(f/2,t,.06); MOT.lp.frequency.setTargetAtTime(500+vx*4+vy*8,t,.08);
  MOT.w.frequency.setTargetAtTime(700+vy*14,t,.06); MOT.wg.gain.setTargetAtTime(vy>2?Math.min(.008,vy*.0002):0,t,.05);   // the winch whine on the cable
}
