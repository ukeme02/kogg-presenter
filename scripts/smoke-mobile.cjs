'use strict';
const {chromium}=require('playwright'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),hosted=process.argv.includes('--hosted'),real=hosted||process.argv.includes('--online');
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost'),file=decodeURIComponent(url.pathname.slice(1))+(url.pathname.endsWith('/')?'index.html':'');
 if(!/^(mobile|css|js|data|icons|fonts)\/|^(tv|cloud-remote)\.html$/.test(file)||file.includes('..')||file.includes('\\'))return res.writeHead(404).end();
 const type={'.css':'text/css','.js':'text/javascript','.html':'text/html','.json':'application/json','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png','.woff2':'font/woff2'}[path.extname(file)];
 fs.readFile(path.join(root,file),(err,buf)=>{if(err)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':type||'text/plain'});res.end(buf);});
});
(async()=>{
 if(!hosted)await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin=hosted?(process.argv.includes('--production')?'https://kogg-presenter.pages.dev':'https://mobile-test.kogg-presenter.pages.dev'):'http://127.0.0.1:'+server.address().port;
 const b=await chromium.launch({executablePath:process.env.KOGG_CHROMIUM_PATH||undefined});
 try{
  const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true}),errors=[];
  c.setDefaultTimeout(15000);c.on('page',p=>p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);}));
  if(!real)await c.addInitScript(()=>{
   // Only replace the broadcast provider. Use the original QR and message codec.
   Object.defineProperty(window,'supabase',{configurable:false,get:()=>({createClient(){return {
    channel(topic){
     const bus=new BroadcastChannel(topic);
     return {on(_kind,_o,fn){bus.onmessage=e=>fn(e.data);return this;},subscribe(fn){fn('SUBSCRIBED');},async send(p){bus.postMessage(p);return 'ok';},close(){bus.close();}};
    },removeChannel(c){c.close();}
   };}}),set(){}});
  });
  if(!real){
   const android=await b.newContext({viewport:{width:360,height:740},serviceWorkers:'block'});
   try{
    await android.addInitScript(()=>{window.KOGGAndroid={releaseCode:()=>1,connected:()=>false,show(){},studioOutput(){},immersive(){}};});
    let code=2,down=false,backupCalls=0;
    const reply=r=>r.fulfill({headers:{'access-control-allow-origin':'*'},json:{code,version:'0.1.2-preview'}});
    await android.route('https://kogg-presenter.pages.dev/mobile/android.json',r=>down?r.abort():reply(r));
    await android.route('https://raw.githubusercontent.com/ukeme02/kogg-presenter/update-feeds/android.json',r=>{backupCalls++;return reply(r);});
    const phone=await android.newPage();
    phone.setDefaultTimeout(7000);
    await phone.goto(origin+'/mobile/');
    await phone.locator('#phoneUpdate').click();
    await phone.locator('#getUpdate').waitFor();
    await phone.keyboard.press('Escape');
    await phone.locator('#fullStudio').click();
    await phone.locator('#studioUpdate').click();
    assert.ok(await phone.locator('#getUpdate').isVisible());
    assert.equal(backupCalls,0);
    down=true;
    await phone.locator('#checkUpdate').click();
    await phone.waitForFunction(()=>!document.querySelector('#checkUpdate').disabled);
    assert.equal(await phone.locator('#getUpdate').getAttribute('href'),
      'https://github.com/ukeme02/kogg-presenter/releases/download/android-v0.1.2-preview/kogg-presenter-0.1.2-preview.apk');
    assert.equal(backupCalls,1);
    code=1;
    await phone.locator('#checkUpdate').click();
    await phone.locator('#getUpdate').waitFor({state:'hidden'});
    await phone.keyboard.press('Escape');
    assert.ok(await phone.locator('#studioTitle').isVisible());
    console.log('PASS Android update prompt in Quick View and Full Presenter');
   }finally{await android.close();}
  }
  const p=await c.newPage();
  if(real)p.on('response',r=>{if(r.status()>=400)console.log('Phone asset error',new URL(r.url()).pathname,r.status());});
  const tap=async text=>p.getByRole('button',{name:text,exact:true}).tap();
  const select=async(book,ch,v)=>{await tap(book);await tap(String(ch));await tap(String(v));};
  const preview=async()=>p.locator('#preview').innerText();
  await p.goto(origin+'/mobile/');await p.waitForFunction(()=>document.querySelector('#ready').textContent==='Ready offline',null,{timeout:20000});
  if(hosted)for(const name of ['phone.js','pair.js','sw.js']){
   const source=await p.evaluate(async file=>(await fetch(file,{cache:'no-store'})).text(),name);
   assert.ok(source===fs.readFileSync(path.join(root,'mobile',name),'utf8'),'Hosted copy differs from local '+name);
  }
  if(process.env.KOGG_CAPTURE)await p.screenshot({path:'work/phone-home.png'});
  await c.setOffline(true);await p.reload();await select('John',3,16);
  if(process.env.KOGG_CAPTURE)await p.screenshot({path:'work/phone-draft.png'});assert.match(await preview(),/begin/);
  assert.ok(await p.locator('.stage').evaluate(el=>el.offsetHeight<100),'Compact standby');
  assert.ok(await p.locator('nav').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight));
  await tap('Go live');assert.match(await preview(),/God so loved/);
  await p.locator('#togglePreview').tap();
  assert.equal(await p.locator('#togglePreview').getAttribute('aria-expanded'),'true');
  await p.locator('#togglePreview').tap();
  await tap('Lyrics');await tap('+ Add lyrics');
  const editor=p.locator('#list textarea');
  await editor.fill('Unfinished rehearsal');
  await tap('Next');assert.match(await preview(),/3:17/);
  await tap('Previous');assert.match(await preview(),/3:16/);
  assert.equal(await editor.inputValue(),'Unfinished rehearsal');
  await tap('Scripture'); // Playwright dismisses the discard confirmation.
  assert.equal(await editor.inputValue(),'Unfinished rehearsal');
  await editor.fill('');await tap('Cancel');await tap('Scripture');
  if(process.env.KOGG_CAPTURE)await p.screenshot({path:'work/phone-live.png'});
  await tap('Next');assert.match(await preview(),/3:17/);
  await tap('Blank');assert.match(await preview(),/Screen blank/);await tap('Resume');
  await select('Romans',8,28);await tap('+ Queue');
  await tap('Lyrics');await p.locator('#query').fill('Amazing Grace');await p.locator('#list button').first().tap();
  await p.locator('#list button').first().tap();await tap('+ Queue');
  await tap('Slides');await p.locator('textarea').fill('Welcome to our service');await tap('Save & preview');await tap('+ Queue');
  await p.reload();await p.locator('#qTab').tap();await p.locator('.queueitem button').first().tap();await tap('Go live');
  assert.match(await preview(),/8:28/);await tap('Next');assert.match(await preview(),/grace/i);await tap('Next');assert.match(await preview(),/Welcome/);
  // Moving the previous cue while live must not move the undo target.
  await p.getByRole('button',{name:/Move up Amazing Grace/i}).tap();
  assert.match(await preview(),/Welcome/);
  await tap('Undo');assert.match(await preview(),/grace/i);
  await tap('Next');assert.match(await preview(),/8:28/,'Next after Undo must follow the revised queue');
  await tap('Scripture');await p.evaluate(()=>window.koggSpeech(['John chapter tree verse sixteen']));
  await p.evaluate(()=>window.koggSpeech(['No matching passage here']));
  assert.equal(await p.getByRole('button',{name:'Go live',exact:true}).count(),0,'A failed retry must clear the old voice draft');
  await p.evaluate(()=>window.koggSpeech(['Turn your Bibles to the book of John chapter tree verse six teen']));
  assert.match(await preview(),/8:28/,'Voice correction must only stage a verse');
  await tap('Go live');assert.match(await preview(),/3:16/);
  await p.evaluate(()=>window.koggSpeech(['Romans eight twenty eight','John three seventeen']));
  assert.equal(await p.getByRole('button',{name:'Go live',exact:true}).count(),0,'Ambiguous speech needs a selection');
  assert.match(await p.locator('#list').innerText(),/Romans 8:28/);
  assert.match(await p.locator('#list').innerText(),/John 3:17/);
  assert.match(await preview(),/3:16/);
  await tap('Scripture');
  await p.selectOption('#edition','bsb');await p.waitForFunction(()=>!document.querySelector('#edition').disabled);
  await select('Esther',8,9);await tap('Go live');
  for(const w of [320,390,768,1024]){
   await p.setViewportSize({width:w,height:800});
   const ok=await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.frame').offsetHeight<=document.querySelector('#preview').offsetHeight);
   assert.ok(ok,'text or layout overflow '+w);
  }
  await tap('Display');await tap('Start mirror mode');await p.keyboard.press('b');assert.equal(await p.locator('#projection').innerText(),'');await p.keyboard.press('b');
  await p.keyboard.press('Enter');await tap('Exit mirror');
  // Chromium on Windows cannot resize a fullscreen OS window. The first
  // pass uses fullscreen. Exercise rotation in the embedded WebView fallback.
  await p.waitForFunction(()=>!document.fullscreenElement);
  await p.evaluate(()=>{document.documentElement.requestFullscreen=undefined;});
  await p.setViewportSize({width:760,height:360});await tap('Display');await tap('Start mirror mode');
  const arrow=p.locator('#mirrorArrow'),bar=p.locator('#mirrorBar'),project=p.locator('#projection');
  const shown=async()=>project.innerText();
  const unobstructed=selector=>p.waitForFunction(s=>{
   const frame=document.querySelector('#projection .frame')?.getBoundingClientRect();
   const box=document.querySelector(s).getBoundingClientRect();
   return frame&&box.width>0&&(frame.right<=box.left||frame.left>=box.right||frame.bottom<=box.top||frame.top>=box.bottom);
  },selector,{timeout:2500});
  await arrow.tap();await unobstructed('#mirrorBar');await tap('Chapters');
  await unobstructed('#console');
  assert.match(await p.locator('#title').innerText(),/Esther.*Chapter/);
  await tap('8');await tap('10');assert.match(await shown(),/8:9/);
  await tap('Go live');assert.match(await shown(),/8:10/);
  await arrow.tap();await tap('Verses');await tap('9');await tap('Go live');
  assert.match(await shown(),/8:9/);
  await arrow.tap();await tap('Books');await unobstructed('#console');await select('Romans',8,28);await tap('Go live');
  assert.match(await shown(),/Romans 8:28/);
  await arrow.tap();
  const grip=await p.locator('#barGrip').boundingBox(),prior=await bar.boundingBox();
  await p.mouse.move(grip.x+14,grip.y+19);await p.mouse.down();
  await p.mouse.move(85,74,{steps:8});await p.mouse.up();
  assert.ok((await bar.boundingBox()).y<prior.y-40,'Bar drag must not open the full panel');
  for(const [width,height] of [[320,650],[390,844],[927,423],[760,360]]){
   await p.setViewportSize({width,height});
   await p.waitForFunction(()=>{const b=document.querySelector('#mirrorBar').getBoundingClientRect();
    return b.width>0&&b.left>=-1&&b.right<=innerWidth+1&&b.top>=-1&&b.bottom<=innerHeight+1;});
   assert.ok(await bar.evaluate(b=>b.scrollWidth<=b.clientWidth+1),'Bar overflow at '+width);
  }
  await bar.waitFor({state:'hidden',timeout:6500});assert.ok(await arrow.isVisible());
  await project.dblclick({position:{x:260,y:145}});assert.equal(await shown(),'');
  assert.ok(await arrow.isHidden()&&await bar.isHidden());
  await project.dblclick({position:{x:260,y:145}});assert.match(await shown(),/Romans 8:28/);
  await project.tap({position:{x:260,y:145}});await bar.waitFor({state:'visible',timeout:1500});
  await tap('Exit mirror');assert.ok(await bar.isHidden()&&await arrow.isHidden());
  console.log('PASS mirror arrow, quick passages, staging, drag, rotation, auto-hide, blank, resume and exit');
  await tap('Display');await tap('Start mirror mode');
  await p.mouse.move(510,100);await p.mouse.down();
  await p.waitForFunction(()=>document.querySelector('main').classList.contains('open'),null,{timeout:2500});
  await p.mouse.up();await tap('Exit mirror');
  console.log('PASS phone offline relaunch, both Bibles, lyrics, slides, queue, navigation, Blank, voice suggestions, mirror and responsive long text');
  await c.setOffline(false);
  await tap('Scripture');
  const priorOutput=await preview();
  await p.locator('#query').fill('John 3:16');
  await p.selectOption('#edition','ibibio');
  await p.locator('#list button').filter({hasText:/Abasi/}).first().waitFor();
  await p.locator('#query').fill('Sia Abasi');
  await p.locator('#list h3').filter({hasText:/verses/}).waitFor();
  await p.locator('#list button').filter({hasText:/John 3:16/}).waitFor();
  await p.getByRole('button',{name:/More results/}).tap();
  assert.equal(await p.locator('#list .item').count(),48);
  assert.equal(await preview(),priorOutput);
  await c.setOffline(true);
  await p.selectOption('#edition','web');
  await p.waitForFunction(()=>!document.getElementById('edition').disabled);
  assert.equal(await p.inputValue('#edition'),'ibibio');
  assert.equal(await preview(),priorOutput);
  await p.selectOption('#edition','bsb');
  await p.waitForFunction(()=>!document.getElementById('edition').disabled);
  await c.setOffline(false);
  console.log('PASS online Bible search, private results and offline fallback');
  await tap('Blank');
  await tap('Remote');
  await p.locator('#remoteLink').fill('https://example.org/cloud-remote.html#pair=invalid');
  await tap('Connect remote');assert.ok(await p.locator('#remoteScreen').isHidden());
  await p.addScriptTag({url:origin+'/js/cloud-remote-session.js'});
  await p.evaluate(async()=>{
   const live={mode:'normal',index:0,slides:[{text:'First'},{text:'Second'}]};
   const host=window.remoteTestHost=KOGGCloudSession.createOperator({
    transport:KOGGCloudTransport,snapshot:()=>KOGGCloudSession.snapshot(live),currentSlides:()=>live.slides,
    execute:async action=>{window.hostCommand=action;},
    onLink:pair=>{if(pair)document.getElementById('remoteLink').value='https://kogg-presenter.pages.dev/cloud-remote.html#pair='+encodeURIComponent(btoa(JSON.stringify(pair)));}
   });
   await host.start();
  });
  await tap('Connect remote');
  const remote=p.frameLocator('#remoteFrame');
  await remote.locator('[data-command="next"]').tap({timeout:18000});
  await p.waitForFunction(()=>window.hostCommand==='next');
  await tap('End & return');
  await p.evaluate(()=>window.remoteTestHost.stop());
  assert.ok(await p.locator('#remoteScreen').isHidden());
  assert.equal(await p.locator('#remoteLink').inputValue(),'');
  await tap('Lyrics');
  if(!real){
   const before=await preview();
   await p.evaluate(()=>{
    const original=window.fetch;
    window.songRequests=[];
    window.fetch=async(url,opts)=>{
     if(!String(url).startsWith('/api/lyrics?'))return original(url,opts);
     const params=new URL(url,location.href).searchParams;
     const q=params.get('q');window.songRequests.push(q);
     if(q==='Late search')await new Promise(resolve=>setTimeout(resolve,450));
     return Response.json({items:[{title:q,author:'Rehearsal',lyrics:'First original line\nAnother original line\n\nA new verse for rehearsal'}]});
    };
   });
   const input=p.locator('#query');
   await input.fill('Late search');
   assert.deepEqual(await p.evaluate(()=>window.songRequests),[]);
   await tap('Online');
   await input.fill('Phone rehearsal');
   await input.press('Enter');
   await p.locator('.song-hit').filter({hasText:'Phone rehearsal'}).first().tap();
   await p.locator('#list .item').first().tap();
   await p.getByRole('button',{name:'Go live',exact:true}).waitFor();
   assert.equal(await preview(),before);
   await tap('Lyrics');
   await input.fill('Amazing Grace');
   await p.locator('#list .item').first().waitFor();
   assert.equal(await p.locator('.song-hit').count(),0);
   console.log('PASS private song search, explicit online query, stale response protection and slide review');
  }
  await tap('+ Add lyrics');
  await p.getByPlaceholder('Song title').fill('Mobile rehearsal');
  await p.locator('#list textarea').fill('First line\nSecond line\n\nChorus');
  await tap('Save a copy');assert.equal(await p.locator('#list .item').count(),2);
  await tap('Scripture');
  console.log('PASS embedded operator remote, command delivery, return and local lyrics editor');
  const tvContext=real?await b.newContext({viewport:{width:1280,height:720}}):c;
  const t=await tvContext.newPage();await t.goto(origin+'/tv.html');
  try{await t.waitForSelector('#qr svg',{timeout:18000});}catch{throw Error(await t.locator('#pairStatus').innerText());}
  await t.addScriptTag({path:path.join(root,'js/vendor/jsqr.js')});
  const url=await t.evaluate(async()=>{
   const svg=document.querySelector('#qr svg').cloneNode(true);svg.setAttribute('width',750);svg.setAttribute('height',750);svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
   const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));await img.decode();
   const canvas=document.createElement('canvas');canvas.width=canvas.height=750;
   const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,750,750);ctx.drawImage(img,0,0,750,750);
   return jsQR(ctx.getImageData(0,0,750,750).data,750,750)?.data;
  });
  if(!url?.startsWith(origin+'/mobile/#pair='))throw Error('QR unreadable');
  await p.goto('about:blank');await p.goto(url);
  try{await p.waitForFunction(()=>document.querySelector('#out').textContent==='TV linked',null,{timeout:16500});}
  catch{throw Error(await p.locator('#linkStatus').innerText());}
  assert.ok(!p.url().includes('#'));await tap('Close');
  await select('John',3,16);assert.equal(await t.locator('#tv').innerText(),'');
  await tap('Go live');await t.getByText(/John 3:16/).waitFor();await select('Romans',8,28);
  assert.match(await t.locator('#tv').innerText(),/John 3:16/);
  await tap('Blank');await t.waitForFunction(()=>!document.querySelector('#tv').innerText);
  await tap('Resume');await t.getByText(/John 3:16/).waitFor();
  // A quick succession of Next, Blank and Resume must not resurrect old frames.
  await tap('Next');await tap('Next');await tap('Blank');
  await t.waitForFunction(()=>!document.querySelector('#tv').innerText);
  await tap('Resume');await t.getByText(/John 3:18/).waitFor();
  await tap('Slides');
  const photo=path.join(root,'icons/icon-512.png');
  const upload=async title=>{
   const chooser=p.waitForEvent('filechooser');
   await tap(title);await (await chooser).setFiles(photo);
  };
  await upload('+ Image slide');await p.locator('.photo-draft').waitFor();
  assert.match(await t.locator('#tv').innerText(),/John 3:18/);
  await tap('Go live');
  await t.waitForFunction(()=>document.querySelector('#tv').style.backgroundImage.includes('data:image'));
  await tap('Blank');await t.waitForFunction(()=>!document.querySelector('#tv').style.backgroundImage);
  await tap('Settings');await upload('Choose custom image');await p.locator('#bgThumb').waitFor();
  await p.selectOption('#refTop','top');await tap('Close');
  await tap('Scripture');await select('John',3,18);await tap('Go live');
  await t.waitForFunction(()=>document.querySelector('#tv .ref:first-child')&&document.querySelector('#tv').style.backgroundImage.includes('data:image'));
  console.log('PASS image slide, photo background, reference position and Blank on paired TV');
  if(process.argv.includes('--drop')){
   await c.setOffline(true);
   await t.waitForFunction(()=>!document.querySelector('#tv').innerText&&!document.querySelector('#pair').hidden,null,{timeout:16000});
   await c.setOffline(false);
   await t.reload();await t.locator('#qr svg').waitFor();
   await p.goto('about:blank');await p.goto(url);
   await p.getByText(/connection lost|interrupted|unable to pair|expired/i).first().waitFor({timeout:18000});
   assert.ok(await t.locator('#qr svg').isVisible(),'Old pairing must not take control after TV reload');
   console.log('PASS connection loss clears TV and a stale QR cannot restore control');
  }else{
   await tap('TV linked');await tap('Disconnect TV');await t.locator('#retry').waitFor({timeout:3000});
  }
  assert.equal(await t.locator('#tv').innerText(),'');assert.deepEqual(errors,[]);
  console.log('PASS QR decoding, secure pairing, private preview, live to TV, blank and disconnect ('+(real?'Supabase':'local broadcast')+')');
 }finally{await b.close();}
})().catch(e=>{console.error(String(e.stack).replace(/#pair=\S+/g,'[private]').slice(-900));process.exitCode=1;}).finally(()=>{if(server.listening)server.close();});
