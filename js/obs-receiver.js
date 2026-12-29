/* Bundled native-plugin renderer. No account, network CDN or operator storage. */
(()=>{'use strict';
 if(!new URLSearchParams(location.search).has('obsconnect'))return;
 const vmix=new URLSearchParams(location.search).has('vmix')&&location.hostname==='127.0.0.1';
 const token=location.hash.slice(1);if(!vmix&&!/^[a-f0-9]{64}$/.test(token))return;
 const idle={mode:'blank',slides:[],index:0,outputLayout:'full-transparent'};
 let revision=-1,ended=false,interrupted=0;
 function apply(data){
  window.KOGGOBSState={live:data.live||idle,settings:data.settings||{}};
  publishedThemes=Array.isArray(data.themes)&&data.themes.length?data.themes:null;
  bgCache.clear();for(const [id,image]of Object.entries(data.assets||{})){if(typeof image==='string'&&/^data:image\/(png|jpeg|webp|gif);base64,/.test(image))bgCache.set(id,image);}
  const media=data.live?.slides?.[0]?.media;
  let blob=null;
  if(media&&typeof data.mediaData==='string'&&/^data:(image\/(png|jpeg|webp|gif)|video\/(mp4|webm|ogg));base64,/.test(data.mediaData)){
   const [meta,raw]=data.mediaData.split(',');
   blob=new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:meta.slice(5,-7)});
  }
  window.KOGGAssets={get:async id=>media?.id===id?blob:bgCache.get(id)};
  render(window.KOGGOBSState.live);
 }
 async function poll(){const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000);try{
  const response=await fetch('/v1/state?since='+revision,{headers:{Authorization:'Bearer '+token},signal:controller.signal,cache:'no-store'});
  if(!response.ok)throw new Error('Waiting for OBS');const packet=await response.json();
  if(!packet.unchanged){apply(packet.snapshot||{});revision=packet.revision;}
  interrupted=0;
 }catch{
  if(++interrupted>=4&&revision!==-1){revision=-1;apply({});}
 }finally{clearTimeout(timeout);if(!ended)setTimeout(poll,interrupted?500:150);}}
 if(vmix){
  const events=new EventSource('/events');let watchdog;
  function beat(){clearTimeout(watchdog);watchdog=setTimeout(()=>apply({}),5000);}
  events.addEventListener('pulse',beat);
  events.addEventListener('clear',()=>{apply({});beat();});
  events.onmessage=e=>{try{apply(JSON.parse(e.data));beat();}catch{apply({});}};
  events.onerror=()=>apply({});
  window.addEventListener('pagehide',()=>{events.close();clearTimeout(watchdog);apply({});});
 }else{window.addEventListener('pagehide',()=>{ended=true;});poll();}
})();
