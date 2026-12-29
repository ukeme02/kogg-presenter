'use strict';
// Test only the connected phone selected by Android transport ID, using the
// verified local preview. The temporary signed runner owns the QR fixture.
const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),{promisify}=require('node:util');
const execFile=promisify(require('node:child_process').execFile);
const digest=require('node:crypto').createHash;
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),target='africa.kogg.presenter.mobile',runner=target+'.test';
const [adbPath,transport,expectedModel,apk]=process.argv.slice(2);
const run=async(bin,args,opts={})=>(await execFile(bin,args,{cwd:root,windowsHide:true,timeout:80000,...opts})).stdout.trim();
const adb=(...args)=>run(adbPath,['-t',transport,...args]);
const installed=async name=>{
 try{return (await adb('shell','pm','path',name)).replace(/^package:/,'');}
 catch(e){if(e.code===1&&!e.stdout&&!e.stderr)return '';throw e;}
};
(async()=>{
 assert.match(transport,/^\d+$/);
 assert.equal(await adb('shell','getprop','ro.product.model'),expectedModel);
 const phone=await installed(target);
 assert.match(phone,/^\/data\/app\//);
 assert.equal((await adb('shell','sha256sum',phone)).split(' ')[0],digest('sha256').update(fs.readFileSync(apk)).digest('hex'));
 assert.ok(!await installed(runner),'A test package already exists');
 const browser=await chromium.launch({executablePath:process.env.KOGG_CHROMIUM_PATH||undefined});
 const folder=fs.mkdtempSync(path.join(root,'work/phone/qa-'));
 const qr=path.join(folder,'test-qr.png');
 let added=false;
 try{
  const tv=await browser.newPage({viewport:{width:1280,height:720}});
  const remote=process.argv.includes('--remote');
  if(remote){
   await tv.goto('https://kogg-presenter.pages.dev/mobile/');
   for(const file of ['js/cloud-remote-session.js','js/vendor/qrcode.js'])await tv.addScriptTag({path:path.join(root,file)});
   await tv.evaluate(async()=>{
    const live={mode:'normal',index:0,slides:[{text:'First'},{text:'Second'}]};
    const target=document.createElement('div');target.id='qr';document.body.prepend(target);
    const host=window.rehearsalHost=KOGGCloudSession.createOperator({
     transport:KOGGCloudTransport,snapshot:()=>KOGGCloudSession.snapshot(live),currentSlides:()=>live.slides,
     execute:async action=>{window.phoneAction=action;},
     onLink:pair=>{
      if(!pair)return;
      const qr=qrcode(0,'M');
      qr.addData('https://kogg-presenter.pages.dev/cloud-remote.html#pair='+encodeURIComponent(btoa(JSON.stringify(pair))));
      qr.make();target.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
     }
    });
    await host.start();
   });
  }else await tv.goto(process.argv.includes('--production')?'https://kogg-presenter.pages.dev/tv':'https://mobile-test.kogg-presenter.pages.dev/tv');
  await tv.locator('#qr svg').waitFor({timeout:21000});
  const png=await tv.evaluate(async()=>{
   const code=document.querySelector('#qr svg').cloneNode(true);
   code.setAttribute('width',750);code.setAttribute('height',750);code.setAttribute('xmlns','http://www.w3.org/2000/svg');
   const img=new Image();img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(code));
   await img.decode();
   const canvas=document.createElement('canvas');canvas.width=canvas.height=750;
   const g=canvas.getContext('2d');g.fillStyle='white';g.fillRect(0,0,750,750);g.drawImage(img,0,0,750,750);
   return canvas.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync(qr,Buffer.from(png,'base64'));
  await run('python',['android/tests/build.py'],{env:{...process.env,KOGG_TEST_QR:qr}});
  const result=await adb('install','--no-incremental','-t',path.join(folder,'receiver-test.apk'));
  added=result.includes('Success');assert.ok(added,'Cannot install test runner');
  if(remote){
   const logs=await adb('shell','am','instrument','-w','-r','-e','remote','yes',runner+'/.PresenterTest');
   console.log(logs.split(/\r?\n/).filter(s=>/^(PASS |INSTRUMENTATION_RESULT: )/.test(s)).join('\n'));
   assert.match(logs,/success=true/);
   assert.equal(await tv.evaluate(()=>window.phoneAction),'next');
   await tv.evaluate(()=>window.rehearsalHost.stop());
   console.log('PASS Android remote delivered Next to a separate operator session');
   return;
  }
  await tv.evaluate(()=>{
   const out=document.getElementById('tv'),pair=document.getElementById('pair');
   const events=window.rehearsal=[];
   const record=()=>{
    const text=out.innerText.trim();
    const cue=text?(text.includes('John 3:16')?'verse16':text.includes('John 3:17')?'verse17':'unexpected'):(pair.hidden?'clear':'pairing');
    if(events.at(-1)!==cue)events.push(cue);
   };
   new MutationObserver(record).observe(document.body,{attributes:true,childList:true,subtree:true,characterData:true});
   record();
  });
  const logs=await adb('shell','am','instrument','-w','-r','-e','receiver','yes',runner+'/.PresenterTest');
  console.log(logs.split(/\r?\n/).filter(s=>/^(PASS |Pairing result |INSTRUMENTATION_RESULT: )/.test(s)).join('\n'));
  await tv.waitForTimeout(1400);
  const events=await tv.evaluate(()=>window.rehearsal);
  console.log('Observed TV frames',events.join(' > '));
  assert.match(logs,/success=true/);
  assert.deepEqual(events,['pairing','clear','verse16','verse17','clear','verse17','pairing']);
  console.log('PASS real phone and separate PC receiver, no camera used');
 }finally{
  await browser.close();
  try{
   if(added){
    const done=await adb('uninstall',runner);
    assert.ok(done.includes('Success'));
    await adb('shell','am','start','-W','-n',target+'/.MainActivity');
    console.log('Test runner removed and Presenter restarted');
   }
  }finally{
   for(const name of ['test-qr.png','receiver-test.apk','receiver-test.apk.idsig']){
    const f=path.join(folder,name);if(fs.existsSync(f))fs.unlinkSync(f);
   }
   fs.rmdirSync(folder);
  }
 }
})().catch(e=>{console.error(String(e.message).replace(/#pair=\S+/g,'[private]').slice(0,320));process.exitCode=1;});
