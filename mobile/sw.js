/* The phone preloads KJV, BSB and hymns. User-selected editions use the shared offline library. */
const CACHE='kogg-mobile-16a5bf1b242a5e08';
const FILES=['../js/release-check.js','../js/offline-editions.js','../js/offline-bibles.js','../css/offline-bibles.css','../js/bible-downloads.js','./','./index.html','./phone.webmanifest','./phone.css','./phone.js','./screen.js','./speech.js','./pair.js','./cast.js','./companion.js',
 '../cloud-remote.html','../css/remote.css','../js/cloud-remote-session.js','../js/remote-workspace.js','../js/remote-tools.js','../js/cloud-remote.js','../js/vendor/jsqr.js',
 '../icons/icon-192.png','../icons/icon-512.png','../icons/apple-touch-icon.png','../icons/icon-maskable-512.png',
 '../fonts/NunitoSans-Variable.woff2','../js/scripture-tools.js','../js/lyrics.js','../js/lyrics-sources.js','../js/cloud-transport.js','../js/supabase-config.js',
 '../js/vendor/supabase.min.js','../data/kjv.json','../data/bsb.json','../data/hymns.json','../data/bible-sources.txt','../data/hymnary-sources.txt'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 let i=0;
 async function next(){
  while(i<FILES.length){
   const path=FILES[i++],r=await fetch(path,{cache:'reload'});
   if(!r.ok)throw Error('Unavailable offline asset');
   if(path.endsWith('.json'))await r.clone().json();
   await cache.put(path,r);
  }
 }
 await Promise.all([next(),next()]);
})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith('kogg-mobile-')&&key!==CACHE)await caches.delete(key);
 await self.clients.claim();
})()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);
 if(e.request.method!=='GET'||u.origin!==location.origin)return;
 e.respondWith(caches.open(CACHE).then(async c=>(await c.match(e.request,{ignoreSearch:true}))||fetch(e.request)));
});
