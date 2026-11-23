// Renders the Blood Moon Ball lobby thumbnails from the game's own pixel art.
// Background: the blood moon over the castle and the ballroom terrace. Foreground (transparent): the Count.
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
  // gw x gh game px at 2 art px each, scaled up (nearest) to the output size
  function bgScene(gw,gh,W2,H2){
    const aw=gw*2, ah=gh*2, c=document.createElement('canvas'); c.width=aw; c.height=ah; const g=c.getContext('2d');
    const P=(col,x,y,w,h)=>{ g.fillStyle=col; g.fillRect(Math.round(x),Math.round(y),w,h); };
    const mix=(a,b,k)=>a.map((v,q)=>Math.round(v+(b[q]-v)*k));
    let seed=11; const rr=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
    const hz=Math.round(ah*.66);
    for(let y=0;y<hz;y++){ const k=y/hz; P('rgb('+(k<.55?mix([8,4,16],[30,8,36],k/.55):mix([30,8,36],[110,18,44],(k-.55)/.45)).join(',')+')',0,y,aw,1); }
    for(let i=0;i<aw*hz/260;i++){ const x=rr()*aw, y=rr()*hz*.75; P(rr()<.2?'#ffd0d8':'#e8e0f0',x,y,1,1); }
    // the blood moon
    const mx=aw/2, my=Math.round(ah*.30), mr=Math.round(aw*.30);
    for(let r=mr+40;r>mr;r-=2){ g.fillStyle='rgba(255,60,70,'+(.06*(1-(r-mr)/40))+')'; g.beginPath(); g.arc(mx,my,r,0,6.283); g.fill(); }
    for(let y=-mr;y<=mr;y++) for(let x=-mr;x<=mr;x++){ if(x*x+y*y>mr*mr) continue; const nx=x/mr, ny=y/mr, l=Math.max(0,-nx*.55-ny*.55+Math.sqrt(Math.max(0,1-nx*nx-ny*ny))*.7);
      const n=Math.sin(x*.12+y*.08)*.5+Math.sin(x*.05-y*.11)*.5, c=mix(mix([120,12,24],[245,80,70],l),[60,0,10],Math.max(0,n)*.18); P('rgb('+c.join(',')+')',mx+x,my+y,1,1); }
    for(const [x,y,r] of [[-.3,-.2,.16],[.25,.15,.2],[-.1,.4,.1],[.4,-.35,.1]]) for(let dy=-r*mr;dy<=r*mr;dy++) for(let dx=-r*mr;dx<=r*mr;dx++) if(dx*dx+dy*dy<=(r*mr)**2) P('rgba(70,0,12,.28)',mx+x*mr+dx,my+y*mr+dy,1,1);
    // hills and castles
    for(let x=0;x<aw;x++){ const h=Math.round(22+Math.sin(x*.03)*10+Math.sin(x*.09)*5); P('#1c0a1e',x,hz-h,1,h+4); }
    const castle=(cx,s)=>{ const base=hz, col='#100612';
      const tower=(x,w,h,roof)=>{ P(col,cx+x*s,base-h*s,w*s,h*s); if(roof) for(let q=0;q<w*s/2+3;q++) P(col,cx+x*s-3+q,base-h*s-q*1.6,Math.max(1,w*s+6-q*2),2);
        for(let q=0;q<3;q++){ const wy=base-(h-6-q*9)*s; if(wy<base-4*s&&rr()<.8) P('#ffb84a',cx+(x+w/2-1)*s,wy,2*s,3*s); } };
      tower(-30,10,38,true); tower(-20,40,24,false); tower(-6,12,52,true); tower(20,10,34,true); tower(-38,6,20,false); P(col,cx-44*s,base-6*s,90*s,8*s); };
    castle(aw*.2,1.4); castle(aw*.82,1.1);
    // balustrade and the checkered floor
    P('#2a1a2e',0,hz-4,aw,6); P('#5a4a64',0,hz-4,aw,1); for(let x=2;x<aw;x+=14){ P('#20142a',x,hz-16,6,12); P('#4a3a58',x,hz-16,1,12); } P('#2a1a2e',0,hz-20,aw,4); P('#6a5a78',0,hz-20,aw,1);
    for(let y=hz+2;y<ah;y++){ const d=y-(hz-34), z=1/d, v=Math.floor(380*z+.5), haze=Math.max(0,1-(y-hz)/30);
      for(let x=0;x<aw;x++){ const u=Math.floor((x-aw/2)*z*1.45), dark=((u+v)%2+2)%2===0; let c=dark?[18,10,26]:[78,58,96]; c=mix(c,[40,26,52],haze*.7); P('rgb('+c.join(',')+')',x,y,1,1); } }
    for(let y=hz+2;y<ah;y++){ const k=(y-hz)/90; g.fillStyle='rgba(255,90,100,'+Math.max(0,.08-k*.04)+')'; g.fillRect(aw/2-40-k*60,y,80+k*120,1); }
    const o=document.createElement('canvas'); o.width=W2; o.height=H2; const og=o.getContext('2d'); og.imageSmoothingEnabled=false; og.drawImage(c,0,0,W2,H2); return o.toDataURL();
  }
  // foreground: the Count drawn by the game's own mascot code, scaled up with whole-number steps
  function fgScene(W2,H2,cheer){
    const o=document.createElement('canvas'); o.width=W2; o.height=H2; const og=o.getContext('2d'); og.imageSmoothingEnabled=false;
    const keep=sx; sx=og;
    const sc=Math.floor(W2/(W2<H2?56:60));                      // game px -> output px
    kraken.act=cheer?'cheer':'grin'; kraken.t=.3; kraken.recoil=0; renderDt=0;
    og.setTransform(sc,0,0,sc,Math.round(W2/2-29*sc),Math.round(H2*.93-103*sc));
    drawUfo(1.1);
    sx=keep; parts.length=0; amb.length=0;
    return o.toDataURL();
  }
  out.bg=bgScene(160,200,1280,1600); out.bgs=bgScene(200,200,1600,1600);
  out.fg=fgScene(1280,1600,false); out.fgs=fgScene(1600,1600,false);
  return out;
});
const name={bg:'thumbnail_background.png',bgs:'thumbnail_background_square.png',fg:'thumbnail_foreground.png',fgs:'thumbnail_foreground_square.png'};
for(const k in name) fs.writeFileSync(path.join(OD,name[k]),Buffer.from(res[k].split(',')[1],'base64'));
await b.close();
