(()=>{'use strict';
 let items=[],selected='',uploadRun=0,previewRun=0;const urls=new Map(),loading=new Map();
 const current=()=>items.find(x=>x.id===selected),storage=()=>baseLyrics()?sessionStorage:localStorage,key=()=>baseLyrics()?'cp_media_session':'cp_media_device';
 const status=text=>{$('mediaStatus').textContent=text;};
 function save(nextItems=items){try{storage().setItem(key(),JSON.stringify(nextItems));return true;}catch{status('Could not save the media list. Device storage may be full.');return false;}}
 function load(){uploadRun++;try{items=JSON.parse(storage().getItem(key())||'[]').filter(x=>KOGGMedia.descriptor(x)&&typeof x.name==='string');}catch{items=[];}selected=items[0]?.id||'';render();}
 async function url(id){if(urls.has(id))return urls.get(id);if(!loading.has(id))loading.set(id,KOGGAssets.get(id).then(blob=>{if(!(blob instanceof Blob))return '';const value=URL.createObjectURL(blob);urls.set(id,value);return value;}).catch(()=>'').finally(()=>loading.delete(id)));return loading.get(id);}
 async function preview(){const token=++previewRun,item=current(),expected=selected,box=$('mediaPrivatePreview');box.querySelector('video')?.pause();box.replaceChildren();if(!item)return;const src=await url(item.id);if(selected!==expected||token!==previewRun)return;if(!src){status('This file is missing on this device. Upload it again.');return;}const element=document.createElement(item.kind==='image'?'img':'video');element.src=src;element.style.objectFit=item.fit||'contain';element.style.filter='brightness('+(1-(item.dim||0)/100)+')';if(item.kind==='video'){element.controls=true;element.muted=true;element.preload='metadata';}else element.alt=item.name;box.appendChild(element);}
 function render(){const item=current();$('mediaList').replaceChildren();for(const file of items){const button=document.createElement('button');button.textContent=(file.kind==='video'?'▶ ':'▧ ')+file.name;button.setAttribute('aria-pressed',String(selected===file.id));button.onclick=()=>{selected=file.id;render();};$('mediaList').appendChild(button);}for(const id of ['mediaAddService','mediaDisplay','mediaRemove','mediaFit','mediaDim','mediaLoop','mediaMuted'])$(id).disabled=!item;$('mediaFit').value=item?.fit||'contain';$('mediaDim').value=item?.dim||0;$('mediaLoop').checked=!!item?.loop;$('mediaMuted').checked=item?.muted!==false;preview();refresh();}
 function refresh(){const active=live.mode==='normal'?live.slides?.[live.index]?.media:null;const video=active?.kind==='video';$('mediaLiveStatus').textContent=active?'LIVE · '+(live.slides[live.index].label||'Media'):live.mode==='blank'?'Output is blank':'Another deck controls Output';$('mediaPlay').disabled=$('mediaPause').disabled=$('mediaRestart').disabled=!video;$('mediaStop').disabled=!active;}
 $('mediaFiles').addEventListener('change',async()=>{
  const input=$('mediaFiles'),batch=++uploadRun,files=[...input.files];
  for(const file of files){
   try{
    const kind=KOGGMedia.validate(file);
    if(items.length>=40)throw Error('Keep up to 40 files here. Remove unused files first.');
    status('Preparing '+file.name+'…');
    const id='media-'+uid();
    if(!await KOGGAssets.put(id,file))throw Error('Could not save this file for Output. Check free device storage.');
    const next=[...items,{id,name:file.name.slice(0,200),kind,fit:'contain',dim:0,muted:true,loop:false}];
    if(batch!==uploadRun||!save(next)){await KOGGAssets.del(id);break;}
    items=next;
    selected=id;
    render();
    status('Ready. Preview privately, then press Display.');
   }catch(error){if(batch===uploadRun)status(error.message);}
  }
  if(batch===uploadRun)input.value='';
 });
 for(const id of ['mediaFit','mediaDim','mediaLoop','mediaMuted'])$(id).addEventListener('input',()=>{
  const item=current();
  if(!item)return;
  const changed={...item,fit:$('mediaFit').value,dim:Number($('mediaDim').value),loop:$('mediaLoop').checked,muted:$('mediaMuted').checked};
  const next=items.map(file=>file===item?changed:file);
  if(!save(next)){render();return;}
  items=next;
  preview();
  status('Settings changed in preview. Press Display to apply.');
 });
 $('mediaAddService').onclick=()=>{const item=current();if(!item)return;const temporary=baseLyrics();service.push(KOGGMedia.serviceItem(item,{id:uid(),themeId:currentThemeId,sessionOnly:temporary,lyricsSession:temporary?lyricSession.id:null}));LS.set(K.service,service);renderService();status('Added to Service. Arrange it with Scripture, lyrics and slides.');};
 $('mediaDisplay').addEventListener('click',async()=>{const item=current();if(!item)return;const expected=item.id,previous=live;if(!await url(expected)){status('File missing. Upload it again.');return;}if(selected!==expected||live!==previous)return;pushLive({mode:'normal',slides:[{text:'',label:item.name,media:KOGGMedia.descriptor(item)}],index:0,title:item.name,mediaControl:{position:0,at:Date.now(),playing:item.kind==='video',session:uid()}});status('Media sent to Output. Videos start muted by default.');});
 function control(action){const file=live.slides?.[live.index]?.media;if(live.mode!=='normal'||file?.kind!=='video')return false;pushLive({mediaControl:{...live.mediaControl,position:action==='restart'?0:KOGGMedia.position(live.mediaControl),at:Date.now(),playing:action!=='pause'}});return true;}
 $('mediaPlay').onclick=()=>control('play');$('mediaPause').onclick=()=>control('pause');$('mediaRestart').onclick=()=>control('restart');$('mediaStop').onclick=()=>{if(live.slides?.[live.index]?.media)pushLive({mode:'blank'});};
 $('mediaRemove').onclick=async()=>{
  const item=current();
  if(!item)return;
  if(live.slides?.some(s=>s.media?.id===item.id)){status('Display other content before removing this file.');return;}
  if(KOGGMedia.referenced(item.id,service,LS.get(K.plans,{}))){status('This file is used by a service or saved plan. Remove those entries before deleting it.');return;}
  const remaining=items.filter(file=>file.id!==item.id);
  if(!save(remaining))return;
  items=remaining;
  selected=items[0]?.id||'';
  if(urls.has(item.id)){URL.revokeObjectURL(urls.get(item.id));urls.delete(item.id);}
  render();
  const removed=await KOGGAssets.del(item.id);
  status(removed?'File removed from this device.':'Removed from the list. Device storage could not clear the file.');
 };
 for(const id of ['slidesShowMedia','slidesShowTitles'])$(id).onclick=()=>{const media=id==='slidesShowMedia';$('slidesAddService').hidden=media;$('mediaWorkspace').hidden=!media;$('titleWorkspace').hidden=media;$('slidesShowMedia').setAttribute('aria-pressed',String(media));$('slidesShowTitles').setAttribute('aria-pressed',String(!media));if(!media)$('mediaPrivatePreview').querySelector('video')?.pause();};
 window.KOGGMediaDeck={load,refresh,url,control,markup(slide){const file=KOGGMedia.descriptor(slide?.media);if(!file)return '';if(file.kind==='video')return '<span class="media-preview-label">▶ '+esc(slide.label||'Video')+'<small>Video on Output · controls in Service or Slides</small></span>';if(!urls.has(file.id)){url(file.id).then(src=>{if(src)renderPreview();});return '<span>Loading image…</span>';}return '<img class="media-output-thumb" alt="'+esc(slide.label||'Image')+'" src="'+esc(urls.get(file.id))+'" style="object-fit:'+file.fit+';filter:brightness('+(1-file.dim/100)+')">';}};
 if('BroadcastChannel' in window){const feedback=new BroadcastChannel('kogg-media-status');feedback.onmessage=e=>{if(typeof e.data?.message==='string')status(e.data.message);};}
 window.addEventListener('pagehide',()=>{for(const src of urls.values())URL.revokeObjectURL(src);urls.clear();});load();
})();
