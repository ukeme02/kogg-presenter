/* Shared navigation for explicitly paired Wi-Fi and online remotes. */
(()=>{'use strict';
 const planIds=new Map(),pageSize=10;
 const videoActions={'play-video':'play','pause-video':'pause','restart-video':'restart'};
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
 async function jump(value){
  const query=value.trim().toLowerCase().replace(/^(?:go to|show|read|present)\s+/,'');
  const slide=query.match(/^slide\s+(.+)$/)?.[1]??(/^\d+$/.test(query)?query:null);
  if(slide!==null){
   const position=numberize(slide.split(/[\s-]+/)).join(' ');
   if(live.scripture||live.mode!=='normal'||!live.slides.length)throw Error('Open a slide deck before jumping to a slide number.');
   const index=Number(position)-1;
   if(!/^\d+$/.test(position)||index<0||index>=live.slides.length)throw Error('Choose a slide between 1 and '+live.slides.length+'.');
   if(!await showLiveSlide(index))throw Error('The slide could not be displayed. Check the current laptop output.');
   return;
  }
  if(!bible)throw Error('Open a Bible on the laptop first.');
  const words=query.replace(/\b(?:chapters?|verses?)\b/g,' ').replace(/\b(?:through|to)\b/g,' - ').trim().split(/\s+/);
  const reference=parseQuickRef(numberize(words).join(' '));
  if(!reference)throw Error('Enter a valid reference, such as John 3:16.');
  if(!await goLiveScripture(reference,live))throw Error('The passage could not be displayed. Check the Bible on the laptop.');
 }
 async function execute(action,value,offset){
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
   if(!window.KOGGMediaDeck?.control(videoActions[action]))throw Error('No video is live.');
   return;
  }
  if(action==='jump')return jump(value);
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
