'use strict';
const assert=require('node:assert/strict');

module.exports=async function serviceFlow(browser,origin){
 const context=await browser.newContext({viewport:{width:1366,height:768},serviceWorkers:'block'});
 try{
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  const errors=[];
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(12000);
  await p.goto(origin+'/index.html');
  await p.locator('#startGate [data-mode=base]').click();
  await p.waitForFunction(()=>!!bible);
  await p.evaluate(()=>{
   service=[
    {id:'1',type:'slides',title:'Welcome to Sunday worship',slides:[{text:'Welcome home',label:'Welcome'},{text:'We’re glad you’re here',label:'Welcome · 2'}]},
    {id:'2',type:'song',title:'Great Is Thy Faithfulness',slides:[{text:'Great is Thy faithfulness,\nO God my Father',label:'Verse 1'},{text:'Morning by morning',label:'Chorus'}]},
    {id:'3',type:'scripture',title:'John 3:16 · KJV',slides:[{text:'For God so loved the world',label:'John 3:16'}]},
    {id:'4',type:'media',title:'Children’s ministry and testimonies',slides:[{media:{kind:'video',id:'missing-id'},text:'',label:'Film'}]},
    {id:'5',type:'song',title:'Amazing Grace',slides:[{text:'Amazing Grace',label:'Verse 1'}]},
    {id:'6',type:'slides',title:'Announcements and benediction',slides:[{text:'See you next week',label:'Slide 1'}]},
   ];renderService();
  });
  await p.locator('button.tab[data-tab=service]').click();
  await p.click('#btnLiveService');await p.click('#serviceNext');
  const current=()=>p.evaluate(()=>localStorage.getItem('cp_live'));
  const before=await current();
  await p.fill('#serviceSearch','amazing');
  assert.equal(await p.locator('#serviceList li:visible').count(),1);
  await p.locator('#serviceList li:visible [data-act=preview]').click();
  await p.locator('#rehearsalDialog').waitFor();
  assert.match(await p.locator('#rehearsalPosition').innerText(),/Amazing Grace/);
  await p.fill('#rehearsalSearch','morning');
  assert.equal(await p.locator('#rehearsalItems button:visible').count(),1);
  await p.locator('#rehearsalItems button:visible').click();
  assert.match(await p.locator('#rehearsalPreview').innerText(),/Morning by morning/i);
  await p.keyboard.press('Escape');
  if(await p.locator('#rehearsalDialog').isVisible())await p.click('#rehearsalClose');
  await p.click('#serviceEdit');
  await p.locator('#serviceList [data-act=del]').nth(1).click();
  assert.equal(await p.locator('#serviceList li').count(),5);
  assert.ok(await p.locator('#serviceSnapshot').isVisible());
  await p.click('#serviceUndo');
  assert.equal(await p.locator('#serviceList li').count(),6);
  await p.locator('#serviceList [data-act=down]').first().click();
  await p.click('#serviceUndo');
  await p.click('#serviceEdit');
  assert.equal(await current(),before);
  await p.evaluate(()=>pushLive({mode:'normal',title:'Detour',slides:[{text:'Guest reading',label:'Reading'}],index:0}));
  await p.locator('#serviceResume').waitFor();
  assert.equal(JSON.parse(await current()).title,'Detour');
  await p.click('#serviceResume');
  assert.equal(JSON.parse(await current()).index,1);
  await p.click('#serviceNext');
  assert.equal(JSON.parse(await current()).index,2);
  await p.click('#serviceSkip');
  assert.equal(JSON.parse(await current()).index,4);
  const last=await current();
  await p.click('#serviceNext');
  await p.locator('#serviceWarning').waitFor();
  assert.equal(await current(),last);
  assert.equal(await p.locator('#serviceSkip').innerText(),'Skip missing');
  await p.click('#serviceSkip');
  assert.equal(JSON.parse(await current()).index,6);
  await p.evaluate(()=>{
   const engine=window.KOGGServiceMedia,old=engine.verify;
   engine.verify=()=>new Promise(resolve=>window.proceedMedia=()=>{engine.verify=old;resolve(true);});
   window.pendingMedia=prev();
  });
  await p.click('#serviceBlank');
  assert.equal(await p.evaluate(()=>{window.proceedMedia();return window.pendingMedia;}),false);
  assert.equal(JSON.parse(await current()).mode,'blank');
  await p.click('#serviceBlank');
  assert.equal(JSON.parse(await current()).index,6);
  p.once('dialog',d=>d.accept());
  await p.click('#btnClearService');
  await p.click('#serviceUndo');
  assert.equal(await p.locator('#serviceList li').count(),6);
  for(const width of [1366,1024,790,390,320]){
    await p.setViewportSize({width,height:750});
    assert.ok(await p.locator('#serviceList').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'queue fits '+width);
    assert.ok(await p.locator('#serviceTransport').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'playback fits '+width);
  }
  console.log('PASS private rehearsal search, undo, cue jump, service resume, missing files and Blank during loading');
  assert.deepEqual(errors,[]);
 }finally{await context.close();}
};
