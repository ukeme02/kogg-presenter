/* Mixed service playback uses the same output and remote navigation as every deck. */
(()=>{'use strict';
 let checkRun=0,relinkTarget=null,transfer=null,prepareTimer=null,preparedSignature='';
 const missing=new Set();
 let order=null,bookmark=null;
 // A temporary detour stores only the cue ID and offset, never a second copy of a song.
 function remember(previous){
  const frames=previous.serviceFrames,i=previous.index,id=frames?.[i]?.itemId;
  const item=id&&service.find(entry=>entry.id===id);
  if(!item){bookmark=null;return;}
  let start=i;
  while(start>0&&frames[start-1]?.itemId===id)start--;
  bookmark={id,offset:i-start,slides:new WeakSet([item.slides])};
 }
 function resumeTarget(){
  if(!bookmark)return -1;
  return service.findIndex(item=>item.id===bookmark.id&&bookmark.slides.has(item.slides)&&item.slides[bookmark.offset]);
 }
 function showBookmark(){
  if(live.serviceFrames)bookmark=null;
  const target=resumeTarget();
  $('serviceReturn').hidden=target<0;
  if(target<0){
   $('serviceBookmark').textContent='';
   bookmark=null;
   return;
  }
  $('serviceBookmark').textContent=service[target].title+' · slide '+(bookmark.offset+1);
 }
 $('serviceResume').onclick=()=>{
  const target=resumeTarget();
  if(target<0)return showBookmark();
  presentServiceItems(service,target,bookmark.offset);
 };
 $('serviceJump').onclick=()=>$('serviceState').scrollIntoView({block:'center'});
 $('serviceBack').onclick=()=>$('serviceCount').scrollIntoView({block:'center'});
 function warn(text){
  $('serviceWarning').hidden=!text;
  $('serviceWarning').textContent=text;
 }
 async function verify(file){
  let ready=false;
  try{ready=!!file?.id&&(await KOGGAssets.get(file.id)) instanceof Blob;}catch{}
  if(ready)missing.delete(file.id);else if(file?.id)missing.add(file.id);
  return ready;
 }
 function cue(){
  const frames=live.serviceFrames,slides=live.slides||[],i=live.index;
  const active=frames?.[i]?.itemId;
  const next=slides[i+1],visible=!!active&&live.mode==='normal';
  $('serviceUpcoming').hidden=!visible||!next;
  $('serviceSnapshot').hidden=true;
  $('serviceSkip').hidden=true;
  if(!visible)return;
  if(order?.frames!==frames){
   const sequence=[],starts=[];
   for(let n=0;n<frames.length;n++){
    if(n===0||frames[n].itemId!==frames[n-1].itemId){
     sequence.push(frames[n].itemId);starts.push(n);
    }
   }
   order={frames,sequence,starts};
  }
  $('serviceSnapshot').hidden=service.length===order.sequence.length&&service.every((item,n)=>item.id===order.sequence[n]);
  if(!next)return;
  const missingNext=!!next.media&&missing.has(next.media.id);
  const following=service.find(item=>item.id===frames[i+1]?.itemId);
  const label=next.label||next.media?.name||'Slide '+(i+2);
  $('serviceNextTitle').textContent=following?.title&&following.title!==label?following.title+' · '+label:label;
  $('serviceNextText').textContent=missingNext?'File missing · relink before playing':
    next.media?(next.media.kind==='video'?'Video':'Image'):next.scriptureRef?.translation&&!next.text?
    'Online passage':stripStrongs(next.text||'').replace(/\s+/g,' ').slice(0,110);
  $('serviceUpcoming').dataset.missing=String(missingNext);
  const target=order.starts.find(n=>n>i+(missingNext?1:0));
  const button=$('serviceSkip');
  if(target!=null&&target>i+1){
   button.hidden=false;
   button.textContent=missingNext?'Skip missing':'Next item';
   button.title='Go live with '+(slides[target]?.label||'slide '+(target+1));
   button.onclick=()=>{if(live.serviceFrames===frames&&live.index===i)showLiveSlide(target);};
  }
 }
 function renderLive(){
  const slide=live.slides?.[live.index],normal=live.mode==='normal',video=normal&&slide?.media?.kind==='video';
  $('serviceNow').textContent=normal&&slide?`${live.index+1} / ${live.slides.length} · ${slide.label||live.title||'Live output'}`:live.mode==='blank'?'Output is blank':'Logo is on Output';
  $('serviceState').textContent=live.mode==='blank'?'Blank':live.mode==='logo'?'Logo':live.mode==='countdown'?'Countdown':slide?'Live':'Standby';
  $('serviceState').dataset.active=String(!!(normal&&slide));
  $('serviceBlank').textContent=live.mode==='blank'?'Resume':'Blank';
  if(live.mode==='countdown')$('serviceNow').textContent='Countdown on output';
  if(!live.serviceFrames)order=null;
  showBookmark();
  cue();
  if(normal&&!slide)$('serviceNow').textContent='Select a service item to begin.';
  $('servicePrev').disabled=!normal||!slide||(!live.scripture&&live.index<=0);
  $('serviceNext').disabled=!normal||!slide||(!live.scripture&&live.index>=live.slides.length-1);
  $('serviceVideoControls').hidden=!video;
  $('serviceVideoPlay').disabled=!video||!!live.mediaControl?.playing;
  $('serviceVideoPause').disabled=!video||!live.mediaControl?.playing;
  const box=$('serviceLivePreview');applyOutputLook(box);
  projectorPreview(box,normal&&slide?esc(stripStrongs(slide.text)):'',normal?slide:null);
  const active=normal?live.serviceFrames?.[live.index]?.itemId:null;
  for(const row of $('serviceList').children)row.classList.toggle('is-live',row.dataset.id===active);
 }
 async function checkFiles(){
  const run=++checkRun;
  const entries=new Map(service.map(item=>[item.id,item]));
  const cloudFiles=LS.get('cp_media_cloud',{});
  const files=new Map();
  missing.clear();
  for(const row of $('serviceList').children){
   const item=entries.get(row.dataset.id),file=item?.slides?.[0]?.media;
   if(!file||!row.querySelector('[data-media-status]'))continue;
   const status=row.querySelector('[data-media-status]');status.textContent='Checking file…';
   if(!files.has(file.id))files.set(file.id,verify(file));
   const ready=await files.get(file.id);
   if(run!==checkRun)return;
   const cloud=!!cloudFiles[file.id];status.textContent=ready?(cloud?'Cloud saved · ready here':'Ready here · not cloud saved'):(cloud?'Cloud saved · download needed':'File missing on this device');
   const relink=row.querySelector('[data-act="relink"]');
   if(relink)relink.hidden=ready;
   status.dataset.missing=String(!ready);
  }
  if(run===checkRun&&activeDeck==='service')cue();
 }
 function progress(event){const percent=event.total?' · '+Math.round(event.done/event.total*100)+'%':'';$('serviceCloudStatus').textContent=(event.phase==='upload'?'Uploading ':event.phase==='download'?'Downloading ':'Checking ')+(event.name||'media')+percent;}
 function cancelTransfer(){clearTimeout(prepareTimer);transfer?.abort();transfer=null;preparedSignature='';}
 function signature(){return JSON.stringify([window._koggUser?.id,service.flatMap(i=>i.slides.filter(s=>s.media).map(s=>s.media.id)),LS.get('cp_media_cloud',{})]);}
 function queuePrepare(){clearTimeout(prepareTimer);if(cloudEnabled()&&window._koggUser&&navigator.onLine&&preparedSignature!==signature())prepareTimer=setTimeout(prepare,300);}
 async function prepare(){
  clearTimeout(prepareTimer);
  if(!cloudEnabled()||!window._koggUser||!navigator.onLine){checkFiles();return;}
  const expected=signature();if(preparedSignature===expected)return;
  transfer?.abort();const controller=new AbortController();transfer=controller;const ticket=cloudTicket(),current=()=>transfer===controller&&ticket()&&signature()===expected;
  try{const result=await window.KOGGSync.prepareMedia({service:JSON.parse(JSON.stringify(service)),mediaAssets:LS.get('cp_media_cloud',{})},{isCurrent:current,signal:controller.signal,onProgress:progress});if(!current())return;preparedSignature=expected;$('serviceCloudStatus').textContent=result.total?'Ready offline here · '+result.ready+' / '+result.total+' media files':'No media files in this service.';checkFiles();renderPreview();}
  catch(error){if(current()&&error.name!=='AbortError')$('serviceCloudStatus').textContent=error.message;}
  finally{if(transfer===controller)transfer=null;}
 }
 $('serviceSyncMedia').onclick=async()=>{if(!cloudEnabled()||!window._koggUser){$('serviceCloudStatus').textContent='Choose Sync and sign in to save or download private service media.';return;}if(!navigator.onLine){$('serviceCloudStatus').textContent='Connect to the internet to sync. Files already prepared here still work offline.';return;}preparedSignature='';if(!syncInFlight)await runCloud('push');else $('serviceCloudStatus').textContent='Sync is already running. Wait for it to finish.';};
 window.addEventListener('offline',cancelTransfer);
 function relink(item){relinkTarget={id:item.id,media:{...item.slides[0].media}};$('serviceMediaFile').click();}
 $('serviceMediaFile').addEventListener('change',async()=>{
  const input=$('serviceMediaFile'),file=input.files?.[0],target=relinkTarget;input.value='';relinkTarget=null;if(!file||!target)return;
  try{
   if(KOGGMedia.validate(file)!==target.media.kind)throw Error('Choose the same kind of file: '+target.media.kind+'.');
   if(!service.some(x=>x.id===target.id&&x.slides?.[0]?.media?.id===target.media.id))throw Error('The service changed. Select Relink again.');
   if(!await KOGGAssets.put(target.media.id,file))throw Error('Could not save the file. Check device storage.');
   warn('');
   $('serviceStatus').textContent='File linked on this device. Start the item when ready; Output has not changed.';
   preparedSignature='';markDirty();checkFiles();
  }catch(error){$('serviceStatus').textContent=error.message;}
 });
 $('servicePrev').onclick=()=>prev();$('serviceNext').onclick=()=>next();
 $('serviceBlank').onclick=()=>pushLive({mode:live.mode==='blank'?'normal':'blank'});
 for(const [id,action] of [['serviceVideoPlay','play'],['serviceVideoPause','pause'],['serviceVideoRestart','restart']])$(id).onclick=()=>controlLiveVideo(action);
 window.KOGGServiceMedia={renderLive,verify,warn,remember,checkFiles,relink,prepare,queuePrepare,cancelTransfer,progress};renderService();
})();
