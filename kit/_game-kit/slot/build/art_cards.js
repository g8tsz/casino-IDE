  function card1(g,t){
    frame(g,{rim:'#7a1a2c',lit:'#ff8a9a',shd:'#3a0a14',panel:'#1a0810',plaque:'#3a0c18',star:'#4a1a2a',seed:1},t);
    spr(g,'L1',Math.floor(t*10)%16,1,17+bob(t,0),1);
    spr(g,'H1',flick(t,.5),43,15+bob(t,1.7),1);
    spr(g,'L2',Math.floor(t*10)%16,4,0+bob(t,2.6),1);
    spr(g,'H2',1+Math.floor(t*10)%15,40,-1+bob(t,3.3),1);
    spr(g,'H4',flick(t,0),12,1+bob(t,.9),2);
  }
  function card2(g,t){
    // an ornate round mirror in a gold frame, the rose wild glowing in the glass
    const cx=32,cy=48,rx=30,ry=31;
    ell(g,OUT,cx,cy,rx,ry,0,79); ell(g,'#7d4a22',cx,cy,rx-1,ry-1,0,79); ell(g,'#fff0b4',cx-1,cy-1,rx-2,ry-2,0,79); ell(g,'#d9a04e',cx,cy,rx-2,ry-2,0,79);
    ell(g,OUT,cx,cy,rx-3,ry-3); ell(g,'#8a1424',cx,cy,rx-4,ry-4); ell(g,'#e8344c',cx,cy-1,rx-5,ry-5); ell(g,'#8a1424',cx,cy,rx-5,ry-5); ell(g,OUT,cx,cy,rx-6,ry-6); ell(g,'#1a0610',cx,cy,rx-7,ry-7);
    const prx=rx-7, pry=ry-7;
    for(let i=0;i<20;i++){ const dy=Math.floor(hash(i+9)*pry*2)-pry, hw=halfW(prx,pry,dy)-1; if(hw<1) continue; const x=cx-hw+Math.floor(hash(i*2.7+9)*hw*2); R(g,(Math.floor(t*2+i)%6===0)?'#ffd0d8':'#4a1424',x,cy+dy,1,1); }
    for(let y=26;y<=46;y++){ const dy=y-cy, hw=Math.min(halfW(prx,pry,dy)-1, 4+Math.floor((y-26)*.75)); if(hw<1) continue;
      g.globalAlpha=((y+Math.floor(t*14))%4===0)?.4:.16; R(g,'#ff4a5a',cx-hw,y,hw*2,1); }
    g.globalAlpha=1;
    R(g,OUT,10,42,44,8); R(g,'#3a0c18',11,43,42,6); R(g,'#d9a04e',11,43,42,1);
    spr(g,'S',flick(t,1),-1,22+bob(t,1.2),1);
    spr(g,'S',flick(t,2.1),45,30+bob(t,2.4),1);
    spr(g,'W',flick(t,.3),12,-1+bob(t,.2,1),2);
  }
  function card3(g,t){
    frame(g,{rim:'#5a2a7a',lit:'#b48aff',shd:'#2a1040',panel:'#140a1e',plaque:'#2a1438',star:'#3a2450',seed:5},t);
    // the goblet on a gold stand, bats wheeling round it, wine dripping into a pool
    const sy=26+bob(t,.4);
    R(g,OUT,18,sy+12,28,4); R(g,'#7d4a22',19,sy+13,26,2); R(g,'#d9a04e',19,sy+13,26,1);
    spr(g,'H3',16+Math.floor(t*10)%16,12,sy-22,2);
    for(let q=0;q<5;q++){ const a=t*2+q*1.26, x=32+Math.cos(a)*24, y=sy-6+Math.sin(a)*8, f=Math.floor(t*12+q)%4, up=[0,-1,0,1][f];
      R(g,OUT,Math.round(x)-1,Math.round(y),3,2); R(g,OUT,Math.round(x)-3,Math.round(y)+up,2,1); R(g,OUT,Math.round(x)+2,Math.round(y)+up,2,1); R(g,'#ff2a3a',Math.round(x),Math.round(y),1,1); }
    const k=(t*.6)%1; R(g,'#c81e38',32,sy+17+Math.floor(k*8),1,2);
  }
