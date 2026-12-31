/* Run the same edition picker on the staged web release and Android assets. */
'use strict';
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright');
const root=path.resolve(process.argv[2]||'.'),apkOnly=process.argv.includes('--apk');
let refuseDownload=false;
const server=http.createServer((req,res)=>{
 const route=new URL(req.url,'http://localhost/').pathname;
 if(refuseDownload&&route==='/data/asv.json')return res.writeHead(503).end();
 const file=path.resolve(root,'.'+route+(route.endsWith('/')?'index.html':''));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
 const types={'.js':'application/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
 res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');
 fs.createReadStream(file).pipe(res);
});
const errors=[];
const capture=async(p,id)=>{if(process.env.KOGG_CAPTURE)await p.screenshot({path:'work/bibles-'+id+'.png'});};
async function open(p,id){
 await p.locator('#manageOffline').click();
 await p.waitForSelector('#obSave:enabled');
 assert.equal(await p.locator('#obList input').count(),19);
 assert.equal(await p.locator('#obDefault option').count(),20);
 assert.ok(await p.locator('#offlineLibrary').evaluate(el=>el.scrollWidth<=el.clientWidth+2&&el.querySelector('#obSave').getBoundingClientRect().bottom<=innerHeight));
 await capture(p,id);
}
async function save(p){
 await p.locator('#obSave').click();
 try{await p.waitForSelector('#offlineLibrary',{state:'hidden'});}
 catch(err){console.error(await p.locator('#obStatus').textContent());throw err;}
}
const loaded=(p,version)=>p.waitForFunction(v=>typeof loadedBibleFile!=='undefined'&&loadedBibleFile==='data/'+v+'.json',version);
const picked=(p,id)=>p.waitForFunction(v=>document.querySelector('#edition:enabled')?.value===v&&document.querySelector('#list button'),id);
const live=p=>p.evaluate(()=>localStorage.getItem('cp_live'));
async function web(browser,base){
 const ctx=await browser.newContext({viewport:{width:1366,height:768}});
 ctx.setDefaultTimeout(15000);
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 const p=await ctx.newPage();
 await p.goto(base+'/index.html');
 await p.locator('#startGate [data-mode=base]').click();
 await p.waitForFunction(()=>window.KOGGOffline.status().ready&&navigator.serviceWorker.controller&&!!bible,null,{timeout:90000});
 await capture(p,'operator');
 const prior=await live(p);
 await open(p,'desktop');
 await p.selectOption('#obDefault','data/yoruba.json');
 assert.ok(await p.isChecked('[value="data/yoruba.json"][type=checkbox]'));
 await p.fill('#obSearch','Efik');
 assert.equal(await p.locator('.ob-row:visible').count(),1);
 await p.check('#obList input[value="data/efik-nt.json"]');
 await save(p);
 assert.equal(await live(p),prior);
 assert.equal(await p.inputValue('#translationSelect'),'data/kjv.json');
 await ctx.setOffline(true);
 await p.reload();await loaded(p,'yoruba');
 await open(p,'offline');
 assert.ok(await p.isDisabled('#obList input[value="data/yoruba.json"]'));
 refuseDownload=true;
 await p.selectOption('#obDefault','data/asv.json');
 await p.click('#obSave');
 await p.waitForSelector('#obSave:enabled',{state:'attached'});
 assert.match(await p.locator('#obStatus').textContent(),/reconnect|failed/i);
 assert.equal(await p.evaluate(()=>KOGGOfflineBibles.prefs().defaultFile),'data/yoruba.json');
 refuseDownload=false;
 await p.locator('#offlineLibrary [data-close]').click();
 await p.selectOption('#translationSelect','data/bsb.json');await loaded(p,'bsb');
 await p.reload();await loaded(p,'yoruba');
 await ctx.setOffline(false);
 const m=await ctx.newPage();await m.setViewportSize({width:360,height:700});
 await m.goto(base+'/mobile/');await picked(m,'yoruba');
 await m.waitForFunction(()=>document.querySelector('#ready').textContent==='Ready offline');
 await ctx.setOffline(true);await m.reload();await picked(m,'yoruba');
 await capture(m,'phone');
 await open(m,'small');
 await m.selectOption('#obDefault','data/efik-nt.json');
 await save(m);await m.reload();await picked(m,'efik-nt');
 assert.equal(await m.locator('#list button').count(),27);
 await p.reload();await loaded(p,'efik-nt');
 await open(p,'remove');
 await p.uncheck('#obList input[value="data/yoruba.json"]');
 await save(p);
 assert.equal(await p.evaluate(async()=>!!await caches.match('/data/yoruba.json')),false);
 assert.equal(await p.locator('#translationSelect option[value="data/yoruba.json"]').count(),0);
 await ctx.close();
 console.log('PASS bulk save, live unchanged, offline relaunch, failed download, shared defaults, NT books and removal');
}
async function phone(browser,base,apk){
 const ctx=await browser.newContext({viewport:{width:320,height:568},serviceWorkers:apk?'block':'allow'});
 ctx.setDefaultTimeout(16000);
 ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
 if(apk){
  await ctx.addInitScript(()=>{window.KOGGAndroid={studioOutput(){},connected(){return false;},immersive(){},minimize(){}};});
  await ctx.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 }
 const p=await ctx.newPage();await p.goto(base+'/mobile/');await picked(p,'kjv');
 if(!apk)await p.waitForFunction(()=>document.querySelector('#ready').textContent==='Ready offline');
 await open(p,apk?'apk':'pwa');
 await p.selectOption('#obDefault','data/kjvs.json');await save(p);
 if(!apk)await ctx.setOffline(true);
 await p.reload();await picked(p,'kjvs');
 await p.fill('#query','John 3:16');
 await p.locator('#list button').filter({hasText:/John 3:16/}).first().waitFor();
 assert.doesNotMatch(await p.locator('#list').innerText(),/\[[GH]\d+\]/);
 await p.fill('#query','');
 await p.setViewportSize({width:640,height:320});await open(p,'landscape');
 await p.selectOption('#obDefault','');await save(p);
 await p.selectOption('#edition','bsb');await picked(p,'bsb');await p.reload();await picked(p,'bsb');
 if(apk){
  for(const name of await p.locator('#edition option').evaluateAll(list=>list.map(o=>o.value))){
   await p.selectOption('#edition',name);await picked(p,name);
  }
  await open(p,'bundled');
  await p.selectOption('#obDefault','data/hausa.json');await save(p);
  await p.click('#fullStudio');
  await p.waitForFunction(()=>document.querySelector('#operator').contentDocument?.querySelector('#translationSelect')?.value==='data/hausa.json');
  const frame=p.frameLocator('#operator');
  await frame.locator('#manageOffline').click();await frame.locator('#obSave:enabled').waitFor();
  await frame.locator('#obDefault').selectOption('data/igbo.json');
  await frame.locator('#obSave').click();await frame.locator('#offlineLibrary').waitFor({state:'hidden'});
  await p.click('#quickReturn');await p.reload();await picked(p,'igbo');
 }
 await ctx.close();
 console.log(apk?'PASS all 19 Android editions with external requests blocked, Quick View ↔ Full Presenter defaults':'PASS standalone phone web app, Strong’s text, landscape, offline last-used mode');
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+server.address().port;
 let b;
 try{
  b=await chromium.launch({executablePath:process.env.KOGG_CHROMIUM_PATH||undefined});
  if(!apkOnly){await web(b,base);await phone(b,base,false);}
  await phone(b,base,true);
  assert.deepEqual(errors,[]);
 }finally{
  if(errors.length)console.error(errors);
  await b?.close();server.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
