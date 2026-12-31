/* Native OBS connection, loaded on demand or when a saved pairing resumes. */
(function(scope){'use strict';
 const BASE='http://127.0.0.1:8767',KEY='cp_obs_connection';
 // Pairing grants transport access only. Remember which layers the operator
 // actually sent during this connection, never what happened to be in storage.
 function createOutputGate(){
  let slides,graphics,special;
  function reset(){slides=new WeakSet();graphics=new WeakSet();special=null;}
  reset();
  function accept(state,patch){
   if(!patch)return;
   if(state.mode==='blank'){graphics=new WeakSet();special=null;return;}
   if((patch.slides?.length||patch.index!==undefined)&&state.slides?.length)slides.add(state.slides);
   for(const key of ['lowerThird','alert']){
    if(patch[key]?.on&&state[key]?.on)graphics.add(state[key]);
   }
   if(patch.mode&&!patch.lowerThird&&!patch.alert)special=patch.mode;
  }
  function view(state){
   const normal=state.mode==='normal'&&slides.has(state.slides);
   const other=['logo','countdown'].includes(state.mode)&&special===state.mode;
   const lowerThird=graphics.has(state.lowerThird)?state.lowerThird:{on:false};
   const alert=graphics.has(state.alert)?state.alert:{on:false};
   if(normal)return {...state,lowerThird,alert};
   const base={slides:[],index:0,lowerThird,alert,themeId:state.themeId,
    broadcast:state.broadcast,lowerThirdSettings:state.lowerThirdSettings};
   if(other)return {...base,mode:state.mode,until:state.until,outputLayout:state.outputLayout};
   const overlays=state.mode!=='blank'&&(lowerThird.on||alert.on);
   return {...base,mode:overlays?'normal':'blank',outputLayout:'full-transparent'};
  }
  return {accept,view,reset};
 }
 function create({fetch,storage,crypto,onStatus=()=>{},onReset=()=>{},snapshot,getDesk,setTimer=setTimeout,clearTimer=clearTimeout}){
  let saved={};try{saved=JSON.parse(storage.getItem(KEY))||{};}catch{}
  let token=/^[a-f0-9]{64}$/.test(saved.token||'')?saved.token:'',enabled=false,timer=null,pending=null,connecting=null,latest=0,ready=false,stopped=0;
  let pairedWith=['code','approval'].includes(saved.pairedWith)?saved.pairedWith:'',reused=false;
  // Duplicating a browser tab copies sessionStorage. A fresh page identity prevents
  // both tabs from accidentally sharing the same presentation lease.
  const randomId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
  const client=randomId();
  const save=()=>{saved={token,enabled,pairedWith};try{storage.setItem(KEY,JSON.stringify(saved));}catch{}};
  const connectionLabel=()=>{
   const method=pairedWith==='code'?'pairing code':pairedWith==='approval'?'OBS approval':'';
   return reused?(method?`Saved pairing (${method})`:'Saved pairing'):method==='pairing code'?'Pairing code':'OBS approval';
  };
  const status=(message,connected=false)=>{ready=connected;onStatus({message,connected,connection:connected?connectionLabel():''});};
  async function request(path,body,authenticated=true,timeoutMs=5000){const controller=new AbortController(),timeout=setTimer(()=>controller.abort(),timeoutMs);try{
   const response=await fetch(BASE+'/v1/'+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(authenticated?{Authorization:'Bearer '+token,'X-Kogg-Client':client}:{})},body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,cache:'no-store'});
   let data={};try{data=await response.json();}catch{}
   if(!response.ok){const e=new Error(data.message||'OBS connection failed.');e.status=response.status;throw e;}return data;
  }finally{clearTimer(timeout);}}
  function failure(error){if(error.status===426){enabled=false;save();status('Update KOGG Connect in OBS, then click Output again.');}else if(error.status===401){enabled=false;token='';pairedWith='';save();status('OBS pairing was removed. Click Output to reconnect.');}else if(error.status===409)status('Another KOGG tab is connected. Disconnect it first.');else if(error.status===413)status('This presentation exceeds the OBS transfer limit. Use a smaller background or logo, then retry.');else status('Waiting for OBS. Open OBS and allow local-network access if your browser asks. Retrying automatically.');}
  async function publish(){if(!enabled||!token)return;latest++;if(pending)return pending;const epoch=stopped;
   pending=(async()=>{let sent=-1;while(enabled&&epoch===stopped&&sent!==latest){sent=latest;const packet=await snapshot();if(!enabled||epoch!==stopped)return;if(sent!==latest)continue;await request('state',packet);if(epoch===stopped)status('Connected to OBS · latest presentation sent.',true);}})().catch(e=>{if(epoch===stopped)failure(e);}).finally(()=>{pending=null;});return pending;
  }
  // A command is consumed once by the active lease. Keep publishing state while
  // a slow Bible or song lookup is running. Blank can supersede any lookup.
  let deskEpoch=-1,deskTimer,serial=0;
  function beginDesk(epoch){
   if(!getDesk||deskEpoch===epoch)return;
   clearTimer(deskTimer);deskEpoch=epoch;
   let result,until=0,active=false,desk,lastAction=Date.now();
   const current=()=>enabled&&ready&&epoch===stopped;
   async function tick(){
    if(!current()){if(deskEpoch===epoch)deskEpoch=-1;return;}
    let delay=900;
    try{
     const job=await request('desk',{state:desk?.status(),result:Date.now()<until?result:undefined},true,2300);
     if(!current())return;
     active=job.active===true||!!job.id;
     if(active){
      if(result&&result.id===job.received)result=null;
      if(job.id)lastAction=Date.now();
      delay=Date.now()-lastAction<10000?145:360;
      desk=desk||await getDesk();
      if(!current())return;
      if(/^[0-9a-f]{32}$/.test(job.id)){
       const ticket=++serial,id=job.id;
       const valid=()=>current()&&active&&serial===ticket;
       const finish=reply=>{
        if(!valid())return;
        result={id,...reply};
        if(new TextEncoder().encode(JSON.stringify(result)).length>450000)result={id,ok:false,error:'Too many slides. Split this deck in Presenter.'};
        until=Date.now()+4000;
       };
       result=null;
       Promise.resolve().then(()=>desk.execute(job,valid)).then(data=>finish({ok:true,data}),e=>finish({ok:false,error:e.message||'Action unavailable.'}));
      }
     }else{serial++;result=null;}
    }catch{active=false;serial++;result=null;}
    if(current())deskTimer=setTimer(tick,delay);
    else if(deskEpoch===epoch)deskEpoch=-1;
   }
   tick();
  }
  let sources=false;
  async function heartbeat(alreadyClaimed=false){
   if(!enabled)return;
   const epoch=stopped;
   try{
    if(!alreadyClaimed)await request('claim',{});
    if(epoch!==stopped)return;
    const info=await request('status',undefined,false);
    if(epoch!==stopped)return;
    const changed=sources!==!!info.sources;
    sources=!!info.sources;
    if(!ready||info.hasState===false||changed){
     serial++;onReset();
     await publish();
    }
    if(epoch===stopped&&ready&&info.controlDock&&sources)beginDesk(epoch);
    if(epoch===stopped&&ready)status(sources?(info.nativeDock?'Connected to OBS · Open Docks → KOGG Live.':'Connected to OBS · '+info.sources+' source(s). Check the OBS preview.'):'Connected · add a KOGG Presenter source in OBS.',true);
   }catch(e){if(epoch===stopped)failure(e);}
   finally{if(enabled&&epoch===stopped)timer=setTimer(heartbeat,2500);}
  }
  async function requestApproval(epoch){
   const body={id:randomId()};
   await request('approve',body,false);
   if(epoch!==stopped)return;
   status('Approve the first connection in OBS.');
   for(let attempt=0;attempt<120;attempt++){
    await new Promise(resolve=>setTimer(resolve,500));
    if(epoch!==stopped)return;
    const result=await request('approve/status',body,false);
    if(result.token)return result;
   }
   throw new Error('OBS approval expired. Click Output to try again.');
  }
  function connect(code='',fromOutput=false){
   if(connecting)return connecting;
   if(fromOutput&&ready&&enabled)return publish();
   clearTimer(timer);
   const epoch=++stopped,wasEnabled=enabled;
   enabled=false;
   connecting=(async()=>{
    await pending;
    if(epoch!==stopped)return;
    if(!fromOutput||token)status('Connecting to OBS…');
    let detected=false;
    try{
     const info=await request('status',undefined,false,45000);
     if(epoch!==stopped)return;
     detected=info.plugin==='kogg-connect';
     if(!detected||info.version!==1)throw new Error('Update KOGG Connect in OBS.');
     if(info.updateRequired)throw new Error('Update KOGG Connect in OBS, then click Output again.');
     if(fromOutput&&!info.sources)throw new Error('Add KOGG Presenter in OBS Sources, then click Output again.');
     let paired,claimed=false;
     if(fromOutput&&token){
      try{await request('claim',{});claimed=true;}
      catch(e){
       if(epoch!==stopped)return;
       if(e.status===409){enabled=true;save();failure(e);timer=setTimer(heartbeat,2500);return;}
       if(e.status!==401)throw e;
       token='';pairedWith='';save();
      }
     }
     if(epoch!==stopped)return;
     if(code)paired=await request('pair',{code:code.trim().toLowerCase()},false);
     else if(!token){
      if(!info.approval)throw new Error('This OBS plugin uses a pairing code. Enter it under Stream → KOGG Connect.');
      paired=await requestApproval(epoch);
     }
     if(epoch!==stopped)return;
     if(paired){
      if(!/^[a-f0-9]{64}$/.test(paired.token||''))throw new Error('Invalid pairing response.');
      token=paired.token;
      pairedWith=code?'code':'approval';
     }
     reused=!paired;
     enabled=true;
     save();
     await heartbeat(claimed);
    }catch(e){
     if(epoch!==stopped)return;
     if(fromOutput&&!detected&&wasEnabled){enabled=true;save();failure(e);timer=setTimer(heartbeat,2500);return;}
     save();
     if(!fromOutput||detected||token)status(e.name==='TypeError'||e.name==='AbortError'?'Could not reach OBS. Open OBS and allow local-network access if prompted.':e.message);
    }
   })().finally(()=>{connecting=null;});
   return connecting;
  }
  async function disconnect(){enabled=false;stopped++;clearTimer(timer);clearTimer(deskTimer);scope.KOGGOBSDock?.reset();await pending;try{if(token)await request('disconnect',{});}catch{}save();status('Disconnected from OBS. Your pairing is remembered on this device.');}
  function stop(){enabled=false;stopped++;clearTimer(timer);clearTimer(deskTimer);scope.KOGGOBSDock?.reset();}
  function resume(){if(saved.enabled&&token){ready=false;enabled=true;reused=true;heartbeat();}}
  return {connect,output:()=>connect('',true),disconnect,publish,resume,stop,status:()=>({connected:ready,enabled}),canSend:()=>enabled&&ready&&sources};
 }
 // Only the active cue and its matching highlight are needed in a renderer.
 function currentCue(live){
  // Older installed renderers also need an explicit clear layout on Blank.
  if(live.mode==='blank')return {mode:'blank',outputLayout:'full-transparent',slides:[],index:0};
  const slide=live.mode==='normal'?live.slides?.[live.index]:null;
  const highlight=live.textHighlight;
  return {...live,serviceFrames:null,index:0,slides:slide?[slide]:[],textHighlight:slide&&highlight?.index===live.index?{...highlight,index:0}:null};
 }
 if(typeof module!=='undefined'){module.exports={create,BASE,currentCue,createOutputGate};return;}
 const statusEl=document.getElementById('obsConnectStatus');if(!statusEl)return;
 const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}};
 async function snapshotFor(current){
  // The native server requires at least one theme, even for a clear frame.
  if(current.mode==='blank')return {live:currentCue(current),themes:[{id:'clear',bg:'transparent'}],settings:{},assets:{}};
  const themes=read('cp_themes',[]),ids=new Set([current.themeId,current.broadcast?.broadcastTheme,themes[0]?.id]);
  const packet={live:currentCue(current),themes:themes.filter(t=>ids.has(t.id)),settings:window.KOGGLibrary.portableSettings(read('cp_settings',{})),assets:{}};
  for(const id of window.KOGGLibrary.assetIds(packet,false)){
   try{const image=await window.KOGGAssets?.get(id);if(image)packet.assets[id]=image;}
   catch{ /* Keep slides live if a stored image cannot be read. */ }
  }
  const media=packet.live.slides[0]?.media;
  if(media){
   const blob=await window.KOGGAssets?.get(media.id);
   if(blob instanceof Blob&&blob.size<=10*1024*1024){
    packet.mediaData=await new Promise((resolve,reject)=>{
     const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
    });
   }
  }
  return packet;
 }
 window.KOGGOutputs={createOutputGate,snapshotFor};
 let showOutputStatus=false;
 const gate=createOutputGate(),sendCurrent=document.getElementById('obsSendCurrent');
 const source=()=>window.KOGGOBSDock?.output()||live;
 const api=create({fetch:window.fetch.bind(window),storage:localStorage,crypto:window.crypto,
 onReset:()=>{gate.reset();window.KOGGOBSDock?.reset();},onStatus:s=>{
  if(sendCurrent)sendCurrent.hidden=!api.canSend()||source().mode!=='normal'||!source().slides?.length||gate.view(source()).slides.length>0;
  statusEl.textContent=s.connection?`${s.message} ${s.connection}.`:s.message;
  statusEl.dataset.connected=String(s.connected);
  document.getElementById('obsConnect').hidden=s.connected;
  document.getElementById('obsDisconnect').hidden=!s.connected&&!api.status().enabled;
  const manual=document.getElementById('obsManual');
  manual.hidden=s.connected;
  if(s.connected){
   manual.open=false;document.getElementById('obsPairCode').value='';
   document.getElementById('obsPair').disabled=true;
  }
  if(showOutputStatus)setObsOutputStatus(s.connected?`OBS ${gate.view(source()).mode==='blank'?'clear':'connected'} · ${s.connection}`:s.message);
 },getDesk:async()=>{
  if(!window.KOGGOBSDock)await loadOperatorScript('obs-desk');
  return window.KOGGOBSDock;
 },snapshot:async()=>{
  const current=gate.view(source());
  return snapshotFor(current);
 }});
 window.KOGGOBS={...api,view:gate.view,publish(patch,state){
  if(!api.canSend())return;
  if(state)gate.accept(state,patch);
  return api.publish();
 },output(){
  if(!api.status().enabled&&!/^win/i.test(navigator.userAgentData?.platform||navigator.platform||''))return;
  showOutputStatus=true;
  return api.output();
 }};
 if(sendCurrent)sendCurrent.onclick=()=>{
  const state=source();
  if(state.mode==='normal'&&state.slides?.length)window.KOGGOBS.publish({slides:state.slides},state);
 };
 window.addEventListener('pagehide',()=>api.stop());window.addEventListener('pageshow',event=>{if(event.persisted)api.resume();});api.resume();
})(typeof window!=='undefined'?window:globalThis);
