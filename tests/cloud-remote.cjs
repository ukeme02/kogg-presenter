const test=require('node:test'),assert=require('node:assert/strict'),M=require('../js/cloud-transport.js');
test('cloud packets are encrypted, authenticated and isolated by pairing session',async()=>{const pair=M.createPair(),packet=await M.seal(pair,{type:'command',id:'command-1234567890',action:'next',revision:2});assert.ok(!JSON.stringify(packet).includes('next'));const decoded=await M.open(pair,packet);assert.equal(decoded.action,'next');assert.equal(decoded.revision,2);await assert.rejects(M.open(M.createPair(),packet));await assert.rejects(M.open(pair,{...packet,cipher:(packet.cipher[0]==='A'?'B':'A')+packet.cipher.slice(1)}));await assert.rejects(M.open(pair,{iv:'x',cipher:'x'}));});
test('guest clients exchange paired packets without an account and Stop closes the transport',async()=>{const channels=[];const client={get auth(){throw Error('Remote must not use account APIs');},channel(){const c={on(type,filter,fn){c.handler=fn;return c},subscribe(fn){queueMicrotask(()=>fn('SUBSCRIBED'));return c},async send({payload}){await Promise.all(channels.filter(x=>x!==c&&!x.closed).map(x=>x.handler({payload})));return 'ok';}};channels.push(c);return c;},removeChannel(c){c.closed=true}};const provider={get currentUser(){throw Error('Remote must not check identity');},getClient:async()=>client},pair=M.createPair(),messages=[];const laptop=await M.connect(pair,p=>messages.push(p),()=>{},provider),phone=await M.connect(pair,p=>messages.push(p),()=>{},provider);await phone.send({type:'hello'});assert.equal(messages.length,1);await laptop.send({type:'state',revision:1,text:'Test verse'});assert.equal(messages[1].text,'Test verse');laptop.close();await assert.rejects(laptop.send({type:'state'}),/disconnected/);phone.close();});

test('expired pairing links cannot encrypt or decrypt control packets',async()=>{const pair=M.createPair();assert.ok(pair.expiresAt>Date.now());const packet=await M.seal(pair,{type:'hello'});const expired={...pair,expiresAt:Date.now()-1};await assert.rejects(M.open(expired,packet),/expired/);await assert.rejects(M.seal(expired,{type:'hello'}),/expired/);});


test('guest factory is lazy, shares one isolated client and disables account persistence',async()=>{const fs=require('node:fs'),vm=require('node:vm');let calls=0,options;const client={};const win={KOGG_SUPABASE:{url:'https://example.supabase.co',anonKey:'public-test-key'},get KOGGSync(){throw Error('Do not touch Sync');},supabase:{createClient(url,key,o){calls++;assert.equal(url,'https://example.supabase.co');assert.equal(key,'public-test-key');options=o;return client;}}};vm.runInNewContext(fs.readFileSync('js/cloud-transport.js','utf8'),{window:win,TextEncoder,TextDecoder,btoa,atob});assert.equal(calls,0);const [a,b]=await Promise.all([win.KOGGCloudTransport.getGuestClient(),win.KOGGCloudTransport.getGuestClient()]);assert.equal(a,client);assert.equal(b,client);assert.equal(calls,1);assert.equal(options.auth.persistSession,false);assert.equal(options.auth.autoRefreshToken,false);assert.equal(options.auth.detectSessionInUrl,false);assert.equal(options.auth.storageKey,'kogg-remote-guest');});

test('missing deployment configuration fails before loading any remote tools',async()=>{const fs=require('node:fs'),vm=require('node:vm');const win={get document(){throw Error('Must not download tools');}};vm.runInNewContext(fs.readFileSync('js/cloud-transport.js','utf8'),{window:win,TextEncoder,TextDecoder,btoa,atob});await assert.rejects(win.KOGGCloudTransport.getGuestClient(),/not configured/);});

test('known offline devices skip the SDK and a Realtime failure can be retried directly',async()=>{
 const fs=require('node:fs'),vm=require('node:vm');
 let clients=0,joinStatus='CHANNEL_ERROR',removed=0;
 const channel=()=>({on(){return this;},subscribe(callback){callback(joinStatus);}});
 const win={
  KOGG_SUPABASE:{url:'https://example.supabase.co',anonKey:'public-test-key'},
  navigator:{onLine:false},
  async fetch(){assert.fail('Pairing should join Realtime without a separate health request.');},
  supabase:{createClient(){clients++;return {channel,removeChannel(){removed++;}};}}
 };
 vm.runInNewContext(fs.readFileSync('js/cloud-transport.js','utf8'),{
  window:win,TextEncoder,TextDecoder,btoa,atob,crypto,setTimeout,clearTimeout
 });
 const transport=win.KOGGCloudTransport,pair=transport.createPair();
 await assert.rejects(transport.connect(pair,()=>{}),/pair over Wi-Fi/);
 assert.equal(clients,0);
 win.navigator.onLine=true;
 await assert.rejects(transport.connect(pair,()=>{}),/Connect without internet/);
 assert.equal(removed,1);
 joinStatus='SUBSCRIBED';
 const session=await transport.connect(pair,()=>{});
 assert.equal(clients,1);
 session.close();
});

test('remote and Sync share a pinned local client with no third-party script fetch',()=>{
 const fs=require('node:fs'),{createHash}=require('node:crypto');
 const file='js/vendor/supabase.min.js';
 for(const loader of ['js/cloud-transport.js','js/sync.js']){
  const code=fs.readFileSync(loader,'utf8');
  assert.ok(code.includes("'"+file+"'"));
  assert.doesNotMatch(code,/cdn\.jsdelivr\.net/);
 }
 assert.equal(createHash('sha256').update(fs.readFileSync(file)).digest('hex'),'a867edbcfb029370aeec7223dd6180b560b621fbe3bc64c6584fb0369d1b7bce');
 assert.ok(fs.readFileSync('sw.js','utf8').includes("'./"+file+"'"));
});
