/* Test the packaged control panel, a real read-only loopback feed and the display.
   Simulate only the Electron IPC boundary. Never start or control vMix or OBS. */
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'work/desktop-build/package/www');
const feed=require('../desktop/windows/vmix.cjs').createFeed(root,0);
const allowed=new Set(fs.readFileSync(path.join(root,'files.txt'),'utf8').trim().split(/\r?\n/));
const host=http.createServer((req,res)=>{
 const file=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
 if(!allowed.has(file))return res.writeHead(404).end();
 const type={'.js':'application/javascript','.html':'text/html','.css':'text/css','.woff2':'font/woff2','.json':'application/json','.svg':'image/svg+xml'};
 fs.readFile(path.join(root,file),(err,data)=>{
  if(err)return res.writeHead(404).end();
  res.writeHead(200,{'Content-Type':type[path.extname(file)]||'application/octet-stream'});res.end(data);
 });
});
(async()=>{
 await new Promise((resolve,reject)=>{host.once('error',reject);host.listen(8768,'127.0.0.1',resolve);});
 const b=await chromium.launch({executablePath:process.env.KOGG_CHROMIUM_PATH||undefined});
 try{
  const c=await b.newContext({serviceWorkers:'block',viewport:{width:1500,height:960}}),errors=[];
  c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.log(e.message);}));
  c.setDefaultTimeout(18000);
  const p=await c.newPage();
  await p.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:8768/')?route.continue():route.abort());
  await p.exposeFunction('vmixTest',(a,v)=>a==='inputs'?
   '<vmix><inputs><input type="Camera" key="one"/><input type="WebBrowser" key="two" number="2" title="KOGG"/></inputs></vmix>':feed.command(a,v));
  await p.addInitScript(()=>{window.KOGGDesktop={vmix:window.vmixTest,projector:async()=>({displays:[]}),onProjectorChange:()=>{},version:async()=>'0.2.28-preview'};});
  await p.goto('http://127.0.0.1:8768/index.html');
  await p.locator('#startGate [data-mode=base]').click();await p.waitForFunction(()=>!!bible);
  await p.evaluate(()=>pushLive({slides:[{text:'Old room passage'}],mode:'normal',index:0,lowerThird:{on:true,l1:'Former speaker'},alert:{on:true,text:'Expired alert'}}));
  await p.locator('[data-tab=stream]').click();await p.locator('#vmixPanel summary').first().click();
  await p.locator('#vmixStart').click();
  try{await p.locator('#vmixUrl').waitFor();}catch(e){console.log(await p.locator('#vmixMessage').innerText());throw e;}
  const url=await p.locator('#vmixUrl').inputValue(),view=await c.newPage();await view.goto(url);
  await p.waitForFunction(()=>!document.getElementById('vmixTake').disabled);
    await p.locator('#vmixRunning summary').click();
    await p.locator('#vmixList').click();
    await p.waitForFunction(()=>!document.getElementById('vmixInput').disabled);
    assert.equal(await p.locator('#vmixInput option').count(),2);
    assert.ok(await p.locator('#vmixOn').isDisabled() && await p.locator('#vmixOff').isDisabled());
    await p.locator('#vmixInput').selectOption('two');
    assert.ok(await p.locator('#vmixOn').isEnabled());
    await p.locator('#vmixRunning summary').click();
  const read=()=>view.evaluate(()=>window.KOGGOBSState?.live);
  assert.equal((await read()).mode,'blank');
  await p.locator('#vmixTake').click();
  await view.waitForFunction(()=>window.KOGGOBSState.live.mode==='normal');
  const initial=await read();assert.equal(initial.slides[0].text,'Old room passage');assert.ok(!initial.lowerThird.on&&!initial.alert.on);
  const [panel]=await Promise.all([c.waitForEvent('page'),p.locator('#vmixDock').click()]);
  await panel.waitForLoadState();
  try{
   await panel.locator('#route').click();await panel.locator('#separate').click();
   await panel.waitForFunction(()=>document.getElementById('route').textContent==='vMix only');
   await panel.locator('#query').fill('John 3:16');await panel.locator('#find').click();
   await panel.waitForFunction(()=>!document.getElementById('take').disabled);
   assert.equal((await read()).slides[0].text,'Old room passage');await panel.locator('#take').click();
   await view.waitForFunction(()=>window.KOGGOBSState.live.slides[0]?.text.includes('God so loved'));
   assert.equal(await p.evaluate(()=>live.slides[0].text),'Old room passage');
   await panel.locator('#blank').click();await view.waitForFunction(()=>window.KOGGOBSState.live.mode==='blank');
   assert.deepEqual((await read()).slides,[]);
   await view.reload();await view.waitForFunction(()=>window.KOGGOBSState?.live.mode==='blank');
   await p.locator('#vmixStop').click();assert.deepEqual(errors,[]);
  }catch(e){console.log((await panel.locator('body').innerText()).slice(0,220));throw e;}
  console.log('PASS browser input, independent companion, Go live, Blank, reload and room isolation');
 }finally{await b.close();}
})().catch(e=>{console.error(e.stack.slice(0,600));process.exitCode=1;}).finally(()=>{feed.stop();host.close();});
