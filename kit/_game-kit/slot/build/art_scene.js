/* ---------- the scene: a gothic castle terrace under a blood moon ---------- */
function paintBg(storm){
  const cv=document.createElement('canvas'); cv.width=VWg*2; cv.height=VHg*2; const g=cv.getContext('2d'); g.translate(OXg*2,OYg*2);
  const X0=-OXg*2, X1=(VWg-OXg)*2, Y0=-OYg*2, Y1=(VHg-OYg)*2, CW=VWg*2;
  const P=(c,x,y,w,h)=>{ g.fillStyle=c; g.fillRect(x,y,w,h); };
  let seed=storm?777:333; const rr=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  const mix=(a,b,k)=>a.map((v,q)=>Math.round(v+(b[q]-v)*k));
  // night sky: near-black purple at the top, a bruised crimson glow along the horizon (hotter in free spins)
  const sky=storm?[[14,2,10],[52,6,22],[120,16,36]]:[[8,4,16],[30,8,36],[86,16,48]];
  for(let y=Y0;y<226;y++){ const k=y/226, c=k<0?mix(sky[0],[2,1,6],Math.min(1,-y/260)):k<.55?mix(sky[0],sky[1],k/.55):mix(sky[1],sky[2],(k-.55)/.45); P('rgb('+c.join(',')+')',X0,y,CW,1); }
  // thin red mist bands
  for(const [cy,col] of [[150,'200,30,60'],[190,'255,80,90'],[96,'120,20,60']]) for(let i=0;i<1600;i++){ const x=X0+rr()*CW, y=cy+(rr()-.5)*30*Math.pow(rr(),.5);
    g.fillStyle='rgba('+col+','+(.03+.05*rr())+')'; g.fillRect(Math.round(x),Math.round(y),3,1); }
  // stars, sparse and cold
  const nStar=Math.round(140*CW*(200-Y0)/(512*200)); for(let i=0;i<nStar;i++){ const x=X0+Math.floor(rr()*CW), y=Y0+Math.floor(rr()*(180-Y0)), c=rr()<.2?'#ffd0d8':'#e8e0f0';
    if(rr()<.06){ P(c,x-1,y,3,1); P(c,x,y-1,1,3); } else P(c,x,y,1,1); }
  // the blood moon (top right): a big glowing disc with craters and a soft halo
  const mx=458, my=62, mr=38;
  for(let r=mr+26;r>mr;r-=2){ g.fillStyle='rgba(255,60,70,'+(.05*(1-(r-mr)/26))+')'; g.beginPath(); g.arc(mx,my,r,0,6.283); g.fill(); }
  for(let y=-mr;y<=mr;y++) for(let x=-mr;x<=mr;x++){ if(x*x+y*y>mr*mr) continue; const nx=x/mr, ny=y/mr, l=Math.max(0,-nx*.55-ny*.55+Math.sqrt(Math.max(0,1-nx*nx-ny*ny))*.7);
    const n=Math.sin(x*.21+y*.13)*.5+Math.sin(x*.07-y*.19)*.5, base=storm?mix([150,10,20],[255,120,90],l):mix([120,12,24],[245,80,70],l), c=mix(base,[60,0,10],Math.max(0,n)*.18);
    P('rgb('+c.join(',')+')',mx+x,my+y,1,1); }
  for(const [x,y,r] of [[-12,-8,6],[10,6,8],[-4,16,4],[16,-14,4],[-20,8,3]]) for(let dy=-r;dy<=r;dy++) for(let dx=-r;dx<=r;dx++) if(dx*dx+dy*dy<=r*r){ P('rgba(70,0,12,.28)',mx+x+dx,my+y+dy,1,1); if(dx+dy<-r*.6) P('rgba(255,170,150,.18)',mx+x+dx,my+y+dy,1,1); }
  // wisps of cloud across the moon
  for(const [cy,len,off] of [[my+8,90,-50],[my-18,60,10]]) for(let x=0;x<len;x++){ const y=Math.round(cy+Math.sin(x*.09)*2), a=Math.sin(x/len*Math.PI); P('rgba(30,6,18,'+(.35*a)+')',mx+off+x-30,y,1,3); }
  // distant hills and the castle on its crag
  for(let x=X0;x<X1;x++){ const h=Math.round(16+Math.sin(x*.021)*8+Math.sin(x*.067)*4); P(storm?'#2a0612':'#1c0a1e',x,226-h,1,h+4); }
  const castle=(cx,s)=>{ const base=226, col=storm?'#16040a':'#100612', win=storm?'#ff6a4a':'#ffb84a';
    const tower=(x,w,h,roof)=>{ P(col,cx+x*s,base-h*s,w*s,h*s); if(roof) for(let q=0;q<w*s/2+3;q++) P(col,cx+x*s-3+q,base-h*s-q*1.6,Math.max(1,w*s+6-q*2),2);
      else for(let q=0;q<w;q+=3) P(col,cx+(x+q)*s,base-(h+2)*s,2*s,2*s);
      for(let q=0;q<3;q++){ const wy=base-(h-6-q*9)*s; if(wy<base-4*s&&rr()<.75){ P(win,cx+(x+w/2-1)*s,wy,2*s,3*s); P('rgba(255,180,90,.25)',cx+(x+w/2-2)*s,wy-s,4*s,5*s); } } };
    tower(-30,10,38,true); tower(-20,40,24,false); tower(-6,12,52,true); tower(20,10,34,true); tower(-38,6,20,false);
    P(col,cx-44*s,base-6*s,90*s,8*s); };
  castle(X0<-40?X0+90:70,1.2); if(X1>560) castle(Math.min(X1-110,640),1); castle(330,.8);
  // the terrace: a stone balustrade, then a checkered marble floor running toward the viewer
  P(storm?'#3a1420':'#2a1a2e',X0,222,CW,6); P(storm?'#7a3a48':'#5a4a64',X0,222,CW,1); P('#0a040a',X0,228,CW,1);
  for(let x=Math.floor(X0/14)*14;x<X1;x+=14){ P(storm?'#2a0c16':'#20142a',x+2,212,6,10); P(storm?'#5a2a38':'#4a3a58',x+2,212,1,10); P('#0a040a',x+7,212,1,10); }
  P(storm?'#3a1420':'#2a1a2e',X0,208,CW,4); P(storm?'#8a4a58':'#6a5a78',X0,208,CW,1);
  for(let y=229;y<Math.max(Y1,H*2);y++){ const d=y-196, z=1/d, v=Math.floor(280*z+.5), k=Math.min(1,(y-229)/(H*2-229)), haze=Math.max(0,1-(y-229)/26);
    for(let x=X0;x<X1;x++){ const u=Math.floor((x-256)*z*1.45), dark=((u+v)%2+2)%2===0;
      let c=storm?(dark?[34,4,14]:[120,30,46]):(dark?[18,10,26]:[78,58,96]); c=mix(c,storm?[70,10,24]:[40,26,52],haze*.7); c=mix(c,[8,4,10],k*.5);
      P('rgb('+c.join(',')+')',x,y,1,1); } }
  // moonlight on the floor
  for(let y=232;y<Math.max(Y1,H*2);y+=1){ const k=(y-232)/60; g.fillStyle='rgba(255,90,100,'+Math.max(0,.07-k*.03)+')'; g.fillRect(380-k*40,y,120+k*80,1); }
  if(storm&&activeBonus&&activeBonus!=='bonus_wrath'){
    const image=g.getImageData(0,0,cv.width,cv.height),d=image.data;
    for(let i=0;i<d.length;i+=4){const r=d[i],gr=d[i+1],b=d[i+2];if(Math.max(r,gr,b)-Math.min(r,gr,b)<20)continue;
      const palette=activeBonus==='bonus'?[r*.85+b*.2,gr*.6+r*.1,b*.6+r*.35]:activeBonus==='bonus_fury'?[r*.55+b*.35,gr*.5,b*.6+r*.55]:[r*.95,gr*.6+r*.25,b*.3+gr*.15];
      d[i]=palette[0];d[i+1]=palette[1];d[i+2]=palette[2];
    }g.putImageData(image,0,0);
  }
  return cv;
}
/* the reel frame: blackened iron with gold filigree, candles on the top corners, and the nameplate */
function paintFrame(){
  const cv=document.createElement('canvas'); cv.width=W*2; cv.height=H*2; const g=cv.getContext('2d');
  const P=(c,x,y,w,h)=>{ g.fillStyle=c; g.fillRect(x,y,w,h); };
  const x0=GX*2-10, y0=GY*2-10, w=COLS*CELL*2+20, h=ROWS*CELL*2+20;
  P('rgba(14,4,10,.8)',x0+6,y0+6,w-12,h-12);
  for(let c=0;c<COLS;c++) for(let r=0;r<ROWS;r++) if((c+r)%2) P('rgba(255,90,120,.04)',GX*2+c*CELL*2,GY*2+r*CELL*2,CELL*2,CELL*2);
  const iron=(x,y,ww,hh,vert)=>{ P('#0a0408',x-1,y-1,ww+2,hh+2); P('#2a1a24',x,y,ww,hh); P('#4a3440',x,y,vert?2:ww,vert?hh:2); P('#160a10',vert?x+ww-2:x,vert?y:y+hh-2,vert?2:ww,vert?hh:2);
    for(let i=8;i<(vert?hh:ww)-8;i+=12){ if(vert){ P('#b8862b',x+3,y+i,2,1); P('#e4ac5d',x+3,y+i+1,1,1); } else { P('#b8862b',x+i,y+3,2,1); P('#e4ac5d',x+i,y+4,1,1); } } };
  iron(x0,y0,w,8,false); iron(x0,y0+h-8,w,8,false); iron(x0,y0,8,h,true); iron(x0+w-8,y0,8,h,true);
  P('#d9a04e',x0+8,y0+8,w-16,1); P('#d9a04e',x0+8,y0+h-9,w-16,1); P('#d9a04e',x0+8,y0+8,1,h-16); P('#d9a04e',x0+w-9,y0+8,1,h-16);
  P('#7a1424',x0+9,y0+9,w-18,1); P('#7a1424',x0+9,y0+h-10,w-18,1);
  // corner rosettes
  for(const [x,y] of [[x0,y0],[x0+w-12,y0],[x0,y0+h-12],[x0+w-12,y0+h-12]]){ P('#0a0408',x-1,y-1,14,14); P('#7d4a22',x,y,12,12); P('#d9a04e',x+1,y+1,10,10); P('#fff0b4',x+2,y+2,3,1);
    P('#8a1020',x+4,y+4,4,4); P('#e8344c',x+4,y+4,2,2); P('#ffd0d6',x+4,y+4,1,1); }
  // name plate above the grid
  const px=GX*2+COLS*CELL-74, py=y0-18; P('#0a0408',px-1,py-1,150,16); P('#2a0c18',px,py,148,14); P('#d9a04e',px,py,148,1); P('#8a1424',px,py+13,148,1);
  if(cockpitLogo.complete&&cockpitLogo.naturalWidth)g.drawImage(cockpitLogo,px+27,py-12,94,30);
  else {g.font='8px BMBDisplay';g.textAlign='center';g.fillStyle='#ff8a9a';g.fillText('BLOOD MOON BALL',px+74,py+10);}
  return cv;
}

/* ---------- the mascot: the vampire Count on the terrace (idle, watch, grin, throw, cheer, win, grump, slam) ---------- */
const UP={o:'#0c0810',skin:'#a9c99a',skinD:'#7c9c70',skinL:'#cfe6c0',hair:'#1c1424',hairL:'#6a4a72',shirt:'#f6f2f6',shirtD:'#b4b0be',suit:'#2c2a36',suitL:'#42404e',cape:'#26242e',capeL:'#3e3c4a',lining:'#b42a3a',liningD:'#7a1a2a',liningL:'#e8606a',bow:'#c81e38',bowD:'#7a0c1c',gold:'#d9a04e',eye:'#ff2a3a'};
const MS=1.45, MC=[30,66];        // the mascot is drawn 1.45x bigger around this game-px point
function drawKraken(t){
  sx.save(); sx.translate(MC[0]*(1-MS),MC[1]*(1-MS)); sx.scale(MS,MS); drawUfo(t); sx.restore();
  const K2=kraken; K2.lx=MC[0]+(K2.bx/2-MC[0])*MS; K2.ly=MC[1]+((K2.cy+12)/2-MC[1])*MS;
}
function polyA(pts,c){ let y0=1e9,y1=-1e9; pts.forEach(p=>{ y0=Math.min(y0,p[1]); y1=Math.max(y1,p[1]); }); sx.fillStyle=c;
  for(let y=Math.floor(y0);y<=y1;y++){ const xs=[]; for(let i=0,j=pts.length-1;i<pts.length;j=i++){ const [xi,yi]=pts[i],[xj,yj]=pts[j]; if((yi>y+.5)!==(yj>y+.5)) xs.push(xi+(y+.5-yi)/(yj-yi)*(xj-xi)); }
    xs.sort((a,b)=>a-b); for(let k=0;k+1<xs.length;k+=2){ const a=Math.round(xs[k]), b=Math.round(xs[k+1]); if(b>a) sx.fillRect(a/2,y/2,(b-a)/2,.62); } } }
// a polygon with a 1 art-px black outline, the way the reference sprite is inked
function polyO(pts,c){ for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]) polyA(pts.map(p=>[p[0]+dx,p[1]+dy]),UP.o); polyA(pts,c); }
function segA(x0,y0,x1,y1,r,c){ const n=Math.max(1,Math.round(Math.hypot(x1-x0,y1-y0))); for(let q=0;q<=n;q++) discA(Math.round(x0+(x1-x0)*q/n),Math.round(y0+(y1-y0)*q/n),r,c); }
function drawUfo(t){        // (kept name: the engine calls it) the Count
  const K2=kraken, act=K2.act, at=K2.t;
  const win=act==='win', cheer=act==='cheer'||win, thr=act==='throw', grump=act==='grump', slam=act==='slam';
  const recoil=(K2.recoil||0)/.22;
  const sway=Math.sin(t*1.4)*1, hop=win?Math.abs(Math.sin(t*5))*6:cheer?Math.abs(Math.sin(t*4))*3:0;
  const bx=Math.round(58+sway+(grump&&at<.4?Math.sin(at*60)*1.5:0)), fy=Math.round(206-hop), hy=Math.round(134-hop+(grump?2:0));   // feet line, head centre
  const look=(act==='watch'||thr||slam)?1:act==='idle'?Math.round(Math.sin(t*.5)):0;
  const cw=Math.sin(t*2.2)*2+(cheer?Math.sin(t*7)*3:0)+(thr?-recoil*4:0);     // the cape billows
  // the cape: black outside, its blood-red lining showing under the raised arm
  polyO([[bx-10,hy+8],[bx+10,hy+8],[bx+18,hy+18],[bx+28+cw*.6,fy-4],[bx+22+cw*.5,fy-1],[bx+12,fy-2],[bx-12,fy-2],[bx-24-cw,fy-1],[bx-30-cw,fy-4],[bx-18,hy+18]],UP.cape);
  polyA([[bx+9,hy+14],[bx+17,hy+19],[bx+26+cw*.6,fy-5],[bx+21+cw*.5,fy-3],[bx+10,fy-3],[bx+7,hy+30]],UP.lining);
  polyA([[bx+11,hy+22],[bx+15,hy+23],[bx+21+cw*.5,fy-4],[bx+15,fy-3]],UP.liningD);
  polyA([[bx+15,hy+18],[bx+17,hy+19],[bx+26+cw*.6,fy-5],[bx+24+cw*.6,fy-5]],UP.liningL);
  polyA([[bx-11,fy-22],[bx-8,fy-3],[bx-15,fy-3]],UP.lining);
  // trousers and shoes
  A(UP.o,bx-8,hy+37,17,fy-hy-41); A(UP.suit,bx-7,hy+38,6,fy-hy-43); A(UP.suit,bx+2,hy+38,6,fy-hy-43); A(UP.suitL,bx-6,hy+40,1,fy-hy-46); A(UP.suitL,bx+3,hy+40,1,fy-hy-46);
  for(const x0 of [bx-10,bx+1]){ A(UP.o,x0,fy-5,10,5); A('#1a1820',x0+1,fy-4,8,3); A('#5a5868',x0+2,fy-4,3,1); }
  // shirt, buttons and belt
  polyO([[bx-9,hy+9],[bx+9,hy+9],[bx+10,hy+37],[bx-10,hy+37]],UP.shirt);
  A(UP.shirtD,bx-9,hy+32,19,4); A(UP.shirtD,bx+7,hy+12,2,20);
  for(const y of [17,23,29]) A(UP.o,bx,hy+y,1,2);
  A(UP.o,bx-10,hy+35,21,3); A(UP.gold,bx-2,hy+35,5,3); A(UP.o,bx-1,hy+36,3,1);
  // the cape drapes over his left shoulder and falls in front
  polyO([[bx-11,hy+8],[bx-1,hy+10],[bx-3,hy+22],[bx-7,hy+38],[bx-12,fy-3],[bx-24-cw,fy-1],[bx-30-cw,fy-4],[bx-19,hy+18]],UP.cape);
  polyA([[bx-5,hy+13],[bx-3,hy+14],[bx-11,fy-7],[bx-14,fy-7]],UP.capeL);
  polyA([[bx-14,hy+20],[bx-12,hy+21],[bx-24-cw,fy-5],[bx-26-cw,fy-5]],UP.capeL);
  // arms: a white sleeve and a green clawed hand
  const claw=(x,y,up)=>{ discA(x,y,3,UP.o); discA(x,y,2,UP.skin); A(UP.skinL,x-1,y-1,1,1);
    for(const f of [-2,0,2]){ A(UP.o,x+f-1,y-(up?5:-1),3,up?4:4); A(UP.skin,x+f,y-(up?4:-1),1,up?3:3); A(UP.skinD,x+f,y+(up?-5:3),1,1); } };
  const arm=(sx0,sy0,mx,my,ex,ey,up)=>{ segA(sx0,sy0,mx,my,3,UP.o); segA(mx,my,ex,ey,3,UP.o); segA(sx0,sy0,mx,my,2,UP.shirt); segA(mx,my,ex,ey,2,UP.shirt);
    discA(ex+(sx0<ex?0:0),ey+(up?3:-3),2,UP.shirtD); claw(ex,ey+(up?0:2),up); return [ex,ey]; };
  let hand;
  if(cheer){ const w1=Math.sin(t*9)*3; arm(bx-9,hy+13,bx-18,hy+12,bx-20,hy-2+w1,true); hand=arm(bx+9,hy+13,bx+19,hy+12,bx+21,hy-4-w1,true); }
  else if(thr||slam){ const ext=thr?Math.min(1,at/.12):1; claw(bx-7,hy+38,false); hand=arm(bx+9,hy+13,bx+16,hy+14,bx+Math.round(14+12*ext-recoil*4),hy+Math.round(8-8*ext),true); }
  else if(grump){ arm(bx-9,hy+13,bx-6,hy+22,bx+5,hy+21,false); hand=arm(bx+9,hy+13,bx+6,hy+22,bx-5,hy+20,false); }
  else if(act==='watch'){ claw(bx-7,hy+38,false); hand=arm(bx+9,hy+13,bx+20,hy+15,bx+23,hy+6,true); }
  else { claw(bx-7,hy+38,false); hand=arm(bx+9,hy+13,bx+19,hy+16,bx+19,hy+4+Math.round(Math.sin(t*1.3)),true); }
  if(!grump){ const [rx,ry]=hand; A(UP.o,rx-1,ry-9,3,5); A('#2e7a34',rx,ry-8,1,4); discA(rx,ry-10,3,UP.o); discA(rx,ry-10,2,'#b81e38'); A('#ff6a7a',rx-1,ry-11,1,1); }
  K2.bx=hand[0]; K2.cy=hand[1]-10-12;
  // the tall flared collar, red inside
  for(const sd of [-1,1]){
    polyO([[bx+sd*4,hy+9],[bx+sd*8,hy-1],[bx+sd*13,hy-11],[bx+sd*21,hy-12],[bx+sd*17,hy-5],[bx+sd*15,hy+2],[bx+sd*12,hy+10]],UP.lining);
    polyA([[bx+sd*9,hy-1],[bx+sd*13,hy-9],[bx+sd*19,hy-11],[bx+sd*15,hy-6],[bx+sd*12,hy+1]],UP.liningL);
    A(UP.liningD,bx+(sd<0?-14:12),hy+3,3,6); }
  // the red bow tie
  A(UP.o,bx-6,hy+8,13,6); A(UP.bow,bx-5,hy+9,4,4); A(UP.bow,bx+2,hy+9,4,4); A(UP.bowD,bx-1,hy+9,3,4); A('#ff6a7a',bx-4,hy+9,1,1);
  // the head: green skin, black hair slicked back to a widow's peak, pointed ears
  const hx=bx+look;
  A(UP.skinD,hx-3,hy+6,7,4);
  for(const sd of [-1,1]){ const ex=hx+sd*8; A(UP.o,ex-(sd<0?2:0),hy-4,3,7); A(UP.skin,ex-(sd<0?1:0),hy-3,2,5); A(UP.o,hx+sd*10-(sd<0?0:0),hy-6,1,2); A(UP.skin,hx+sd*9,hy-4,1,1); }
  ellA(hx,hy,8,10,UP.o); ellA(hx,hy,7,9,UP.skin); A(UP.skinD,hx+4,hy-2,3,9); A(UP.skinD,hx-4,hy+8,9,1); A(UP.skinL,hx-5,hy-1,2,4);
  ellA(hx,hy-7,8,5,UP.o); ellA(hx,hy-7,7,4,UP.hair);
  A(UP.hair,hx-7,hy-4,15,1); A(UP.hair,hx-7,hy-3,4,1); A(UP.hair,hx+4,hy-3,4,1); A(UP.hair,hx-1,hy-3,3,2); A(UP.hair,hx,hy-1,1,1);
  A(UP.hair,hx-7,hy-3,2,6); A(UP.hair,hx+6,hy-3,2,6);
  A(UP.hairL,hx-4,hy-10,3,1); A(UP.hairL,hx+1,hy-11,3,1); A(UP.hairL,hx+4,hy-9,2,1); A(UP.hairL,hx-2,hy-8,2,1);
  // sinister brows, red eyes, a fanged grin
  const blink=(t%4.6)<.12&&!win, bd=grump?1:0;
  A(UP.o,hx-5,hy-2+bd,2,1); A(UP.o,hx-3,hy-1+bd,2,1); A(UP.o,hx+4,hy-2+bd,2,1); A(UP.o,hx+2,hy-1+bd,2,1);
  for(const sd of [-1,1]){ const ex=hx+(sd<0?-4:2), ey=hy+1;
    if(win){ discA(ex+1,ey,2,UP.gold); A('#fff4c8',ex+1,ey-2,1,5); A('#fff4c8',ex-1,ey,5,1); continue; }
    if(blink){ A(UP.o,ex-1,ey+1,4,1); continue; }
    A('#f0e8ea',ex-1,ey,4,2); A(cheer||thr||slam?'#ff4a5a':UP.eye,ex+(look>0?1:0),ey,2,2); A(UP.o,ex+(look>0?2:1),ey+1,1,1); }
  A(UP.skinD,hx,hy+3,1,2); A(UP.skinD,hx-5,hy+4,1,2); A(UP.skinD,hx+5,hy+4,1,2);
  const my=hy+6;
  if(cheer){ A(UP.o,hx-3,my,7,4); A('#8a1424',hx-2,my+1,5,2); A('#ffffff',hx-2,my,1,2); A('#ffffff',hx+2,my,1,2); }
  else if(grump){ A(UP.o,hx-2,my+1,5,1); A(UP.o,hx-3,my+2,1,1); A(UP.o,hx+3,my+2,1,1); A('#ffffff',hx-1,my+2,1,1); A('#ffffff',hx+1,my+2,1,1); }
  else { A(UP.o,hx-3,my,7,1); A(UP.o,hx-4,my-1,1,1); A(UP.o,hx+4,my-1,1,1); A('#8a1424',hx-2,my+1,5,1); A(UP.o,hx-2,my+2,5,1); A('#ffffff',hx-2,my+1,1,1); A('#ffffff',hx+2,my+1,1,1); }
  // bats burst from his cape when he cheers; a puff of mist when he sulks
  if(cheer&&Math.random()<1-Math.exp(-6*renderDt)) amb.push({t:'bat',x:bx/2+rand(-8,8),y:hy/2,vx:rand(-30,30),vy:-rand(20,40),life:2.5,ph:Math.random()*6,s:1});
  if(grump&&Math.random()<.15) parts.push({t:'puff',x:(bx+(Math.random()<.5?-14:14))/2,y:(hy+6)/2,vx:arand(-4,4),vy:-arand(6,12),life:.9,max:.9});
  if(win&&Math.random()<1-Math.exp(-15*renderDt)) parts.push({t:'coin',x:arand(8,50),y:arand(40,70),vx:arand(-30,30),vy:-arand(40,90),g:1,life:2,spin:arand(0,6)});
  // his shadow on the marble, and a crimson glow at his feet in free spins
  sx.globalAlpha=.45; ellA(bx,206,24,3,'#06020a'); sx.globalAlpha=1;
  if(stormK>.1){ sx.globalAlpha=.25*stormK*(.7+.3*Math.sin(t*3)); ellA(bx,fy,26,3,'#ff2a4a'); sx.globalAlpha=1; }
}

/* bonus intro scenes: each free-spins game opens with its own short scene before the banner */
function drawIntro(t){
  if(!intro) return; const k=Math.min(1,intro.t/intro.dur), fade=k<.15?k/.15:k>.85?(1-k)/.15:1, kind=intro.kind;
  const cx=GX+COLS*CELL/2, cy=GY+ROWS*CELL/2;
  const moon=(x,y,r,a)=>{ sx.globalAlpha=a*.25; discA(Math.round(x*2),Math.round(y*2),Math.round(r*2+10),'#ff2a3a'); sx.globalAlpha=a;
    discA(Math.round(x*2),Math.round(y*2),Math.round(r*2),'#4a0610'); discA(Math.round(x*2),Math.round(y*2),Math.round(r*2-1),'#c81a2c'); discA(Math.round(x*2-r*.5),Math.round(y*2-r*.5),Math.round(r*1.2),'#ff5a5a');
    for(const [dx,dy,rr] of [[-.4,.2,.25],[.35,-.3,.18],[.2,.45,.14]]) discA(Math.round((x+dx*r)*2),Math.round((y+dy*r)*2),Math.round(rr*r*2),'#9a1222'); sx.globalAlpha=1; };
  if(kind==='bonus'){        // Midnight Waltz: the lights dim, two spotlights sweep the ballroom, rose petals fall
    sx.fillStyle='rgba(10,2,8,'+(.55*fade)+')'; sx.fillRect(-OXg,-OYg,VWg,VHg);
    for(let i=0;i<2;i++){ const x=cx+Math.sin(t*1.4+i*3)*70, top=-OYg-4, w0=3, w1=30;
      sx.globalAlpha=.28*fade; sx.fillStyle=BONUS_STYLE[kind]?.color||'#ff8aa8'; sx.beginPath(); sx.moveTo(x-w0,top); sx.lineTo(x+w0,top); sx.lineTo(x+w1,H); sx.lineTo(x-w1,H); sx.fill(); sx.globalAlpha=1; }
    for(let i=0;i<40;i++){ const x=-OXg+((i*53+t*20*(1+i%3))%VWg), y=-OYg+((i*37+t*30*(1+i%2))%VHg); sx.globalAlpha=fade*.9; A(i%3?'#e8344c':'#ff8a9a',Math.round(x*2),Math.round(y*2),2,1); A('#7a0c1c',Math.round(x*2)+1,Math.round(y*2)+1,1,1); }
    sx.globalAlpha=1;
  } else if(kind==='bonus_fury'){   // Bat Swarm: a storm of bats pours across the screen
    sx.fillStyle='rgba(8,2,14,'+(.6*fade)+')'; sx.fillRect(-OXg,-OYg,VWg,VHg);
    const sp=Math.sin(Math.PI*k);
    for(let i=0;i<70;i++){ const lane=(i*29)%VHg, x=-OXg-20+((i*41+t*(140+i%5*30))%(VWg+40)), y=-OYg+lane+Math.sin(t*6+i)*4;
      sx.globalAlpha=fade*Math.min(1,.4+sp); drawBat(x,y,i%4===0?1.4:1,t*14+i,i%7===0?'#b48aff':'#3a1a4a'); }
    sx.globalAlpha=1;
  } else if(kind==='bonus_wrath'){  // Blood Moon: the sky turns red (the moon itself rises behind the reels: drawRisingMoon)
    sx.fillStyle='rgba(40,0,6,'+(.35*fade)+')'; sx.fillRect(-OXg,-OYg,VWg,VHg);
    for(const t0 of [.62,.74]){ if(k>t0&&!intro['b'+t0]){ intro['b'+t0]=1; sfx('thunder'); flash(.15); shake(.3,3); lightning=.3; } }
  } else if(kind==='finale'){      // the blood moon hangs over the board for the last spin
    const my=-20+Math.min(1,k/.18)*30; sx.globalAlpha=fade*.3; sx.fillStyle='#200006'; sx.fillRect(-OXg,-OYg,VWg,VHg); sx.globalAlpha=1;
    moon(cx,my,22,fade);
    sx.globalAlpha=fade*(.4+.3*Math.sin(t*8)); sx.fillStyle='#ff4a5a'; sx.beginPath(); sx.moveTo(cx-6,my+20); sx.lineTo(cx+6,my+20); sx.lineTo(cx+40,GY+ROWS*CELL); sx.lineTo(cx-40,GY+ROWS*CELL); sx.fill(); sx.globalAlpha=1;
  } else if(kind==='hunt'){         // the Count hunts: darkness closes in to a ring of red eyes around the reels
    const r=k<.6?42:42+(k-.6)/.4*170;
    sx.save(); sx.beginPath(); sx.rect(-OXg,-OYg,VWg,VHg); sx.arc(cx,cy,r,0,Math.PI*2,true); sx.fillStyle='rgba(6,0,4,.93)'; sx.globalAlpha=fade; sx.fill('evenodd');
    sx.strokeStyle='#8a1424'; sx.lineWidth=2.5; sx.beginPath(); sx.arc(cx,cy,r,0,Math.PI*2); sx.stroke(); sx.strokeStyle='#ff4a5a'; sx.lineWidth=.8; sx.stroke(); sx.restore();
    for(let i=0;i<10;i++){ const a=i/10*Math.PI*2+t*.4, ex=cx+Math.cos(a)*(r+16), ey=cy+Math.sin(a)*(r*.7+10); if(Math.sin(t*3+i*1.7)>-.3){ sx.globalAlpha=fade; A('#ff2a3a',Math.round(ex*2)-2,Math.round(ey*2),2,1); A('#ff2a3a',Math.round(ex*2)+1,Math.round(ey*2),2,1); } }
    sx.globalAlpha=1;
  }
  if(BONUS_STYLE[kind]){sx.save();sx.globalAlpha=fade;drawBonusEmblem(cx-5,GY+ROWS*CELL-15,kind,10);sx.restore();}
}

/* the Blood Moon intro: the moon rises huge behind the reels, rays wheeling round it */
function drawRisingMoon(t){
  if(!intro||intro.kind!=='bonus_wrath') return; const k=Math.min(1,intro.t/intro.dur), fade=k<.15?k/.15:k>.85?(1-k)/.15:1;
  const cx=GX+COLS*CELL/2, rise=1-Math.pow(1-Math.min(1,k/.6),3), my=H+70-rise*125, r=56;
  sx.fillStyle='rgba(60,0,10,'+(.45*fade)+')'; sx.fillRect(-OXg,-OYg,VWg,VHg);
  for(let i=0;i<16;i++){ const a=i/16*Math.PI*2+t*.3; sx.globalAlpha=fade*.16; sx.strokeStyle='#ff4a4a'; sx.lineWidth=3; sx.beginPath(); sx.moveTo(cx+Math.cos(a)*(r+4),my+Math.sin(a)*(r+4)); sx.lineTo(cx+Math.cos(a)*(r+120),my+Math.sin(a)*(r+120)); sx.stroke(); }
  sx.globalAlpha=fade*.3; discA(Math.round(cx*2),Math.round(my*2),r*2+16,'#ff2a3a'); sx.globalAlpha=fade;
  discA(Math.round(cx*2),Math.round(my*2),r*2,'#4a0610'); discA(Math.round(cx*2),Math.round(my*2),r*2-2,'#c81a2c'); discA(Math.round(cx*2-r*.5),Math.round(my*2-r*.5),Math.round(r*1.3),'#ff5a5a');
  for(const [dx,dy,rr] of [[-.4,.2,.25],[.35,-.3,.18],[.2,.45,.14]]) discA(Math.round((cx+dx*r)*2),Math.round((my+dy*r)*2),Math.round(rr*r*2),'#9a1222');
  sx.globalAlpha=1;
}
/* a little pixel bat (game px), wings flapping */
function drawBat(x,y,s,ph,col){
  const f=Math.floor(ph)%4, up=[0,-2,-1,1][f], X=Math.round(x*2), Y=Math.round(y*2), c=col||'#0a0410';
  A(c,X-2*s,Y-1*s,4*s,3*s); A(c,X-1*s,Y-2*s,1*s,1*s); A(c,X+1*s,Y-2*s,1*s,1*s);
  for(const sd of [-1,1]){ A(c,X+sd*(2*s)+(sd<0?-3*s:0),Y+up*s,3*s,1*s); A(c,X+sd*(5*s)+(sd<0?-2*s:0),Y+up*s*2-(up<0?0:1)*s,2*s,1*s); A(c,X+sd*(3*s)+(sd<0?-1*s:0),Y,1*s,1*s); }
  if(c!=='#b48aff'){ A('#ff2a3a',X-1*s,Y,1,1); A('#ff2a3a',X+1*s-1,Y,1,1); }
}

/* live background: stars twinkle, bats flit past the moon, mist drifts over the terrace, petals fall; free spins add a crimson ember storm */
const TWINK=Array.from({length:60},(_,i)=>({x:(i*71+13)%577,y:(i*43+7)%331,ph:i*1.7,c:i%5===0?'#ffd0d8':'#e8e0f0'}));
let amb=[], ambT={bat:2,mist:1,petal:3};
function drawAmbient(t){
  for(const s0 of TWINK){ if(s0.x>=VWg||s0.y>=OYg+96) continue; const s={x:s0.x-OXg,y:s0.y-OYg,c:s0.c}, a=.5+.5*Math.sin(t*2.2+s0.ph); if(a<.35) continue; sx.globalAlpha=a; R(s.c,s.x,s.y,.5,.5); if(a>.94){ R(s.c,s.x-.5,s.y,1.5,.5); R(s.c,s.x,s.y-.5,.5,1.5); } }
  sx.globalAlpha=1;
  ambT.bat-=renderDt*(1-focusK); if(ambT.bat<=0){ ambT.bat=arand(2.5,6); const d=Math.random()<.5?1:-1, n=1+Math.floor(Math.random()*3); for(let q=0;q<n;q++) amb.push({t:'bat',x:(d>0?-OXg-8:VWg-OXg+8)-d*q*8,y:arand(8,60)+q*4,vx:d*arand(24,40),vy:arand(-4,4),life:20,ph:Math.random()*6,s:1}); }
  ambT.mist-=renderDt; if(ambT.mist<=0){ ambT.mist=arand(3,6); const d=Math.random()<.5?1:-1; amb.push({t:'mist',x:d>0?-OXg-40:VWg-OXg+40,y:arand(108,138),vx:d*arand(4,8),w:arand(30,60),life:60}); }
  ambT.petal-=renderDt; if(ambT.petal<=0){ ambT.petal=stormK>.5?arand(.15,.4):arand(1.5,3.5); amb.push({t:'petal',x:arand(0,VWg)-OXg,y:-OYg-4,vx:arand(4,12),vy:arand(10,18),life:30,ph:arand(0,6)}); }
  for(const a of amb){ a.life-=renderDt;
    if(a.t==='bat'){ a.x+=a.vx*renderDt; a.y+=(a.vy+Math.sin(t*5+a.ph)*10)*renderDt; drawBat(a.x,a.y,a.s||1,t*14+a.ph); }
    if(a.t==='mist'){ a.x+=a.vx*renderDt; for(let q=0;q<5;q++){ sx.globalAlpha=.07; sx.fillStyle='#ffb0c0'; sx.beginPath(); sx.ellipse(a.x+q*a.w*.18-a.w*.36,a.y+Math.sin(t*.6+q)*1.5,a.w*.3,3,0,0,6.283); sx.fill(); } sx.globalAlpha=1; }
    if(a.t==='petal'){ a.x+=(a.vx+Math.sin(t*2+a.ph)*6)*renderDt; a.y+=a.vy*renderDt; const f=Math.floor(t*6+a.ph)%2; R('#c81e38',a.x,a.y,f?1.5:1,f?1:1.5); R('#ff8a9a',a.x,a.y,.5,.5); } }
  amb=amb.filter(a=>a.life>0 && a.x>-OXg-80 && a.x<VWg-OXg+80 && a.y<VHg-OYg+10 && a.y>-OYg-40);
  if(stormK>.05&&focusK<.6){ for(let i=0;i<Math.round(22*VWg/256);i++){ const x=(i*47+t*30)%(VWg+60)-30-OXg, y=VHg-OYg-((i*31+t*40)%(VHg+20)); sx.globalAlpha=.55*stormK*(.5+.5*Math.sin(t*4+i));
      R(i%3?'#ff4a3a':'#ffb070',x+Math.sin(t*2+i)*2,y,.5,.5); }
    sx.globalAlpha=.05*stormK*(.6+.4*Math.sin(t*5)); R('#ff2040',-OXg,-OYg,VWg,VHg); sx.globalAlpha=1; }
}

/* Bat Swarm (base game): a swarm of bats wheels over a connected patch, and every cell in it turns into one symbol */
function drawCrop(t){
  if(!crop) return; crop.t+=1/60; const k=Math.min(1,crop.t/1), fade=crop.done?Math.max(0,1-(crop.t-1.05)/.7):1;
  let mx=0,my=0; crop.cells.forEach(([c,r])=>{ const [x,y]=cellXY(c,r); mx+=x; my+=y; }); mx/=crop.cells.length; my/=crop.cells.length;
  let R0=0; crop.cells.forEach(([c,r])=>{ const [x,y]=cellXY(c,r); R0=Math.max(R0,Math.hypot(x-mx,y-my)+10); });
  crop.cells.forEach(([c,r],i)=>{ const kk=Math.max(0,Math.min(1,k*1.6-i*.08)); sx.globalAlpha=fade*.35*kk; sx.fillStyle='#2a0618'; sx.fillRect(GX+c*CELL,GY+r*CELL,CELL,CELL);
    sx.globalAlpha=fade*.5*kk; sx.fillStyle='#b48aff'; sx.fillRect(GX+c*CELL,GY+r*CELL,CELL,.5); sx.fillRect(GX+c*CELL,GY+r*CELL+CELL-.5,CELL,.5); });
  // the swarm streams in from the Count, then wheels round the patch
  const ox=kraken.lx||30, oy=kraken.ly||78;
  for(let q=0;q<26;q++){ const ph=q/26, arrive=Math.max(0,Math.min(1,(crop.t*1.8-ph*.6))), ang=crop.t*5*(q%2?1:-1)+q*.9, rad=R0*(.4+.6*((q*37)%10)/10);
    const tx=mx+Math.cos(ang)*rad, ty=my+Math.sin(ang)*rad*.6, x=ox+(tx-ox)*arrive, y=oy+(ty-oy)*arrive-Math.sin(arrive*Math.PI)*12;
    sx.globalAlpha=fade; drawBat(x,y,q%5===0?1.3:1,t*16+q,q%6===0?'#b48aff':'#0a0410'); }
  sx.globalAlpha=1; if(Math.random()<.4*fade) sparks(mx+rand(-R0,R0)*.7,my+rand(-R0,R0)*.7,1,'#d8b8ff');
}
