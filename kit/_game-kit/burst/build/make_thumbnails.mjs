// Renders the Claw Machine Frenzy lobby art from the game's own pixel art.
// Background: a neon arcade at night, rows of claw machines with the game's real cabinet in the middle.
// Foreground (transparent): the claw mascot hauling up the giant golden capsule over a spill of plush prizes.
// Usage: node make_thumbnails.mjs [path/to/frontend/index.html] [outdir]   (needs Playwright)
import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
const FE=path.resolve(process.argv[2]||new URL('../../frontend/index.html',import.meta.url).pathname);
const OD=process.argv[3]||new URL('../',import.meta.url).pathname;
const b=await chromium.launch(); const p=await b.newPage({viewport:{width:800,height:600}});
await p.goto('file://'+FE); await p.waitForTimeout(1500);
const res=await p.evaluate(()=>{
  const out={};
  const withCtx=(g,fn)=>{ const keep=sx; sx=g; try{ fn(); } finally{ sx=keep; } };
  function bgScene(gw,gh,W2,H2){
    const c=document.createElement('canvas'); c.width=W2; c.height=H2; const g=c.getContext('2d'); g.imageSmoothingEnabled=false;
    const S=W2/gw; g.setTransform(S,0,0,S,0,0);
    const P=(col,x,y,w,h)=>{ g.fillStyle=col; g.fillRect(x,y,w,h); };
    let seed=41; const rr=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const floorY=Math.round(gh*.72);
    // back wall: deep purple to magenta, with a neon grid
    for(let y=0;y<floorY;y++){ const k=y/floorY; P('rgb('+Math.round(16+60*k)+','+Math.round(8+14*k)+','+Math.round(40+60*k)+')',0,y,gw,1); }
    g.globalAlpha=.18; for(let x=4;x<gw;x+=10) P('#ff4aa8',x,0,.5,floorY); for(let y=6;y<floorY;y+=10) P('#6ae0ff',0,y,gw,.5); g.globalAlpha=1;
    // neon signs
    withCtx(g,()=>{ g.font='7px "Press Start 2P", monospace'; g.textAlign='center';
      for(const [x,y,c2,t] of [[gw*.2,gh*.09,'#ff4aa8','PRIZES'],[gw*.8,gh*.09,'#6ae0ff','ARCADE']]){
        g.globalAlpha=.35; g.fillStyle=c2; for(const d of [[-1,0],[1,0],[0,-1],[0,1]]) g.fillText(t,x+d[0],y+d[1]); g.globalAlpha=1; g.fillStyle='#fff6fb'; g.fillText(t,x,y); g.fillStyle=c2; g.globalAlpha=.6; g.fillText(t,x,y); g.globalAlpha=1; } g.textAlign='left'; });
    // back row of claw machines (dimmed), then the floor
    withCtx(g,()=>{ g.globalAlpha=.55; const n=Math.ceil(gw/26)+1; for(let i=0;i<n;i++) drawCabinetMini((i*26+6)*2,floorY*2,1.05,i*.7); g.globalAlpha=1; });
    for(let y=floorY;y<gh;y++){ const k=(y-floorY)/(gh-floorY); P('rgb('+Math.round(30+10*k)+','+Math.round(14+6*k)+','+Math.round(52+10*k)+')',0,y,gw,1); }
    for(let y=floorY;y<gh;y+=4) for(let x=((y/4)%2)*4;x<gw;x+=8){ g.globalAlpha=.25; P('#4a2a6a',x,y,4,4); g.globalAlpha=1; }
    P('#ff4aa8',0,floorY,gw,.5);
    // the hero cabinet: the game's own machine, front and centre, on its stand
    const cw=Math.round(gw*.84), ch=Math.round(cw*112/192), cx0=Math.round((gw-cw)/2), ctop=Math.round(floorY-ch*.62);
    g.globalAlpha=.45; g.fillStyle='#000'; g.beginPath(); g.ellipse(gw/2,ctop+ch+gh*.13,cw*.55,4,0,0,6.283); g.fill(); g.globalAlpha=1;
    { const gl=g.createRadialGradient(gw/2,ctop+ch/2,4,gw/2,ctop+ch/2,cw*.8); gl.addColorStop(0,'rgba(255,90,180,.35)'); gl.addColorStop(1,'rgba(255,90,180,0)'); g.fillStyle=gl; g.fillRect(0,0,gw,gh); }
    P('#120a1c',cx0-1,ctop-1,cw+2,ch+2);
    for(const L of ['sky','bg','pads','fg']) g.drawImage(roomImg('crypt',L),cx0,ctop,cw,ch);
    withCtx(g,()=>{ g.save(); g.translate(cx0,ctop); g.scale(cw/192,cw/192); drawBulbs(2); g.restore(); });
    const st=Math.round(gh*.12); P('#2a1640',cx0+4,ctop+ch,cw-8,st); P('#5a2a78',cx0+4,ctop+ch,cw-8,1); P('#ff4aa8',cx0+4,ctop+ch+st-2,cw-8,1);
    P('#14101c',cx0+10,ctop+ch+4,30,10); P('#ffcc33',cx0+cw-30,ctop+ch+5,14,3); P('#c8ccd8',cx0+cw/2,ctop+ch+3,1,7); g.fillStyle='#e83a3a'; g.beginPath(); g.arc(cx0+cw/2+.5,ctop+ch+3,2,0,6.283); g.fill();
    // light rays and drifting sparkles
    g.globalCompositeOperation='lighter'; for(let i=0;i<9;i++){ const a=-Math.PI/2+(i-4)*.17; g.fillStyle='rgba(255,210,120,.05)'; g.beginPath(); g.moveTo(gw/2,ctop-10); g.lineTo(gw/2+Math.cos(a-.04)*gh,ctop-10+Math.sin(a-.04)*gh); g.lineTo(gw/2+Math.cos(a+.04)*gh,ctop-10+Math.sin(a+.04)*gh); g.fill(); } g.globalCompositeOperation='source-over';
    for(let i=0;i<60;i++){ const x=rr()*gw, y=rr()*gh, s=rr()<.2?2:1; P(rr()<.5?'#fff0a0':'#ffd0f0',x,y,s*.5,s*.5); }
    for(let i=0;i<14;i++){ const x=rr()*gw, y=floorY+4+rr()*(gh-floorY-8); g.fillStyle='#5a3a08'; g.beginPath(); g.ellipse(x,y,2.4,1.2,0,0,6.283); g.fill(); g.fillStyle='#f2b632'; g.beginPath(); g.ellipse(x,y-.3,2,1,0,0,6.283); g.fill(); }
    return c.toDataURL();
  }
  function fgScene(W2,H2){
    const o=document.createElement('canvas'); o.width=W2; o.height=H2; const og=o.getContext('2d'); og.imageSmoothingEnabled=false;
    const gw=W2<H2?64:80, S=W2/gw, gh=H2/S;
    og.setTransform(S,0,0,S,0,0);
    withCtx(og,()=>{
      // the claw: its carriage just above the frame, the cable, and the giant golden capsule gripped in the prongs
      og.save(); og.translate(gw/2-20,gh*.14-12);
      const e=newGob({x:20,mood:'happy',pose:'carry',prize:'capsule_g',restY:22,scale:1,gold:false}); e.skin='#e83a7a'; e.grip=0;
      og.globalAlpha=.35; discA(40,2*(22+HELD_GAP+12),34,'#fff0a0'); og.globalAlpha=1;
      drawRig(e,.3); og.restore();
      // a spill of plush prizes along the bottom
      const row=[['bear_g',.12],['unicorn',.28],['bunny',.42],['capsule_r',.56],['dragon',.70],['duck',.86],['bear_l',.98]];
      for(const [it,fx] of row) drawPrize(it,gw*fx,gh-1,.5);
      const row2=[['cat',.2],['capsule',.35],['panda',.63],['frog',.78]];
      for(const [it,fx] of row2) drawPrize(it,gw*fx,gh-12,.5);
      // sparkles
      for(const [fx,fy,r] of [[.2,.32,2],[.82,.28,3],[.74,.52,2],[.24,.58,3],[.66,.12,2]]){ const x=gw*fx, y=gh*fy; R('#fff8d0',x-r,y,r*2+1,.5); R('#fff8d0',x,y-r,.5,r*2+1); R('#ffffff',x,y,.5,.5); }
    });
    return o.toDataURL();
  }
  out.bg=bgScene(160,200,1280,1600); out.bgs=bgScene(200,200,1600,1600);
  out.fg=fgScene(1280,1600); out.fgs=fgScene(1600,1600);
  return out;
});
const name={bg:'thumbnail_background.png',bgs:'thumbnail_background_square.png',fg:'thumbnail_foreground.png',fgs:'thumbnail_foreground_square.png'};
for(const k in name) fs.writeFileSync(path.join(OD,name[k]),Buffer.from(res[k].split(',')[1],'base64'));
await b.close();
