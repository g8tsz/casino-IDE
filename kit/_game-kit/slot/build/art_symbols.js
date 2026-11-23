/* every symbol has 32 hand-built frames: 0 = rest, 1..15 = its idle loop (a calm flourish now and then), 16..31 = its win loop */
function makeSym(k,f){
  f=f||0;
  if(k==='POD') return podSym(f);
  return mkSprite(40,40,({part,stamp,put,K})=>{
    const ink='#170912';
    const crimson=['#5e0c1e','#b81e38','#ff6a7a'], blood=['#4a0814','#9a1228','#e8344c'], gold=['#7d4a22','#d9a04e','#fff0b4'];
    const silver=['#4a4a60','#9c9cb4','#eeeef8'], black=['#120a16','#2a2034','#58486c'], skin=['#a88898','#e6d2da','#fff6f8'];
    const purple=['#2e1240','#62308a','#b48aff'], wax=['#bcae98','#ede2cc','#fffaf0'], wood=['#2e140c','#62321e','#a8683e'];
    const win=f>=16, i=f%16, a=i/16*Math.PI*2;
    const light=(x,y,c='#fff4f6')=>{ put(x,y,c); put(x+1,y,c); put(x,y+1,c); };
    const glint=(x,y,c='#ffffff')=>{ put(x,y,c); put(x-1,y,c); put(x+1,y,c); put(x,y-1,c); put(x,y+1,c); };
    if(k==='L1'){ // candle. idle: the flame sways and breathes. win: it flares tall, a drip runs, sparks rise
      const sway=Math.round(Math.sin(a)*(win?2:1)), tall=win?4+(i%4<2?2:0):0;
      stamp(part().ell(0,16,15,3,'d').rect(-4,13,9,3,'d'),{d:gold},{oc:ink});
      stamp(part().rect(-6,-6,13,20,'w').ell(-6,-6,1,2,'w'),{w:wax},{oc:ink});
      stamp(part().rect(-6,-8,13,3,'w').rect(-6,-6,2,6,'w').rect(3,-6,2,9,'w'),{w:['#c8b8a0','#fff4e0','#ffffff']},{outline:false});
      const dy=win?Math.min(10,i):0; if(win) stamp(part().ell(5,-2+dy,1.5,2,'w'),{w:wax},{oc:ink});
      for(let y=-6;y<=12;y+=4) put(-3,y,'#d4c6ae');
      stamp(part().rect(0,-11,1,3,'k'),{k:ink},{outline:false});
      const fl=part().ell(sway*.5,-15-tall/2,3+(win?1:0),5+tall/2,'f'); stamp(fl,{f:['#e04020','#ff9a2a','#fff0a0']},{oc:'#5a1408'});
      stamp(part().ell(sway*.5,-14-tall/3,1.5,2.5+tall/4,'c'),{c:'#fffbe0'},{outline:false});
      if(win) for(let q=0;q<3;q++){ const s=(i*2+q*5)%16; put(Math.round(Math.sin(s+q)*6),-20-s,'#ffd070'); }
      else if(i===7||i===8) glint(-9,-14,'#ffe8b0');
    } else if(k==='L2'){ // ruby ring. idle: a glint travels round the band. win: the ruby pulses, sparkles orbit
      stamp(part().ell(0,6,13,10,'b').cut((x,y)=>{ const u=x/9.5, v=(y-6)/6.5; return u*u+v*v<1; }),{b:gold},{oc:ink});
      stamp(part().poly([[-7,-6],[7,-6],[9,-1],[0,8],[-9,-1]],'s'),{s:gold},{oc:ink});
      const hot=win&&i%4<2;
      stamp(part().poly([[-6,-16],[6,-16],[9,-11],[0,-1],[-9,-11]],'r'),{r:hot?['#8a1020','#ff3a50','#ffd0d6']:crimson},{oc:ink});
      for(let x=-5;x<=5;x++) put(x,-11,hot?'#ffb0bc':'#ff8a96'); put(-3,-14,'#ffffff'); put(-2,-14,'#ffd6dc'); put(-4,-13,'#ffd6dc');
      put(0,-11,'#ffffff'); put(-1,-8,'#e04a5e'); put(1,-8,'#7a0c1c');
      const g=a*(win?2:1), gx=Math.round(Math.cos(g)*11), gy=6+Math.round(Math.sin(g)*8); if(win||i<8) light(gx,gy,'#fff8d0');
      if(win) for(let q=0;q<3;q++){ const s=a*2+q*2.09; glint(Math.round(Math.cos(s)*16),-8+Math.round(Math.sin(s)*10),q%2?'#ffd6dc':'#ffffff'); }
    } else if(k==='L3'){ // pocket watch. idle: the second hand sweeps, the chain swings. win: the case flashes, hands spin
      const sw=Math.round(Math.sin(a)*2);
      for(let q=0;q<7;q++){ const x=Math.round(-14+q*2+sw*(q/7)), y=-17+Math.round(Math.abs(Math.sin(q*.6))*2); stamp(part().ell(x,y,1.2,1,'c'),{c:gold},{oc:ink}); }
      stamp(part().rect(-2,-15,5,4,'c').ell(0,-15,2,2,'c'),{c:gold},{oc:ink});
      stamp(part().ell(0,3,15,15,'g'),{g:win&&i%4<2?['#a8702e','#ffd070','#ffffff']:gold},{oc:ink});
      stamp(part().ell(0,3,11,11,'w'),{w:['#c8bca8','#f6eedc','#ffffff']},{oc:'#6a4a20'});
      for(let h=0;h<12;h++){ const q=h/12*Math.PI*2, r=h%3?9:8; put(Math.round(Math.sin(q)*r),3-Math.round(Math.cos(q)*r),h%3?'#8a7a6a':ink); }
      const sec=(win?a*4:a), mn=win?a*2:.9, hr=win?a:-1.1;
      for(let d=1;d<=8;d++) put(Math.round(Math.sin(mn)*d),3-Math.round(Math.cos(mn)*d),ink);
      for(let d=1;d<=5;d++) put(Math.round(Math.sin(hr)*d),3-Math.round(Math.cos(hr)*d),ink);
      for(let d=1;d<=9;d++) put(Math.round(Math.sin(sec)*d),3-Math.round(Math.cos(sec)*d),'#c81e38');
      put(0,3,'#c81e38'); light(-9,-6,'#fff8e0');
      if(win&&i%4===1) for(const [x,y] of [[-17,-8],[16,12]]) glint(x,y,'#fff0b4');
    } else if(k==='L4'){ // masquerade mask. idle: the feathers sway. win: the eye holes glow, glitter falls
      const sw=Math.round(Math.sin(a)*2);
      for(let q=0;q<3;q++){ const fx=10+q*3, ln=part(); for(let d=0;d<16;d++){ const x=fx+Math.round(Math.sin(d*.18+q)*2+sw*d/16), y=-6-d; ln.set(x,y,'f'); ln.set(x+1,y,'f'); if(d>4&&d%2) ln.set(x+2,y,'f'); }
        stamp(ln,{f:q===1?purple:['#5a0c22','#b81e38','#ff8a9a']},{oc:ink}); }
      stamp(part().poly([[-17,-2],[-14,-7],[-6,-6],[0,-3],[6,-6],[14,-7],[17,-2],[14,6],[6,7],[0,3],[-6,7],[-14,6]],'m'),{m:purple},{oc:ink});
      stamp(part().poly([[-17,-2],[-14,-7],[-6,-6],[0,-3],[6,-6],[14,-7],[17,-2]],'t'),{t:gold},{outline:false});
      const eye=win&&i%4<2?'#ff3a4a':ink;
      for(const sd of [-1,1]) stamp(part().poly([[sd*3,-1],[sd*12,-3],[sd*13,1],[sd*8,4],[sd*4,2]],'e'),{e:eye},{outline:false});
      for(const [x,y] of [[-15,3],[15,3],[0,-1]]) put(x,y,'#fff0b4');
      stamp(part().line(-15,5,-17,16,'s',0),{s:gold},{oc:ink});
      light(-12,-5,'#e8d8ff');
      if(win) for(let q=0;q<4;q++){ const s=(i+q*4)%16; put(-12+q*8,-8+s*1.6,q%2?'#fff0b4':'#ffd6ff'); }
    } else if(k==='H1'){ // coffin. idle: the lid creaks open a crack now and then. win: the lid lifts, red eyes peer out
      const lift=win?(i%8<5?3:1):(i>=6&&i<=9?1:0);
      stamp(part().poly([[-6,-17],[6,-17],[13,-8],[9,17],[-9,17],[-13,-8]],'b'),{b:wood},{oc:ink});
      if(lift){ stamp(part().poly([[-5,-16],[5,-16],[11,-8],[8,15],[-8,15],[-11,-8]],'v'),{v:'#0a0408'},{outline:false});
        if(win){ for(const sd of [-1,1]){ put(sd*3,-6,'#ff2a3a'); put(sd*3+1,-6,'#ff2a3a'); put(sd*3,-5,'#a01020'); } } }
      const lx=lift; stamp(part().poly([[-6+lx,-17-lift],[6+lx,-17-lift],[13+lx,-8-lift],[9+lx,17-lift],[-9+lx,17-lift],[-13+lx,-8-lift]],'l'),{l:['#3a1a10','#7a3e24','#c08050']},{oc:ink});
      stamp(part().rect(-1+lx,-12-lift,3,20,'x').rect(-6+lx,-6-lift,13,3,'x'),{x:silver},{oc:ink});
      for(const [x,y] of [[-8,-8],[8,-8],[-6,12],[6,12]]) put(x+lx,y-lift,'#c8c8d8');
      light(-9+lx,-9-lift,'#e8a878');
      if(win&&i%4===2) for(const [x,y] of [[-16,-14],[16,-10]]) glint(x,y,'#ffd6dc');
    } else if(k==='H2'){ // black cat. idle: the tail swishes, a slow blink. win: it arches, hisses, eyes flare
      const arch=win?(i%8<4?2:0):0, tw=Math.round(Math.sin(a*(win?2:1))*3);
      const tail=part(); for(let d=0;d<14;d++){ const x=10+Math.round(Math.sin(d*.25)*2)+Math.round(tw*d/14), y=12-d; tail.set(x,y,'t'); tail.set(x+1,y,'t'); } stamp(tail,{t:black},{oc:ink});
      stamp(part().ell(0,8-arch,11,9+arch,'b').rect(-9,12,18,6,'b'),{b:black},{oc:ink});
      stamp(part().ell(0,-6-arch,9,8,'h'),{h:black},{oc:ink});
      for(const sd of [-1,1]) stamp(part().poly([[sd*3,-11-arch],[sd*9,-18-arch],[sd*9,-8-arch]],'e'),{e:black},{oc:ink});
      for(const sd of [-1,1]) put(sd*7,-13-arch,'#8a3a5a');
      const blink=!win&&(i===10||i===11), flare=win&&i%4<2;
      for(const sd of [-1,1]){ const ex=sd*4, ey=-6-arch;
        if(blink){ put(ex-1,ey,'#f0c040'); put(ex,ey,'#f0c040'); put(ex+1,ey,'#f0c040'); }
        else { stamp(part().ell(ex,ey,2.4,2.6,'y'),{y:flare?['#c06010','#ffe060','#ffffff']:['#a06a10','#f0c040','#fff0a0']},{outline:false}); put(ex,ey-1,ink); put(ex,ey,ink); put(ex,ey+1,ink); } }
      put(0,-3-arch,'#ff8aa0'); put(-1,-2-arch,ink); put(1,-2-arch,ink);
      if(win&&i%8<4){ put(-1,-1-arch,'#ffffff'); put(1,-1-arch,'#ffffff'); }
      for(const sd of [-1,1]) for(let q=0;q<2;q++) put(sd*(6+q*2),-3-arch+q,'#8a7a9a');
      stamp(part().rect(-4,1-arch,9,2,'c'),{c:crimson},{oc:ink}); put(0,3-arch,'#ffd070');
      light(-6,-11-arch,'#8a78a8');
    } else if(k==='H3'){ // blood goblet. idle: the wine sloshes. win: it brims over, drops splash, the ruby flashes
      const slosh=Math.round(Math.sin(a*(win?2:1))*(win?2:1));
      stamp(part().ell(0,16,9,2.5,'f').rect(-2,6,5,10,'f'),{f:silver},{oc:ink});
      stamp(part().ell(0,7,4,2,'k'),{k:gold},{oc:ink});
      const cup=part().poly([[-13,-14],[13,-14],[11,-4],[5,4],[-5,4],[-11,-4]],'c'); stamp(cup,{c:silver},{oc:ink});
      stamp(part().poly([[-12,-13+(slosh>0?0:1)],[12,-13+(slosh<0?0:1)],[11,-6],[-11,-6]],'w').cut((x,y)=>y<-12+Math.round(x*slosh/12)),{w:blood},{outline:false});
      for(let x=-11;x<=11;x++) put(x,-12+Math.round(x*slosh/12),'#ff5a6e');
      stamp(part().rect(-12,-4,25,2,'b'),{b:gold},{outline:false});
      stamp(part().ell(0,-1,2.5,2.5,'r'),{r:win&&i%4<2?['#a01020','#ff3a50','#ffffff']:crimson},{oc:ink});
      light(-10,-12,'#ffffff'); put(-9,-9,'#e0e0f0'); put(-9,-8,'#e0e0f0');
      if(win){ for(let q=0;q<3;q++){ const s=(i+q*5)%16, x=-13+q*13, y=-14+s*2; if(y<16){ put(x+(q===1?0:q?1:-1),y,'#e8344c'); put(x+(q===1?0:q?1:-1),y+1,'#9a1228'); } }
        if(i%4===0) for(const [x,y] of [[-17,-16],[17,-14]]) glint(x,y,'#ffd6dc'); }
    } else if(k==='H4'){ // the Count. idle: a slow eyebrow raise and blink. win: he laughs, fangs flash, the collar flares
      const laugh=win&&i%4<2, nod=win?(i%2?-1:0):(i===8||i===9?-1:0);
      stamp(part().poly([[-19,18],[-17,2],[-12,-2],[12,-2],[17,2],[19,18]],'c'),{c:black},{oc:ink});
      stamp(part().poly([[-18,-1],[-14,-12],[-10,-2]],'r').poly([[18,-1],[14,-12],[10,-2]],'r'),{r:win&&i%4<2?['#8a1020','#e8344c','#ff8a9a']:crimson},{oc:ink});
      stamp(part().poly([[-8,4],[8,4],[4,18],[-4,18]],'s'),{s:['#c8c0cc','#f2eef4','#ffffff']},{oc:ink});
      stamp(part().rect(-2,5,5,3,'g'),{g:crimson},{oc:ink}); put(0,6,'#ffd070');
      stamp(part().ell(0,-6+nod,9,11,'f'),{f:skin},{oc:ink});
      stamp(part().poly([[-10,-10+nod],[-9,-17+nod],[0,-19+nod],[9,-17+nod],[10,-10+nod],[6,-13+nod],[0,-9+nod],[-6,-13+nod]],'h'),{h:black},{oc:ink});
      const brow=!win&&i>=4&&i<=7?1:0;
      for(const sd of [-1,1]){ for(let x=1;x<=4;x++) put(sd*x,-10+nod-(sd>0?brow:0)-(x>2?1:0),ink);
        const blink=!win&&(i===12||i===13);
        if(blink){ put(sd*2,-7+nod,ink); put(sd*3,-7+nod,ink); } else { put(sd*2,-7+nod,laugh?'#ff2a3a':'#c81e38'); put(sd*3,-7+nod,laugh?'#ffd0d6':'#ff6a7a'); } }
      put(0,-4+nod,'#c8a8b4'); put(0,-3+nod,'#c8a8b4');
      if(laugh){ stamp(part().rect(-4,0+nod,9,3,'m'),{m:'#4a0814'},{outline:false}); put(-2,0+nod,'#ffffff'); put(2,0+nod,'#ffffff'); put(-2,1+nod,'#ffffff'); put(2,1+nod,'#ffffff'); }
      else { for(let x=-3;x<=3;x++) put(x,0+nod+(Math.abs(x)===3?-1:0),'#7a2a3a'); put(-2,1+nod,'#ffffff'); put(2,1+nod,'#ffffff'); }
      light(-6,-12+nod,'#8a78a8'); light(-6,-9+nod,'#ffffff');
      if(win&&i%4===3) for(const [x,y] of [[-17,-16],[16,-15]]) glint(x,y,'#ffd6dc');
    } else if(k==='W'){ // blood-rose wild. idle: a dew drop glints, petals breathe. win: the rose blooms bright, a shine sweeps the plate
      const bloom=win?(i%4<2?1:0):0;
      stamp(part().rect(-19,-19,39,39,'t').del(-19,-19).del(19,-19).del(-19,19).del(19,19),{t:['#1a0610','#2e0a18','#4a1426']},{oc:ink});
      for(let x=-16;x<=16;x+=4){ put(x,-17,'#5a1a2a'); put(x,17,'#5a1a2a'); }
      const stem=part().line(0,4,-2,12,'s',0).line(-2,6,-8,3,'s',0); stamp(stem,{s:['#1a4a20','#2e7a34','#6ac070']},{oc:ink});
      stamp(part().ell(-8,2,3,1.6,'l'),{l:['#1a4a20','#2e7a34','#6ac070']},{oc:ink});
      const R0=8+bloom;
      stamp(part().ell(0,-6,R0+2,R0,'p'),{p:blood},{oc:ink});
      stamp(part().ell(-4,-5,R0-3,R0-3,'p').ell(4,-5,R0-3,R0-3,'p'),{p:crimson},{oc:ink});
      stamp(part().ell(0,-8,R0-4,R0-4,'q'),{q:win&&i%4<2?['#a01020','#ff4a5e','#ffd0d6']:crimson},{oc:ink});
      for(let q=0;q<6;q++){ const s=q*1.05+(win?a:0), r=2+q*.5; put(Math.round(Math.cos(s)*r),-8+Math.round(Math.sin(s)*r),'#5a0818'); }
      light(-6,-12,'#ffb0bc');
      if(!win&&(i===5||i===6)) put(5,-3,'#ffffff');
      stamp(part().poly([[-17,8],[-14,5],[14,5],[17,8],[17,17],[-17,17]],'b'),{b:['#3a0812','#7a1424','#c83a50']},{oc:ink});
      bigText(put,'WILD',-13,6,'#fff0f2','#ff9aa8',ink);
      if(win){ const sx0=-24+i*3; for(let y=6;y<=16;y++){ const x=sx0+Math.round((16-y)*.5); for(const dx of [0,1]) if(Math.abs(x+dx)<=16) put(x+dx,y,dx?'#ffe8ec':'#ffffff'); } }
    } else if(k==='S'||k==='SB'){ // the invitation: an envelope sealed with red wax stamped FS (the back shows a gold bat crest)
      stamp(part().rect(-18,-11,37,24,'e'),{e:wax},{oc:ink});
      if(k==='SB'){
        stamp(part().rect(-16,-9,33,20,'p'),{p:['#3a0c1a','#6a1428','#9a2a40']},{oc:ink});
        const bat=["1000000000001","1100000000011","1110011001111","1111111111111","0111111111110","0011111111100","0001101011000","0000100010000"];
        bat.forEach((row,j)=>[...row].forEach((c,x)=>{ if(c==='1') put(-6+x,-4+j,j<3?'#fff0b4':'#d9a04e'); }));
      }else{
        const flap=part(); for(let y=-11;y<=1;y++){ const w=Math.round((y+11)*1.5); for(let x=-18+w;x<=18-w;x++) flap.set(x,y,'f'); } stamp(flap,{f:['#bcae98','#e2d6be','#fff6e4']},{oc:'#8a7a60'});
        for(let x=-17;x<=17;x++) put(x,12,'#bcae98');
        const hot=win&&i%4<2;
        stamp(part().ell(0,2,10,9,'w').ell(-8,-2,3,3,'w').ell(8,7,3,3,'w'),{w:hot?['#8a1020','#ff3a50','#ffb0bc']:crimson},{oc:ink});
        bigText(put,'FS',-7,-2,'#fff4dd','#fac09c',ink);
      }
      const px=-16+Math.round(i*32/15); if(f&&!win&&i<12){ put(px,-10,'#ffffff'); put(px+1,-10,'#ffffff'); }
      light(-16,-9,'#ffffff');
      if(win) for(let q=0;q<2;q++){ const s=a+q*Math.PI; glint(Math.round(Math.cos(s)*19),Math.round(Math.sin(s)*14),q?'#ffd6dc':'#fff0b4'); }
    }
  });
}
/* energy pod for the decorative meter (kept from the engine) */
function podSym(f){
  return mkSprite(40,40,({part,stamp,put})=>{
    const lv=f; const cap=part().rect(-7,-17,15,3,'m').rect(-7,15,15,3,'m'); stamp(cap,{m:['#5a5a70','#a0a0b8','#e0e0f0']});
    const gl=part().rect(-6,-14,13,29,'g'); stamp(gl,{g:['#4a1a2a','#702a40','#b85a78']},{oc:'#3a3a50'});
    for(let y=14-lv*4-14;y<=14;y++) for(let x=-5;x<=5;x++) put(x,y,y%3===0?'#ff9ab0':'#e0284a');
    for(let y=-13;y<=13;y+=2) put(-5,y,'#ffc8d4');
    discPut(put,0,0,3,lv>1?'#fff0f3':'#ff7090');
  });
}
