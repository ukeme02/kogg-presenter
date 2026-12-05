const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const files=new Map();
function file(path){if(!files.has(path))files.set(path,fs.readFileSync(path));return files.get(path);}
function worker(compression=false){
 const handlers={},stores=new Map(),calls=[],messages=[],responses=new Map();
 let offline=false,matches=0,activeFetches=0,peakFetches=0;
 const caches={
  async open(name){
   if(!stores.has(name))stores.set(name,new Map());
   const map=stores.get(name);
   return {
    async match(key){matches++;return map.get(typeof key==='string'?key:key.url)?.clone();},
    async put(key,response){
     if(compression)response=new Response(await response.arrayBuffer(),{status:response.status,headers:response.headers});
     map.set(typeof key==='string'?key:key.url,response);
    }
   };
  },
  async keys(){return [...stores.keys()];},
  async delete(name){return stores.delete(name);}
 };
 const c=vm.createContext({crypto:require('node:crypto').webcrypto,Uint8Array,URL,Response,Promise,
  ...(compression?{CompressionStream,DecompressionStream}:{}),
  location:{href:'https://example.test/app/sw.js',origin:'https://example.test'},caches,
  async fetch(input){
   if(offline)throw new Error('offline');
   const url=typeof input==='string'?input:input.url;
   calls.push(url);activeFetches++;peakFetches=Math.max(peakFetches,activeFetches);
   await Promise.resolve();
   activeFetches--;
   const path=new URL(url).pathname.slice('/app/'.length)||'index.html';
   const response=new Response(responses.get(path)??file(path),{status:200});
   if(url.endsWith('display.html'))Object.defineProperty(response,'redirected',{value:true});
   return response;
  },
  self:{addEventListener:(name,fn)=>handlers[name]=fn,clients:{matchAll:async()=>[{postMessage:message=>messages.push(message)}],claim:async()=>{}},skipWaiting:async()=>{}}
 });
 vm.runInContext(fs.readFileSync('sw.js','utf8'),c);
 return {
  get cacheReads(){return matches;},get peakFetches(){return peakFetches;},
  hashes:vm.runInContext('ASSET_HASHES',c),handlers,stores,calls,messages,caches,responses,
  setOffline(){offline=true;},
  async install(){let promise;handlers.install({waitUntil:p=>promise=p});await promise;},
  async fetch(path){let promise;handlers.fetch({request:{url:'https://example.test/app/'+path,method:'GET'},respondWith:p=>promise=p});return promise;}
 };
}
test('Base prepares the four specified Bibles and the Strong’s lexicon',async()=>{const w=worker();await w.install();for(const file of ['kjv.json','bsb.json','kjvs.json','ibibio.json','strongs.json','hymns.json'])assert(w.calls.some(u=>u.endsWith('/data/'+file)),file);for(const file of ['asv.json','web.json'])assert(!w.calls.some(u=>u.endsWith(file)),file);assert(w.messages.at(-1).ready);});
test('offline display and rehearsal work at both HTML and canonical page addresses',async()=>{
 const w=worker();await w.install();w.setOffline();
 for(const page of ['display','try'])for(const path of [page+'.html',page]){
  const response=await w.fetch(path);
  assert.equal(response.status,200);
  assert.equal(response.redirected,false);
  assert.equal(await response.text(),file(page+'.html').toString());
 }
});

test('a prepared update activates when the operator explicitly applies it',async()=>{
 const w=worker();
 await w.install();
 let applied;
 w.handlers.message({data:{type:'activate-update'},waitUntil:promise=>{applied=promise;}});
 assert.ok(applied);
 await applied;
});
test('cached Bible reopening performs no network download',async()=>{const w=worker();await w.install();const count=w.calls.length;const response=await w.fetch('data/kjv.json');assert.equal(response.status,200);assert.equal(w.calls.length,count);});

test('offline Base text is smaller at rest and returns the exact release bytes, including after an upgrade',async()=>{
 const w=worker(true),path='data/kjv.json',key='https://example.test/app/'+path,bytes=file(path);
 const old=await w.caches.open('kogg-presenter-v167');
 await old.put(key,new Response(bytes));
 await w.install();w.setOffline();
 assert.ok(!w.calls.includes(key),'verified earlier content was reused');
 const raw=[...w.stores.entries()].at(-1)[1].get(key).clone();
 assert.equal(raw.headers.get('X-Kogg-Offline-Encoding'),'gzip');
 assert.ok((await raw.arrayBuffer()).byteLength<bytes.byteLength*0.5);
 const response=await w.fetch(path);
 assert.equal(response.headers.get('X-Kogg-Offline-Encoding'),null);
 assert.match(response.headers.get('Content-Type'),/^application\/json/);
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),bytes);
});

test('Ibibio is available offline immediately after Base preparation',async()=>{
 const w=worker();await w.install();w.setOffline();const before=w.calls.length;
 assert.equal((await w.fetch('data/ibibio.json')).status,200);assert.equal(w.calls.length,before);
 const data=JSON.parse(fs.readFileSync('data/ibibio.json','utf8'));
 assert.equal(data.books.length,66);assert.equal(data.books.reduce((n,b)=>n+b.chapters.length,0),1189);
 assert.equal(data.metadata.license,'CC BY-SA 4.0');
});

test('eBible packs stay out of Base and each selected pack reopens offline',async()=>{
 const w=worker();await w.install();const packs=['yoruba','hausa','igbo','msb','efik-nt'];
 for(const p of packs)assert.ok(!w.calls.some(u=>u.endsWith('/data/'+p+'.json')));
 for(const p of packs)assert.equal((await w.fetch('data/'+p+'.json')).status,200);
 w.setOffline();const before=w.calls.length;
 for(const p of packs)assert.equal((await w.fetch('data/'+p+'.json')).status,200);
 assert.equal(w.calls.length,before);
});

test('release upgrades preserve optional eBible packs already downloaded',async()=>{
 const w=worker(),old=await w.caches.open('kogg-presenter-v132');
 for(const p of ['yoruba','hausa','igbo','msb','efik-nt'])await old.put('https://example.test/app/data/'+p+'.json',new Response(file('data/'+p+'.json')));
 await old.put('https://example.test/app/__asset_hashes__',new Response(JSON.stringify({verified:true,hashes:w.hashes})));
 await w.install();w.setOffline();
 for(const p of ['yoruba','hausa','igbo','msb','efik-nt']){
  const path='data/'+p+'.json';
  assert.ok(!w.calls.some(url=>url.endsWith(path)));
  assert.equal(await(await w.fetch(path)).text(),file(path).toString());
 }
});
test('incomplete initial preparation never reports ready',async()=>{const w=worker();w.setOffline();await assert.rejects(w.install());assert(w.messages.every(m=>m.ready===false));assert(w.messages.some(m=>m.error));});

test('a cache upgrade retains a downloaded hymn expansion for offline use',async()=>{
 const w=worker();const old=await w.caches.open('kogg-presenter-v31');
 await old.put('https://example.test/app/data/hymns-extra.json',new Response(file('data/hymns-extra.json')));
 await old.put('https://example.test/app/__asset_hashes__',new Response(JSON.stringify(w.hashes)));
 await w.install();w.setOffline();
 assert.equal(await (await w.fetch('data/hymns-extra.json')).text(),file('data/hymns-extra.json').toString());
});

test('online lyric API responses bypass offline cache interception',async()=>{
 const w=worker();await w.install();assert.equal(await w.fetch('api/lyrics?action=search&q=test'),undefined);
});
test('the app shell answers from cache online and offline — never network-first',async()=>{
 const w=worker();await w.install();
 const online=await w.fetch('index.html');assert.equal(await online.text(),file('index.html').toString());
 w.setOffline();
 const shell=await w.fetch('js/app.js');assert.equal(await shell.text(),file('js/app.js').toString());
 const page=await w.fetch('index.html');assert.equal(await page.text(),file('index.html').toString());
});
test('upgrade verifies legacy cache bytes even if its unchecked manifest matched',async()=>{
 const w=worker(),old=await w.caches.open('kogg-presenter-v97');
 await old.put('https://example.test/app/js/app.js',new Response('OLD APP'));
 await old.put('https://example.test/app/data/kjv.json',new Response('OLD CORRUPTION'));
 await old.put('https://example.test/app/data/bsb.json',new Response(file('data/bsb.json')));
 await old.put('https://example.test/app/data/asv.json',new Response('OLD OPTIONAL'));
 await old.put('https://example.test/app/__asset_hashes__',new Response(JSON.stringify(w.hashes)));
 await w.install();
 for(const path of ['/js/app.js','/data/kjv.json','/data/asv.json'])assert(w.calls.some(url=>url.endsWith(path)));
 assert(!w.calls.some(url=>url.endsWith('/data/bsb.json')));
 w.setOffline();
 assert.equal(await(await w.fetch('js/app.js')).text(),file('js/app.js').toString());
 assert.equal(await(await w.fetch('data/kjv.json')).text(),file('data/kjv.json').toString());
});

test('a mixed release with a successful HTTP status never reports ready',async()=>{
 const w=worker(),path='js/app.js';
 w.responses.set(path,'<html>Deployment is still switching</html>');
 await assert.rejects(w.install(),/Could not verify/);
 assert(w.messages.every(message=>!message.ready));
 assert.equal((await w.fetch(path)).status,503);
 w.responses.delete(path);
 await w.install();
 assert.equal(w.messages.at(-1).ready,true);
 assert.equal(await(await w.fetch(path)).text(),file(path).toString());
});
test('asset manifest describes current deployed file content',()=>{const w=worker(),crypto=require('node:crypto');for(const [asset,hash] of Object.entries(w.hashes)){const path=asset==='./'?'index.html':asset;assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path)).digest('hex'),hash,asset);}assert.ok(Object.keys(w.hashes).length>40);});
test('cached text has canonical line endings so Git release archives preserve its integrity',()=>{
 const w=worker();
 for(const asset of Object.keys(w.hashes)){
  const file=asset==='./'?'index.html':asset;
  if(/\.(?:html|js|css|json|txt|svg|webmanifest)$/.test(file))
   assert.ok(!fs.readFileSync(file).includes(Buffer.from('\r\n')), 'Noncanonical cache asset: '+file);
 }
});


test('offline preparation scans the cache once and bounds simultaneous downloads',async()=>{
 const w=worker();await w.install();const final=w.messages.at(-1);
 assert.equal(final.ready,true);assert.ok(w.cacheReads<=final.total*2,'cache work should grow linearly with core assets');
 assert.ok(w.peakFetches<=6);assert.ok(w.peakFetches>1);
 assert.ok(w.messages.every((m,i)=>!i||m.done>=w.messages[i-1].done));
});
