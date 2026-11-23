// Plays every SFX once through an analyser and prints peak / RMS, so quiet or broken sounds stand out.
//   node sfx_test.mjs [http://127.0.0.1:8793]
let chromium; try{ ({chromium}=await import('playwright')); }catch(e){ ({chromium}=await import(process.env.PLAYWRIGHT_MJS||'/home/claude/.npm-global/lib/node_modules/playwright/index.mjs')); }
const URL0=process.argv[2]||'http://127.0.0.1:8793';
const b=await chromium.launch({args:['--autoplay-policy=no-user-gesture-required']}); const p=await b.newPage(); const errs=[];
p.on('pageerror',e=>errs.push(e.message));
await p.goto(URL0+'/?sessionID=dev&rgs_url='+URL0); await p.evaluate(async()=>{ try{ await fetch('/wallet/end-round',{method:'POST',body:JSON.stringify({sessionID:'dev'})}); }catch(e){} }); await p.goto(URL0+'/?sessionID=dev&rgs_url='+URL0); await p.waitForTimeout(800); await p.keyboard.press('Escape');
await p.waitForSelector('#introGo:not([disabled])',{timeout:20000}); await p.click('#introGo'); await p.waitForTimeout(800);
const res=await p.evaluate(async()=>{
  musicSet(false); const A=audio(); const an=A.createAnalyser(); an.fftSize=2048; master.connect(an); const buf=new Float32Array(2048);
  const names=Object.keys(SFX), out=[];
  for(const n of names){ let err=null; try{ SFX[n](2); }catch(e){ err=e.message; }
    let pk=0, rms=0, c=0; const t0=performance.now(); while(performance.now()-t0<700){ an.getFloatTimeDomainData(buf); for(const v of buf){ pk=Math.max(pk,Math.abs(v)); rms+=v*v; c++; } await new Promise(r=>setTimeout(r,20)); }
    out.push([n,+pk.toFixed(3),+Math.sqrt(rms/c).toFixed(4),err]); }
  return out; });
for(const r of res) console.log(r.join('\t')); console.log('errors',JSON.stringify(errs)); await b.close();
