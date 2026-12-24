/* Shared navigation for explicitly paired Wi-Fi and online remotes. */
(()=>{'use strict';
 const planIds=new Map(),pageSize=10;
 const videoActions={'play-video':'play','pause-video':'pause','restart-video':'restart'};
 const picks=new Map(),editors=new Map();
 const wholeBibleFile='data/kjv.json';
 let wholeBibleSearch;
 function keep(map,data,limit=60){
  const id=globalThis.crypto?.randomUUID?.()||uid();map.set(id,data);
  if(map.size>limit)map.delete(map.keys().next().value);
  return id;
 }
 function lyricsState(){
  const temporary=lyricSession.songs,ids=new Set(temporary.map(song=>song.id));
  return temporary.concat(songs.filter(song=>!ids.has(song.id)));
 }
 function quickInput(value){return value.trim().replace(/^(?:please\s+)?(?:(?:go to|show(?: me)?|read|present)\s+)?(?:the book of\s+)?/i,'');}
 function spokenInput(query){
  const clean=query.toLowerCase().replace(/\bhundred and\b/g,'hundred')
   .replace(/(?<=[a-z])[-–—](?=[a-z])/g,' ').replace(/[-–—]|\b(?:through|thru|to)\b/g,' - ')
   .replace(/\bchapters?\b/g,' ').replace(/\bverses?\b/g,' : ')
   .replace(/:/g,' : ').replace(/[,!?]+/g,' ').replace(/\s+/g,' ').trim();
  return numberize(clean.split(' ')).join(' ').replace(/\s*:\s*/g,':').replace(/\s*-\s*/g,'-');
 }
 function spokenReference(query){
  return parseQuickRef(query)||parseQuickRef(spokenInput(query));
 }
 function findQuick(value){
  const query=quickInput(value);
  if(!query)return [];
  if(/^(?:slide\s+.+|\d+)$/i.test(query))return [{type:'slide',label:query,snippet:'Jump within the current deck',value:query}];
  const spoken=spokenReference(query);
  if(spoken&&!parseQuickRef(query)){
   const label=bible.books[spoken.bookIdx].name+' '+spoken.ch+':'+spoken.vFrom+(spoken.vFrom!==spoken.vTo?'-'+spoken.vTo:'');
   return [{type:'scripture',label,ref:spoken}];
  }
  return quickSearch(query);
 }
 function quickRows(items){
  return items.map(item=>({
   token:keep(picks,{kind:'quick',item,edition:loadedBibleFile}),label:item.label.slice(0,150),
   detail:item.type==='scripture'&&bible?.provider?'Scripture':String(item.snippet||item.type).slice(0,120)
  }));
 }
 function quickList(value){return {kind:'quick',edition:loadedBibleFile,query:value,results:quickRows(findQuick(value))};}
 function spokenQuick(values){
  const refs=new Map();
  let bookOnly='';
  for(const value of values){
   const query=quickInput(value).replace(/[,.!?]+$/,''), text=spokenInput(query);
   const direct=parseQuickRef(query);
   const parts=window.KOGGScripture.referenceParts(direct?query:text);
   const ref=direct||parseQuickRef(text);
   if(!ref||!parts)continue;
   if(!parts.chapter){bookOnly||=bible.books[ref.bookIdx].name;continue;}
   const label=bible.books[ref.bookIdx].name+' '+ref.ch+(parts.verse?':'+ref.vFrom+(ref.vTo!==ref.vFrom?'-'+ref.vTo:''):'');
   refs.set(label,{label,type:'scripture',ref,picker:!parts.verse});
  }
  const [first]=refs.values();
  if(!first)return {kind:'speech',edition:loadedBibleFile,query:values[0],matched:bookOnly,results:bookOnly?[]:quickRows(findQuick(values[0]))};
  return {kind:'speech',edition:loadedBibleFile,query:values[0],matched:first.label,results:quickRows([...refs.values()].filter(item=>!item.picker))};
 }
 async function bibleSearchResults(value,offset=0){
  if(!bible)throw Error('Open a Bible on the laptop first.');
  const active=bible, edition=loadedBibleFile;
  const alternate=!!active.provider||active.books.some(book=>!book.chapters.length);
  let source=active,rows;
  if(alternate){
   wholeBibleSearch??=fetch(wholeBibleFile,{signal:AbortSignal.timeout(15000)}).then(async response=>{
    if(!response.ok)throw Error('Could not open the offline KJV on the laptop.');
    const data=await response.json();
    if(!window.KOGGScripture.bibleData(data))throw Error('The offline KJV on the laptop needs to be refreshed.');
    return {data,index:indexBibleText(data)};
   }).catch(error=>{wholeBibleSearch=null;throw error;});
   const cached=await wholeBibleSearch;
   if(active!==bible)throw Error('The laptop changed Bible editions. Search again.');
   source=cached.data;rows=cached.index;
  }
  const size=12, hits=searchBible(value,size+1,offset,source,rows);
  const items=hits.slice(0,size).map(({bi,ci,vi})=>{
   const book=source.books[bi],chapter=ci+1,verse=vi+1;
   return {type:'scripture',label:book.name+' '+chapter+':'+verse,
    snippet:stripStrongs(book.chapters[ci][vi]).slice(0,120),translation:alternate?wholeBibleFile:edition,
    ref:{bookIdx:bi,ch:chapter,vFrom:verse,vTo:verse}};
  });
  return {kind:'bible',query:value,edition,name:translationName(alternate?wholeBibleFile:edition),offset,alternate,
   more:hits.length>size,
   results:quickRows(items)};
 }
 function requireCurrent(current,before){
  if(!current()||(before&&before!==live))throw Error('Output changed or the remote disconnected. Try again.');
 }
 async function displayQuick(item,current){
  const before=live;
  if(item.type==='slide'){await jump(item.value,current);return;}
  if(item.type==='scripture'){
   if(item.translation&&item.translation!==loadedBibleFile){
    requireCurrent(current,before);
    if(!await loadBible(item.translation))throw Error('The search Bible could not be opened on the laptop.');
    requireCurrent(current,before);
   }
   await prepareChapter({edition:loadedBibleFile,book:item.ref.bookIdx,chapter:item.ref.ch});
   requireCurrent(current,before);
   if(!await goLiveScripture(item.ref,before))throw Error('The passage could not be displayed in this Bible.');
   return;
  }
  requireCurrent(current,before);
  if(item.type==='song'){
   const song=lyricsState().find(candidate=>candidate.id===item.song.id);
   if(!song||!presentLyricsSong(song))throw Error('The song could not be displayed. Search again.');
   return;
  }
  if(item.type==='service'){
   const index=service.findIndex(entry=>entry.id===item.id);
   if(index>=0&&await presentServiceItems(service,index)!==false&&live!==before)return;
  }
  if(item.type==='plan'){
   const plan=LS.get(K.plans,{})[item.plan];
   if(Array.isArray(plan)&&await presentServiceItems(plan)!==false&&live!==before)return;
  }
  throw Error('This item is no longer available. Search again.');
 }
 function books(){
  if(!bible)throw Error('Open a Bible on the laptop first.');
  return {kind:'books',edition:loadedBibleFile,name:translationName(loadedBibleFile),aliases:BOOK_ABBR,books:bible.books.flatMap((book,index)=>
   book.chapters.length?[{index,name:(book.localName||book.name).slice(0,70),standard:book.name.slice(0,50),count:book.chapters.length}]:[])};
 }
 async function prepareChapter({edition,book,chapter}){
  const active=bible;
  if(!active||edition!==loadedBibleFile)throw Error('The laptop changed Bible editions. Open the Scripture picker again.');
  const selected=active.books[book];
  if(!Array.isArray(selected?.chapters[chapter-1]))throw Error('This chapter is unavailable in the selected Bible.');
  if(active.provider&&!window.KOGGBibles.chapterReady(active,book,chapter))await window.KOGGBibles.ensureChapter(active,book,chapter);
  if(bible!==active||edition!==loadedBibleFile)throw Error('The laptop changed Bible editions. Open the Scripture picker again.');
  return selected.chapters[chapter-1];
 }
 async function scripture(action,value,current){
  if(action==='scripture-books')return books();
  const before=live,verses=await prepareChapter(value);
  if(action==='scripture-verses')return {kind:'verses',...value,verses:verses.flatMap((text,index)=>text?.trim()?[index+1]:[])};
  requireCurrent(current,before);
  const ref={bookIdx:value.book,ch:value.chapter,vFrom:value.verse,vTo:value.verse};
  if(!verses[value.verse-1]?.trim()||!await goLiveScripture(ref,before))throw Error('This verse is unavailable in the selected Bible.');
 }
 function songResults(entries,query){
  return {kind:'lyrics',query,results:entries.map(({song,source})=>({
   token:keep(picks,{kind:'lyrics',source,id:song.id,song:source==='online'?song:null}),
   label:String(song.title).slice(0,150),detail:[song.author,source==='online'?[song.source?.name,song.pending?'Check words':'Lyrics ready'].filter(Boolean).join(' · '):source==='draft'?'Current draft':isHymnSong(song)?'Offline hymn':'Saved song'].filter(Boolean).join(' · ').slice(0,180)
  }))};
 }
 async function lyricsSearch(action,value){
  const query=value.trim(),words=query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if(action==='lyrics-online'){
   if(query.length<3)throw Error('Enter at least three characters to search online.');
   if(!navigator.onLine)throw Error('The laptop is offline. Search saved lyrics instead.');
   const result=await window.KOGGLyricsSources.search(query,{signal:AbortSignal.timeout(14000),scope:'worship',onUpdate(){},verify:true});
   if(result.available===false&&!result.items?.length)throw Error('The online lyrics sources could not be reached.');
   return songResults(window.KOGGLyricsSources.rankSongs((result.items||[]).filter(s=>!s.unavailable),query,true).slice(0,8).map(song=>({song,source:'online'})),query);
  }
  const draft=editorSong(),items=lyricsState().map(song=>({song,source:'library'}));
  if(draft.lyrics.trim())items.unshift({song:draft,source:'draft'});
  return songResults(items.filter(({song})=>{
   const text=[song.title,song.author,song.lyrics].join(' ').toLocaleLowerCase();
   return words.every(word=>text.includes(word));
  }).slice(0,10),query);
 }
 async function selectedSong(token){
  const pick=picks.get(token);
  if(pick?.kind!=='lyrics')throw Error('This song selection expired. Search again.');
  const song=pick.source==='draft'?editorSong():pick.source==='online'?
   await window.KOGGLyricsSources.lookup(pick.song,{signal:AbortSignal.timeout(14000)}):lyricsState().find(candidate=>candidate.id===pick.id);
  if(!song?.lyrics?.trim())throw Error('Lyrics are unavailable for this result.');
  return song.linesPerSlide||isHymnSong(song)?song:LY.prepare(song,4,{smart:true});
 }
 async function lyricsAction(action,value,current){
  const before=live;
  if(action==='lyrics-apply'||action==='lyrics-apply-live'){
   const item=editors.get(value.token);
   if(!item||item.mode!==workMode()||item.draft!==JSON.stringify(editorSong()))throw Error('The laptop lyrics draft changed. Reopen the song before applying.');
   const sections=LY.parse(value.text);
   if(!sections.length)throw Error('Add lyrics before applying this edit.');
   requireCurrent(current,before);
   const order=sections.length===LY.parse(item.song.lyrics).length?item.song.order:[];
   openSongEditor({...item.song,lyrics:value.text,linesPerSlide:item.song.linesPerSlide||4,order});
   editors.delete(value.token);
   if(action==='lyrics-apply-live')displayLyrics(0);
   return {kind:'notice',message:action==='lyrics-apply'?'Lyrics applied to the laptop draft.':'Edited lyrics are live.'};
  }
  const song=await selectedSong(value);
  requireCurrent(current,action==='lyrics-display'?before:null);
  if(action==='lyrics-display'){
   if(!presentLyricsSong(song))throw Error('This song could not be displayed.');
   return;
  }
  const token=keep(editors,{song,draft:JSON.stringify(editorSong()),mode:workMode()},8);
  if(new TextEncoder().encode(JSON.stringify({token,text:song.lyrics})).length>10000)throw Error('This song is too long for the phone editor. Open Full edit on the laptop.');
  return {kind:'editor',token,text:song.lyrics,title:String(song.title).slice(0,150)};
 }
 function decks(){
  const entries=[],add=(id,title,type,present)=>entries.push({id,title:String(title||'Untitled deck'),type,present});
  if(service.some(item=>item.slides?.length)){
   add('service','Current service','Service queue',()=>presentServiceItems(service));
   service.forEach((item,index)=>{if(item.slides?.length)add('queue:'+item.id,item.title,'Service item',()=>presentServiceItems(service,index));});
  }
  if(window.KOGGSlideDeck?.hasContent())add('slides','Title slides','Slides',()=>window.KOGGSlideDeck.present());
  const plans=LS.get(K.plans,{});
  for(const name of planIds.keys())if(!Object.hasOwn(plans,name))planIds.delete(name);
  for(const [name,items] of Object.entries(plans)){
   if(!Array.isArray(items)||!items.some(item=>item.slides?.length))continue;
   if(!planIds.has(name))planIds.set(name,uid());
   add('plan:'+planIds.get(name),name,'Saved service',()=>presentServiceItems(items));
  }
  allLyricsSongs().forEach(song=>add('song:'+song.id,song.title,isHymnSong(song)?'Hymn':'Song',()=>presentLyricsSong(song)));
  return entries;
 }
 function listDecks(query,offset){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean);
  const matches=decks().filter(deck=>{const text=(deck.title+' '+deck.type).toLowerCase();return words.every(word=>text.includes(word));});
  const start=offset<matches.length?offset:0;
  return {offset:start,total:matches.length,decks:matches.slice(start,start+pageSize).map(({id,title,type})=>({id,title:title.slice(0,150),type}))};
 }
 async function jump(value,current=()=>true){
  const query=value.trim().toLowerCase().replace(/^(?:go to|show|read|present)\s+/,'');
  const slide=query.match(/^slide\s+(.+)$/)?.[1]??(/^\d+$/.test(query)?query:null);
  if(slide!==null){
   const position=numberize(slide.split(/[\s-]+/)).join(' ');
   if(live.scripture||live.mode!=='normal'||!live.slides.length)throw Error('Open a slide deck before jumping to a slide number.');
   const index=Number(position)-1;
   if(!/^\d+$/.test(position)||index<0||index>=live.slides.length)throw Error('Choose a slide between 1 and '+live.slides.length+'.');
   requireCurrent(current);
   if(!await showLiveSlide(index))throw Error('The slide could not be displayed. Check the current laptop output.');
   return;
  }
  if(!bible)throw Error('Open a Bible on the laptop first.');
  const reference=spokenReference(query);
  if(!reference)throw Error('Enter a valid reference, such as John 3:16.');
  await displayQuick({type:'scripture',ref:reference},current);
 }
 async function execute(action,value,offset,current=()=>true){
  if(action==='projector'){
   requireCurrent(current);
   if(!window.KOGGProjector||!['fullscreen','restore'].includes(value))throw Error('Open the Windows app for projector control.');
   await window.KOGGProjector.control(value);
   return;
  }
  if(action==='definition'){
   const card=live.strongsCard;
   if(!card||!live.strongsShowing||live.mode!=='normal')throw Error('The definition is no longer on screen.');
   requireCurrent(current);
   if(value==='verse'){pushLive({strongsShowing:false,strongsCard:null});return;}
   const page=(card.page||0)+(value==='next'?1:value==='previous'?-1:0);
   if(!window.KOGGStream.strongsPages(card)[page]||!['previous','next'].includes(value))throw Error('No further definition.');
   pushLive({strongsCard:{...card,page}});return;
  }
  if(action==='layout'){
   if(value!=='auto'&&!window.KOGGStream.displayLayouts.includes(value))throw Error('Choose a supported display layout.');
   requireCurrent(current);
   const outputLayout=value==='auto'?null:value;
   if((live.outputLayout??null)!==outputLayout){
    pushLive({outputLayout});
    window.KOGGStreamDeck?.refreshLayout?.();
   }
   return;
  }
  if(action==='bible-find')return bibleSearchResults(value,offset);
  if(action==='quick-speech')return spokenQuick(value);
  if(action.startsWith('scripture-'))return scripture(action,value,current);
  if(action==='quick-find')return quickList(value);
  if(action==='quick-display'||action==='quick-select'){
   const found=action==='quick-select'?picks.get(value):null;
   if(found&&(found.kind!=='quick'||found.edition!==loadedBibleFile))throw Error('The laptop changed its Bible. Search again.');
   const item=action==='quick-select'?found?.item:findQuick(value)[0];
   if(!item)throw Error('No matching reference, words, song or service item.');
   return displayQuick(item,current);
  }
  if(action==='lyrics-find'||action==='lyrics-online')return lyricsSearch(action,value);
  if(action.startsWith('lyrics-'))return lyricsAction(action,value,current);
  if(action==='deck-list')return listDecks(value,offset);
  if(action==='select-deck'){
   const deck=decks().find(entry=>entry.id===value);
   if(!deck)throw Error('This deck is no longer available. Refresh the list.');
   const before=live;
   if(await deck.present()===false)throw Error('This deck could not be displayed. Check the current laptop output.');
   if(live===before)throw Error('This deck has no slides to display.');
   return;
  }
  if(Object.hasOwn(videoActions,action)){
   if(!controlLiveVideo(videoActions[action]))throw Error('No video is live.');
   return;
  }
  if(action==='jump')return jump(value,current);
  const modes={blank:'blank',logo:'logo',resume:'normal'};
  if(Object.hasOwn(modes,action)){if(live.mode!==modes[action])pushLive({mode:modes[action]});return;}
  if(live.mode!=='normal')throw Error('Resume the presentation before advancing.');
  const before=live;
  let result;
  if(action==='next')result=await next();
  else if(action==='previous')result=await prev();
  else throw Error('Unsupported command');
  if(result===false)throw Error('The passage could not be applied. Check the current laptop output.');
  if(live===before)throw Error('No further slide is ready.');
 }
 window.KOGGRemoteOperator={execute};window.KOGGRelay?.setCommandHandler(execute);
 const bridge=$('bridgePhoneOptions');
 if(location.protocol!=='http:'||location.hostname!=='127.0.0.1'||location.port==='8768')return;
 if(bridge)bridge.hidden=false;
 const status=$('remotePairStatus'),link=$('remotePairLink');
 async function pair(){link.value='';try{if(location.hostname!=='127.0.0.1')throw Error('Start the local bridge with --remote, then open its laptop operator.');await window.KOGGRelay.check();const response=await fetch('/__kogg/remote/pair',{cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.message||'Pairing unavailable');if(!data.urls?.length)throw Error('Connect this laptop to a private Wi-Fi network first.');const network=$('remoteNetwork');network.replaceChildren();for(const url of data.urls){const option=document.createElement('option');option.value=url;option.textContent=new URL(url).hostname;network.appendChild(option);}$('remoteNetworkLabel').hidden=data.urls.length<2;link.value=data.urls[0];status.textContent='Open this private link on a phone using the same Wi-Fi. Keep the laptop operator open.';}catch(error){status.textContent=error.message;}}
 $('remoteNetwork').addEventListener('change',()=>{link.value=$('remoteNetwork').value;});
 $('remotePair').addEventListener('click',pair);$('remoteCopy').addEventListener('click',async()=>{if(!link.value){status.textContent='Create a pairing link first.';return;}try{await navigator.clipboard.writeText(link.value);status.textContent='Pairing link copied. Share only with your operator.';}catch{link.focus();link.select();status.textContent='Select and copy this pairing link.';}});
 $('remoteRevoke').addEventListener('click',async()=>{try{if(location.hostname!=='127.0.0.1')return;const response=await fetch('/__kogg/remote/revoke',{method:'POST'});if(!response.ok)throw Error('Could not revoke pairing.');link.value='';status.textContent='Previous pairing links revoked.';}catch(error){status.textContent=error.message;}});
})();
