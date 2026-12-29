const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createOutputGate,currentCue}=require('../js/obs-connect.js');
const old=()=>({mode:'normal',index:0,title:'Previous service',slides:[{text:'Old scripture'}],
 lowerThird:{on:true,l1:'Previous speaker'},alert:{on:true,text:'Expired notice'},
 strongsShowing:true,strongsCard:{text:'Old definition'},outputLayout:'full-background'});

test('OBS permissions are independent for each layer, with no unrequested background',()=>{
 const gate=createOutputGate(),room=old();
 const receive=patch=>{Object.assign(room,patch);gate.accept(room,patch);return currentCue(gate.view(room));};
 for(const patch of [{},{themeId:'t1'},{outputLayout:'lower-background'},{mode:'normal'}])
  assert.deepEqual(receive(patch),{mode:'blank',outputLayout:'full-transparent',slides:[],index:0});
 const tag=receive({lowerThird:{on:true,l1:'New speaker'}});
 assert.equal(tag.lowerThird.l1,'New speaker');assert.equal(tag.alert.on,false);
 assert.equal(tag.outputLayout,'full-transparent');assert.equal(tag.strongsShowing,undefined);
 assert.equal(tag.slides.length,0);assert.equal(room.slides[0].text,'Old scripture');
 const next=receive({slides:[{text:'New scripture'}],strongsShowing:false,strongsCard:null});
 assert.equal(next.slides[0].text,'New scripture');assert.equal(next.alert.on,false);
 assert.equal(next.lowerThird.l1,'New speaker');
 receive({mode:'blank'});const resumed=receive({mode:'normal'});
 assert.equal(resumed.lowerThird.on,false);assert.equal(resumed.slides[0].text,'New scripture');
 gate.reset();assert.equal(receive({}).mode,'blank');
 assert.equal(receive({alert:{on:true,text:'Welcome'}}).slides.length,0);
 assert.equal(receive({alert:{on:false}}).mode,'blank');
});

test('a saved pairing starts clear, uses only this tab and clears again after OBS restart',async()=>{
 const timers=[],sent=[],nodes=new Map(),saved=JSON.stringify({token:'a'.repeat(64),enabled:true});
 const ctx={live:old(),console,AbortController,crypto:require('node:crypto').webcrypto,
  localStorage:{getItem:k=>({cp_obs_connection:saved,cp_live:JSON.stringify(old()),cp_themes:'[{"id":"t1"}]'})[k]},
  document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,{dataset:{}});return nodes.get(id);}},
  setTimeout:(fn,delay)=>{const t={fn,delay};timers.push(t);return t;},clearTimeout:t=>{if(t)t.cancelled=true;},
  KOGGLibrary:{assetIds:()=>[],portableSettings:s=>s},addEventListener(){},
  fetch:async(url,options)=>{
   if(url.endsWith('/state'))sent.push(JSON.parse(options.body));
   return {ok:true,json:async()=>({sources:1,hasState:false})};
  }};
 ctx.window=ctx;
 vm.runInNewContext(fs.readFileSync('js/obs-connect.js','utf8'),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 const api=ctx.KOGGOBS;
 assert.equal(sent.length,1);assert.equal(sent[0].live.mode,'blank');
 assert.ok(sent[0].themes.length);assert.doesNotMatch(JSON.stringify(sent),/Old scripture|Previous speaker|Expired notice/);
 const patch={slides:[{text:'This tab'}],strongsShowing:false,strongsCard:null};
 Object.assign(ctx.live,patch);await api.publish(patch,ctx.live);
 assert.equal(sent.at(-1).live.slides[0].text,'This tab');assert.equal(sent.at(-1).live.lowerThird.on,false);
 assert.equal(sent.at(-1).live.alert.on,false);
 await timers.find(t=>t.delay===2500&&!t.cancelled).fn();
 assert.equal(sent.at(-1).live.mode,'blank');
 assert.equal(nodes.get('obsSendCurrent').hidden,false);
 await nodes.get('obsSendCurrent').onclick();await new Promise(resolve=>setImmediate(resolve));
 assert.equal(sent.at(-1).live.slides[0].text,'This tab');
 assert.equal(sent.at(-1).live.alert.on,false);
});
