const HR=2;                                   // scene canvas = 2x the 192x112 game grid; the art uses the finer grid
let roomTheme='crypt';                         // crypt = the neon arcade, pavilion = Lucky Token (gold), cellar = Prize Wall, lair = Golden Claw, throne = Capsule Rain, storm = Jackpot Crane
const RAID_ROOM={prize_wall:'cellar',bonus_ticket:'cellar',golden_claw:'lair',capsule_rain:'throne',jackpot_crane:'storm'};
const ART_FILES={}; const ART={};
const ROOMS={};
function roomLayers(th){ return ROOMS[th]||(ROOMS[th]=paintCabinet(th)); }
function roomImg(th,layer){ return ART[th+'.'+layer]||roomLayers(th)[layer]; }
function mkCanvas(w,h){ const c=document.createElement('canvas'); c.width=w; c.height=h; return c; }
function syncStageBackdrop(th){ const L=roomLayers(th), c=mkCanvas(W*2,H*2), g=c.getContext('2d'); g.drawImage(L.sky,0,0); g.drawImage(L.bg,0,0); g.drawImage(L.pads,0,0); $('stage').style.setProperty('--stage-art','url('+c.toDataURL()+')'); }
function setRoom(th){ if(th===roomTheme) return; roomTheme=th; amb=[]; roomLayers(th); syncStageBackdrop(th); if(PV.on&&typeof fit==='function') setTimeout(fit,0); }
const OUTFITS=[0,1,2,3,4];

/* ---------- cabinet geometry (game px) ---------- */
const RAIL_Y=12, REST_Y=27, CHUTE={x0:10,x1:42,top:66}, PANEL_Y=103, PILE_TOP=78;
const SHOW={x:26,y:110};                      // the prize window at the bottom of the chute
const CAB={
  crypt:   {wall:[[40,12,70],[120,30,120],[190,60,150]], dot:'#ff7ad8', trim:'#ff4aa8', trimL:'#ffd0f0', frame:'#2a1640', frameL:'#5a2a78', bulb:['#ffe066','#ff6ac8','#6ae0ff'], pile:'mix', name:'PRIZES'},
  pavilion:{wall:[[70,34,8],[160,96,24],[230,170,60]], dot:'#fff0a0', trim:'#ffcc33', trimL:'#fff6c8', frame:'#3a2408', frameL:'#7a5418', bulb:['#fff6a0','#ffcc33','#ffffff'], pile:'gold', name:'LUCKY'},
  cellar:  {wall:[[8,40,52],[16,96,104],[60,170,170]], dot:'#8afff0', trim:'#38e0d0', trimL:'#d0fff8', frame:'#0e2a34', frameL:'#1e5a64', bulb:['#8afff0','#ffffff','#ffe066'], pile:'wall', name:'PRIZE WALL'},
  lair:    {wall:[[8,6,22],[26,14,48],[60,30,80]], dot:'#ffcc33', trim:'#ffcc33', trimL:'#fff0b0', frame:'#1a1206', frameL:'#5a4012', bulb:['#ffcc33','#fff6c8','#ffaa22'], pile:'vault', name:'GOLDEN CLAW'},
  throne:  {wall:[[6,12,48],[30,24,100],[90,60,170]], dot:'#9ae6ff', trim:'#7ad0ff', trimL:'#e0f6ff', frame:'#10163a', frameL:'#2a3a7a', bulb:['#7ad0ff','#ff9ae8','#fff6a0'], pile:'dome', name:'CAPSULE RAIN'},
  storm:   {wall:[[14,14,18],[40,40,48],[78,76,84]], dot:'#ffb020', trim:'#ffb020', trimL:'#fff0c0', frame:'#1a1a1c', frameL:'#4a4a50', bulb:['#ff4a2a','#ffb020','#ffffff'], pile:'jackpot', name:'JACKPOT'}};
const PAL=CAB;

/* ---------- art-pixel helpers (2 art px per game px) ---------- */
const A=(c,x,y,w,h)=>{ sx.fillStyle=c; sx.fillRect(x/2,y/2,w/2,h/2); };
function discA(cx,cy,r,c){ sx.fillStyle=c; for(let dy=-r;dy<=r;dy++){ const w=Math.round(Math.sqrt(Math.max(0,r*r-dy*dy))); if(w>0) sx.fillRect((cx-w)/2,(cy+dy)/2,w,.5); } }
function ellA(cx,cy,rx,ry,c){ if(rx<=0||ry<=0) return; sx.fillStyle=c; for(let dy=-ry;dy<=ry;dy++){ const w=Math.round(rx*Math.sqrt(Math.max(0,1-(dy/ry)**2))); if(w>0) sx.fillRect((cx-w)/2,(cy+dy)/2,w,.5); } }
function polyA(pts,c){ let y0=1e9,y1=-1e9; pts.forEach(p=>{ y0=Math.min(y0,p[1]); y1=Math.max(y1,p[1]); }); sx.fillStyle=c;
  for(let y=Math.floor(y0);y<=y1;y++){ const xs2=[]; for(let i=0,j=pts.length-1;i<pts.length;j=i++){ const [xi,yi]=pts[i],[xj,yj]=pts[j]; if((yi>y+.5)!==(yj>y+.5)) xs2.push(xi+(y+.5-yi)/(yj-yi)*(xj-xi)); }
    xs2.sort((a,b)=>a-b); for(let k=0;k+1<xs2.length;k+=2){ const a=Math.round(xs2[k]), b=Math.round(xs2[k+1]); if(b>a) sx.fillRect(a/2,y/2,(b-a)/2,.62); } } }
function segA(x0,y0,x1,y1,r,c){ const n=Math.max(1,Math.round(Math.hypot(x1-x0,y1-y0))); for(let q=0;q<=n;q++) discA(Math.round(x0+(x1-x0)*q/n),Math.round(y0+(y1-y0)*q/n),r,c); }
function segP(x0,y0,x1,y1,c){ const n=Math.max(1,Math.round(Math.max(Math.abs(x1-x0),Math.abs(y1-y0)))); for(let q=0;q<=n;q++) A(c,Math.round(x0+(x1-x0)*q/n),Math.round(y0+(y1-y0)*q/n),1,1); }
function disc(cx,cy,r,col){ for(let dy=-r;dy<=r;dy++){ const hw=Math.round(Math.sqrt(r*r-dy*dy)); if(hw>0) R(col,cx-hw,cy+dy,hw*2,1); } }
function fillPoly(g,pts,c){ g.fillStyle=c; g.beginPath(); g.moveTo(pts[0][0],pts[0][1]); for(const p of pts.slice(1)) g.lineTo(p[0],p[1]); g.closePath(); g.fill(); }
function pline(g,x0,y0,x1,y1,c){ g.strokeStyle=c; g.lineWidth=1; g.beginPath(); g.moveTo(x0,y0); g.lineTo(x1,y1); g.stroke(); }
const OK='#121016';
const VIEW={x0:0,x1:192};                       // visible game-px columns (portrait phones pan inside the scene)
const shade=(hex,k)=>{ const n=parseInt(hex.slice(1),16), r=n>>16, g=(n>>8)&255, b=n&255, f=v=>Math.max(0,Math.min(255,Math.round(k>0?v+(255-v)*k:v*(1+k)))); return 'rgb('+f(r)+','+f(g)+','+f(b)+')'; };

/* ---------- prizes: sizes in art px (height), names live in claw_x ---------- */
const FISH_L={keychain:10,sticker:10,duck:13,gumball:14,ball:10,yoyo:11,bear_s:15,bunny:19,cat:18,frog:16,penguin:20,dino:22,capsule:16,octopus:22,panda:24,shark:22,capsule_r:16,
  unicorn:26,robot:26,rocket:28,pile:28,bear_l:32,dragon:30,console:20,duck_l:30,bear_g:34,whale:30,crown:34,pile_g:34,ring:22,dragon_l:42,capsule_p:30,robot_g:40,capsule_l:36,
  mega:56,capsule_g:48,machine:70,token:14,dust:8,tag:8,button:6,wrapper:8,coin:8};
const FISH={};                                  // kept for the shared journal/trophy code: every prize is drawn by drawPrize
const PL={                                      // plush specs: c body, d shade, l light, belly, ears, extra
  bear_s:{c:'#b8784a',l:'#e0a878',belly:'#f0d0a8',ears:'bear',muzzle:1}, bear_l:{c:'#a86a3a',l:'#d89a68',belly:'#f0d0a8',ears:'bear',muzzle:1,bow:'#e0402a'},
  bear_g:{c:'#f0b832',l:'#fff0a0',belly:'#fff6d0',ears:'bear',muzzle:1,bow:'#e0402a',shine:1}, bunny:{c:'#f4eef0',l:'#ffffff',belly:'#ffd0e0',ears:'bunny',inner:'#ff9ec0'},
  cat:{c:'#f0a048',l:'#ffd090',belly:'#fff0d8',ears:'cat',inner:'#ff9ec0',stripes:'#c87020',whisk:1}, frog:{c:'#5ac84a',l:'#a8f088',belly:'#d8f8a8',ears:'frog',mouth:'wide'},
  penguin:{c:'#2a2e44',l:'#4a5070',belly:'#f4f4f8',ears:'none',beak:'#ffa030'}, panda:{c:'#f4f4f4',l:'#ffffff',belly:'#ffffff',ears:'panda',patch:'#1e1e26'},
  dino:{c:'#58b85a',l:'#90e080',belly:'#e8f0a0',ears:'none',spikes:'#f0d040',tail:1}, unicorn:{c:'#fbf6ff',l:'#ffffff',belly:'#ffe0f4',ears:'cat',inner:'#ffb0dc',horn:1,mane:['#ff8ad0','#8ad0ff','#ffe066']},
  dragon:{c:'#e0483a',l:'#ff9070',belly:'#ffd080',ears:'none',horns:'#fff0c0',wings:'#a02a2a',spikes:'#ffd040'}, dragon_l:{c:'#7a3ad0',l:'#b07aff',belly:'#ffd080',ears:'none',horns:'#ffe066',wings:'#4a1a90',spikes:'#ffe066',shine:1},
  crown:{c:'#c88aff',l:'#e8c8ff',belly:'#fff0ff',ears:'bear',muzzle:1,crown:1,shine:1}, mega:{c:'#ff8ac0',l:'#ffc8e0',belly:'#fff0f6',ears:'bear',muzzle:1,bow:'#e83a6a',heart:1,shine:1}};

function plush(X,Y,S,o,t){
  const hr=Math.round(S*.3), brx=Math.round(S*.3), bry=Math.round(S*.22), by=Y-bry-1, hy=by-bry-hr+Math.round(S*.08), d=o.d||shade(o.c,-.28);
  // ears behind the head
  if(o.ears==='bear'||o.ears==='panda'){ const ec=o.ears==='panda'?o.patch:o.c; for(const s of [-1,1]){ discA(X+s*Math.round(hr*.78),hy-Math.round(hr*.72),Math.max(2,Math.round(hr*.36))+1,OK); discA(X+s*Math.round(hr*.78),hy-Math.round(hr*.72),Math.max(2,Math.round(hr*.36)),ec); if(o.ears==='bear') discA(X+s*Math.round(hr*.78),hy-Math.round(hr*.72),Math.max(1,Math.round(hr*.18)),o.belly); } }
  if(o.ears==='bunny') for(const s of [-1,1]){ const ex=X+s*Math.round(hr*.42), sway=Math.round(Math.sin((t||0)*3+s)*1); ellA(ex+sway,hy-hr-Math.round(hr*.6),Math.max(2,Math.round(hr*.26))+1,Math.round(hr*.85)+1,OK); ellA(ex+sway,hy-hr-Math.round(hr*.6),Math.max(2,Math.round(hr*.26)),Math.round(hr*.85),o.c); ellA(ex+sway,hy-hr-Math.round(hr*.5),Math.max(1,Math.round(hr*.12)),Math.round(hr*.6),o.inner); }
  if(o.ears==='cat') for(const s of [-1,1]){ const ex=X+s*Math.round(hr*.6); polyA([[ex-s*Math.round(hr*.42)-1,hy-Math.round(hr*.4)],[ex+s*2,hy-hr-Math.round(hr*.5)-1],[ex+s*Math.round(hr*.5)+1,hy-Math.round(hr*.6)]],OK); polyA([[ex-s*Math.round(hr*.36),hy-Math.round(hr*.45)],[ex+s*2,hy-hr-Math.round(hr*.42)],[ex+s*Math.round(hr*.44),hy-Math.round(hr*.62)]],o.c); polyA([[ex-s*Math.round(hr*.16),hy-Math.round(hr*.55)],[ex+s*2,hy-hr-Math.round(hr*.2)],[ex+s*Math.round(hr*.26),hy-Math.round(hr*.66)]],o.inner||d); }
  if(o.wings) for(const s of [-1,1]) polyA([[X+s*brx*.6,by-bry],[X+s*(brx+Math.round(S*.32)),by-bry-Math.round(S*.3)+Math.round(Math.sin((t||0)*6)*2)],[X+s*(brx+Math.round(S*.2)),by-Math.round(S*.05)],[X+s*brx*.7,by]],o.wings);
  if(o.tail) polyA([[X+brx-3,by+2],[X+brx+Math.round(S*.3),by+Math.round(bry*.7)],[X+brx-2,by+bry]],o.c);
  // body
  ellA(X,by,brx+1,bry+1,OK); ellA(X,by,brx,bry,o.c); ellA(X,by+Math.round(bry*.35),brx-1,Math.round(bry*.6),d); ellA(X,by,Math.round(brx*.55),Math.round(bry*.7),o.belly);
  if(o.patch) for(const s of [-1,1]) ellA(X+s*(brx-2),by-1,Math.max(2,Math.round(brx*.3)),Math.round(bry*.6),o.patch);
  for(const s of [-1,1]){ ellA(X+s*(brx-1),by+bry-1,Math.max(2,Math.round(brx*.32))+1,Math.max(2,Math.round(bry*.32))+1,OK); ellA(X+s*(brx-1),by+bry-1,Math.max(2,Math.round(brx*.32)),Math.max(2,Math.round(bry*.32)),o.patch||o.c); }
  // head
  discA(X,hy,hr+1,OK); discA(X,hy,hr,o.c); ellA(X,hy+Math.round(hr*.45),hr-1,Math.round(hr*.5),d); discA(X,hy,hr-Math.max(1,Math.round(hr*.25)),o.c);
  A(o.l,X-Math.round(hr*.55),hy-Math.round(hr*.7),Math.max(2,Math.round(hr*.4)),Math.max(1,Math.round(hr*.2)));
  if(o.spikes) for(let q=-2;q<=2;q++){ const sx2=X+q*Math.round(hr*.4), sy2=hy-hr+Math.abs(q); polyA([[sx2-2,sy2+1],[sx2,sy2-Math.round(hr*.4)],[sx2+2,sy2+1]],o.spikes); }
  if(o.ears==='frog') for(const s of [-1,1]){ discA(X+s*Math.round(hr*.5),hy-hr+1,Math.round(hr*.36)+1,OK); discA(X+s*Math.round(hr*.5),hy-hr+1,Math.round(hr*.36),o.c); discA(X+s*Math.round(hr*.5),hy-hr+1,Math.max(1,Math.round(hr*.2)),'#ffffff'); A(OK,X+s*Math.round(hr*.5),hy-hr,2,2); }
  if(o.mane) o.mane.forEach((mc,i)=>{ ellA(X-Math.round(hr*.7)+i*2,hy-Math.round(hr*.6)+i*3,Math.max(2,Math.round(hr*.3)),Math.max(2,Math.round(hr*.22)),mc); });
  if(o.horn) polyA([[X-2,hy-hr+2],[X+1,hy-hr-Math.round(hr*.8)],[X+3,hy-hr+2]],'#ffd84a');
  if(o.horns) for(const s of [-1,1]) polyA([[X+s*Math.round(hr*.4),hy-hr+2],[X+s*Math.round(hr*.7),hy-hr-Math.round(hr*.5)],[X+s*Math.round(hr*.2),hy-hr+1]],o.horns);
  if(o.patch) for(const s of [-1,1]) ellA(X+s*Math.round(hr*.4),hy,Math.max(2,Math.round(hr*.26)),Math.max(2,Math.round(hr*.3)),o.patch);
  // face
  const ey=hy+(o.ears==='frog'?-Math.round(hr*.2):-Math.round(hr*.05)), es=Math.max(1,Math.round(hr*.16));
  if(o.ears!=='frog') for(const s of [-1,1]){ A(OK,X+s*Math.round(hr*.4)-es/2,ey-es/2,es+1,es+1); A('#ffffff',X+s*Math.round(hr*.4)-es/2,ey-es/2,1,1); }
  if(o.muzzle){ ellA(X,hy+Math.round(hr*.35),Math.max(2,Math.round(hr*.36)),Math.max(2,Math.round(hr*.26)),o.belly); A(OK,X-1,hy+Math.round(hr*.22),3,2); }
  if(o.beak) polyA([[X-3,hy+Math.round(hr*.15)],[X,hy+Math.round(hr*.5)],[X+3,hy+Math.round(hr*.15)]],o.beak);
  if(o.mouth==='wide') A(OK,X-Math.round(hr*.5),hy+Math.round(hr*.35),Math.round(hr),1); else if(!o.muzzle&&!o.beak) A(OK,X-1,hy+Math.round(hr*.4),3,1);
  for(const s of [-1,1]) A('#ff8aa8',X+s*Math.round(hr*.62)-1,hy+Math.round(hr*.25),2,1);
  if(o.whisk) for(const s of [-1,1]){ A(OK,X+s*Math.round(hr*.6),hy+Math.round(hr*.3),s*Math.round(hr*.5)||1,1); }
  if(o.stripes) for(let q=-1;q<=1;q++) A(o.stripes,X+q*Math.round(hr*.35),hy-hr+1,1,Math.round(hr*.35));
  if(o.bow){ polyA([[X-Math.round(hr*.9),hy-hr+1],[X-2,hy-hr+4],[X-Math.round(hr*.9),hy-hr+7]],o.bow); polyA([[X+Math.round(hr*.9),hy-hr+1],[X+2,hy-hr+4],[X+Math.round(hr*.9),hy-hr+7]],o.bow); discA(X,hy-hr+4,2,o.bow); }
  if(o.crown){ const cy=hy-hr-1; A(OK,X-Math.round(hr*.6)-1,cy-4,Math.round(hr*1.2)+2,6); A('#ffd040',X-Math.round(hr*.6),cy-3,Math.round(hr*1.2),4); for(const q of [-1,0,1]) polyA([[X+q*Math.round(hr*.45)-2,cy-3],[X+q*Math.round(hr*.45),cy-8],[X+q*Math.round(hr*.45)+2,cy-3]],'#ffd040'); A('#e0402a',X-1,cy-2,2,2); }
  if(o.heart){ const hx=X, hy2=by-1; discA(hx-2,hy2-1,2,'#e83a6a'); discA(hx+2,hy2-1,2,'#e83a6a'); polyA([[hx-4,hy2],[hx,hy2+4],[hx+4,hy2]],'#e83a6a'); }
  if(o.shine&&t!=null&&Math.floor(t*3)%4===0) A('#ffffff',X+Math.round(hr*.5),hy-Math.round(hr*.6),1,1);
}
function capsuleA(X,Y,S,top,bot,o={},t=0){
  const r=Math.round(S/2), cy=Y-r;
  if(o.glow){ sx.globalAlpha=.25+.15*Math.sin(t*5); discA(X,cy,r+5,o.glow); sx.globalAlpha=1; }
  discA(X,cy,r+1,OK); discA(X,cy,r,bot);
  sx.fillStyle=top; for(let dy=-r;dy<0;dy++){ const w=Math.round(Math.sqrt(r*r-dy*dy)); sx.fillRect((X-w)/2,(cy+dy)/2,w,.5); }
  if(o.rainbow){ const cs=['#ff5a5a','#ffb040','#ffe060','#60e070','#60b0ff','#b070ff']; for(let dy=-r;dy<0;dy++){ const w=Math.round(Math.sqrt(r*r-dy*dy)); sx.fillStyle=cs[Math.floor((dy+r)/(r/6+.01))%6]; sx.fillRect((X-w)/2,(cy+dy)/2,w,.5); } }
  A(OK,X-r,cy-1,r*2+1,2); A(o.band||'#ffffff',X-r+1,cy-1,r*2-1,1);
  ellA(X-Math.round(r*.4),cy-Math.round(r*.5),Math.max(1,Math.round(r*.22)),Math.max(1,Math.round(r*.14)),'rgba(255,255,255,.75)');
  if(o.star){ const sy=cy+Math.round(r*.45); polyA([[X-3,sy],[X,sy-4],[X+3,sy],[X,sy+3]],o.star); }
}
function drawPrize(it,x,y,t){
  if((it==='dust'||it==='tag'||it==='button'||it==='wrapper')&&!drawPrize.big){ sx.save(); sx.translate(x,y); sx.scale(1.8,1.8); sx.translate(-x,-y); drawPrize.big=true; try{ drawPrize(it,x,y,t); } finally{ drawPrize.big=false; sx.restore(); } return; }
  if(it==='clawhead'){ const X=Math.round(x*2), Y=Math.round(y*2); A(OK,X-6,Y-19,12,8); A('#c8ccd8',X-5,Y-18,10,6); A('#e83a7a',X-2,Y-17,4,2); for(const sd of [-1,1]){ segA(X+sd*4,Y-13,X+sd*9,Y-6,1,OK); segA(X+sd*9,Y-6,X+sd*3,Y,1,OK); segA(X+sd*4,Y-13,X+sd*9,Y-6,0,'#d8dce8'); } A('#a8acb8',X,Y-30,1,11); return; }
  const X=Math.round(x*2), Y=Math.round(y*2), S=FISH_L[it]||14;
  if(PL[it]){ plush(X,Y,S,PL[it],t); return; }
  switch(it){
    case 'keychain': A(OK,X-3,Y-11,6,1); discA(X,Y-9,3,OK); discA(X,Y-9,2,'#c8ccd8'); discA(X,Y-9,1,OK); A('#c8ccd8',X,Y-7,1,2); discA(X,Y-3,3,OK); discA(X-1,Y-4,2,'#ff5a8a'); discA(X+1,Y-4,2,'#ff5a8a'); A('#ff5a8a',X-2,Y-3,5,2); A('#ffffff',X-1,Y-5,1,1); break;
    case 'sticker': A(OK,X-5,Y-10,10,10); A('#ffffff',X-4,Y-9,8,8); polyA([[X-3,Y-5],[X,Y-9],[X+3,Y-5],[X,Y-2]],'#ffd040'); A('#ff7ac8',X+2,Y-3,2,2); A('#c8ccd8',X+3,Y-9,1,2); break;
    case 'duck': case 'duck_l': { const s=S/13; ellA(X,Y-Math.round(4*s),Math.round(7*s)+1,Math.round(4*s)+1,OK); ellA(X,Y-Math.round(4*s),Math.round(7*s),Math.round(4*s),'#ffd828'); ellA(X+Math.round(1*s),Y-Math.round(3*s),Math.round(5*s),Math.round(2*s),'#f0b818');
      discA(X-Math.round(3*s),Y-Math.round(9*s),Math.round(3.5*s)+1,OK); discA(X-Math.round(3*s),Y-Math.round(9*s),Math.round(3.5*s),'#ffd828'); polyA([[X-Math.round(6*s),Y-Math.round(9*s)],[X-Math.round(10*s),Y-Math.round(8*s)],[X-Math.round(6*s),Y-Math.round(7*s)]],'#ff8a20');
      A(OK,X-Math.round(4*s),Y-Math.round(10*s),Math.max(1,Math.round(s)),Math.max(1,Math.round(s))); polyA([[X+Math.round(5*s),Y-Math.round(6*s)],[X+Math.round(8*s),Y-Math.round(8*s)],[X+Math.round(7*s),Y-Math.round(4*s)]],'#f0b818'); if(it==='duck_l'&&Math.floor(t*3)%3===0) A('#ffffff',X-Math.round(2*s),Y-Math.round(11*s),2,2); break; }
    case 'gumball': A(OK,X-6,Y-6,12,6); A('#e0402a',X-5,Y-5,10,4); discA(X,Y-10,5,OK); discA(X,Y-10,4,'#d8f0ff'); for(const [dx,dy,c] of [[-2,-11,'#ff5a8a'],[1,-12,'#60e070'],[2,-9,'#ffd040'],[-1,-8,'#60b0ff']]) A(c,X+dx,Y+dy,2,2); A('#ffffff',X-3,Y-13,1,1); break;
    case 'ball': discA(X,Y-5,5,OK); discA(X,Y-5,4,'#ff5a5a'); A('#ffe060',X-4,Y-6,8,2); A('#60b0ff',X-3,Y-3,6,1); A('#ffffff',X-2,Y-8,1,1); break;
    case 'yoyo': A('#e8e8f0',X,Y-14,1,5); discA(X,Y-5,5,OK); discA(X,Y-5,4,'#60b0ff'); A(OK,X-4,Y-5,9,1); discA(X,Y-5,1,'#ffffff'); break;
    case 'capsule': capsuleA(X,Y,S,'#ff5a8a','#f4f4f8',{},t); break;
    case 'capsule_r': capsuleA(X,Y,S,'#ff5a5a','#f4f4f8',{rainbow:1},t); break;
    case 'capsule_p': capsuleA(X,Y,S,'#d8e4f0','#f8faff',{band:'#a8b8c8',star:'#ffffff',glow:'#d8f0ff'},t); break;
    case 'capsule_l': capsuleA(X,Y,S,'#8a3ad0','#ffd040',{band:'#fff0a0',star:'#ffffff',glow:'#c88aff'},t); break;
    case 'capsule_g': capsuleA(X,Y,S,'#ffcc22','#fff0a0',{band:'#ffffff',star:'#ffffff',glow:'#ffe080'},t); break;
    case 'octopus': { const r=Math.round(S*.36), cy=Y-Math.round(S*.55); for(let q=-3;q<=3;q++){ const lx=X+q*Math.round(r*.4), wv=Math.round(Math.sin(t*4+q)*1.5); segA(lx,cy+2,lx+wv,Y-1,1,OK); segA(lx,cy+2,lx+wv,Y-2,0,'#b05ae0'); }
      discA(X,cy,r+1,OK); discA(X,cy,r,'#c06aec'); ellA(X,cy+Math.round(r*.4),r-1,Math.round(r*.45),'#9040c0'); A('#e8b8ff',X-Math.round(r*.5),cy-Math.round(r*.6),3,1);
      for(const s of [-1,1]){ A(OK,X+s*Math.round(r*.4)-1,cy-1,3,3); A('#ffffff',X+s*Math.round(r*.4)-1,cy-1,1,1); A('#ff8aa8',X+s*Math.round(r*.65),cy+2,2,1); } A(OK,X-1,cy+3,3,1); break; }
    case 'shark': { const L2=S, cy=Y-Math.round(S*.32); polyA([[X-2,cy-Math.round(S*.24)],[X+2,cy-Math.round(S*.62)],[X+6,cy-Math.round(S*.2)]],OK); polyA([[X-1,cy-Math.round(S*.24)],[X+2,cy-Math.round(S*.56)],[X+5,cy-Math.round(S*.22)]],'#5a9ad8');
      polyA([[X+Math.round(L2*.62),cy],[X+Math.round(L2*.9),cy-Math.round(S*.3)],[X+Math.round(L2*.82),cy],[X+Math.round(L2*.9),cy+Math.round(S*.25)]],'#5a9ad8');
      ellA(X,cy,Math.round(L2*.68)+1,Math.round(S*.3)+1,OK); ellA(X,cy,Math.round(L2*.68),Math.round(S*.3),'#6aaae8'); ellA(X-2,cy+Math.round(S*.12),Math.round(L2*.5),Math.round(S*.15),'#f4f4f8');
      A(OK,X-Math.round(L2*.45),cy-2,2,2); A('#ffffff',X-Math.round(L2*.45),cy-2,1,1); for(let q=0;q<4;q++) A('#ffffff',X-Math.round(L2*.6)+q*2,cy+2,1,2); A('#ff8aa8',X-Math.round(L2*.32),cy+1,2,1); break; }
    case 'whale': { const cy=Y-Math.round(S*.36); polyA([[X+Math.round(S*.6),cy],[X+Math.round(S*.95),cy-Math.round(S*.35)],[X+Math.round(S*.85),cy],[X+Math.round(S*.95),cy+Math.round(S*.2)]],'#3a6ac0');
      ellA(X,cy,Math.round(S*.72)+1,Math.round(S*.36)+1,OK); ellA(X,cy,Math.round(S*.72),Math.round(S*.36),'#4a80d8'); ellA(X-1,cy+Math.round(S*.14),Math.round(S*.55),Math.round(S*.18),'#c8e0ff');
      for(let q=-2;q<=2;q++) A('#a8c8f0',X-Math.round(S*.3)+q*3,cy+Math.round(S*.12),1,3); A(OK,X-Math.round(S*.42),cy-2,2,2); A('#ff8aa8',X-Math.round(S*.3),cy+1,3,1);
      const sp=Math.floor(t*4)%3; for(let q=-1;q<=1;q++) A('#bfefff',X-Math.round(S*.2)+q*3,cy-Math.round(S*.36)-4-sp-Math.abs(q)*2,1,2); break; }
    case 'robot': case 'robot_g': { const c=it==='robot_g'?'#ffc830':'#a8b8c8', d=it==='robot_g'?'#c08a10':'#6a7a8a', s=S/26;
      A(OK,X-Math.round(7*s)-1,Y-Math.round(12*s)-1,Math.round(14*s)+2,Math.round(12*s)+2); A(c,X-Math.round(7*s),Y-Math.round(12*s),Math.round(14*s),Math.round(12*s)); A(d,X-Math.round(7*s),Y-Math.round(4*s),Math.round(14*s),Math.round(4*s)); A('#ff5a5a',X-Math.round(2*s),Y-Math.round(9*s),Math.round(4*s),Math.round(3*s));
      A(OK,X-Math.round(6*s)-1,Y-Math.round(24*s)-1,Math.round(12*s)+2,Math.round(11*s)+2); A(c,X-Math.round(6*s),Y-Math.round(24*s),Math.round(12*s),Math.round(11*s)); A('#2a3040',X-Math.round(5*s),Y-Math.round(21*s),Math.round(10*s),Math.round(5*s));
      const blink=Math.floor(t*2)%5===0; for(const q of [-1,1]) A(blink?'#2a3040':'#6ae0ff',X+q*Math.round(2.5*s)-1,Y-Math.round(20*s),Math.max(1,Math.round(2*s)),Math.max(1,Math.round(2*s)));
      A(d,X-1,Y-Math.round(28*s),2,Math.round(4*s)); discA(X,Y-Math.round(29*s),Math.max(1,Math.round(1.5*s)),Math.floor(t*3)%2?'#ff5a5a':'#ffe060'); for(const q of [-1,1]) A(d,X+q*Math.round(8*s)-(q<0?Math.round(2*s):0),Y-Math.round(11*s),Math.round(2*s),Math.round(6*s)); break; }
    case 'rocket': { const s=S/28, fl=Math.floor(t*12)%2; polyA([[X-Math.round(4*s),Y-Math.round(6*s)],[X-Math.round(8*s),Y],[X-Math.round(3*s),Y-Math.round(2*s)]],'#e0402a'); polyA([[X+Math.round(4*s),Y-Math.round(6*s)],[X+Math.round(8*s),Y],[X+Math.round(3*s),Y-Math.round(2*s)]],'#e0402a');
      ellA(X,Y-Math.round(13*s),Math.round(5*s)+1,Math.round(12*s)+1,OK); ellA(X,Y-Math.round(13*s),Math.round(5*s),Math.round(12*s),'#f4f4f8'); polyA([[X-Math.round(4*s),Y-Math.round(19*s)],[X,Y-Math.round(27*s)],[X+Math.round(4*s),Y-Math.round(19*s)]],'#e0402a');
      discA(X,Y-Math.round(15*s),Math.round(2.5*s)+1,OK); discA(X,Y-Math.round(15*s),Math.round(2.5*s),'#6ae0ff'); A(fl?'#ffe060':'#ff8a20',X-Math.round(2*s),Y-1,Math.round(4*s),Math.round((3+fl*2)*s)); break; }
    case 'pile': case 'pile_g': { const g2=it==='pile_g', cols=g2?['#ffd040','#ffe880','#f0b020','#fff0a0']:['#ff7ac8','#60b0ff','#ffd040','#60e070','#ff8a5a'], s=S/28;
      for(let row=0;row<3;row++) for(let q=0;q<4-row;q++){ const cx=X+Math.round((q-(3-row)/2)*7*s), cy=Y-Math.round((5+row*7)*s); discA(cx,cy,Math.round(4*s)+1,OK); discA(cx,cy,Math.round(4*s),cols[(q+row*2)%cols.length]); A('#ffffff',cx-1,cy-2,1,1); if(!g2){ A(OK,cx-2,cy,1,1); A(OK,cx+1,cy,1,1); } }
      if(g2&&Math.floor(t*3)%2) A('#ffffff',X+3,Y-Math.round(20*s),1,1); break; }
    case 'console': A(OK,X-8,Y-14,16,14); A('#6a5ae0',X-7,Y-13,14,12); A('#1a2a1a',X-5,Y-12,10,6); A('#8aea6a',X-4,Y-11,(Math.floor(t*4)%4)+3,2); A('#2a2040',X-6,Y-4,3,1); A('#2a2040',X-5,Y-5,1,3); A('#ff5a8a',X+3,Y-5,2,2); A('#ffd040',X+5,Y-4,2,2); break;
    case 'ring': { discA(X,Y-6,6,OK); discA(X,Y-6,5,'#ffcc33'); discA(X,Y-6,3,OK); polyA([[X-5,Y-12],[X,Y-18],[X+5,Y-12],[X,Y-9]],OK); polyA([[X-4,Y-12],[X,Y-17],[X+4,Y-12],[X,Y-10]],'#c8f4ff'); A('#ffffff',X-1,Y-15,2,2);
      if(Math.floor(t*3)%3===0){ A('#ffffff',X+5,Y-19,1,3); A('#ffffff',X+4,Y-18,3,1); } break; }
    case 'machine': drawCabinetMini(X,Y,S/70,t); break;
    case 'token': { const g2=.5+.5*Math.sin(t*5); sx.globalAlpha=.3*g2; discA(X,Y-7,10,'#ffe080'); sx.globalAlpha=1; discA(X,Y-7,7,OK); discA(X,Y-7,6,'#f2b632'); discA(X,Y-7,4,'#ffe27a'); polyA([[X-3,Y-7],[X,Y-11],[X+3,Y-7],[X,Y-4]],'#c88a18'); A('#ffffff',X-3,Y-11,1,1); break; }
    case 'dust': sx.globalAlpha=.8; discA(X-2,Y-4,3,'#a8a0b0'); discA(X+2,Y-5,3,'#c8c0d0'); discA(X,Y-3,2,'#e0d8e8'); sx.globalAlpha=1; break;
    case 'tag': polyA([[X-4,Y-8],[X+2,Y-8],[X+5,Y-5],[X+2,Y-2],[X-4,Y-2]],OK); polyA([[X-3,Y-7],[X+2,Y-7],[X+4,Y-5],[X+2,Y-3],[X-3,Y-3]],'#f8f0d8'); A(OK,X+1,Y-5,1,1); A('#c83a3a',X-2,Y-6,3,1); break;
    case 'button': discA(X,Y-3,3,OK); discA(X,Y-3,2,'#e0603a'); A(OK,X-1,Y-4,1,1); A(OK,X+1,Y-4,1,1); A(OK,X-1,Y-2,1,1); A(OK,X+1,Y-2,1,1); break;
    case 'wrapper': polyA([[X-6,Y-6],[X-3,Y-4],[X+3,Y-4],[X+6,Y-6],[X+6,Y-1],[X+3,Y-3],[X-3,Y-3],[X-6,Y-1]],'#60b0ff'); A('#ffffff',X-2,Y-4,4,1); break;
    case 'coin': discA(X,Y-6,5,OK); discA(X,Y-6,4,'#e0a030'); A(OK,X-1,Y-8,2,4); A('#fff0a8',X-3,Y-9,1,2); break;
    default: goldCoin(x-1,y-4);
  }
}
function goldCoin(x,y){ R(C.k,x-1,y-1,5,5); R('#e0a030',x,y,3,3); R('#fff0a8',x,y,1,1); }
/* the claw machine itself as a prize / max-win prop (art px, bottom-centred) */
function drawCabinetMini(X,Y,s,t){
  const w=Math.round(48*s), h=Math.round(70*s), x0=X-Math.round(w/2), y0=Y-h, bul=['#ffe066','#ff6ac8','#6ae0ff'];
  A(OK,x0-1,y0-1,w+2,h+2); A('#c8307a',x0,y0,w,h); A('#ff5aa8',x0,y0,Math.max(1,Math.round(3*s)),h); A('#8a1a50',x0+w-Math.max(1,Math.round(3*s)),y0,Math.max(1,Math.round(3*s)),h);
  A('#2a1640',x0+Math.round(3*s),y0+Math.round(3*s),w-Math.round(6*s),Math.round(9*s)); for(let q=0;q<6;q++) A(bul[(q+Math.floor(t*6))%3],x0+Math.round((5+q*7)*s),y0+Math.round(6*s),Math.max(1,Math.round(2*s)),Math.max(1,Math.round(2*s)));
  A('#3a1a5a',x0+Math.round(4*s),y0+Math.round(14*s),w-Math.round(8*s),Math.round(34*s)); A('rgba(200,230,255,.25)',x0+Math.round(6*s),y0+Math.round(16*s),Math.max(1,Math.round(3*s)),Math.round(28*s));
  for(let q=0;q<5;q++) discA(x0+Math.round((10+q*7)*s),y0+Math.round(44*s),Math.max(1,Math.round(3*s)),['#ff7ac8','#60b0ff','#ffd040','#60e070','#ff8a5a'][q]);
  A('#c8ccd8',X-Math.round(.5*s),y0+Math.round(14*s),Math.max(1,Math.round(s)),Math.round(12*s)); A('#c8ccd8',X-Math.round(3*s),y0+Math.round(26*s),Math.round(6*s),Math.max(1,Math.round(2*s)));
  A('#1a1020',x0+Math.round(3*s),y0+Math.round(50*s),w-Math.round(6*s),Math.round(16*s)); A('#ff4a4a',x0+Math.round(30*s),y0+Math.round(55*s),Math.round(5*s),Math.round(4*s)); A('#c8ccd8',x0+Math.round(14*s),y0+Math.round(53*s),Math.max(1,Math.round(2*s)),Math.round(6*s));
}


/* ---------- the prize pile: a list of prizes, re-dealt every round from its seed; a grabbed prize leaves a gap ---------- */
const PILES={};
function makePile(th,seed){
  const P0=CAB[th]||CAB.crypt; let sd=(seed>>>0)%2147483646+1; const rr=()=>{ sd=(sd*16807)%2147483647; return sd/2147483647; };
  const home=['bear_s','bunny','cat','frog','penguin','dino','capsule','octopus','panda','duck','ball','unicorn','shark','capsule_r','bear_l','gumball','robot','yoyo','keychain','sticker'];
  const gold=['bear_g','capsule_g','pile_g','duck','capsule','crown','ring','capsule_p'];
  const list=P0.pile==='gold'?gold:P0.pile==='vault'?['pile_g','ring','bear_g','coin','pile_g','duck']:P0.pile==='dome'?['capsule','capsule_r','capsule','gumball','capsule_r','ball']:P0.pile==='jackpot'?['robot','rocket','console','bear_l','pile','robot','rocket']:P0.pile==='wall'?['bear_s','bunny','cat','frog','penguin','dino','duck']:home;
  const items=[];
  if(P0.pile==='wall') for(const sy of [44,64,84]) for(let x=57;x<180;x+=20) items.push({it:list[Math.floor(rr()*list.length)],x,y:sy-1,row:-1,shelf:true});
  const rows=P0.pile==='wall'?[[100,12],[106,12]]:P0.pile==='vault'?[[94,10],[99,11],[104,12],[108,12]]:P0.pile==='jackpot'?[[80,8],[86,9],[92,10],[98,11],[104,12],[108,12]]:[[72,8],[78,9],[84,10],[90,11],[96,11],[101,12],[106,12]];
  rows.forEach(([ry,n],ri)=>{ for(let q=0;q<n;q++) items.push({it:list[Math.floor(rr()*list.length)],x:48+q*(134/n)+rr()*6,y:ry+Math.sin(q*1.7+ri+seed)*2+rr()*2,row:ri}); });
  return {items,rows,list};
}
function renderPile(th,canvas){
  const cv=canvas||roomLayers(th).pads, pg=cv.getContext('2d'), pl=PILES[th]; if(!pl) return;
  pg.setTransform(1,0,0,1,0,0); pg.clearRect(0,0,cv.width,cv.height); const keep=sx; sx=pg; pg.setTransform(2,0,0,2,0,0); pg.imageSmoothingEnabled=false;
  try{ for(const o of pl.items) if(o.shelf) drawPrize(o.it,o.x,o.y,0);
    pl.rows.forEach(([ry],ri)=>{ for(const o of pl.items) if(o.row===ri) drawPrize(o.it,o.x,o.y,0); if(ri<3){ pg.fillStyle='rgba(10,4,20,'+(.48-ri*.15)+')'; pg.fillRect(44,ry-14,140,16); } }); }
  finally{ sx=keep; }
}
function repile(seed){ for(const th of Object.keys(ROOMS)){ PILES[th]=makePile(th,seed); renderPile(th); } }
/* the claw closes at (x, y): the nearest prize on top becomes the book's prize and leaves the pile with the claw */
function takeFromPile(x,y,item){
  const pl=PILES[roomTheme]; if(!pl) return; let best=null, bd=1e9;
  if(typeof pileTarget!=='undefined'&&pileTarget&&pileTarget.it===item&&pl.items.includes(pileTarget)) best=pileTarget;
  else for(const o of pl.items){ const dy=o.y-(y+heldBottom(o.it)), d=Math.abs(o.x-x)+Math.abs(dy); if(d<bd&&Math.abs(o.x-x)<12&&Math.abs(dy)<10){ bd=d; best=o; } }
  if(!best) return; pl.items=pl.items.filter(o=>o!==best); if(best===pileTarget) pileTarget=null; renderPile(roomTheme);
  puff(best.x,best.y-2,4);
}
function addToPile(it,x,y){ const pl=PILES[roomTheme]; if(!pl||!FISH_L[it]) return; pl.items.push({it,x,y,row:Math.min(3,pl.rows.length-1)}); renderPile(roomTheme); puff(x,y-3,4); }

/* ---------- the cabinet: wall (sky), back props (bg), prize pile (pads) and frame + chute (fg) ---------- */
function paintCabinet(th){
  const P0=CAB[th]||CAB.crypt, sky=mkCanvas(W*2,H*2), bg=mkCanvas(W*2,H*2), pads=mkCanvas(W*2,H*2), fg=mkCanvas(W*2,H*2);
  const s=sky.getContext('2d'), g=bg.getContext('2d'), f=fg.getContext('2d');
  let seed=th.length*977+13; const rr=()=>{ seed=(seed*16807)%2147483647; return seed/2147483647; };
  const P=(c,x,y,w,h,gg=g)=>{ gg.fillStyle=c; gg.fillRect(x,y,w,h); };
  const mix=(a,b,k)=>a.map((v,q)=>Math.round(v+(b[q]-v)*k)), rgb=a=>'rgb('+a.join(',')+')';
  // back wall: vertical gradient with a soft spotlight, then the theme pattern
  for(let y=0;y<H*2;y++){ const k=y/(H*2), c=k<.5?mix(P0.wall[0],P0.wall[1],k/.5):mix(P0.wall[1],P0.wall[2],(k-.5)/.5); P(rgb(c),0,y,W*2,1,s); }
  { const gr=s.createRadialGradient(200,90,10,200,90,200); gr.addColorStop(0,'rgba(255,255,255,.14)'); gr.addColorStop(1,'rgba(255,255,255,0)'); s.fillStyle=gr; s.fillRect(0,0,W*2,H*2); }
  s.globalAlpha=.22;
  if(th==='crypt'||th==='pavilion'){ for(let y=36;y<H*2;y+=22) for(let x=24+((y/22)%2)*11;x<W*2;x+=22){ P(P0.dot,x,y,2,2,s); P(P0.dot,x-2,y+1,6,0,s); P(P0.dot,x+1,y-2,0,6,s); P(P0.dot,x+.5,y-2,1,6,s); P(P0.dot,x-2,y+.5,6,1,s); } }
  else if(th==='cellar'){ for(let x=20;x<W*2;x+=16) P(P0.dot,x,20,1,H*2,s); }
  else if(th==='lair'){ for(let y=24;y<H*2;y+=14) for(let x=20+((y/14)%2)*7;x<W*2;x+=14){ P(P0.dot,x,y,1,1,s); } s.globalAlpha=.1; for(let x=20;x<W*2;x+=28) P('#000',x,20,12,H*2,s); }
  else if(th==='throne'){ for(let i=0;i<70;i++) P(rr()<.3?'#ffffff':P0.dot,Math.floor(rr()*W*2),Math.floor(20+rr()*170),1,1,s); s.globalAlpha=.35; s.strokeStyle=P0.dot; s.lineWidth=1; s.beginPath(); s.arc(200,240,190,Math.PI,2*Math.PI); s.stroke(); }
  else { for(let x=-40;x<W*2;x+=24){ s.fillStyle='#000'; s.beginPath(); s.moveTo(x,24); s.lineTo(x+12,24); s.lineTo(x+60,90); s.lineTo(x+48,90); s.fill(); } }
  s.globalAlpha=1;
  // neon tube under the header
  for(let k=0;k<3;k++){ s.globalAlpha=[.12,.25,1][k]; P(k<2?P0.trim:P0.trimL,20,22-k,W*2-40,2+(2-k)*2,s); } s.globalAlpha=1;
  // gantry: two back rails + the front rail the carriage hangs from
  P('#0c0a12',20,(RAIL_Y-3)*2,W*2-40,3); P('#5a5a6a',20,(RAIL_Y-3)*2,W*2-40,1);
  P('#0c0a12',20,RAIL_Y*2-2,W*2-40,6); P('#b8bccc',20,RAIL_Y*2-1,W*2-40,2); P('#6a6e80',20,RAIL_Y*2+1,W*2-40,2);
  for(let x=30;x<W*2-30;x+=24) P('#2a2836',x,RAIL_Y*2-1,2,4);
  // theme props on the back wall
  if(th==='cellar'){                                     // the prize wall: three shelves of cubbies, stocked with prizes
    for(const sy of [88,128,168]){ P('#08202a',22,sy-2,W*2-44,4); P('#3ad8c8',22,sy-2,W*2-44,1); for(let x=86;x<W*2-22;x+=40) P('#0a2a34',x,sy-38,2,38); }
  } else if(th==='lair'){                                // a velvet vault with a gold rail and a spotlight on the token pedestal
    P('#2a1406',22,150,W*2-44,4); P('#ffcc33',22,150,W*2-44,1);
    for(const px of [252]){ P(OK,px-14,140,28,10); P('#5a4012',px-13,141,26,8); P('#ffcc33',px-13,141,26,1); P(OK,px-10,150,20,40); P('#3a2a10',px-9,151,18,38); }
    { const gr=g.createRadialGradient(252,110,4,252,110,70); gr.addColorStop(0,'rgba(255,220,120,.25)'); gr.addColorStop(1,'rgba(255,220,120,0)'); g.fillStyle=gr; g.fillRect(170,30,170,170); }
  } else if(th==='throne'){                              // the capsule dome: a glass arc with lights
    g.strokeStyle='rgba(180,230,255,.5)'; g.lineWidth=2; g.beginPath(); g.arc(250,230,150,Math.PI*1.05,Math.PI*1.95); g.stroke();
    for(let i=0;i<14;i++){ const a=Math.PI*1.07+i*.064; P(i%2?'#ff9ae8':'#7ad0ff',250+Math.cos(a)*150-1,230+Math.sin(a)*150-1,3,3); }
  } else if(th==='storm'){                               // the jackpot crane bay: girders and hazard stripes
    for(const gx of [70,190,310]){ P('#26262c',gx,30,10,150); for(let y=34;y<180;y+=14){ g.strokeStyle='#3a3a42'; g.lineWidth=1; g.beginPath(); g.moveTo(gx,y); g.lineTo(gx+10,y+12); g.stroke(); } }
    for(let x=22;x<W*2-22;x+=12){ P(((x/12)%2)?'#ffb020':'#1a1a1c',x,184,12,6); }
  }
  PILES[th]=makePile(th,1); renderPile(th,pads);
  // the frame: pillars, header with marquee, glass reflections, chute and control panel
  const fr=P0.frame, frL=P0.frameL;
  P(fr,0,0,20,H*2,f); P(fr,W*2-20,0,20,H*2,f); P(fr,0,0,W*2,20,f);
  P(frL,2,0,3,H*2,f); P(frL,W*2-6,0,3,H*2,f); P(P0.trim,18,20,2,H*2-20,f); P(P0.trim,W*2-20,20,2,H*2-20,f); P(P0.trim,18,18,W*2-36,2,f);
  // marquee name
  if(th==='crypt'||th==='pavilion'){ f.font='bold 13px "Press Start 2P", monospace'; f.textAlign='center'; f.textBaseline='middle'; f.fillStyle='#000'; f.fillText(P0.name,W+1,11); f.fillStyle=P0.trimL; f.fillText(P0.name,W,10); f.textAlign='left'; }
  // glass reflections
  f.globalAlpha=.07; for(const [x0,w] of [[60,14],[84,5],[280,10],[300,3]]){ f.fillStyle='#ffffff'; f.beginPath(); f.moveTo(x0,20); f.lineTo(x0+w,20); f.lineTo(x0+w-40,H*2); f.lineTo(x0-40,H*2); f.fill(); } f.globalAlpha=1;
  // chute: clear box with a striped rim, prize door at the bottom
  const cx0=CHUTE.x0*2, cx1=CHUTE.x1*2, ct=CHUTE.top*2;
  f.fillStyle='rgba(200,230,255,.12)'; f.fillRect(cx0,ct,cx1-cx0,H*2-ct);
  for(let x=cx0;x<cx1;x+=6){ P(((x-cx0)/6)%2?'#ffd040':'#1a1420',x,ct-4,6,4,f); } P(OK,cx0,ct-5,cx1-cx0,1,f); P(OK,cx0-2,ct-5,2,H*2-ct+5,f); P(OK,cx1,ct-5,2,H*2-ct+5,f);
  P('rgba(255,255,255,.35)',cx0+3,ct+2,2,H*2-ct-30,f); P('rgba(255,255,255,.18)',cx0+8,ct+2,1,H*2-ct-30,f);
  f.font='7px "Press Start 2P", monospace'; f.fillStyle=P0.trimL; f.textAlign='center'; f.fillText('PRIZE',(cx0+cx1)/2,ct+12); f.textAlign='left';
  P(OK,cx0+2,H*2-26,cx1-cx0-4,24,f); P('#2a2236',cx0+3,H*2-25,cx1-cx0-6,22,f); P('rgba(255,255,255,.08)',cx0+3,H*2-25,cx1-cx0-6,3,f);
  // control panel along the front
  P(OK,cx1+2,PANEL_Y*2,W*2-20-cx1-2,H*2-PANEL_Y*2,f); P(frL,cx1+3,PANEL_Y*2+1,W*2-22-cx1-2,2,f); P(fr,cx1+3,PANEL_Y*2+3,W*2-22-cx1-2,H*2-PANEL_Y*2-3,f);
  f.font='6px "Press Start 2P", monospace'; f.fillStyle=P0.trimL; f.fillText('INSERT COIN',W*2-140,H*2-6);
  P(OK,W*2-48,PANEL_Y*2+6,14,6,f); P('#c8ccd8',W*2-47,PANEL_Y*2+7,12,1,f); P('#000',W*2-42,PANEL_Y*2+8,2,3,f);
  return {sky,bg,pads,fg};
}

/* ---------- the claw rig: carriage (the mascot), cable, claw head and whatever it holds ---------- */
const PP={o:OK};
function clawOpen(e){
  if(e.grip!=null) return e.grip;
  const p=e.pose||'rod';
  if(p==='windup'||p==='cast'||p==='fall'||p==='net') return 1;
  if(p==='reel'||p==='hold'||p==='carry'||p==='juggle'||p==='pull') return 0;
  return .55;
}
function headXY(e){ if(e===gob&&bob&&bob.state!=='gone') return [bob.x,bob.y]; return [e.x,e.restY||REST_Y]; }
function drawRig(e,t){
  if(!e||e.hidden) return;
  const sc=e.scale||1, X=Math.round(e.x*2), Y=RAIL_Y*2, mood=e.mood, k=t+(e.ph||0);
  const [hx0,hy0]=headXY(e), sway=(e.sw||0)*2+Math.sin(k*1.6)*.4, hx=Math.round(hx0*2+sway), hy=Math.round(hy0*2);
  // cable (drawn first, behind the carriage skirt)
  const tremble=(e.bend||0)>1.1?Math.round(Math.sin(k*60)):0;
  if(!e.noHead) for(let y=Y+12;y<hy;y+=2){ const u=(y-Y)/(hy-Y+1), xx=Math.round(X+(hx-X)*u)+(y%8<4?tremble:0); A('#2a2830',xx,y,2,2); A('#a8acb8',xx,y,1,2); }
  // carriage: a rounded box riding the rail, with two LED eyes and an antenna light
  const cw=Math.round(30*sc), ch=Math.round(14*sc), cx0=X-Math.round(cw/2), cy0=Y-4, body=e.gold?'#ffcc33':e.skin||'#e83a7a', bodyD=e.gold?'#b8861c':shade(body,-.35), bodyL=e.gold?'#fff6c8':shade(body,.4);
  A(OK,cx0-1,cy0-1,cw+2,ch+2); A(body,cx0,cy0,cw,ch); A(bodyL,cx0,cy0,cw,2); A(bodyD,cx0,cy0+ch-3,cw,3); A(OK,cx0+3,cy0+ch,cw-6,2);
  for(const q of [cx0+4,cx0+cw-6]){ A('#2a2830',q,cy0-3,3,3); A('#a8acb8',q+1,cy0-2,1,1); }
  A(OK,X-1,cy0-7,2,6); discA(X,cy0-8,2,Math.floor(k*3)%2?'#ffe066':'#ff6a3a');
  // face screen
  const fx=X-Math.round(9*sc), fy=cy0+3, fw=Math.round(18*sc), fh=Math.round(7*sc); A('#14101c',fx,fy,fw,fh);
  const eyeC=mood==='panic'?'#ff6a5a':mood==='happy'?'#8affb0':mood==='sad'?'#7aa0ff':'#6ae0ff', ex=[X-Math.round(4*sc),X+Math.round(3*sc)], ey=fy+2, blink=Math.floor(k*1.3)%7===0&&!mood;
  for(const q of ex){
    if(blink) A(eyeC,q-1,ey+2,3,1);
    else if(mood==='happy'){ A(eyeC,q-1,ey+2,1,1); A(eyeC,q,ey+1,1,1); A(eyeC,q+1,ey+2,1,1); }
    else if(mood==='sad'){ A(eyeC,q-1,ey+1,3,1); A(eyeC,q,ey+2,1,2); }
    else if(mood==='panic'||mood==='strain'){ A(eyeC,q-1,ey,1,1); A(eyeC,q,ey+1,1,1); A(eyeC,q+1,ey+2,1,1); A(eyeC,q+1,ey,1,1); A(eyeC,q-1,ey+2,1,1); }
    else if(mood==='freeze'||mood==='sneak'){ A(eyeC,q-1,ey+1,3,2); A('#ffffff',q,ey+1,1,1); }
    else if(mood==='sleepy'||mood==='dizzy'){ A(eyeC,q-1,ey+2,3,1); }
    else { A(eyeC,q-1,ey,2,3); A('#ffffff',q-1,ey,1,1); }
  }
  if(e.crown){ A(OK,X-7,cy0-12,15,6); A('#ffd040',X-6,cy0-11,13,4); for(const q of [-5,0,5]) polyA([[X+q-2,cy0-11],[X+q,cy0-16],[X+q+2,cy0-11]],'#ffd040'); }
  if(e.noHead){ for(let y=Y+12;y<Y+22;y+=2) A('#a8acb8',X+((y/2)%2),y,1,2); A('#ffe066',X-1,Y+22,3,1); return; }
  // claw head: hub and three prongs. open 1 = wide, 0 = closed. A held prize hangs at its true size with its top just under
  // the hub, and the prongs close on its sides, so it looks the same in the pile, in the claw, in the chute and in the window.
  const op=clawOpen(e), held=e===gob?(bob&&bob.item):e.prize&&e.pose==='carry'?e.prize:null;
  const ph=held?heldH(held):0, pw2=held?Math.max(4,Math.round(ph*(/^capsule|^ball|^gumball|^pile/.test(held)?.5:.42))):0;                       // art px: prize height, half width
  const hubW=Math.round(10*sc), L=held?Math.max(Math.round(18*sc),Math.round(HELD_GAP*2+ph*.7)):Math.round(18*sc);
  A(OK,hx-hubW/2-1,hy-1,hubW+2,8); A('#c8ccd8',hx-hubW/2,hy,hubW,6); if(e.heavy) for(let q=0;q<hubW;q+=4) A(q%8?'#1a1a1c':'#ffb020',hx-hubW/2+q,hy+3,4,2); A('#ffffff',hx-hubW/2,hy,hubW,1); A('#6a6e80',hx-hubW/2,hy+4,hubW,2); A(e.gold?'#ffcc33':'#e83a7a',hx-2,hy+1,4,2);
  const swing=held?Math.round((e.sw||0)*-1.5+((e.bend||0)>1?Math.sin(k*30):0)):0;              // the prize lags behind the claw a little
  A('#5a5e70',hx-1,hy+6,2,Math.round(L*.45));                                                   // back prong, behind the prize
  if(held) drawPrize(held,(hx+swing)/2,(hy+HELD_GAP*2+ph)/2,t);
  for(const s of [-1,1]){
    const tipC=held?pw2+1:2, tipX=tipC+Math.round(op*(held?6:10)*sc), kneeX=Math.max(hubW/2+3,tipX+3+Math.round(op*4*sc));
    const x1=hx+s*Math.round(kneeX), y1=hy+Math.round(L*.5), x2=hx+s*Math.round(tipX)+(held?swing:0), y2=hy+L-Math.round(op*2);
    const pw=e.heavy?2:1, pc1=e.gold?'#ffe27a':'#d8dce8', pc2=e.gold?'#e0a030':'#a8acb8';
    segA(hx+s*Math.round(hubW/2-1),hy+5,x1,y1,pw,OK); segA(x1,y1,x2,y2,pw,OK); segA(hx+s*Math.round(hubW/2-1),hy+5,x1,y1,pw-1,pc1); segA(x1,y1,x2,y2,pw-1,pc2); A('#ffffff',x1,y1-1,1,1);
    A(OK,x2-(s>0?1:0),y2,2,2); A(pc2,x2-(s>0?1:0)+(s>0?0:1),y2,1,1);                         // a little hooked tip
    if(e.heavy){ discA(x1,y1,3,'#4a4a50'); A('#ffb020',x1-1,y1-1,2,2); }
  }
}
const HELD_GAP=4;                                                     // game px between the hub and the top of a held prize
function heldH(it){ const h=FISH_L[it]||14; return (it==='dust'||it==='tag'||it==='button'||it==='wrapper')?Math.round(h*1.8):h; }   // art px
function drawFisher(e,t){ drawRig(e,t); drawShowcase(e,t); }
function drawPanda(e,t){ if(e) drawRig(e,t); }
/* the prize window under the chute shows the catch, and the bin behind it fills up */
function drawShowcase(e,t){
  if(e!==gob) return;
  if(e.prize&&!trophy&&(e.pose==='hold'||e.pose==='juggle')){ const bob2=e.pose==='juggle'?Math.abs(Math.sin(t*8))*4:Math.sin(t*3)*.6;
    if(e.present>0||true){ const gl=sx.createRadialGradient(SHOW.x,SHOW.y-8,1,SHOW.x,SHOW.y-8,18); gl.addColorStop(0,'rgba(255,240,170,.45)'); gl.addColorStop(1,'rgba(255,240,170,0)'); sx.fillStyle=gl; sx.fillRect(SHOW.x-18,SHOW.y-26,36,30); }
    drawPrize(e.prize,SHOW.x,SHOW.y-1-bob2,t); drawHalo(SHOW.x,SHOW.y-10,t); }
}
function drawSackProp(t){ if(!sackProp) return; const n=Math.round(2+sackProp.size*14), cols=['#ff7ac8','#60b0ff','#ffd040','#60e070','#ff8a5a','#c06aec'];
  for(let i=0;i<n;i++){ const row=Math.floor(i/5), x=CHUTE.x0+5+(i%5)*5.5+(row%2)*2, y=H-12-row*4+(sackProp.tip?Math.sin(t*20+i)*1:0); if(y<CHUTE.top+6) break; disc(Math.round(x),Math.round(y),2,C.k); disc(Math.round(x),Math.round(y),1,cols[i%cols.length]); } }
function drawLine(t){}                                // the cable is part of drawRig
function drawNet(t){}
function drawHalo(x,y,t){ sx.globalAlpha=.55; for(let i=0;i<8;i++){ const a=t*1.5+i*Math.PI/4; pline(sx,x+Math.cos(a)*6,y+Math.sin(a)*6,x+Math.cos(a)*12,y+Math.sin(a)*12,i%2?C.Y:C.y); } sx.globalAlpha=1; }

/* ---------- dynamic cabinet dressing: marquee bulbs, joystick, button, the attendant, glimmers ---------- */
function drawBulbs(t){
  const P0=CAB[roomTheme]||CAB.crypt, chase=Math.floor(t*(phase==='playing'?10:4)), frenzy=mxv.glow>.2||mx.confetti;
  const half=(roomTheme==='crypt'||roomTheme==='pavilion')?P0.name.length*3.4+4:0; for(let i=0;i<22;i++){ const x=6+i*8.6; if(Math.abs(x+.75-96)<half) continue; const on=frenzy?(chase+i)%2:(chase+i)%4===0; R(OK,x-1,2,3,3); R(on?P0.bulb[i%3]:'#3a2a4a',x,3,1.5,1.5); if(on){ sx.globalAlpha=.25; disc(Math.round(x),4,2,P0.bulb[i%3]); sx.globalAlpha=1; } }
  for(let j=0;j<11;j++){ const y=14+j*9; for(const x of [3,186]){ const on=frenzy?(chase+j)%2:(chase+j+(x>100?2:0))%4===0; R(OK,x,y,3,3); R(on?P0.bulb[j%3]:'#3a2a4a',x+.5,y+.5,2,2); } }
}
let joyX=0, lastGx=0, btnT=0;
function drawPanel(t,dt){
  const v=(gob.x-lastGx)/(dt||1/60); lastGx=gob.x; joyX+=((Math.max(-1,Math.min(1,v/40)))-joyX)*.2;
  const jx=60, jy=PANEL_Y+5; R(C.k,jx-3,jy+1,7,3); R('#2a2836',jx-2,jy+1,5,2); const tx=jx+joyX*3; segP(jx*2,jy*2+2,tx*2,(jy-4)*2,'#c8ccd8'); disc(Math.round(tx),jy-4,2,C.k); disc(Math.round(tx),jy-4,1,'#e83a3a');
  const pressed=btnT>0, bx=78; R(C.k,bx-3,jy-1+(pressed?1:0),7,4); R(pressed?'#ffe066':'#e8b020',bx-2,jy-1+(pressed?1:0),5,2); if(pressed) btnT-=dt||1/60;
}
let glimmer=null;                                    // a golden glimmer in the pile before a big grab
function drawGuard(){ if(!guard) return; const x=Math.round(guard.x), y=H;     // the attendant strolls past outside the glass
  sx.globalAlpha=.55; R('#0a0612',x-6,y-46,12,46); disc(x,y-52,6,'#0a0612'); R('#0a0612',x-9,y-40,3,16); R('#0a0612',x+6,y-40,3,16); sx.globalAlpha=.35; R('#fff6c8',x+9,y-34,30,6); sx.globalAlpha=1; }
function drawLurk(t){ if(!lurk) return; const k=Math.min(1,lurk.t*2)*(lurk.leave?Math.max(0,1-(lurk.t-(lurk.leaveT||lurk.t))*2):1); if(lurk.leave&&lurk.leaveT==null) lurk.leaveT=lurk.t;
  const x=lurk.cx, y=lurk.cy+6, big2=(lurk.L||40)>=50; sx.save(); sx.globalCompositeOperation='lighter'; const r=big2?16:10, gl=sx.createRadialGradient(x,y,1,x,y,r); gl.addColorStop(0,'rgba(255,220,110,'+(.55*k*(.7+.3*Math.sin(t*8)))+')'); gl.addColorStop(1,'rgba(255,200,80,0)'); sx.fillStyle=gl; sx.fillRect(x-r,y-r,r*2,r*2); sx.restore();
  if(Math.random()<.15*k) glints.push({x:Math.floor(x+arand(-6,6)),y:Math.floor(y+arand(-3,3)),t:0}); }

/* ---------- bonus props: gold row token case, capsules, the jackpot ---------- */
function drawEgg(t){ if(!egg||egg.held) return; const x=egg.x, y=egg.y;           // the Golden Token on its pedestal, under glass
  const sh=egg.shake?Math.sin(t*40)*egg.shake:0; drawPrize('token',x+sh,y,t); sx.globalAlpha=.25; R('#d8f0ff',x-8,y-18,16,18); sx.globalAlpha=1; R(C.k,x-9,y-19,18,1); R('#ffffff',x-7,y-17,1,14); }
const CAPSULE_COL=[['#ff5a8a','#f4f4f8'],['#60b0ff','#f4f4f8'],['#60e070','#f4f4f8'],['#ffb040','#f4f4f8'],['#c06aec','#f4f4f8'],['#ff5a5a','#f4f4f8']];
function drawLanterns(t){
  if(!royal) return;
  royal.chests.forEach((c,i)=>{ if(c.gone) return; const X=Math.round(c.x*2), Y=Math.round((c.y+Math.sin(t*1.4+c.x)*.8)*2), op=c.open||0, col=CAPSULE_COL[i%CAPSULE_COL.length];
    if(c.show==='crown'){ sx.save(); sx.globalCompositeOperation='lighter'; for(const [r2,al] of [[18,.12],[12,.18]]){ sx.globalAlpha=al; discA(X,Y-8,r2,'#fff0a0'); } sx.restore(); }
    A('#c8ccd8',X,Y-40,1,24);                                    // each capsule hangs on a little wire
    if(op<.3) capsuleA(X,Y,16,c.show==='crown'?'#ffcc22':col[0],col[1],{},t);
    else { const lift=Math.round(op*6); discA(X,Y-8,9,OK); sx.fillStyle=col[1]; for(let dy=0;dy<=8;dy++){ const w=Math.round(Math.sqrt(64-dy*dy)); sx.fillRect((X-w)/2,(Y-8+dy)/2,w,.5); }
      sx.fillStyle=c.show==='crown'?'#ffcc22':c.show==='dud'?'#5a4a5a':col[0]; for(let dy=-8;dy<0;dy++){ const w=Math.round(Math.sqrt(64-dy*dy)); sx.fillRect((X-w)/2,(Y-8+dy-lift)/2,w,.5); }
      if(c.show==='crown') drawPrize('token',c.x,c.y-2,t); }
  });
}
function drawPortal(t){                                         // a hatch opens to the next level (or the bonus ticket appears)
  if(!portal) return; const X=Math.round(portal.x*2), Y=Math.round(portal.y*2), k=portal.k;
  if(portal.kind==='lotus'){ sx.globalAlpha=.4*k; discA(X,Y,Math.round(14*k)+10,'#fff0a0'); sx.globalAlpha=1; drawTicket(portal.x,portal.y+4,t,k); return; }
  const w=Math.round(30*k), h=Math.round(12*k); A(OK,X-w-1,Y-h-1,w*2+2,h*2+2); A('#1a1020',X-w,Y-h,w*2,h*2); for(let q=-w;q<w;q+=6) A('#ffd040',X+q,Y-h,3,1);
  sx.globalAlpha=.5*k; A('#fff0a0',X-w+2,Y-h+2,w*2-4,2); sx.globalAlpha=1;
}
function drawTicket(x,y,t,k=1){ const X=Math.round(x*2), Y=Math.round(y*2), wob=Math.sin(t*4)*1.5; sx.save(); sx.translate(x,y); sx.rotate(wob*.04); sx.translate(-x,-y);
  A(OK,X-14,Y-14,28,14); A('#ffd040',X-13,Y-13,26,12); A('#ff5a8a',X-13,Y-13,4,12); A('#ff5a8a',X+9,Y-13,4,12); sx.font='4px "Press Start 2P", monospace'; sx.fillStyle=OK; sx.textAlign='center'; sx.fillText('BONUS',x,y-4.5); sx.textAlign='left'; sx.restore(); }
function drawBig(t){
  if(!big) return;
  if(big.kind==='jackpot'){                                     // the Jackpot Crane's giant golden capsule, shuddering at the back
    const X=Math.round(big.x*2), Y=Math.round(big.y*2), sh=big.stir?Math.sin(t*30)*1.5:0;
    sx.save(); sx.globalCompositeOperation='lighter'; sx.globalAlpha=.2+.1*Math.sin(t*3); discA(X,Y-30,40,'#ffe080'); sx.restore();
    if(big.held) return; drawPrize('capsule_g',(X+sh)/2,Y/2,t);
    if(Math.floor(t*2)%4!==3){ sx.font='4px "Press Start 2P", monospace'; sx.textAlign='center'; const ly=big.y-30; R(OK,big.x-16,ly-4,32,7); R('#ffb020',big.x-15,ly-3,30,5); sx.fillStyle=OK; sx.textBaseline='middle'; sx.fillText('JACKPOT',big.x,ly-.3); sx.textAlign='left'; }
    return; }
  if(big.kind==='machine') return;                              // drawn by drawOutside
}
function drawCatch(t){
  if(trophy) return;
  if(heldFish&&bob){ drawPrize(heldFish.item||'keychain',bob.x+6,bob.y+14,t); }
  if(mapFx&&bob){ bob.item=mapFx.g?'capsule_r':'capsule'; if(mapFx.g>=2&&Math.random()<.4) glints.push({x:Math.floor(bob.x+arand(-5,5)),y:Math.floor(bob.y+heldBottom('capsule')-arand(2,8)),t:0}); }
  if(!catchFx) return; const c=catchFx, k=c.k||0;
  const x=c.x0+(c.x1-c.x0)*k, y=c.y0+(c.y1-c.y0)*k-Math.sin(Math.PI*k)*(c.arc||10);
  if(c.big) drawHalo(x,y-6,t); drawPrize(c.item,x,y+4,t);
}
function drawCritter(t){ if(!critter) return;                 // machine mishaps: sparks, a TILT sign, the alarm light
  const c=critter;
  if(c.kind==='spark'){ for(let i=0;i<3;i++) R(Math.random()<.5?C.Y:'#ffffff',c.x+arand(-3,3),c.y+arand(-3,3),1,1); }
  if(c.kind==='sign'){ const w=c.text.length*5+8; R(C.k,c.x-w/2-1,c.y-6,w+2,12); R(Math.floor(t*6)%2?'#ff3a3a':'#8a1010',c.x-w/2,c.y-5,w,10); sx.font='6px "Press Start 2P", monospace'; sx.fillStyle='#fff6c8'; sx.textAlign='center'; sx.textBaseline='middle'; sx.fillText(c.text,c.x,c.y); sx.textAlign='left'; }
  if(c.kind==='ledge') drawPrize(c.item,c.x,c.y+Math.sin(t*20)*.5,t);
  if(c.kind==='alarm'){ const on=Math.floor(t*8)%2; disc(96,20,4,C.k); disc(96,20,3,on?'#ff3a3a':'#6a1010'); if(on){ sx.save(); sx.globalCompositeOperation='lighter'; sx.fillStyle='rgba(255,40,40,.12)'; sx.fillRect(0,0,W,H); sx.restore(); } }
}
function drawHat(){}

/* ---------- ambient: neon flicker, floating dust, glints ---------- */
let amb=[];
function ambTick(dt,t){
  if(Math.random()<dt*.5) amb.push({t:'mote',x:arand(12,180),y:arand(20,90),vx:arand(-2,2),vy:arand(-3,-1),life:6,ph:arand(0,6)});
  for(const a of amb){ a.life-=dt; a.x+=a.vx*dt; a.y+=a.vy*dt; }
  amb=amb.filter(a=>a.life>0);
}
function drawAmbient(t){ for(const a of amb){ sx.globalAlpha=Math.min(1,a.life/2)*.5*(.5+.5*Math.sin(t*2+a.ph)); R('#fff6e0',a.x,a.y,.5,.5); } sx.globalAlpha=1; }
let pileBreath=0;

/* ---------- particles and speech ---------- */
function drawParts(){
  for(const p of parts){
    sx.globalAlpha=p.life<.4&&p.t!=='item'?Math.max(0,p.life/.4):1;
    if(trophy&&(p.t==='jump'||p.t==='item')) continue;
    if(p.t==='jump'){ const k=1-p.life/p.max, x=p.x+(p.dx||0)*k, y=p.y-Math.sin(Math.PI*k)*p.h; drawPrize(p.item,Math.round(x*2)/2,Math.round(y*2)/2+4,T); sx.globalAlpha=1; continue; }
    if(p.t==='item'){ const k=1-p.life/p.max, x=p.x0+(p.x1-p.x0)*k, y=p.y0+(p.y1-p.y0)*k-Math.sin(Math.PI*k)*(p.arc||14); drawPrize(p.item,x,y+4,T); sx.globalAlpha=1; continue; }
    const x=p.x, y=p.y;
    if(p.t==='coin'){ const X=Math.round(x*2), Y=Math.round(y*2), sp=Math.abs(Math.cos(T*9+(p.ph??(p.ph=Math.random()*6)))), w=Math.max(1,Math.round(4*sp));
      if(p.c){ R(C.k,x-1,y-1,4,4); R(p.c,x,y,2,2); R('#ffffff',x,y,1,1); }
      else { ellA(X,Y,w+1,5,'#5a3a08'); ellA(X,Y,w,4,sp>.5?'#f2b632':'#c88a18'); if(w>2){ ellA(X,Y,Math.max(1,w-2),2,'#ffe27a'); A('#ffffff',X-Math.round(w/2),Y-2,1,1); } } }
    else if(p.t==='spark') R(Math.random()<.5?C.Y:'#ffffff',x,y,1,1);
    else if(p.t==='drop') R(p.c||(Math.random()<.5?'#ffd0f0':'#ffffff'),x,y,.5,1);
    else if(p.t==='ring'){ const k=1-p.life/p.max, r=(p.r||8)*k+1; sx.globalAlpha=Math.max(0,p.life/p.max)*.7; sx.strokeStyle='#fff0c0'; sx.lineWidth=.5; sx.beginPath(); sx.ellipse(x,y,r,r*.35,0,0,6.283); sx.stroke(); }
    else if(p.t==='star'){ R(p.c||'#ffe066',x,y,1,1); R(p.c||'#ffe066',x-1,y,.5,.5); }
    else if(p.t==='dust') R('#c8b8d8',x,y,2,1);
    else if(p.t==='smoke'){ sx.globalAlpha*=.6; R('#d8d8e0',x,y,2,2); }
    else if(p.t==='dot'){ if(p.life<1.2||Math.floor(p.life*10)%2) R(p.c||C.y,x,y,1,1); }
    else if(p.t==='txt'){ const k=1-p.life/p.max; sx.globalAlpha=p.life<.35?p.life/.35:1; sx.font='7px "Press Start 2P", monospace'; sx.textAlign='center'; sx.textBaseline='middle'; const ty=y-k*10;
      for(const [dx,dy] of [[-.5,0],[.5,0],[0,-.5],[0,.5],[.5,.5]]){ sx.fillStyle=C.k; sx.fillText(p.text,x+dx,ty+dy); } sx.fillStyle=p.c||'#ffe27a'; sx.fillText(p.text,x,ty); sx.textAlign='left'; }
    else if(p.t==='z'){ R('#cfe8ff',x,y,3,1); R('#cfe8ff',x+1,y+1,1,1); R('#cfe8ff',x,y+2,3,1); }
    else if(p.t==='conf') R(p.c,x,y,1,Math.floor(T*10+x)%2?2:1);
    else if(p.t==='blast'){ const k=1-p.life/p.max, r=Math.round(4+k*18); sx.globalAlpha=Math.min(1,p.life/p.max*2); disc(Math.round(x),Math.round(y),r,'#fff0c0'); disc(Math.round(x),Math.round(y),Math.round(r*.6),'#ffffff'); }
    else R('#a8b0c0',x,y,1,1);
    sx.globalAlpha=1;
  }
}
function drawBubbles(){                              // the claw's little speech bubbles hang beside its carriage
  if(!bubbles.length) return;
  const b=bubbles[bubbles.length-1];
  if(typeof maxEl!=='undefined'&&!maxEl.hidden) return;
  if(typeof bannerEl!=='undefined'&&!bannerEl.hidden&&!bannerEl.classList.contains('vault')) return;
  const txt=String(b.text).toUpperCase(), bf=PV.on?4:5; sx.font=bf+'px "Press Start 2P", monospace'; sx.textBaseline='top';
  const w=Math.ceil(sx.measureText(txt).width)+6, z=cam.z>1.001?cam.z:1, gx=(gob.x-cam.fx)*z+cam.fx, gy=(RAIL_Y+6-cam.fy)*z+cam.fy;
  const right=gx<120; let bx=Math.round(right?gx+10:gx-10-w), by=Math.round(gy+2);
  bx=Math.max(VIEW.x0+12,Math.min(VIEW.x1-w-12,bx)); by=Math.max(12,by);
  R(C.k,bx-1,by-1,w+2,bf+5); R(C.w,bx,by,w,bf+3);
  const tx=right?bx:bx+w-2; R(C.k,tx-(right?3:0),by+1,3,2); R(C.w,tx-(right?2:-1),by+2,2,1);
  sx.fillStyle=C.k; sx.fillText(txt,bx+3,by+2);
}
function drawGlints(){ for(const g of glints){ const k=g.t/.5, s=k<.5?Math.round(k*4):Math.round((1-k)*4); if(s<=0) continue; R('#ffffff',g.x,g.y,1,1); R(C.Y,g.x-s,g.y,s,1); R(C.Y,g.x+1,g.y,s,1); R(C.Y,g.x,g.y-s,1,s); R(C.Y,g.x,g.y+1,1,s); } }
function drawSea(){ if(mx.sea>=H) return; const k=Math.min(1,(H+10-mx.sea)/40);   // the max-win glow: rays and gold light
  sx.save(); if(!mx.out){ sx.fillStyle='rgba(6,4,14,'+(.28*k)+')'; sx.fillRect(-4,-4,W+8,H+8); }
  sx.globalCompositeOperation='lighter'; const cx=96, cy=40;
  for(let i=0;i<14;i++){ const a=T*.25+i*Math.PI/7, a2=a+.13; sx.fillStyle='rgba(255,206,90,'+(.07*k)+')'; sx.beginPath(); sx.moveTo(cx,cy); sx.lineTo(cx+Math.cos(a)*240,cy+Math.sin(a)*240); sx.lineTo(cx+Math.cos(a2)*240,cy+Math.sin(a2)*240); sx.closePath(); sx.fill(); }
  const g=sx.createRadialGradient(cx,cy,2,cx,cy,90); g.addColorStop(0,'rgba(255,230,140,'+(.42*k)+')'); g.addColorStop(1,'rgba(255,200,80,0)'); sx.fillStyle=g; sx.fillRect(-4,-4,W+8,H+8);
  sx.restore(); }

/* ---------- max win: the view pulls back to the arcade and a giant claw lifts the whole machine ---------- */
const OUT_CAB={w:112,h:66,stand:18,floor:100};
function outTop(lift){ return OUT_CAB.floor-OUT_CAB.stand-OUT_CAB.h-lift*120; }
function drawOutside(t){
  const o=mx.out; if(!o) return false;
  // the arcade floor: neon signs, a row of other claw machines, a crowd in silhouette
  for(let y=0;y<H;y++){ sx.fillStyle='rgb('+Math.round(18+y*.25)+','+Math.round(10+y*.1)+','+Math.round(36+y*.3)+')'; sx.fillRect(0,y,W,1); }
  R('#1a1028',0,96,W,16); for(let x=0;x<W;x+=12) R(((x/12)%2)?'#24163a':'#2e1e4a',x,96,12,16); R('#ff4aa8',0,96,W,.5);
  for(const [x,c,txt] of [[24,'#ff4aa8','ARCADE'],[168,'#6ae0ff','PRIZES']]){ sx.font='7px "Press Start 2P", monospace'; sx.textAlign='center'; sx.fillStyle=c; sx.globalAlpha=.65+.35*(Math.floor(t*3+x)%5!==0); sx.fillText(txt,x,14); sx.globalAlpha=1; sx.textAlign='left'; }
  sx.globalAlpha=.55; for(const x of [12,34,158,180]) drawCabinetMini(x*2,192,.95,t+x); sx.globalAlpha=1;
  sx.fillStyle='#0a0612'; for(let i=0;i<16;i++){ const x=i*12.5+((i*7)%5), h=7+((i*13)%5), bob2=Math.abs(Math.sin(t*6+i))*(mx.confetti?2:.5); sx.beginPath(); sx.arc(x,H-h-bob2+2,3.4,0,6.283); sx.fill(); sx.fillRect(x-4,H-h-bob2+4,8,h); }
  // the cabinet itself, the very one the claw lives in, lifted with its power cables snapping
  const lift=o.lift||0, cx=96, C=OUT_CAB, top=outTop(lift), x0=cx-C.w/2, base=top+C.h+C.stand;
  sx.globalAlpha=Math.max(.12,.5-lift*2); ellA(cx*2,C.floor*2,Math.round(C.w-lift*120),5,'#000'); sx.globalAlpha=1;
  for(const sd of [-1,1]){ const px=cx+sd*30, py=base-1;
    if(lift<.02) segP(px*2,py*2,(cx+sd*56)*2,C.floor*2+4,'#101018');
    else { const dl=5+Math.sin(t*9+sd)*1.5; segP(px*2,py*2,(px+sd*3)*2,(py+dl)*2,'#101018'); if(Math.random()<.35) parts.push({t:'spark',x:px+sd*3,y:py+dl,vx:arand(-30,30),vy:arand(-40,10),life:.35}); segP((cx+sd*56)*2,C.floor*2+4,(cx+sd*50)*2,C.floor*2-6,'#101018'); } }
  R(OK,x0-1,top-1,C.w+2,C.h+C.stand+2);
  for(const L of ['sky','bg','pads','fg']) sx.drawImage(roomImg('crypt',L),x0,top,C.w,C.h);
  const sc=C.w/192; sx.save(); sx.translate(x0,top); sx.scale(sc,sc); drawBulbs(t); sx.restore();
  R('#2a1640',x0,top+C.h,C.w,C.stand); R('#5a2a78',x0,top+C.h,C.w,1.5); R('#ff4aa8',x0,top+C.h+C.stand-2,C.w,1);
  R('#14101c',x0+8,top+C.h+4,30,9); R('#2a2236',x0+9,top+C.h+5,28,7); R('#c8ccd8',x0+50,top+C.h+5,1,6); disc(Math.round(x0+50),Math.round(top+C.h+5),2,'#e83a3a'); R('#e8b020',x0+62,top+C.h+7,6,3);
  sx.font='4px "Press Start 2P", monospace'; sx.fillStyle='#ffd0f0'; sx.fillText('INSERT COIN',x0+76,top+C.h+11);
  // the giant claw: as wide as the cabinet, chrome hub with the mascot's eyes, four heavy prongs gripping its sides
  const hy=Math.round((o.clawY!=null?o.clawY:top-6)*2), gx=cx*2, op=o.open!=null?o.open:0, hw=C.w;
  for(let y=-10;y<hy;y+=4){ A('#1a1820',gx-5,y,10,4); A('#6a6e80',gx-4,y,8,2); A('#a8acb8',gx-2,y,3,2); }
  A(OK,gx-hw-2,hy-2,hw*2+4,30); A('#c8ccd8',gx-hw,hy,hw*2,26); A('#ffffff',gx-hw,hy,hw*2,3); A('#8a8ea0',gx-hw,hy+18,hw*2,8);
  for(let x=-hw+8;x<hw-8;x+=16) A('#ffb020',gx+x,hy+20,8,4); for(const rx of [-hw+6,hw-10]) A('#5a5e70',gx+rx,hy+6,4,4);
  A('#14101c',gx-24,hy+5,48,12); const blink=Math.floor(t*1.2)%6===0, ec=lift>0?'#8affb0':'#6ae0ff'; for(const q of [-12,8]) A(ec,gx+q-2,hy+(blink?10:7),blink?8:6,blink?1:6);
  A(gob.skin||'#e83a7a',gx-8,hy-6,16,6);
  for(const sd of [-1,1]) for(const k of [0,1]){ const sp=k?hw*.45:hw-4, px0=gx+sd*sp, x1=gx+sd*(sp+16+op*30), y1=hy+46, x2=gx+sd*(sp-6+op*20), y2=hy+80;
    if(k){ segA(px0,hy+24,x1-sd*10,y1-10,3,OK); segA(px0,hy+24,x1-sd*10,y1-10,2,'#8a8ea0'); continue; }
    segA(px0,hy+24,x1,y1,5,OK); segA(x1,y1,x2,y2,5,OK); segA(px0,hy+24,x1,y1,4,'#d8dce8'); segA(x1,y1,x2,y2,4,'#b8bccc'); segA(x1,y1,x2,y2,1,'#ffffff'); discA(x1,y1,5,'#6a6e80'); discA(x1,y1,2,'#ffb020'); }
  return true;
}

let meterKey='';
function drawMeter(){
  const el=document.getElementById('meterChip'); if(!el) return;
  if(!meter){ if(!el.hidden){ el.hidden=true; meterKey=''; } return; }
  const val=meter.kind==='count'?meter.val+'/'+meter.max:'×'+meter.val, key=meter.label+val+meter.max;
  if(key===meterKey&&!el.hidden) return; meterKey=key; el.hidden=false; el.style.setProperty('--mc',meter.col);
  let pips=''; for(let i=1;i<=meter.max;i++) pips+='<i class="'+(i<=meter.val?'on':'')+'"></i>';
  el.innerHTML='<span class="ml">'+meter.label+'</span><b>'+val+'</b><span class="mp">'+pips+'</span>'+(meter.hint?'<span class="mh">'+meter.hint+'</span>':'');
  el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump');
}
/* ---------- the scene ---------- */
function drawScene(t){
  sx.setTransform(HR,0,0,HR,0,0); sx.imageSmoothingEnabled=false;
  sx.save();
  if(shakeT>0) sx.translate(Math.round(arand(-1,1)*shakeMag),Math.round(arand(-1,1)*shakeMag));
  if(cam.z>1.001){ sx.translate(cam.fx,cam.fy); sx.scale(cam.z,cam.z); sx.translate(-cam.fx,-cam.fy); }
  if(mx.tilt){ sx.translate(96,112); sx.rotate(mx.tilt); sx.translate(-96,-112); }
  if(!drawOutside(t)){
    sx.drawImage(roomImg(roomTheme,'sky'),0,0,W,H); sx.drawImage(roomImg(roomTheme,'bg'),0,0,W,H);
    drawAmbient(t); drawPortal(t); drawSea();
    sx.drawImage(roomImg(roomTheme,'pads'),0,0,W,H); drawEgg(t); drawBig(t); drawLanterns(t); drawLurk(t);
    if(roomDepth>1){ sx.save(); sx.globalCompositeOperation='lighter'; sx.fillStyle='rgba(255,210,120,'+(.05*(roomDepth-1)*(.85+.15*Math.sin(t*2)))+')'; sx.fillRect(10,12,172,92); sx.restore(); }
    if(parade) parade.forEach(g=>drawRig(g,t));
    drawPanda(buddy,t); drawRig(gob,t); drawCatch(t);
    sx.drawImage(roomImg(roomTheme,'fg'),0,0,W,H);
    drawBulbs(t); drawPanel(t,1/60); drawSackProp(t); drawShowcase(gob,t); drawGuard(); drawCritter(t); drawTension(t);
    if(charmFx){ let x=charmFx.held?gob.x+9:charmFx.x, y=charmFx.held?RAIL_Y-1+Math.sin(t*5)*.8:charmFx.y;
      if(charmFx.lost){ x=charmFx.x; y=charmFx.y; } sx.globalAlpha=charmFx.lost?Math.max(0,1-charmFx.lost):1; drawPrize('token',x,y+7,t); sx.globalAlpha=1; }
  } else { drawSea(); }
  drawTrophy(t); drawMilestone(t); drawParts(); drawGlints(); drawMeter();
  if(mxv.dark>.01){ sx.fillStyle='rgba(10,4,20,'+(mxv.dark*.5)+')'; sx.fillRect(-4,-4,W+8,H+8); }
  if(flashT>0){ sx.fillStyle='rgba(255,241,200,'+Math.min(.4,flashT*2)+')'; sx.fillRect(-4,-4,W+8,H+8); }
  const bar=Math.round(11*mxv.cine*(typeof maxEl!=='undefined'&&!maxEl.hidden?0:1)); if(bar>0){ R('#000',-4,-4,W+8,bar+4); R('#000',-4,H-bar,W+8,bar+4); }
  if(mx.fade>0){ sx.fillStyle='rgba(0,0,0,'+mx.fade+')'; sx.fillRect(-4,-4,W+8,H+8); }
  sx.restore();
  sx.setTransform(HR,0,0,HR,0,0); drawBubbles(); drawIris(); drawTrans(t);
}

/* ---------- main loop ---------- */
let last=performance.now(), T=0;
function frame(now){
  musicTick(); panTick();
  const dt=Math.min(.05,(now-last)/1000); last=now; T+=dt;
  ambTick(dt,T);
  const hs=hitStop>0; hitStop=Math.max(0,hitStop-dt);
  const sdt=hs?0:dt*speedMul;
  tickSeq(phase==='playing'?sdt:(hs?0:dt));
  cam.hold-=dt; if(cam.hold<=0) cam.tz=1; cam.z+=(cam.tz-cam.z)*Math.min(1,dt*(cam.tz>cam.z?10:4));
  if(charmFx&&charmFx.lost){ charmFx.vy+=160*dt; charmFx.y+=charmFx.vy*dt; charmFx.lost+=dt*.9; if(charmFx.lost>=1) charmFx=null; }
  qualityTick(dt); ambienceTick(dt); if(typeof motorTick==='function') motorTick(dt); lurkTick(dt); mileTick(dt); transTick(dt*(phase==='playing'?Math.min(speedMul,2.5):1));
  if(cameo){ cameo.t+=dt; if(cameo.t>cameo.dur) cameo=null; }
  if(gob.prize!==shownPrize){ shownPrize=gob.prize; if(shownPrize&&phase==='playing'&&(gob.pose==='hold'||gob.pose==='juggle')) onFishShown(shownPrize); }
  { const ea=Math.min(1,dt*3);
    for(const k of ['cine','dark','glow','torch']) mxv[k]+=((mx[k]||0)-mxv[k])*ea;
    if(mx.fadeOut){ mx.fade=Math.max(0,mx.fade-dt*1.6); if(mx.fade<=0) mx.fadeOut=false; }
    if(mx.rain&&Math.random()<(typeof maxEl!=='undefined'&&maxEl.classList.contains('ismax')?1:.45)) coin(arand(6,186),arand(-8,-2),0,arand(0,30),mx.sea+arand(-1,4),1.1);
    if(mx.confetti&&Math.random()<.6) parts.push({t:'conf',x:arand(0,W),y:-2,vx:arand(-10,10),vy:arand(18,36),life:3.2,c:[C.r,C.b,C.E,C.y,C.p,C.c,'#ffb0cc'][Math.floor(Math.random()*7)]});
    if(mx.sea<H && Math.random()<.25) glints.push({x:Math.floor(arand(8,184)),y:Math.floor(arand(30,96)),t:0});
    if(big) big.t=(big.t||0)+sdt;
  }
  for(const e of [gob,buddy]) if(e){ e.hop=Math.max(0,(e.hop||0)-sdt); e.present=Math.max(0,(e.present||0)-sdt); e.wet=Math.max(0,(e.wet||0)-sdt); }
  if(gob.mood) gob.moodT+=sdt;
  for(const e of [gob,buddy]) if(e){ const v=(e.x-(e._px??e.x))/Math.max(1e-3,sdt||dt); e._px=e.x; e.swv=(e.swv||0)+((-v*.03-(e.sw||0))*40-(e.swv||0)*5)*(sdt||0); e.sw=Math.max(-3,Math.min(3,(e.sw||0)+(e.swv||0)*(sdt||0))); }
  if(phase==='idle'){
    idleT+=dt;
    if(!step && !queue.length){ idleNext-=dt; if(idleNext<=0 && !replayStart && !autoOn()){ idleNext=arand(4.5,8); play(idleAction()); } }
  }
  if(gob.mood==='strain'){ sweatAcc+=sdt; if(sweatAcc>.25){ sweatAcc=0; parts.push({t:'spark',x:gob.x+(Math.random()<.5?-7:7),y:RAIL_Y+arand(-2,2),vx:arand(-30,30),vy:arand(-20,10),life:.3}); } }
  glintAcc+=dt; if(glintAcc>.5){ glintAcc=0; if(Math.random()<.5) glints.push({x:Math.floor(arand(50,180)),y:Math.floor(arand(80,100)),t:0}); }
  glints.forEach(g=>g.t+=dt); glints=glints.filter(g=>g.t<.5);
  for(const p of parts){
    p.life-=sdt;
    if(p.t==='item'||p.t==='jump'||p.t==='ring'||p.t==='blast') continue;
    if(p.t==='coin'||p.g){ p.vy+=(p.t==='coin'?220:160)*sdt; p.x+=p.vx*sdt; p.y+=p.vy*sdt;
      if(p.floor!=null && p.y>=p.floor && p.vy>0){ p.y=p.floor; p.vy*=-.35; p.vx*=.5; if(Math.abs(p.vy)<12){ p.vy=0; p.vx=0; } if(p.t==='drop') p.life=0; } }
    else if(p.t==='conf'){ p.x+=(p.vx+Math.sin(T*4+p.y)*12)*sdt; p.y+=p.vy*sdt; }
    else { p.x+=(p.vx||0)*sdt; p.y+=(p.vy||0)*sdt; }
  }
  for(const p of parts) if(p.land&&p.life<=0&&!p.landed){ p.landed=true; addToPile(p.item,p.x1,p.y1+3); }
  parts=parts.filter(p=>p.life>0);
  bubbles.forEach(b=>b.life-=sdt); bubbles=bubbles.filter(b=>b.life>0);
  shakeT=Math.max(0,shakeT-dt); if(shakeT===0) shakeMag=0;
  flashT=Math.max(0,flashT-dt);
  if(count){ count.t=Math.min(count.dur,count.t+sdt);const v=count.to*count.t/count.dur;bAmt.textContent='+'+money(count.t===count.dur?count.to:v); }
  drawScene(T);
  presentScene();
  requestAnimationFrame(frame);
}

/* ---------- portrait camera: on phones the scene is cropped to a taller box and pans to follow the claw ---------- */
const PV={on:false,sc:1,vis:192,x0:0,max:0};
let pendingRec=[];                                  // prizes wait here until the round has finished revealing
function panTarget(){
  if(mx.out) return PV.max/2;
  const hx=bob?bob.x:gob.x;
  if(phase==='playing') return Math.max(0,Math.min(PV.max,hx-PV.vis*.5));
  return PV.max/2;
}
function panTick(){
  document.body.classList.toggle('playing',phase==='playing'); document.body.classList.toggle('maxwin',typeof maxEl!=='undefined'&&!maxEl.hidden&&maxEl.classList.contains('ismax'));
  if(phase==='idle'&&pendingRec.length){ save.recent=[...pendingRec.reverse(),...(save.recent||[])].slice(0,5); pendingRec=[]; try{ persist(); buildPondPanel(); }catch(e){} }
  if(!PV.on) return; const cv=document.getElementById('scene'); if(!cv) return;
  const tgt=Math.max(0,Math.min(PV.max,panTarget())); PV.x0+=(tgt-PV.x0)*Math.min(1,(1/60)*(reduceMotion?60:4));
  cv.style.transform='translateX('+(-PV.x0*PV.sc).toFixed(1)+'px)'; VIEW.x0=PV.x0; VIEW.x1=PV.x0+PV.vis;
}

/* ---------- sharp-bilinear presentation: integer nearest-neighbour upscale, then one smooth step to the exact size ---------- */
let OUT=null, OUTg=null, MID=null, MIDg=null, outKey='';
function presentScene(){
  const S0=document.getElementById('scene'); if(!S0) return;
  if(!OUT){ OUT=document.createElement('canvas'); OUT.id='sceneOut'; OUT.setAttribute('aria-hidden','true'); S0.after(OUT); OUTg=OUT.getContext('2d'); MID=mkCanvas(1,1); MIDg=MID.getContext('2d'); S0.style.opacity='0'; }
  const dpr=Math.min(3,window.devicePixelRatio||1), cw=S0.offsetWidth, ch=S0.offsetHeight; if(!cw||!ch) return;
  const w=Math.round(cw*dpr), h=Math.round(ch*dpr), key=[S0.style.width,S0.style.height,S0.style.marginLeft,w,h].join('|');
  if(key!==outKey){ outKey=key; OUT.width=w; OUT.height=h; Object.assign(OUT.style,{position:'absolute',left:S0.offsetLeft+'px',top:S0.offsetTop+'px',width:cw+'px',height:ch+'px',maxWidth:'none',imageRendering:'auto',pointerEvents:'none',background:'transparent'});
    const k=Math.max(1,Math.floor(w/S0.width)); MID.width=S0.width*k; MID.height=S0.height*k; }
  OUT.style.transform=S0.style.transform||'';
  MIDg.imageSmoothingEnabled=false; MIDg.drawImage(S0,0,0,MID.width,MID.height);
  OUTg.imageSmoothingEnabled=true; OUTg.imageSmoothingQuality='high'; OUTg.drawImage(MID,0,0,w,h);
}

/* grip strain: a small gauge beside the carriage whenever the claw hauls something heavy */
let tensionV=0;
function drawTension(t){
  const want=gob.pose==='reel'&&bob?Math.min(1,Math.max(0,((gob.bend||0)-.6)/1.4)):0; tensionV+=(want-tensionV)*.15; if(tensionV<.03) return;
  const x=Math.round(gob.x+(gob.x<120?12:-15)), y0=RAIL_Y-2, h=18, f=Math.round(h*tensionV), jit=tensionV>.75?Math.round(Math.sin(t*60)):0;
  R(C.k,x-1+jit,y0-1,5,h+2); R('#2a2230',x+jit,y0,3,h); R(tensionV>.75?'#ff4a3a':tensionV>.45?'#ffb040':'#7ae06a',x+jit,y0+h-f,3,f); R('#ffffff',x+jit,y0+h-f,3,.5);
}

/* trophy reveal: prizes of x100 and up are held up large before the banner takes over */
let trophy=null;
function drawTrophy(t){
  trophy=null; return; trophy.t+=1/60; const k=trophy.t; if(k>2.4){ trophy=null; return; }
  const a=k<.25?k/.25:k>2.0?Math.max(0,(2.4-k)/.4):1, cx=PV.on?(VIEW.x0+VIEW.x1)/2:96, cy=78;
  sx.save(); sx.globalAlpha=a*.5; sx.fillStyle='#0a0610'; sx.fillRect(-4,-4,W+8,H+8); sx.globalAlpha=a;
  sx.globalCompositeOperation='lighter'; for(let i=0;i<12;i++){ const an=t*.4+i*Math.PI/6; sx.fillStyle='rgba(255,210,110,.10)'; sx.beginPath(); sx.moveTo(cx,cy-20); sx.lineTo(cx+Math.cos(an)*120,cy-20+Math.sin(an)*120); sx.lineTo(cx+Math.cos(an+.16)*120,cy-20+Math.sin(an+.16)*120); sx.closePath(); sx.fill(); }
  sx.globalCompositeOperation='source-over';
  const s=Math.max(1,Math.min(3,Math.floor(120/((FISH_L[trophy.it]||40)+8)))), pop=k<.25?.6+.4*(k/.25):1;
  sx.translate(cx,cy); sx.scale(s*pop,s*pop); sx.translate(-cx,-cy); sx.imageSmoothingEnabled=false; drawPrize(trophy.it,cx,cy,t); sx.restore();
  sx.save(); sx.globalAlpha=a; sx.font='7px "Press Start 2P", monospace'; sx.textAlign='center'; sx.textBaseline='top';
  const nm=(SPECIES_NAME[trophy.it]||'').toUpperCase(), sz=rarityOf(trophy.it);
  const ty0=cy+5; for(const [dx,dy] of [[-.5,0],[.5,0],[0,-.5],[0,.5],[.5,.5]]){ sx.fillStyle='#000'; sx.fillText(nm,cx+dx,ty0+dy); }
  sx.fillStyle='#ffe27a'; sx.fillText(nm,cx,ty0); sx.font='5px "Press Start 2P", monospace'; sx.fillStyle=RARITY_COL[sz]||'#efe3c2'; sx.fillText(sz,cx,ty0+9); sx.textAlign='left'; sx.restore();
}
