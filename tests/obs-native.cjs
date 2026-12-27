/* Run after plugins/obs-kogg/build.py. Exercises the compiled C server, not a JS copy. */
const test=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),readline=require('node:readline');
const {create}=require('../js/obs-connect.js');
const exe=path.resolve('work/obs-build/kogg-test-server.exe');
test('native OBS transport: pairing, assets, leases, revocation and restart',{skip:process.platform!=='win32'||!fs.existsSync(exe)},async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'kogg-obs-test-')),root=path.join(tmp,'renderer');fs.mkdirSync(root);fs.writeFileSync(path.join(root,'files.txt'),'display.html\n');fs.writeFileSync(path.join(root,'display.html'),'<h1>Offline renderer</h1>');const config=path.join(tmp,'connection.json'),origin='https://kogg-presenter.pages.dev',base='http://127.0.0.1:18767';let child,closed,lines;
 async function start(){
  const obsBin=process.env.KOGG_OBS_BIN||'C:\\Program Files\\obs-studio\\bin\\64bit';
  child=spawn(exe,[root,config],{env:{...process.env,PATH:obsBin+path.delimiter+process.env.PATH},stdio:['pipe','pipe','pipe']});
  let stderr='',spawnError;
  child.on('error',error=>{spawnError=error;});
  child.stdin.on('error',()=>{}); // The process can exit before the quit command reaches it.
  child.stderr.setEncoding('utf8').on('data',text=>{stderr+=text;});
  closed=new Promise(resolve=>child.once('close',resolve));
  lines=readline.createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const first=await lines.next();
  if(first.done){
   const code=await closed;
   throw Error(`OBS harness could not start (exit ${code}). Check the OBS runtime in ${obsBin}. ${stderr.trim()}`,{cause:spawnError});
  }
  return JSON.parse(first.value);
 }
 async function stop(){if(child.exitCode===null&&child.signalCode===null)child.stdin.end('q\n');await closed;}
 async function request(p,{token,client='1'.repeat(32),body,extra={},site=origin}={}){
  try{return await fetch(base+p,{method:body===undefined?'GET':'POST',headers:{Origin:site,...(token?{Authorization:'Bearer '+token,'X-Kogg-Client':client}:{}),...(body===undefined?{}:{'Content-Type':'application/json'}),...extra},body:body===undefined?undefined:JSON.stringify(body)});}
  catch(error){throw new Error(`OBS test request failed at ${p}`,{cause:error});}
 }
 try{let initial=await start();assert.equal((await request('/v1/status')).status,200);assert.equal((await request('/v1/status',{site:'https://evil.example'})).status,403);assert.equal((await request('/display.html')).status,200);assert.equal((await request('/connection.json')).status,404);assert.equal((await request('/%2e%2e/connection.json')).status,404);
  const approval={id:'a'.repeat(32)},other={id:'b'.repeat(32)};
  assert.equal((await request('/v1/approve',{body:approval})).status,404);
  child.stdin.write('s\n');await lines.next();
  const preflight=await fetch(base+'/v1/approve',{method:'OPTIONS',headers:{Origin:'https://evil.example','Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});
  assert.equal(preflight.status,403);
  assert.equal((await request('/v1/approve',{body:approval})).status,202);
  assert.equal((await request('/v1/approve/status',{body:approval})).status,202);
  assert.equal((await request('/v1/approve',{body:other})).status,409);
  assert.equal((await request('/v1/approve/status',{body:other})).status,410);
  assert.equal((await request('/v1/approve/status',{body:approval,site:'http://127.0.0.1:8768'})).status,410);
  child.stdin.write('a\n');await lines.next();
  let approved;
  for(let i=0;i<50;i++){
   approved=await request('/v1/approve/status',{body:approval});
   if(approved.status!==202)break;
   await new Promise(resolve=>setTimeout(resolve,20));
  }
  assert.equal(approved.status,200);
  const approvedToken=(await approved.json()).token;
  assert.match(approvedToken,/^[a-f0-9]{64}$/);
  assert.equal((await request('/v1/approve/status',{body:approval})).status,410);
  assert.equal((await request('/v1/pair',{body:{code:'wrong'}})).status,403);const paired=await request('/v1/pair',{body:{code:initial.code}});assert.equal(paired.status,200);const {token}=await paired.json();assert.equal(token,approvedToken);assert.equal((await request('/v1/pair',{body:{code:initial.code}})).status,403);
  child.stdin.write('p\n');assert.match(JSON.parse((await lines.next()).value).code,/Copy pairing code/);
  child.stdin.write('n\n');assert.match(JSON.parse((await lines.next()).value).code,/^[a-f0-9]{8}$/);
  assert.equal((await request('/v1/state')).status,401);assert.equal((await request('/v1/claim',{token,body:{}})).status,200);assert.equal((await request('/v1/claim',{token,client:'2'.repeat(32),body:{}})).status,409);
  const snapshot={live:{mode:'normal',slides:[{text:'Light'}]},themes:[{id:'t1'}],settings:{},assets:{}};assert.equal((await request('/v1/state',{token,body:snapshot})).status,200);assert.equal((await request('/v1/state',{token})).status,401);const output=await (await request('/v1/state',{token:initial.reader})).json();assert.deepEqual(output.snapshot,snapshot);assert.equal((await (await request('/v1/state?since='+output.revision,{token:initial.reader})).json()).unchanged,true);
  const monitor=await (await request('/v1/status')).json();
  assert.equal(monitor.controlDock,true);
  assert.match(initial.dock,/^[0-9a-f]{64}$/);
  assert.notEqual(initial.dock,token);assert.notEqual(initial.dock,initial.reader);
  const control=(body,site=base,key=initial.dock)=>request('/v1/dock',{site,token:key,body});
  const desk=body=>request('/v1/desk',{token,body});
  assert.notEqual((await control({},origin)).status,200);
  assert.notEqual((await control({},base,initial.reader)).status,200);
  assert.equal((await (await control({})).json()).waiting,true);
  assert.equal((await (await desk({state:{title:'First'}})).json()).active,true);
  const action={id:'f'.repeat(32),action:'next'};
  assert.equal((await (await control(action)).json()).state.title,'First');
  assert.equal((await control(action)).status,409);
  assert.deepEqual(await (await desk({state:{title:'First'}})).json(),action);
  assert.deepEqual(await (await desk({state:{title:'Next'}})).json(),{active:true});
  assert.equal((await request('/v1/dock',{site:base,client:'2'.repeat(32),token:initial.dock,body:{}})).status,409);
  assert.equal(monitor.nativeDock,false);
  async function openLive(){
   child.stdin.write('l\n');
   const url=new URL(JSON.parse((await lines.next()).value).url);
   assert.equal(url.origin,base);assert.equal(url.pathname,'/dock.html');assert.equal(url.search,'');
   const key=url.hash.slice(1);
   assert.match(key,/^[0-9a-f]{64}$/);
   assert.ok(![initial.dock,initial.reader,token].includes(key));
   assert.equal(fs.readFileSync(config,'utf8').includes(key),false);
   const status=await (await request('/v1/status')).json();
   assert.equal(status.nativeDock,true);
   assert.equal(JSON.stringify(status).includes(key),false);
   return key;
  }
  const live=await openLive(),fromPanel=(key,body={},site=base)=>request('/v1/dock',{site,client:'3'.repeat(32),token:key,body});
  assert.notEqual((await fromPanel(live,{},origin)).status,200);
  assert.equal((await request('/v1/claim',{token:live,body:{}})).status,401);
  assert.equal((await (await fromPanel(live)).json()).waiting,true);
  assert.equal((await control({})).status,409);
  await desk({state:{title:'Native'}});
  assert.equal((await (await fromPanel(live,action)).json()).state.title,'Native');
  child.stdin.write('c\n');await lines.next();
  assert.equal((await fromPanel(live)).status,401);
  assert.deepEqual(await (await desk({state:{title:'Closed'}})).json(),{active:false});
  const fresh=await openLive();
  assert.ok(fresh!==live);
  assert.equal((await fromPanel(live)).status,401);
  assert.equal((await fromPanel(fresh)).status,200);
  assert.equal(monitor.connected,true);assert.equal(monitor.revision,output.revision);
  assert.doesNotMatch(JSON.stringify(monitor),/Light|token|snapshot/);
  await new Promise(resolve=>setTimeout(resolve,10250));
  const expired=await (await request('/v1/state?since='+output.revision,{token:initial.reader})).json();
  assert.deepEqual(expired.snapshot,{});
  assert.ok(expired.revision>output.revision);
  assert.equal((await request('/v1/state',{token,body:{live:{}}})).status,400);assert.equal((await request('/v1/disconnect',{token,body:{}})).status,200);assert.deepEqual((await (await request('/v1/state',{token:initial.reader})).json()).snapshot,{});
  const saved=new Map();
  const operator=create({
   crypto:require('node:crypto').webcrypto,
   storage:{getItem:key=>saved.get(key),setItem:(key,value)=>saved.set(key,value)},
   snapshot:async()=>snapshot,
   fetch:(url,options)=>fetch(base+new URL(url).pathname,{...options,headers:{...options.headers,Origin:origin}}),
   onStatus:({message})=>{if(message==='Approve the first connection in OBS.')child.stdin.write('a\n');},
  });
  try{
   await operator.output();
   assert.equal(operator.status().connected,true);
   assert.deepEqual((await (await request('/v1/state',{token:initial.reader})).json()).snapshot,snapshot);
  }finally{await operator.disconnect();}
  await lines.next();
  assert.equal((await fromPanel(fresh)).status,409);
  await stop();initial=await start();assert.equal((await request('/v1/claim',{token,body:{}})).status,200,'saved pairing survives OBS restart');const beforeRevoke=await openLive();child.stdin.write('r\n');await lines.next();assert.equal((await fromPanel(beforeRevoke)).status,401);assert.equal((await request('/v1/claim',{token,body:{}})).status,401,'revocation invalidates saved browser');
 }finally{if(child&&child.exitCode===null)await stop();fs.rmSync(tmp,{recursive:true,force:true});}
});
