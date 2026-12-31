/* Local control surface. Only loaded after a paired OBS source requests the dock. */
(()=>{'use strict';
 const remote=window.KOGGRemoteOperator,M=window.KOGGStream,media=window.KOGGMedia;
 function createDesk(outputDriver,rejoin){
 let separate=null,staged=null,route=uid();
 const output=()=>separate||live;
 const editions=()=>[...$('translationSelect').options].filter(o=>!o.disabled&&o.value).map(o=>({id:o.value,label:o.textContent.slice(0,80)}));
 function reset(){
  separate=staged=null;route=uid();rejoin.hidden=true;
 }
 rejoin.onclick=()=>{reset();outputDriver.publish({slides:live.slides},live);};
 function status(){
  const s=outputDriver.view?.(output())||output(),slide=s.slides?.[s.index],video=slide?.media?.kind==='video';
  return {route,isolated:!!separate,mode:s.mode,layout:M.displayLayout(s),auto:!s.outputLayout,edition:loadedBibleFile,
   title:String(s.scripture?slide?.label:s.title||slide?.label||'No cue').slice(0,140),
   index:s.index||0,total:s.slides?.length||0,video,playing:video&&!!s.mediaControl?.playing,
   tag:!!s.lowerThird?.on,notice:!!s.alert?.on};
 }
 function requireReady(valid){
  if(!valid())throw Error('Selection changed. Check the live cue and try again.');
 }
 async function checkSlide(slide){
  if(!slide)throw Error('Select an available slide.');
  if(window.KOGGLicensed.edition(slide.scriptureRef?.translation)&&!window.KOGGLicensed.current(slide))
   throw Error('Refresh this licensed verse in Presenter first.');
  if(slide.media){
   const file=await window.KOGGAssets?.get(slide.media.id);
   if(!(file instanceof Blob))throw Error('Media is missing on this computer.');
   if(file.size>10*1024*1024)throw Error('Over 10 MB. Use OBS Media Source for this file.');
  }
 }
 async function send(patch,valid){
  const s=output();
  const needsCue=patch.slides?patch.slides.length:patch.index!==undefined||patch.mode==='normal'&&s.slides?.length;
  if(needsCue)
   await checkSlide((patch.slides||s.slides)[patch.index??s.index]);
  requireReady(valid);
  if(!separate){
   if(await pushLive(patch)===false)throw Error('Check Presenter output.');
   if('outputLayout'in patch)window.KOGGStreamDeck?.refreshLayout?.();
  }else{
   separate={...s,...(patch.slides?{scripture:null,serviceFrames:null,lyricsKey:null,notesKey:null,lyricsSession:null}:{}),
    ...(patch.slides||patch.index!==undefined?{textHighlight:null,strongsShowing:false,strongsCard:null,highlight:null}:{}),
    ...patch,...media.transition(s,patch,Date.now(),uid())};
   await outputDriver.publish(patch,separate);
  }
 }
 async function scripture(r,edition,valid){
  if(!r||!['bookIdx','ch','vFrom','vTo'].every(k=>Number.isInteger(r[k]))||r.vTo-r.vFrom>175||!validScriptureRef(r))
   throw Error('Enter a complete reference like John 3:16.');
  await remote.prepareChapter({edition,book:r.bookIdx,chapter:r.ch});
  requireReady(valid);
  const slides=scriptureToSlides(bible.books,r.bookIdx,r.ch,r.vFrom,r.vTo);
  if(!slides.length||!validScriptureRef(r))throw Error('Verse not available in this edition.');
  return {kind:'verse',title:refOf(r),slides,scripture:{r,translation:edition,versionName:translationName(edition)}};
 }
 function songCue(song){
  const slides=songToSlides(song);
  if(!slides.length)throw Error('No lyrics to display.');
  return {kind:'song',title:song.title,slides,song};
 }
 function mediaItems(){
  const raw=(baseLyrics()?sessionStorage:localStorage).getItem(baseLyrics()?'cp_media_session':'cp_media_device');
  return (JSON.parse(raw||'[]')).map(m=>media.serviceItem(m,{id:m.id,themeId:currentThemeId}));
 }
 function catalog(){
  const deck=window.KOGGSlideDeck;
  return [
   {name:'Title slides',get:()=>deck.dockSlides().map(i=>({title:i.title,theme:i.theme,type:'text',slides:[{text:i.title,label:i.title}]})),build:()=>deck.dockItems()},
   {name:'Service',get:()=>service},
   {name:'Media',get:mediaItems},
   ...Object.entries(LS.get(K.plans,{})).filter(([,v])=>Array.isArray(v)).map(([name,plan])=>({name,get:()=>plan}))
  ];
 }
 async function thumb(slide,t){
  const id=slide.media?.kind==='image'?slide.media.id:t?.bgImageId;
  try{
   const src=id?await window.KOGGAssets?.get(id):t?.bgImage;
   if(typeof src==='string'&&!/^data:image\/(png|webp|jpeg|gif);base64,/.test(src))return;
   if(!src)return;
   const bitmap=await createImageBitmap(src instanceof Blob?src:await (await fetch(src)).blob(),{resizeWidth:160,resizeHeight:90});
   const canvas=document.createElement('canvas');canvas.width=160;canvas.height=90;
   canvas.getContext('2d').drawImage(bitmap,0,0);bitmap.close();
   return canvas.toDataURL('image/jpeg',.63);
  }catch{return;}
 }
 async function preview(cue,valid){
  const token=uid();
  const rows=cue.slides.map((s,i)=>{
   const t=cue.styles?.[i];
   return {label:String(s.label||cue.title).slice(0,100),text:stripStrongs(String(s.text||'')).slice(0,850),
    kind:s.media?.kind,bg:t?.bg?.slice(0,110),color:t?.textColor};
  });
  if(cue.kind==='deck'){
   for(let i=0;i<Math.min(20,rows.length);i++){
    requireReady(valid);
    rows[i].image=await thumb(cue.slides[i],cue.styles[i]);
   }
  }
  requireReady(valid);
  staged={...cue,token};
  return {kind:cue.kind,token,title:cue.title,rows,lyrics:cue.song?.lyrics};
 }
 async function take(v,valid){
  const cue=staged,i=v?.index;
  if(!cue||cue.token!==v?.token||!Number.isInteger(i)||!cue.slides[i])throw Error('Preview the cue again.');
  requireReady(valid);
  if(cue.kind==='verse'){
   const info=cue.scripture;
   if(loadedBibleFile!==info.translation)throw Error('Bible changed. Select the verse again.');
   if(!separate&&!i){
    if(!await goLiveScripture(info.r,live))throw Error('Check the selected passage.');
    return;
   }
   return send({mode:'normal',title:cue.title,index:i,slides:cue.slides,scripture:info,themeId:currentThemeId},valid);
  }
  if(cue.kind==='song'){
   const song=cue.song;
   if(!separate){if(!presentLyricsSong(song,i))throw Error('Song unavailable.');return;}
   return send({mode:'normal',slides:cue.slides,index:i,title:song.title,themeId:currentThemeId,
    lyricsKey:lyricsSignature(song),lyricsSongId:song.id||null,lyricsLayout:LY.layout(song.displayLayout)},valid);
  }
  const items=cue.build?cue.build():cue.items;
  const slides=items.flatMap(item=>item.slides);
  if(slides.length!==cue.slides.length||slides[i]?.text!==cue.slides[i].text)throw Error('Slides changed. Refresh the deck.');
  const frames=items.flatMap(item=>item.slides.map(()=>serviceFrame(item)));
  return send({mode:'normal',title:cue.title,slides,index:i,serviceFrames:frames,...frames[i]},valid);
 }
 async function execute({action:a,value:v,route:expected},current){
  const before=output(),session=route;
  const here=()=>current()&&session===route;
  const valid=()=>here()&&before===output();
  if(expected!==session)throw Error('Output changed. Check the target first.');
  requireReady(valid);
  if(a==='route'){
   if(v===true&&!separate)separate={...live};
   else if(v===false)separate=null;
   route=uid();rejoin.hidden=!separate;
   return v===false?outputDriver.publish({slides:live.slides},live):outputDriver.publish();
  }
  if(a==='layout'){
   if(v!=='auto'&&!M.displayLayouts.includes(v))throw Error('Invalid layout.');
   return send({outputLayout:v==='auto'?null:v},valid);
  }
  if(a==='books'){
   if(v&&v!==loadedBibleFile){
    if(!editions().some(o=>o.id===v)||!await loadBible(v))throw Error('Bible unavailable in Presenter.');
    requireReady(here);
   }
   const recent=list=>list.filter(x=>x.translation===loadedBibleFile).slice(0,12).map(x=>({label:x.ref,r:x.r}));
   return {...await remote.execute('scripture-books'),editions:editions(),recent:recent(memory),pins:recent(bookmarks)};
  }
  if(a==='verses')return remote.execute('scripture-verses',v);
  if(a==='search')return remote.execute('bible-find',String(v).slice(0,100),0,here);
  if(a==='verse'){
   const q=String(v.query||'').trim();
   if(v.spoken&&q){
    const [match]=voiceMatches(q);
    if(!match)throw Error('Say a book, chapter and verse, or type the reference.');
    const data=await preview(await scripture(match.ref,v.edition,here),here);
    return {...data,review:!match.primary||$('speechReview').checked===true};
   }
   const parsed=[q,spokenInput(q)].find(x=>window.KOGGScripture.referenceParts(x)?.verse&&parseQuickRef(x));
   return preview(await scripture(q?parsed&&parseQuickRef(parsed):v.r,v.edition,here),here);
  }
  if(a==='songs'||a==='online')return remote.execute(a==='songs'?'lyrics-find':'lyrics-online',String(v).slice(0,140),0,here);
  if(a==='song')return preview(songCue(await remote.selectedSong(v)),here);
  if(a==='edit'){
   const song=staged?.song;
   if(!song||staged.token!==v?.token||!LY.parse(v.text).length)throw Error('Reopen the song or add some lyrics.');
   const order=LY.parse(v.text).length===LY.parse(song.lyrics).length?song.order:[];
   return preview(songCue({...song,lyrics:v.text,order,linesPerSlide:song.linesPerSlide||4}),here);
  }
  if(a==='decks')return catalog().map(d=>d.name);
  if(a==='deck'){
   const d=catalog()[v.index];
   if(!d||d.name!==v.name)throw Error('Reopen Slides to update the list.');
   const items=d.get(),slides=items.flatMap(x=>x.slides);
   if(slides.length>1200)throw Error('Split this plan into smaller decks in Presenter.');
   const styles=items.flatMap(x=>x.slides.map(()=>x.theme||themes.find(t=>t.id===x.themeId)));
   return preview({kind:'deck',title:d.name,items,slides,styles,build:d.build},here);
  }
  if(a==='take')return take(v,valid);
  if(a==='tag'||a==='notice'){
   const draft=window.KOGGStreamDeck?.draft()||{};
   const p=a==='tag'?M.tag({...draft,l1:v.name,l2:v.role},before):M.notice({...draft,alert:v.text},before);
   return send(p,valid);
  }
  if(a==='hide-tag'||a==='hide-notice')return send({[a==='hide-tag'?'lowerThird':'alert']:{on:false}},valid);
  if(a==='resume'&&before.mode==='normal'&&outputDriver.view?.(before).mode==='blank'){
   if(!before.slides?.[before.index])throw Error('Choose a cue and press Go live.');
   await checkSlide(before.slides[before.index]);requireReady(valid);
   return outputDriver.publish({slides:before.slides},before);
  }
  if(['blank','resume','logo'].includes(a))return send({mode:a==='resume'?'normal':a},valid);
  if(['play','pause','restart'].includes(a)&&before.slides?.[before.index]?.media?.kind==='video'&&before.mode==='normal'){
   const position=a==='restart'?0:media.position(before.mediaControl);
   return send({mediaControl:{...before.mediaControl,at:Date.now(),playing:a!=='pause',position}},valid);
  }
  if((a==='previous'||a==='next')&&before.mode==='normal'){
   const dir=a==='next'?1:-1;
   if(before.scripture){
    if(!separate)return remote.execute(a,undefined,0,valid);
    const info=before.scripture;
    const index=before.index+dir;
    if(before.slides[index])return send({index},valid);
    if(info.translation!==loadedBibleFile)throw Error('Reselect the on-air Bible.');
    const r=window.KOGGScripture.adjacent(bible.books,info.r,dir);
    if(!r)throw Error('Choose the next passage.');
    const cue=await scripture(r,info.translation,valid);
    return send({mode:'normal',title:cue.title,slides:cue.slides,index:0,scripture:cue.scripture,themeId:currentThemeId},valid);
   }
   const index=before.index+dir;
   return send({index,...before.serviceFrames?.[index],strongsShowing:false,strongsCard:null,highlight:null},valid);
  }
  throw Error('Resume or select a cue first.');
 }
 return {status,execute,output:()=>separate,reset};
 }
 window.KOGGCreateDesk=createDesk;
 window.KOGGOBSDock=createDesk(window.KOGGOBS,$('btnObsRejoin'));
})();
