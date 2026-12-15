const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const lib=require('../js/library.js'),source=fs.readFileSync('js/sync.js','utf8');
const theme={id:'t1',name:'Black',bg:'#000',font:'Arial',textColor:'#fff',fontSize:7};
const song=title=>({id:'a',title,lyrics:'text'});
const payload=songs=>({songs,themes:[theme],plans:{},settings:{},assets:{}});
function setup({remote=null,local=[],base=null,owner=null,loseRace=false,preloaded=true}={}) {
  const storage=new Map([['cp_songs',JSON.stringify(local)],['cp_themes',JSON.stringify([theme])]]);
  if(base)storage.set('cp_sync_base_user',JSON.stringify({data:base,revision:'old'}));
  if(owner)storage.set('cp_libraryOwner',owner);
  const state={remote,writes:0,last:null,failSDK:false,scriptCount:0};
  const client={auth:{getUser:async()=>({data:{user:{id:'user'}}})},channel(name){state.channelName=name;return {on(spec,filters,cb){state.channelFilters=filters;state.channelHandler=cb;return this;},subscribe(){state.subscribed=true;return this;},unsubscribe(){state.subscribed=false;}};},from(){
    let action='read',data,filters={};
    const q={select(){return q;},eq(k,v){filters[k]=v;return q;},update(value){action='update';data=value;return q;},insert(value){action='insert';data=value;return q;},async maybeSingle(){if(action==='read')return {data:state.remote};if(loseRace)return {data:null};assert.equal(filters.updated_at,state.remote.updated_at);state.writes++;state.last=data;state.remote={data:data.data,updated_at:data.updated_at};return {data:{updated_at:data.updated_at}};},async single(){assert.equal(action,'insert');assert.equal(state.remote,null);state.writes++;state.last=data;state.remote={data:data.data,updated_at:data.updated_at};return {data:{updated_at:data.updated_at}};}};return q;
  }};
  const c=vm.createContext({window:{KOGG_SUPABASE:{url:'https://test.invalid',anonKey:'public-test'},KOGGLibrary:lib,supabase:preloaded?{createClient:()=>client}:undefined},location:{href:'http://127.0.0.1/index.html'},URL,setTimeout:()=>1,clearTimeout(){},document:{createElement:()=>({remove(){}}),head:{appendChild(script){state.scriptCount++;queueMicrotask(()=>{if(state.failSDK)return script.onerror();c.window.supabase={createClient:()=>client};script.onload();});}}},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)}});
  vm.runInContext(source,c);return {api:c.window.KOGGSync,state,storage,context:c};
}
test('first empty-cloud sync creates a library, and a later pull works',async()=>{const {api,state}=setup({local:[song('Local')]});const result=await api.push();assert.equal(state.writes,1);assert.equal(result.songs[0].title,'Local');assert.equal((await api.pull()).songs[0].title,'Local');});
test('actual client merges a remote edit over an unchanged local item',async()=>{const {api}=setup({local:[song('Old')],base:payload([song('Old')]),remote:{data:payload([song('Remote')]),updated_at:'new'}});assert.equal((await api.pull()).songs[0].title,'Remote');});
test('actual client never writes when both devices edited the same song',async()=>{const {api,state}=setup({local:[song('Local')],base:payload([song('Old')]),remote:{data:payload([song('Remote')]),updated_at:'new'}});await assert.rejects(api.push(),/conflict/);assert.equal(state.writes,0);});
test('actual client conditional write detects a racing cloud update',async()=>{const {api,state}=setup({local:[song('Local')],base:payload([song('Old')]),remote:{data:payload([song('Old')]),updated_at:'new'},loseRace:true});await assert.rejects(api.push(),/changed during sync/);assert.equal(state.writes,0);});
test('different-account library is blocked before data upload',async()=>{const {api,state}=setup({owner:'someone-else',local:[song('Private')]});await assert.rejects(api.push(),/different account/);assert.equal(state.writes,0);});
test('Sync reuses the SDK loaded by the phone without loading a second copy',async()=>{const {api,state}=setup();assert(await api.getClient());assert.equal(state.scriptCount,0);});
test('SDK download can retry after an initial network failure',async()=>{const {api,state}=setup({preloaded:false});state.failSDK=true;await assert.rejects(api.getClient(),/Could not load/);state.failSDK=false;assert(await api.getClient());assert.equal(state.scriptCount,2);});

test('Presenter routes sign-in and text sync through its own site with the same SDK session',async()=>{
 const upstream='https://ibzbtthorsjtkvlmzsps.supabase.co',host='kogg-presenter.pages.dev';
 const seen=[];let sdk;
 const window={KOGG_SUPABASE:{url:upstream,anonKey:'fixture'},supabase:{createClient(url,key,options){sdk={url,key,options};return {};}}};
 const location={protocol:'https:',hostname:host,origin:'https://'+host};
 const ctx={window,location,URL,Request,fetch:async (...args)=>seen.push(args),setTimeout:()=>1,clearTimeout(){},
  document:{createElement:()=>({}),head:{appendChild:script=>script.onload()}}};
 vm.runInNewContext(source,ctx);
 await window.KOGGSync.getClient();
 assert.equal(sdk.url,upstream);
 const fetcher=sdk.options.global.fetch,init={method:'POST',body:'{"email":"fixture@example.invalid"}'};
 await fetcher(upstream+'/auth/v1/token?grant_type=password',init);
 await fetcher(new Request(upstream+'/rest/v1/libraries?select=data'));
 await fetcher(upstream+'/storage/v1/object/service-media/file');
 location.protocol='http:';
 await fetcher(upstream+'/auth/v1/user');
 assert.deepEqual(seen[0],['https://'+host+'/api/sync/auth/v1/token?grant_type=password',init]);
 assert.equal(seen[1][0].url,'https://'+host+'/api/sync/rest/v1/libraries?select=data');
 assert.equal(seen[2][0],upstream+'/storage/v1/object/service-media/file');
 assert.equal(seen[3][0],upstream+'/auth/v1/user');
});

test('the gateway forwards approved requests without cookies and preserves Auth errors and response ranges',async t=>{
 const {onRequest}=await import('../functions/api/sync/[[path]].js');
 const origin='https://kogg-presenter.pages.dev',root=origin+'/api/sync';
 const seen=[];
 t.mock.method(globalThis,'fetch',async (url,init)=>{
  seen.push({url,method:init.method,body:init.body?await new Response(init.body).text():null,headers:init.headers});
  if(url.endsWith('/rest/v1/community_packs?select=id&limit=2')){
   return new Response('[]',{headers:{'Content-Type':'application/json','Content-Range':'0-1/2','Set-Cookie':'ignored=1'}});
  }
  return Response.json({code:'invalid_credentials',message:'Invalid login credentials'},{status:400,headers:{'Retry-After':'2'}});
 });
 const withKey={apikey:'publishable-fixture'};
 const result=await onRequest({request:new Request(root+'/auth/v1/token?grant_type=password',{
  method:'POST',headers:{...withKey,'Content-Type':'application/json',cookie:'private=one',origin},body:'{"email":"fixture@example.invalid"}',
 })});
 assert.equal(result.status,400);
 assert.equal((await result.json()).code,'invalid_credentials');
 assert.equal(result.headers.get('retry-after'),'2');
 assert.equal(result.headers.get('cache-control'),'no-store');
 assert.deepEqual(seen[0],{
  url:'https://ibzbtthorsjtkvlmzsps.supabase.co/auth/v1/token?grant_type=password',method:'POST',body:'{"email":"fixture@example.invalid"}',
  headers:new Headers({...withKey,'Content-Type':'application/json'}),
 });
 const catalog=await onRequest({request:new Request(root+'/rest/v1/community_packs?select=id&limit=2',{headers:withKey})});
 assert.equal(catalog.headers.get('content-range'),'0-1/2');
 assert.equal(catalog.headers.get('set-cookie'),null);
 const outside=await onRequest({request:new Request(root+'/auth/v1/user',{headers:{...withKey,origin:'https://example.invalid'}})});
 const unknown=await onRequest({request:new Request(root+'/storage/v1/object/fixture',{headers:withKey})});
 assert.equal(outside.status,403);
 assert.equal(unknown.status,404);
 assert.equal(seen.length,2);
});

test('realtime subscription registers, delivers updates, and own-write stamps detect echoes',async()=>{
 const {api,state,storage}=setup({local:[song('Local')]});
 await api.push();
 let got=null;
 await api.subscribe(p=>got=p);
 assert.equal(state.subscribed,true);
 assert.equal(state.channelFilters.table,'libraries');assert.equal(state.channelFilters.filter,'user_id=eq.user');
 const stamp=storage.get('cp_sync_stamp_user');
 state.channelHandler({new:{updated_at:stamp}});
 assert.equal(got.new.updated_at,stamp);
 assert.equal(api.isOwnWrite('user',stamp),true);
 assert.equal(api.isOwnWrite('user','another-device-stamp'),false);
 api.unsubscribe();
 assert.equal(state.subscribed,false);
});
test('unaccepted pull never advances baseline or overwrites an independent remote edit',async()=>{const oldA=song('Old A'),newA=song('Remote A'),oldB={id:'b',title:'Old B',lyrics:'b'},newB={...oldB,title:'Local B'};const {api,state,storage}=setup({local:[oldA,newB],base:payload([oldA,oldB]),remote:{data:payload([newA,oldB]),updated_at:'remote'}});const merged=await api.pull();assert.equal(merged.songs[0].title,'Remote A');assert.equal(JSON.parse(storage.get('cp_sync_base_user')).revision,'old');const retried=await api.push();assert.equal(retried.songs.find(s=>s.id==='a').title,'Remote A');assert.equal(retried.songs.find(s=>s.id==='b').title,'Local B');assert.equal(api.accept(retried),true);assert.equal(JSON.parse(storage.get('cp_sync_base_user')).data.songs[0].title,'Remote A');assert.equal(api.accept(retried),false);});
test('cancelled sync cannot write cloud data or accept a stale result',async()=>{const {api,state,storage}=setup({local:[song('Local')]});let active=true;const pending=api.push({isCurrent:()=>active});active=false;await assert.rejects(pending,/cancelled/);assert.equal(state.writes,0);active=true;const data=await api.push({isCurrent:()=>active});active=false;assert.throws(()=>api.accept(data),/cancelled/);assert.equal(storage.has('cp_sync_base_user'),false);});
test('unsubscribe also cancels a subscription still waiting for authentication',async()=>{const {api,state}=setup();const pending=api.subscribe(()=>{});api.unsubscribe();await pending;assert.notEqual(state.subscribed,true);});

test('the library is committed only after scheduled media uploads succeed',async()=>{
 const {api,state,storage,context}=setup();storage.set('cp_service',JSON.stringify([{id:'m',type:'media',title:'Video',slides:[{text:'',label:'Video',media:{id:'media-a',kind:'video',fit:'contain',dim:0,muted:true,loop:false}}]}]));
 let fail=true,uploads=0;context.window.KOGGMediaSync={create:()=>({publish:async data=>{uploads++;if(fail)throw Error('storage offline');return {...data,mediaAssets:{}};}})};
 await assert.rejects(api.push(),/storage offline/);assert.equal(state.writes,0);assert.equal(storage.has('cp_sync_stamp_user'),false);fail=false;await api.push();assert.equal(state.writes,1);assert.equal(uploads,2);
});
test('media preparation is lazy and cannot operate under a different library owner',async()=>{
 const {api,state,context}=setup();let called=0;context.window.KOGGMediaSync={create:()=>({prepare:async()=>{called++;return {ready:1,total:1};}})};
 assert.deepEqual(JSON.parse(JSON.stringify(await api.prepareMedia({service:[]}))),{ready:0,total:0});assert.equal(called,0);
 const wrong=setup({owner:'different'});await assert.rejects(wrong.api.prepareMedia({service:[]}),/different account/);
});

test('first sign-in replaces untouched factory themes with the saved cloud theme',async()=>{
 const remote={...payload([]),themes:[{...theme,name:'Church blue',bg:'#123456'}]};
 const {api,context,state}=setup({remote:{data:remote,updated_at:'saved'}});
 context.window.KOGG_DEFAULT_THEMES=[theme];
 const merged=await api.pull();assert.equal(merged.themes[0].name,'Church blue');assert.equal(state.writes,0);
});
test('first sign-in still protects local theme edits and seeds themes for an empty cloud',async()=>{
 const remote={...payload([]),themes:[{...theme,name:'Remote edit'}]};
 const f=setup({remote:{data:remote,updated_at:'saved'}});f.context.window.KOGG_DEFAULT_THEMES=[theme];
 f.storage.set('cp_themes',JSON.stringify([{...theme,name:'Local edit'}]));
 await assert.rejects(f.api.push(),/conflict in themes/);assert.equal(f.state.writes,0);
 const fresh=setup();fresh.context.window.KOGG_DEFAULT_THEMES=[theme];assert.equal((await fresh.api.push()).themes[0].name,'Black');
});
