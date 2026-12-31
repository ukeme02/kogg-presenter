(()=>{'use strict';
 const $=id=>document.getElementById(id),S=window.KOGGScripture,native=window.KOGGAndroid;
 const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('mobile-'+key))??fallback;}catch{return fallback;}};
 const save=(key,value)=>{try{localStorage.setItem('mobile-'+key,JSON.stringify(value));}catch{msg('Device storage unavailable. Keep this page open.');}};
 const make=(tag,text,cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=text;return el;};
 const button=(title,fn,cls='')=>{const el=make('button',title,cls);el.onclick=fn;return el;};
 const list=$('list'),actions=$('actions'),query=$('query'),main=document.querySelector('main');
 let timer,wait,tab='bible',pick=[],draft,live,blank=true,mode=false,books,hymns=[],rec,wake,moveTimer,gesture,lastTap=0;
 let queue=read('queue',[]),slides=read('slides',[]),undo=[],activeIndex=-1,selectIndex=-1,edition='',loadId=0;
 const opts=['language','look','size','refSize','refTop'];
 let background=read('background','');
 const myHymns=read('songs',[]);
 const site='https://kogg-presenter.pages.dev';
 const offlineBibles=window.KOGGOfflineBibles;
 const bibleFile=name=>'data/'+name+'.json';
 function refreshOffline(){
  const saved=offlineBibles.prefs().files,selected=$('edition').value;
  const local=$('offlineBibles'),other=$('onlineBibles');
  local.replaceChildren();other.replaceChildren();
  if(native)other.label='Also in this app';
  for(const b of offlineBibles.entries.values()){
   const name=offlineBibles.id(b.file);
   const included=name==='kjv'||name==='bsb'||(native&&offlineBibles.core.has(b.file));
   const label=({ibibio:'Ibibio',hausa:'Hausa',igbo:'Igbo',yoruba:'Yoruba','efik-nt':'Efik NT'})[name]||b.name;
   (included||saved.includes(b.file)?local:other).append(new Option(label,name));
  }
  other.hidden=!other.children.length;
  $('edition').value=selected||'kjv';
 }
 async function fetchData(path,timeout=25000){
  const ctrl=new AbortController(),id=setTimeout(()=>ctrl.abort(),timeout);
  try{
   const res=await fetch((native?site:'/').replace(/\/$/,'')+path,{credentials:'omit',cache:'no-store',redirect:'error',signal:ctrl.signal});
   if(!res.ok)throw Error();
   return await res.json();
  }finally{clearTimeout(id);}
 }
 const msg=t=>{clearTimeout(timer);$('toast').textContent=t;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,3500);};
 let editing=null,slideText='',previewOpen=false;
 const stagePanel=document.querySelector('.stage');
 const useTab=t=>{cancelSongSearch();tab=t;pick=[];draft=null;query.value='';selectIndex=-1;draw();};
 function allowLeavingEditor(){
  if(!editing)return true;
  if(editing.changed()&&!confirm('Discard unsaved lyrics?'))return false;
  editing=null;return true;
 }
 function compactForTyping(){
  // resizes-content covers Android. Safari only shrinks the visual viewport.
  const viewport=window.visualViewport;
  const height=viewport&&viewport.scale===1?Math.min(innerHeight,viewport.height):innerHeight;
  document.documentElement.style.setProperty('--phone-height',Math.round(height)+'px');
  const typing=main.contains(document.activeElement)&&document.activeElement.matches('input,textarea');
  main.classList.toggle('typing',typing);
  main.classList.toggle('low-space',height<300||(innerWidth<560&&height<520));
 }
 // Do not move a tapped result between pointer-down and click as the field blurs.
 document.addEventListener('focusin',e=>{if(e.target.matches('input,textarea'))compactForTyping();});
 document.addEventListener('focusout',()=>requestAnimationFrame(compactForTyping));
 window.visualViewport?.addEventListener('resize',compactForTyping);
 window.addEventListener('resize',compactForTyping);
 compactForTyping();
 $('togglePreview').onclick=()=>{previewOpen=!previewOpen;preview();};
 let fitPreview;
 if(window.ResizeObserver)new ResizeObserver(()=>fitPreview?.()).observe($('preview'));
 const frame=()=>!live||blank?null:{text:live.text,label:live.label,look:live.look,size:live.size,
  refSize:live.refSize,refTop:live.refTop,...(live.image?{image:live.image}:{})};
 const reading=(b,c,v)=>{
  const book=books[b],text=book?.chapters[c-1]?.[v-1];
  if(!text?.trim())return null;
  return {label:book.name+' '+c+':'+v+' · '+offlineBibles.entries.get(bibleFile(edition)).name,text,b,c,v,edition};
 };
 function section(title){list.append(make('h3',title));}
 function item(title,fn,desc){
  const b=button(title,fn,'item');
  if(desc)b.append(make('small',desc));list.append(b);return b;
 }
 function send(){
  const slide=frame();
  window.KOGGTV?.show(slide);window.KOGGCast?.show(slide);
  native?.show(JSON.stringify(slide));
  preview();
 }
 function preview(){
  const slide=frame();
  stagePanel.dataset.state=!live?'idle':blank?'blank':'live';
  stagePanel.classList.toggle('expanded',previewOpen&&!!slide);
  $('togglePreview').disabled=!slide;
  $('togglePreview').setAttribute('aria-expanded',String(!!slide&&previewOpen));
  $('togglePreview').title=slide?(previewOpen?'Shrink preview':'Enlarge preview'):'';
  $('onAir').textContent=blank?(live?'Blank · '+(live.label||'Slide'):'Standby'):(live.label||'Text slide');
  $('blank').textContent=$('cover').textContent=blank&&live?'Resume':'Blank';
  $('blank').disabled=$('cover').disabled=!live;
  $('undo').disabled=$('mirrorUndo').disabled=!undo.length;
  for(const [name,dir] of [['next',1],['prev',-1]])$(name).disabled=!adjacent(dir);
  fitPreview=window.KOGGScreen($('preview'),slide,!live?'Choose a passage to begin':blank?'Screen blank':'');
  fitMirror=window.KOGGScreen($('projection'),slide);
 }
 function take(cue,index=-1,remember=true,keepWorkspace=false){
  if(!cue?.text?.trim()&&!cue?.image)return;
  // Queue positions change during a service. Restore the actual entry, even
  // when several copies of the same verse have been queued.
  if(remember&&live)undo=[...undo.slice(-19),{live,entry:queue[activeIndex]}];
  live={...cue,look:$('look').value,size:Number($('size').value),image:cue.image||background,
   refSize:Number($('refSize').value),refTop:$('refTop').value};
  activeIndex=index;blank=false;send();
  if(mode)hide();
  if(!keepWorkspace)useTab(tab);
 }
 function cover(){
  if(!live)return;
  blank=!blank;send();if(mode)hide();
 }
 function adjacent(dir){
  if(!live||blank)return null;
  if(activeIndex>=0)return queue[activeIndex+dir];
  if(live.parts){
   const i=live.i+dir;
   return live.parts[i]?songPart(live.title,live.parts,i):null;
  }
  if(live.edition!==edition||!books)return null;
  const r=S.adjacent(books,{bookIdx:live.b,ch:live.c,vFrom:live.v,vTo:live.v},dir);
  return r&&reading(r.bookIdx,r.ch,r.vFrom);
 }
 function step(dir){
  const cue=adjacent(dir);
  if(cue)take(cue,activeIndex>=0?activeIndex+dir:-1,true,true);
 }
 function stage(cue,index=-1){if(!cue)return;draft=cue;selectIndex=index;draw();}
 function stageVerse(b,c,v){const cue=reading(b,c,v);if(cue)stage(cue);else msg('Verse unavailable in this edition.');}
 function hymnParts(song){
  return song.lyrics.replace(/\r/g,'').split(/\n\s*\n/).flatMap(block=>{
   const lines=block.split('\n').map(x=>x.trim()).filter(x=>x&&!/^\[.*\]$/.test(x));
   const parts=[];for(let i=0;i<lines.length;i+=4)parts.push(lines.slice(i,i+4).join('\n'));
   return parts;
  });
 }
 function songPart(title,parts,i){return {title,parts,i,text:parts[i],label:title+' · '+(i+1)+' / '+parts.length};}
 function booksFor(part){
  const found=S.bookMatches(books,part,{jn:'John',jhn:'John',ps:'Psalms',psalm:'Psalms',mt:'Matthew',rm:'Romans',rev:'Revelation'});
  return found.filter(book=>book.chapters.length).map(book=>books.indexOf(book));
 }
 function references(raw){
  const results=new Map();
  for(const phrase of [raw,spokenInput(raw),voiceSuggestion(raw)]){
   const r=S.referenceParts(phrase);
   if(!r?.chapter||!r.verse||r.end&&r.end!==r.verse)continue;
   for(const b of booksFor(r.name)){
    const cue=reading(b,r.chapter,r.verse);if(cue)results.set(cue.label,cue);
   }
  }
  return [...results.values()];
 }
 function grid(keys,choose,cls){list.className=cls;for(const key of keys)list.append(button(String(key),()=>choose(key)));}
 const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 let searchIndex;
 function matches(q){
  const phrase=fold(q),terms=phrase.split(' ');
  if(!phrase)return [];
  if(!searchIndex){
   searchIndex=[];
   books.forEach((book,b)=>book.chapters.forEach((ch,c)=>ch.forEach((text,v)=>{
    if(text)searchIndex.push([fold(text),b,c+1,v+1]);
   })));
  }
  const groups=[[],[],[],[]];
  for(const row of searchIndex){
   const line=row[0],start=line.indexOf(phrase);
   if(start!==-1){groups[line===phrase?0:start===0?1:2].push(row);continue;}
   if(terms.length<2)continue;
   let pos=0;
   for(const word of terms){pos=line.indexOf(word,pos);if(pos<0)break;pos+=word.length;}
   if(pos!==-1)groups[3].push(row);
  }
  return [].concat(...groups);
 }
 function library(q){
  if(!books||$('edition').disabled){list.append(make('p','Opening Bible…'));return;}
  if(pick.length){
   const [b,c]=pick,book=books[b];
   $('title').textContent=book.name+(c?' '+c+' · Verse':' · Chapter');
   const count=c?book.chapters[c-1].length:book.chapters.length;
   return grid(Array.from({length:count},(_,i)=>i+1),n=>{if(c)stageVerse(b,c,n);else{pick.push(n);draw();}},'numbers');
  }
  const bookBtn=i=>button(books[i].name,()=>{pick=[i];draw();});
  if(!q){
   list.className='books';
   books.forEach((book,i)=>{if(!book.chapters.length)return;if(i===0||i===39)section(i?'New Testament':'Old Testament');list.append(bookBtn(i));});return;
  }
  const refs=references(q);
  if(refs.length){for(const cue of refs)item(cue.label,()=>stage(cue),cue.text.slice(0,86));return;}
  const parts=S.referenceParts(q);
  if(parts&&!parts.verse)for(const i of booksFor(parts.name)){
   if(parts.chapter){
    if(books[i].chapters[parts.chapter-1])item(books[i].name+' '+parts.chapter,()=>{pick=[i,parts.chapter];draw();});
   }else list.append(bookBtn(i));
  }
  if(q.length>=3){
   const hits=matches(q);
   let index=0;
   function more(){
    const end=Math.min(hits.length,index+24);
    for(;index<end;index++){
     const [,b,c,v]=hits[index],cue=reading(b,c,v);
     if(cue)item(cue.label,()=>stage(cue),cue.text.slice(0,95));
    }
    if(index<hits.length)list.append(button('More results · '+(hits.length-index)+' left',e=>{e.currentTarget.remove();more();}));
   }
   if(hits.length){section(hits.length+(hits.length===1?' verse':' verses'));more();}
  }
  if(!list.children.length)list.append(make('p','No match in '+offlineBibles.entries.get(bibleFile(edition)).name+'. Try fewer words or choose another Bible above.'));
 }
 // Device matches stay private. Only the Online button or the Search key sends a title.
 let songRequest,onlineSongs;
 function cancelSongSearch(){
  songRequest?.abort();songRequest=null;onlineSongs=null;
 }
 function searchSongs(){
  if(tab!=='hymn'||draft||pick.length||editing)return;
  const q=query.value.trim();
  if(q.length<3||q.length>200){query.focus();return msg('Enter 3–200 characters of a song title or artist.');}
  cancelSongSearch();query.blur();
  if(!navigator.onLine){draw();return msg('Offline. Search saved songs or add lyrics.');}
  const controller=songRequest=new AbortController();
  const results=onlineSongs={q,items:[],status:'Searching online…'};
  draw();
  const update=batch=>{
   if(controller.signal.aborted)return;
   results.items=batch.items;
   const count=batch.items.length;
   results.status=batch.completed<batch.total?'Searching online…':!batch.available?'Sources unavailable. Check your internet and try again.':
     count?count+' online matches'+(batch.partial?' · One source unavailable':''):'No online matches. Try the title or artist.';
   if(!pick.length&&!draft&&!results.loading)draw();
  };
  window.KOGGLyricsSources.search(q,{scope:'worship',signal:controller.signal,onUpdate:update,verify:true})
   .then(update).catch(()=>{if(!controller.signal.aborted)update({items:results.items,available:false});});
 }
 async function openSong(song){
  const results=onlineSongs;
  songRequest?.abort();
  const controller=songRequest=new AbortController();
  if(results){results.loading=true;results.status='Opening '+song.title+'…';draw();}
  try{
   const found=await window.KOGGLyricsSources.lookup(song,{signal:controller.signal});
   if(controller.signal.aborted)return;
   if(!hymnParts(found).length)throw Error();
   if(results)results.status='Online results';
   pick=[found];draw();
  }catch{
   if(!controller.signal.aborted&&results){
    results.status='Words unavailable for this recording. Try another result or add lyrics.';
    song.unavailable=true;draw();
   }
  }finally{if(results)results.loading=false;}
 }
 function songList(q){
  const text=fold(q),words=text.split(' ');
  let saved=[];
  if(native)try{
   const data=JSON.parse(localStorage.getItem('cp_songs')||'[]');
   const settings=JSON.parse(localStorage.getItem('cp_settings')||'{}');
   if(settings.mode==='local'&&Array.isArray(data))saved=data.filter(h=>typeof h?.title==='string'&&typeof h.lyrics==='string');
  }catch{}
  const matches=[...myHymns,...saved,...hymns].filter(s=>{
   if(!q)return true;
   let line=songIndex.get(s);
   if(!line){line=fold(s.title+' '+(s.author||'')+' '+s.lyrics);songIndex.set(s,line);}
   return words.every(w=>line.includes(w));
  });
  if(text)matches.sort((a,b)=>Number(fold(b.title).includes(text))-Number(fold(a.title).includes(text)));
  if(onlineSongs?.q===q){
   const note=make('p',onlineSongs.status,'online-note');note.setAttribute('role','status');list.append(note);
   for(const song of onlineSongs.items){
    const label=song.unavailable?'Unavailable':song.pending?'Check words':'Lyrics ready';
    const el=item(song.title,()=>openSong(song),[song.author,song.source?.name||song.provider,label].filter(Boolean).join(' · '));
    el.classList.add('song-hit');
   }
   if(matches.length)section('On this phone');
  }else if(q&&!matches.length)list.append(make('p','No matches on this phone. Tap Online to search by title or artist.','online-note'));
  else if(!q)list.append(make('p','Search saved songs by title or words. Tap Online for more songs.','online-note'));
  let start=0;
  function more(){
   const end=Math.min(start+32,matches.length);
   for(const song of matches.slice(start,end))item(song.title,()=>{songRequest?.abort();pick=[song];draw();},song.author);
   start=end;
   if(start<matches.length)list.append(button('More songs · '+(matches.length-start)+' left',event=>{event.currentTarget.remove();more();}));
  }
  more();
  actions.append(button('+ Add lyrics',()=>{cancelSongSearch();editSong();}));
 }
 const songIndex=new WeakMap();
 function draw(){
  clearTimeout(wait);
  if(editing)return;
  main.classList.remove('song-editing');
  const q=query.value.trim(),search=!draft&&!pick.length&&['bible','hymn'].includes(tab);
  $('qTab').querySelector('span').textContent='Queue'+(queue.length?' '+queue.length:'');
  document.querySelectorAll('[data-tab]').forEach(el=>el.setAttribute('aria-selected',String(el.dataset.tab===tab)));
  $('lookup').hidden=!search;$('mic').hidden=tab!=='bible';
  $('songOnline').hidden=tab!=='hymn';
  query.enterKeyHint='search';
  query.placeholder=tab==='hymn'?'Search title or lyrics…':'John 3:16 or a phrase…';
  $('manageOffline').hidden=$('edition').hidden=tab!=='bible'||!!draft||!!pick.length;
  $('back').hidden=!draft&&!pick.length;
  $('back').setAttribute('aria-label','Back to selection');
  $('title').textContent=({bible:'Books',hymn:'Songs & hymns',slide:'Slides',queue:'Service queue'})[tab];
  list.className='';list.replaceChildren();actions.replaceChildren();list.scrollTop=0;
  if(draft){
   $('title').textContent=draft.label||(draft.image?'Image slide':'Text slide');
   if(draft.image){
    const image=make('img','','photo-draft');image.alt='Image preview';image.src=draft.image;list.append(image);
   }else list.append(make('div',draft.text,'draft'));
   if(selectIndex<0)actions.append(button('+ Queue',()=>{
    if(queue.length>=100)return msg('Queue full. Remove a reading first.');
    queue.push(draft);save('queue',queue);msg('Added to the service queue');useTab(tab);
   }));
   actions.append(button('Go live',()=>take(draft,selectIndex),'primary'));
  }else if(tab==='bible')library(q);
  else if(tab==='hymn'){
   if(pick.length){
    const song=pick[0],parts=hymnParts(song);
    $('title').textContent=song.title;
    parts.forEach((t,i)=>item(t,()=>stage(songPart(song.title,parts,i)),'Slide '+(i+1)));
    actions.append(button('Edit lyrics',()=>editSong(song)));
   }else{
    songList(q);
   }
  }else if(tab==='slide'){
   const input=make('textarea','');input.placeholder='Write an announcement or a lyric…';input.maxLength=650;
   input.value=slideText;input.oninput=()=>{slideText=input.value;};
   list.append(input,button('Save & preview',()=>{
    const text=input.value.trim();if(!text)return msg('Type a slide first.');
    const cue={label:'',text};slides=[cue,...slides].slice(0,60);save('slides',slides);slideText='';stage(cue);
   }));
   actions.append(button('+ Image slide',()=>window.KOGGPickPhoto(image=>{
    const cue={text:'',label:'',image};slides=[cue,...slides].slice(0,60);save('slides',slides);tab='slide';stage(cue);
   },msg)));
   for(const [i,s] of slides.entries())row(s,i,slides);
  }else{
   if(!queue.length)list.append(make('p','Prepare your readings, songs and announcements here. Choose an item in another tab and tap + Queue.'));
   queue.forEach((cue,i)=>row(cue,i,queue));
  }
  if(mode)clampPanel();
 }
 function editSong(song){
  clearTimeout(wait);cancelSongSearch();main.classList.add('song-editing');
  const name=make('input'),sheet=make('textarea');
  name.placeholder='Song title';name.maxLength=120;name.value=song?.title||'';
  sheet.placeholder='Paste lyrics. Leave a blank line between slides.';sheet.maxLength=20000;sheet.value=song?.lyrics||'';
  const index=myHymns.indexOf(song);
  editing={changed:()=>name.value!==(song?.title||'')||sheet.value!==(song?.lyrics||'')};
  $('title').textContent=song?'Edit lyrics':'Add lyrics';$('back').hidden=true;
  list.replaceChildren(name,sheet,make('small','Blank lines split slides. Long sections split every four lines.'));
  actions.replaceChildren(button('Cancel',()=>{if(allowLeavingEditor())draw();}),button(index<0?'Save a copy':'Save edits',()=>{
   const next={title:name.value.trim(),lyrics:sheet.value.trim(),author:'My songs'};
   if(!next.title||!hymnParts(next).length)return msg('Enter a title and lyrics.');
   if(index<0)myHymns.unshift(next);else myHymns[index]=next;
   save('songs',myHymns);editing=null;pick=[next];query.value='';draw();
  },'primary'));
  if(index>=0)actions.append(button('Delete',()=>{if(confirm('Remove this song from this phone?')){myHymns.splice(index,1);save('songs',myHymns);editing=null;useTab('hymn');}}));
  $('lookup').hidden=true;name.focus();
 }
 function row(cue,i,arr){
  const container=make('div','','queueitem'),inQueue=arr===queue;
  const label=cue.label||cue.text.slice(0,50)||'Image slide';
  if(cue.image){const thumbnail=make('img','','thumb');thumbnail.src=cue.image;thumbnail.alt='';container.append(thumbnail);}
  container.append(button((inQueue?(i+1)+'. ':'')+label,()=>stage(cue,inQueue?i:-1)));
  if(inQueue&&i>0){
   const up=button('↑',()=>{[arr[i],arr[i-1]]=[arr[i-1],arr[i]];if(activeIndex===i)activeIndex--;else if(activeIndex===i-1)activeIndex++;save('queue',queue);preview();draw();});
   up.setAttribute('aria-label','Move up '+label);container.append(up);
  }
  const remove=button('×',()=>{
   if(inQueue){if(activeIndex===i)activeIndex=-1;else if(activeIndex>i)activeIndex--;}
   arr.splice(i,1);save(inQueue?'queue':'slides',arr);preview();draw();
  });
  remove.setAttribute('aria-label','Remove '+label);container.append(remove);list.append(container);
 }
 async function load(){
  const name=$('edition').value,ticket=++loadId;
  $('edition').disabled=true;
  if(tab==='bible')draw();
  try{
   const data=await (await offlineBibles.read(bibleFile(name))).json();
   if(!S.bibleData(data))throw Error();
   if(ticket!==loadId)return;
   books=data.books;edition=name;searchIndex=null;
   // Quick View renders plain Scripture. The full deck keeps the study links.
   if(name==='kjvs')for(const book of books)for(const chapter of book.chapters)
    chapter.forEach((text,i)=>{chapter[i]=text.replace(/\[[GH]\d+\]/gi,'');});
   if(native||['kjv','bsb'].includes(name)||offlineBibles.prefs().files.includes(bibleFile(name)))save('edition',edition);
   if(tab==='bible'){pick=[];draft=null;}
   preview();
  }catch{
   if(ticket!==loadId)return;
   $('edition').value=edition||'kjv';
   msg('Could not open '+(offlineBibles.entries.get(bibleFile(name))?.name||'Bible')+'. Check Offline Bibles or reconnect.');
   if(!edition&&name!=='kjv')return load();
  }finally{
   if(ticket===loadId){
    $('edition').disabled=false;
    if(tab==='bible'){draw();if(!books)list.replaceChildren(button('Retry opening Bible',load));}
   }
  }
 }
 function speak(results){
  if(tab!=='bible'||!books||!results?.length)return;
  // A retry replaces the previous draft, even if this time nothing matches.
  draft=null;pick=[];selectIndex=-1;
  const cues=new Map();
  for(const phrase of results.slice(0,4))for(const cue of references(phrase))cues.set(cue.label,cue);
  if(cues.size===1)return stage([...cues.values()][0]);
  query.value=results[0];draw();
  if(!cues.size)return msg('Check the words and choose a match.');
  list.replaceChildren();for(const cue of cues.values())item(cue.label,()=>stage(cue),cue.text.slice(0,85));
 }
 window.koggSpeech=words=>{
  if(!$('remoteScreen').hidden){$('remoteFrame').contentWindow?.koggRemoteSpeech?.(words);return;}
  speak(words);
 };
 $('mic').onclick=()=>{
  if(native)return native.speak($('language').value);
  const API=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!API)return msg('Voice unavailable here. Use the keyboard microphone.');
  if(rec){rec.abort();return;}
  const r=rec=new API();r.lang=$('language').value;r.maxAlternatives=4;
  r.onresult=e=>speak(Array.from(e.results[0],x=>x.transcript));
  r.onerror=()=>msg('Voice unavailable. Type the passage or try another language.');
  r.onend=()=>{rec=null;$('mic').classList.remove('hot');};
  try{r.start();$('mic').classList.add('hot');}catch{r.onend();}
 };
 const panel=$('console'),screen=$('projection'),bar=$('mirrorBar'),arrow=$('mirrorArrow');
 let tapTimer,barTimer,barPosition,fitMirror,layoutFrame;
 // Only the phone's mirror responds to the picker. Paired TVs and external
 // displays keep their original typography and receive no extra slide.
 function layoutMirror(){
  cancelAnimationFrame(layoutFrame);
  layoutFrame=requestAnimationFrame(()=>{
   const controls=!bar.hidden?bar:main.classList.contains('open')?panel:null;
   let top=0,right=0,bottom=0,left=0;
   if(mode&&controls){
    const x=controls.offsetLeft,y=controls.offsetTop,w=controls.offsetWidth,h=controls.offsetHeight;
    const beside=Math.max(x,innerWidth-x-w);
    const above=Math.max(y,innerHeight-y-h);
    if(beside>=260&&beside/innerWidth>above/innerHeight){
     if(x>innerWidth-x-w)right=innerWidth-x;else left=x+w;
    }else if(above>=115){
     if(y>innerHeight-y-h)bottom=innerHeight-y;else top=y+h;
    }
   }
   screen.style.padding=[top,right,bottom,left].map(n=>n+'px').join(' ');
   fitMirror?.();
  });
 }
 if(window.ResizeObserver)new ResizeObserver(()=>{if(mode)layoutMirror();}).observe(panel);
 function syncArrow(){
  arrow.hidden=!mode||blank||!bar.hidden||main.classList.contains('open');
  layoutMirror();
 }
 arrow.onclick=showBar;
 // Only the control bar moves. The verse always keeps the full screen.
 function positionBar(){
  if(bar.hidden)return;
  const roomX=Math.max(0,innerWidth-bar.offsetWidth),roomY=Math.max(0,innerHeight-bar.offsetHeight);
  const x=barPosition?roomX*barPosition.x:roomX/2;
  const y=barPosition?roomY*barPosition.y:roomY-16;
  bar.style.left=Math.round(x)+'px';bar.style.top=Math.max(0,Math.round(y))+'px';
 }
 function hideBar(){
  clearTimeout(tapTimer);clearTimeout(barTimer);lastTap=0;
  if(bar.contains(document.activeElement))screen.focus();
  bar.hidden=true;syncArrow();
 }
 function retireBar(){
  clearTimeout(barTimer);
  if(!bar.hidden)barTimer=setTimeout(hideBar,5000);
 }
 function liveChapter(){
  return live?.edition===edition&&books?.[live.b]?.chapters?.[live.c-1];
 }
 function showBar(){
  if(!mode||main.classList.contains('open'))return;
  const reading=!!liveChapter();
  $('barChapters').hidden=$('barVerses').hidden=!reading;
  $('barDecks').hidden=reading;
  bar.hidden=false;syncArrow();positionBar();retireBar();
 }
 function choosePassage(depth){
  if(!mode)return;
  const book=liveChapter()?live.b:null;
  tab='bible';draft=null;selectIndex=-1;query.value='';
  pick=book==null||depth===0?[]:depth===1?[book]:[book,live.c];
  open(true);panel.scrollTop=0;draw();
  const selected=pick.length===1?live.c:pick.length===2?live.v:null;
  if(selected){
   const active=list.children[selected-1];
   active?.setAttribute('aria-current','true');
   if(active)list.scrollTop=active.offsetTop-list.offsetTop-(list.clientHeight-active.offsetHeight)/2;
  }
 }
 $('barBooks').onclick=()=>choosePassage(0);
 $('barChapters').onclick=()=>choosePassage(1);
 $('barVerses').onclick=()=>choosePassage(2);
 $('barDecks').onclick=()=>open();
 $('barMic').onclick=()=>{choosePassage(0);$('mic').click();};
 $('barExit').onclick=quit;
 bar.onpointerdown=()=>clearTimeout(barTimer);
 bar.onpointerup=bar.onpointercancel=retireBar;
 bar.onkeydown=()=>clearTimeout(barTimer);
 function clampPanel(x=panel.offsetLeft,y=panel.offsetTop){
  if(!mode||!main.classList.contains('open'))return;
  panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,x))+'px';
  panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,y))+'px';
 }
 function hide(){
  main.classList.remove('open');hideBar();clearTimeout(timer);$('toast').hidden=true;screen.focus();
 }
 function open(compact=false){
  main.classList.add('open');hideBar();panel.classList.toggle('passage-picker',compact);
  clampPanel();
 }
 async function keepAwake(){
  try{if(!document.hidden&&!wake){wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null);}}catch{}
 }
 function mirror(){
  if(editing){if(!allowLeavingEditor())return;draw();}
  $('options').close();mode=true;document.body.classList.add('mirror');screen.hidden=false;hide();preview();
  if(!live)open();
  document.documentElement.requestFullscreen?.().catch(()=>{});native?.immersive(true);keepAwake();
 }
 function quit(){
  mode=false;hideBar();clearTimeout(moveTimer);gesture=null;
  screen.hidden=true;main.classList.remove('open');document.body.classList.remove('mirror');
  panel.classList.remove('passage-picker');
  panel.removeAttribute('style');if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  native?.immersive(false);preview();
 }
 $('enter').onclick=mirror;$('quit').onclick=quit;
 function draggable(handle,box,move,tap){
  let start;
  handle.onpointerdown=e=>{
   if(!e.isPrimary)return;
   start={x:e.clientX,y:e.clientY,l:box.offsetLeft,t:box.offsetTop};
   handle.setPointerCapture(e.pointerId);
  };
  handle.onpointermove=e=>{
   if(!start||!e.isPrimary||!handle.hasPointerCapture(e.pointerId))return;
   const dx=e.clientX-start.x,dy=e.clientY-start.y;
   if(Math.hypot(dx,dy)>6)start.drag=true;
   if(start.drag)move(start.l+dx,start.t+dy);
  };
  handle.onpointerup=()=>{if(start?.drag)layoutMirror();};
  handle.onpointercancel=()=>{start=null;layoutMirror();};
  handle.onclick=e=>{if(!e.detail||!start?.drag)tap();start=null;};
 }
 draggable($('handle'),panel,clampPanel,hide);
 draggable($('barGrip'),bar,(x,y)=>{
  const fraction=(v,space)=>Math.max(0,Math.min(1,v/Math.max(1,space)));
  barPosition={x:fraction(x,innerWidth-bar.offsetWidth),y:fraction(y,innerHeight-bar.offsetHeight)};
  positionBar();
 },()=>open());
 screen.onpointerdown=e=>{
  if(!e.isPrimary)return;
  clearTimeout(tapTimer);
  screen.setPointerCapture(e.pointerId);gesture={x:e.clientX,y:e.clientY,second:lastTap&&Date.now()-lastTap<340};
  moveTimer=setTimeout(()=>{gesture=null;open();},490);
 };
 screen.onpointermove=e=>{if(e.isPrimary&&gesture&&Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>10)clearTimeout(moveTimer);};
 screen.onpointercancel=()=>{clearTimeout(moveTimer);gesture=null;lastTap=0;};
 screen.onpointerup=e=>{
  if(!e.isPrimary)return;clearTimeout(moveTimer);
  const g=gesture;gesture=null;if(!g)return;
  if(main.classList.contains('open'))return hide();
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  if(Math.abs(dx)>36&&Math.abs(dx)>Math.abs(dy)){lastTap=0;step(dx<0?1:-1);}
  else if(Math.hypot(dx,dy)<12){
   if(g.second){lastTap=0;cover();}
   else{
    lastTap=Date.now();
    // Wait for a second tap before revealing anything on the mirrored screen.
    tapTimer=setTimeout(()=>{lastTap=0;if(bar.hidden)showBar();else hideBar();},340);
   }
  }
 };
 screen.oncontextmenu=e=>e.preventDefault();
 document.addEventListener('keydown',e=>{
  if(e.repeat||$('options').open||!$('remoteScreen').hidden||e.target.closest('input,textarea,select')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(['PageDown','ArrowRight'].includes(e.key))step(1);
  else if(['PageUp','ArrowLeft'].includes(e.key))step(-1);
  else if(e.key.toLowerCase()==='b')cover();
  else if(mode&&e.key==='Enter'&&e.target===screen)open();
  else if(mode&&e.key==='Escape')quit();else return;
  e.preventDefault();
 });
 window.addEventListener('resize',()=>{preview();clampPanel();positionBar();if(mode)layoutMirror();});
 document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&mode)open();});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(live||mode))keepAwake();});
 function options(settings,remote=false){
  $('pairRemote').hidden=!remote;$('preferences').hidden=!settings||remote;$('outputs').hidden=settings||remote;
  $('options').querySelector('h2').textContent=remote?'KOGG Remote':settings?'Settings':'Display';
  $('options').showModal();
 }
 $('mirror').onclick=$('connect').onclick=()=>options(false);$('mirrorSettings').onclick=$('settings').onclick=()=>options(true);
 if(native?.studioOutput){
  const panel=$('studio'),operator=$('operator'),mirror=$('studioMirror');
  $('fullStudio').hidden=false;$('browserStudio').hidden=true;
  mirror.onload=()=>{
   if(mirror.hidden)return;
   const surface=mirror.contentDocument;
   let start;
   surface.addEventListener('touchstart',e=>{
    start=e.touches.length===1?e.touches[0]:null;
   },{passive:true});
   surface.addEventListener('touchend',e=>{
    if(!start||!e.changedTouches.length)return;
    const end=e.changedTouches[0],dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
    start=null;
    if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*1.4)operator.contentWindow.koggPhoneStep?.(dx<0?1:-1);
   },{passive:true});
  };
  let projecting=false;
  const stopOutput=()=>{
   native.studioOutput(false);native.immersive(false);projecting=false;
   mirror.hidden=$('endStudioOutput').hidden=true;mirror.removeAttribute('src');
   $('studioOutput').textContent='Output';
  };
  $('fullStudio').onclick=()=>{
   if(live&&!blank)return msg('Blank the phone output before switching to Full Presenter.');
   if(!$('disconnect').hidden)return msg('Disconnect the paired TV before switching to Full Presenter.');
   if(!allowLeavingEditor())return;
   cancelSongSearch();
   try{
    const settings=JSON.parse(localStorage.getItem('cp_settings')||'{}');
    if(!settings.mode)localStorage.setItem('cp_settings',JSON.stringify({...settings,mode:'local'}));
    // A stale live cue, notice or name tag must never follow a previous session.
    localStorage.setItem('cp_live',JSON.stringify({mode:'blank',slides:[],index:0}));
   }catch{return msg('Cannot open saved work. Check available storage.');}
   main.hidden=true;panel.hidden=false;
   operator.src='../index.html?android=1';
  };
  $('studioOutput').onclick=window.koggStudioOutput=()=>{
   if(panel.hidden)return;
   if(projecting)return stopOutput();
   if(native.connected()){
    native.studioOutput(true);projecting=true;$('studioOutput').textContent='Stop output';
   }else{
    native.immersive(true);mirror.src='../display.html?native=1';
    mirror.hidden=$('endStudioOutput').hidden=false;
   }
  };
  $('endStudioOutput').onclick=stopOutput;
  $('quickReturn').onclick=()=>{
   if(!confirm('Return to phone controls? Output will close. Save edits in Full Presenter before leaving.'))return;
   stopOutput();operator.removeAttribute('src');panel.hidden=true;main.hidden=false;
   draw();
  };
  window.koggBack=()=>{
   if(offlineBibles.dismiss())return;
   if($('options').open){$('options').close();return;}
   if(!mirror.hidden){stopOutput();return;}
   if(!panel.hidden){
    try{if(operator.contentWindow.KOGGOfflineBibles?.dismiss()||operator.contentWindow.koggDismissMenu?.())return;}catch{}
    $('quickReturn').click();return;
   }
   if(!$('remoteScreen').hidden){$('leaveRemote').click();return;}
   if(editing){if(allowLeavingEditor())draw();return;}
   if(mode){quit();return;}
   if(draft||pick.length){$('back').click();return;}
   native.minimize();
  };
  window.addEventListener('kogg-output-lost',stopOutput);
 }
 $('remoteMode').onclick=()=>{
  if(live&&!blank)return msg('Blank your phone output before switching to Remote.');
  options(false,true);
 };
 function showPhoto(){
  $('backgroundSample').hidden=!background;
  if(background)$('bgThumb').src=background;else $('bgThumb').removeAttribute('src');
 }
 $('setPhoto').onclick=()=>window.KOGGPickPhoto(image=>{background=image;save('background',image);showPhoto();},msg);
 $('clearPhoto').onclick=()=>{background='';save('background','');showPhoto();};
 showPhoto();
 for(const k of opts){const field=$(k);field.value=read(k,k==='size'?'6':field.value);field.onchange=()=>save(k,field.value);}
 offlineBibles.init({quick:true,current:()=>bibleFile(edition),changed:refreshOffline});
 refreshOffline();
 const preferred=offlineBibles.prefs().defaultFile||bibleFile(read('edition','kjv'));
 $('edition').value=offlineBibles.entries.has(preferred)?offlineBibles.id(preferred):'kjv';
 $('edition').onchange=load;
 if(native?.releaseCode){
  const check=$('checkUpdate'),state=$('updateState'),link=$('getUpdate');
  $('appUpdates').hidden=false;
  window.koggStudioUpdate=()=>{options(true);if(link.hidden)check.click();$('appUpdates').scrollIntoView({block:'nearest'});};
  $('studioUpdate').onclick=$('phoneUpdate').onclick=window.koggStudioUpdate;
  check.onclick=async()=>{
   if(check.disabled)return;
   check.disabled=true;
   state.textContent='Checking for updates…';
   try{
    const info=await window.KOGGRelease.android();
    link.href=info.url;
    link.textContent='Get Android update ↗';
    const newer=info.code>native.releaseCode();
    state.textContent=newer?'Android '+info.version+' is available. Update after the service.':'You have the latest Android preview.';
    link.hidden=$('phoneUpdate').hidden=$('studioUpdate').hidden=!newer;
    $('studioTitle').hidden=newer;
    $('settings').classList.toggle('update-ready',newer);
    $('settings').title=newer?'Settings · update available':'Settings';
    if(newer&&!live&&!mode)msg('Android update available in Settings.');
   }catch{
    state.textContent='Both update checks failed. Reconnect and try again.';
    if($('phoneUpdate').hidden){
     link.href=window.KOGGRelease.releases;
     link.textContent='View releases on GitHub ↗';
     link.hidden=false;
    }
   }
   finally{check.disabled=false;}
  };
  check.onclick();
  window.addEventListener('online',()=>{if(!live&&!mode)check.onclick();});
 }
 $('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);$('blank').onclick=$('cover').onclick=cover;
 $('mirrorUndo').onclick=$('undo').onclick=()=>{const prior=undo.pop();if(prior)take(prior.live,queue.indexOf(prior.entry),false,true);};
 $('back').onclick=()=>{if(draft)draft=null;else pick.pop();draw();};
 document.querySelectorAll('[data-tab]').forEach(el=>el.onclick=()=>{if(allowLeavingEditor())useTab(el.dataset.tab);});
 $('songOnline').onclick=searchSongs;
 query.onkeydown=e=>{
  if(e.key!=='Enter'||e.isComposing)return;
  e.preventDefault();
  if(tab==='hymn')searchSongs();
  else{query.blur();draw();}
 };
 query.oninput=()=>{cancelSongSearch();clearTimeout(wait);wait=setTimeout(draw,140);};
 const addr=$('tvAddress');if(native)addr.href='https://kogg-presenter.pages.dev/tv';
 if(native)addr.closest('p').lastChild.textContent=' on your TV. Tap Scan TV code here. Both devices need internet.';
 addr.textContent=addr.href.replace(/^https?:\/\//,'');
 if(native){
  $('install').hidden=true;
  $('hdmi').hidden=false;window.koggExternal=on=>{
   if(!on&&!$('studio').hidden)window.dispatchEvent(new Event('kogg-output-lost'));
   $('hdmi').textContent=on?'External display ready. Send a slide to begin.':'Connect a compatible external screen for a private display.';
   $('out').textContent=on?'HDMI linked':'Display';
  };window.koggExternal(native.connected());
 }
 async function boot(){
  preview();draw();
  const lib=fetch('../data/hymns.json').then(r=>r.json()).then(data=>{hymns=data.hymns;if(tab==='hymn')draw();}).catch(()=>msg('Hymns unavailable. Reconnect and reopen.'));
  await Promise.all([load(),lib]);
  if(native){$('ready').textContent='Offline library';return;}
  $('ready').textContent='Preparing offline…';
  try{
   const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./'});
   function offerUpdate(){
    if(!reg.waiting||!reg.active)return;
    const button=$('phoneUpdate');
    button.textContent='Update ready';
    button.hidden=false;
    button.onclick=()=>{
     options(true);
     $('appUpdates').hidden=false;
     $('checkUpdate').hidden=true;
     $('getUpdate').hidden=true;
     $('updateState').textContent='After the service, close all KOGG phone tabs and reopen the app to use the new version.';
     $('appUpdates').scrollIntoView({block:'nearest'});
    };
   }
   window.KOGGRelease.watchWeb(reg,version=>{
    const button=$('phoneUpdate');
    button.textContent='Update available';
    button.hidden=false;
    button.onclick=()=>{
     options(true);
     $('appUpdates').hidden=false;
     $('checkUpdate').hidden=true;
     $('updateState').textContent='Presenter v'+version+' is available. Reopen after the service when the main site is reachable.';
     $('getUpdate').hidden=false;
     $('getUpdate').textContent='View releases on GitHub ↗';
     $('getUpdate').href=window.KOGGRelease.releases;
     $('appUpdates').scrollIntoView({block:'nearest'});
    };
   });
   const notify=()=>{if(reg.active)$('ready').textContent='Ready offline';offerUpdate();};
   reg.addEventListener('updatefound',()=>reg.installing?.addEventListener('statechange',offerUpdate));
   notify();if(reg.installing)reg.installing.addEventListener('statechange',()=>{
    if(reg.installing?.state==='redundant'||!reg.active&&!reg.installing)$('ready').textContent='Reconnect to prepare offline';
    notify();
   });
   navigator.serviceWorker.ready.then(notify);
  }catch{$('ready').textContent='Online only';}
 }
 document.addEventListener('pointerdown',keepAwake,{once:true});
 boot();
})();
