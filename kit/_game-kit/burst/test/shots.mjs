// Plays forced rounds against the local dev RGS and screenshots them. Reports page errors.
//   python ../math/dev_rgs.py --port 8793          (in the game's math folder; serves ../frontend)
//   node shots.mjs --ids ids.json --out shots --view desktop '[["grab","loss_slip",[1,3]],["prize_wall","max",[2,6,12],true]]'
// Each run: [mode, ids key, seconds to shoot at, full page?]. Views: desktop 1280x760, portrait 390x844, landscape 844x390.
import fs from 'fs';
let chromium; try{ ({chromium}=await import('playwright')); }catch(e){ ({chromium}=await import(process.env.PLAYWRIGHT_MJS||'/home/claude/.npm-global/lib/node_modules/playwright/index.mjs')); }
const arg=(k,d)=>{ const i=process.argv.indexOf('--'+k); return i>0?process.argv[i+1]:d; };
const base=arg('url','http://127.0.0.1:8793'), OUT=arg('out','shots')+'/', view=arg('view','desktop');
const ids=JSON.parse(fs.readFileSync(arg('ids','ids.json'))); fs.mkdirSync(OUT,{recursive:true});
const VP={desktop:{width:1280,height:760},portrait:{width:390,height:844,isMobile:true,hasTouch:true,deviceScaleFactor:3},landscape:{width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:3}}[view];
const runs=JSON.parse(process.argv[process.argv.length-1].startsWith('[')?process.argv[process.argv.length-1]:'[]');
const b=await chromium.launch(); const {width,height,...rest}=VP; const ctx=await b.newContext({viewport:{width,height},...rest}); const p=await ctx.newPage(); const errs=[];
p.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1])); p.on('console',m=>{ if(m.type()==='error'&&!/net::|ERR_TUNNEL|404/.test(m.text())) errs.push(m.text()); });
await p.goto(base+'/?sessionID=dev&rgs_url='+base); await p.evaluate(async()=>{ try{ await fetch('/wallet/end-round',{method:'POST',body:JSON.stringify({sessionID:'dev'})}); }catch(e){} }); await p.goto(base+'/?sessionID=dev&rgs_url='+base); await p.waitForTimeout(800);   // an interrupted run leaves an open round: end it, or the resume dialog blocks the test await p.keyboard.press('Escape');
await p.waitForTimeout(1500); await p.screenshot({path:OUT+view+'_title.png'});
await p.waitForSelector('#introGo:not([disabled])',{timeout:20000}); await p.click('#introGo'); await p.waitForTimeout(1500);
await p.screenshot({path:OUT+view+'_idle.png'});
for(const [mode,key,shots,full] of runs){
  const id=ids[mode]&&ids[mode][key]; if(id==null){ console.log('no id',mode,key); continue; }
  await p.evaluate(async ([mode,id])=>{ await fetch('/dev/force',{method:'POST',body:JSON.stringify({mode,bookId:id})}); },[mode,id]);
  await p.evaluate(m=>{ startPlay(m); },mode);
  const t0=Date.now(); let si=0;
  while(Date.now()-t0<150000){
    const el=(Date.now()-t0)/1000; const ph=await p.evaluate(()=>phase);
    if(si<shots.length && el>=shots[si]){ await (full||view!=='desktop'?p:p.locator('#sceneBox')).screenshot({path:OUT+view+'_'+mode+'_'+key+'_'+si+'.png'}); si++; }
    if(ph==='idle' && el>2) break;
    await p.waitForTimeout(80);
  }
  console.log(mode,key,'id',id,'pay',await p.evaluate(()=>lastBook&&lastBook.payoutMultiplier),'secs',((Date.now()-t0)/1000).toFixed(1));
}
console.log('errors',JSON.stringify(errs.slice(0,10))); await b.close();
