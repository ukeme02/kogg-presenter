const test=require('node:test'),assert=require('node:assert/strict'),{webcrypto}=require('node:crypto'),{create}=require('../js/obs-connect.js');
function setup(seed="",opts={}){const requests=[],events=[],timers=[],store=new Map(opts.saved?[['cp_obs_connection',opts.saved]]:[]),session=new Map(seed?[["cp_obs_connection",seed]]:[]);let claimed=false,stateCount=0,deny=0;
 const api=create({crypto:webcrypto,storage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},session:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v)},setTimer:(fn,delay)=>{const t={fn,delay};timers.push(t);return t;},clearTimer:t=>{if(t)t.cancelled=true;},onStatus:e=>events.push(e),snapshot:async()=>({live:{mode:'normal',slides:[{text:String(++stateCount)}]},themes:[{id:'t1'}]}),fetch:async(url,options)=>{
  const path=new URL(url).pathname.slice('/v1/'.length);requests.push({path,...options});let code=200,data={};
  if(path==='status'){if(opts.offline)throw new TypeError('Plugin unavailable');data={plugin:'kogg-connect',version:1,sources:1,hasState:false,...opts.info};}
  if(path==='pair')data={token:'a'.repeat(64)};
  if(path==='approve')code=202;
  if(path==='approve/status')data={token:'e'.repeat(64)};
  if(path==='claim'){claimed=true;code=deny||(options.headers.Authorization==='Bearer '+opts.revoked?401:200);}
  if(path==='state')assert.ok(claimed);
  return {ok:code>=200&&code<300,status:code,json:async()=>data};
 }});
 return {api,requests,events,store,timers,setDeny:n=>deny=n};}
test('OBS pairs explicitly, claims before publishing, sends only presentation snapshot',async()=>{const x=setup();await x.api.connect('1234abcd');assert.equal(x.api.status().connected,true);assert.deepEqual(x.requests.slice(0,4).map(x=>x.path),['status','pair','claim','status']);const state=x.requests.find(x=>x.path==='state');assert.equal(state.headers.Authorization,'Bearer '+'a'.repeat(64));assert.equal(JSON.parse(state.body).live.slides[0].text,'1');assert.equal(JSON.parse(x.requests.find(x=>x.path==='pair').body).code,'1234abcd');});
test('OBS disconnect stops publication and remembers pairing without auto-connect',async()=>{const x=setup();await x.api.connect('1234abcd');await x.api.disconnect();const count=x.requests.length;await x.api.publish();assert.equal(x.requests.length,count);assert.equal(x.api.status().enabled,false);const saved=JSON.parse([...x.store.values()][0]);assert.equal(saved.enabled,false);assert.equal(saved.token.length,64);});
test('OBS busy lease shows actionable message and revoked credentials stop retries',async()=>{const x=setup();x.setDeny(409);await x.api.connect('1234abcd');assert.match(x.events.at(-1).message,/Another KOGG tab/);assert.equal(x.requests.some(r=>r.path==='state'),false);x.setDeny(401);await x.timers.find(t=>t.delay===2500&&!t.cancelled).fn();assert.equal(x.api.status().enabled,false);assert.match(x.events.at(-1).message,/pairing was removed/);});
test('OBS publishes the latest snapshot after updates during an in-flight send',async()=>{const x=setup();await x.api.connect('1234abcd');await Promise.all([x.api.publish(),x.api.publish(),x.api.publish()]);assert.equal(x.api.status().connected,true);assert.ok(x.requests.filter(r=>r.path==='state').length>=2);});

test('OBS republishes immediately after a fast restart with no failed heartbeat',async()=>{const x=setup();await x.api.connect('1234abcd');const before=x.requests.filter(r=>r.path==='state').length;await x.timers.find(t=>t.delay===2500&&!t.cancelled).fn();assert.equal(x.requests.filter(r=>r.path==='state').length,before+1);});

test('duplicated tabs get distinct writer identities even with copied session storage',async()=>{const a=setup('b'.repeat(32)),b=setup('b'.repeat(32));await a.api.connect('1234abcd');await b.api.connect('1234abcd');assert.notEqual(a.requests.find(r=>r.path==='claim').headers['X-Kogg-Client'],b.requests.find(r=>r.path==='claim').headers['X-Kogg-Client']);});

test('Output requests approval once and reuses the stored grant after reopening',async()=>{
 const x=setup('',{info:{approval:true}});
 const connecting=x.api.output();
 assert.equal(x.api.output(),connecting);
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(x.requests.map(r=>r.path),['status','approve']);
 assert.match(x.events.at(-1).message,/Approve the first connection in OBS/);
 const id=JSON.parse(x.requests[1].body).id;
 assert.match(id,/^[a-f0-9]{32}$/);
 x.timers.find(t=>t.delay===500).fn();
 await connecting;
 assert.equal(JSON.parse(x.requests.find(r=>r.path==='approve/status').body).id,id);
 assert.equal(x.api.status().connected,true);
 assert.equal(x.events.at(-1).connection,'OBS approval');
 const reopened=setup('',{saved:x.store.get('cp_obs_connection')});
 await reopened.api.output();
 assert.deepEqual(reopened.requests.map(r=>r.path),['status','claim','status','state']);
 assert.equal(reopened.events.at(-1).connection,'Saved pairing (OBS approval)');
});

test('OBS reports manual pairing and keeps the original method on reconnect',async()=>{
 const x=setup();
 await x.api.connect('1234abcd');
 assert.equal(x.events.at(-1).connection,'Pairing code');
 const reopened=setup('',{saved:x.store.get('cp_obs_connection')});
 await reopened.api.output();
 assert.equal(reopened.events.at(-1).connection,'Saved pairing (pairing code)');
});

test('one Output click requests a new grant when a saved OBS pairing was revoked',async()=>{
 const revoked='b'.repeat(64);
 const x=setup('',{info:{approval:true},revoked,saved:JSON.stringify({token:revoked,enabled:true})});
 const connecting=x.api.output();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(x.requests.map(r=>r.path),['status','claim','approve']);
 x.timers.find(t=>t.delay===500).fn();
 await connecting;
 assert.equal(x.api.status().connected,true);
 assert.equal(JSON.parse(x.store.get('cp_obs_connection')).token,'e'.repeat(64));
});

test('Output leaves projector-only use quiet when OBS is absent and guides existing plugin installs',async()=>{
 const absent=setup('',{offline:true});
 await absent.api.output();
 assert.deepEqual(absent.events,[]);
 const old=setup();
 await old.api.output();
 assert.match(old.events.at(-1).message,/pairing code/);
 const empty=setup('',{info:{approval:true,sources:0}});
 await empty.api.output();
 assert.match(empty.events.at(-1).message,/Add KOGG Presenter/);
 assert.deepEqual(empty.requests.map(r=>r.path),['status']);
});

test('only the current slide, matching emphasis and no service itinerary are sent to OBS',()=>{
 const {currentCue}=require('../js/obs-connect.js');
 const state={mode:'normal',slides:[{text:'Later'},{text:'Live'}],index:1,serviceFrames:[{},{}],textHighlight:{index:1,from:1,to:1}};
 const cue=currentCue(state);
 assert.deepEqual(cue.slides,[{text:'Live'}]);
 assert.equal(cue.index,0);assert.equal(cue.textHighlight.index,0);
 assert.equal(cue.serviceFrames,null);
 assert.equal(state.slides.length,2);assert.equal(state.textHighlight.index,1);
 assert.equal(currentCue({...state,index:0}).textHighlight,null);
 assert.deepEqual(currentCue({...state,mode:'blank'}).slides,[]);
});

test('Blank strips the background and overlays even for previous OBS plugins without mutating the room',()=>{
 const {currentCue}=require('../js/obs-connect.js');
 const live={mode:'blank',outputLayout:'full-background',slides:[{text:'Private'}],index:0,alert:{on:true,text:'Notice'}};
 assert.deepEqual(currentCue(live),{mode:'blank',outputLayout:'full-transparent',slides:[],index:0});
 assert.equal(live.outputLayout,'full-background');
 assert.equal(currentCue({...live,mode:'normal'}).slides[0].text,'Private');
});
