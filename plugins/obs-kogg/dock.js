/* The private URL grants dock control only. Never put it in a query or storage. */
(()=>{'use strict';
 const $=id=>document.getElementById(id),key=location.hash.slice(1);
 const random=()=>crypto.randomUUID().replaceAll('-',''),client=random();
 const text=(id,value)=>{const el=$(id);if(el.textContent!==String(value))el.textContent=value;};
 const show=(id,on=true)=>$(id).hidden=!on;
 const click=(id,fn)=>$(id).onclick=fn;
 let paused=false,lastInput=Date.now();
 let timer,polling=false,state,pending,received,revision,lastStatus=0,view=0,tab='bible',books,cue,index=0;
 let listening=false,voiceSession=0,seq=0,started=0,voiceTimer;
 function error(msg=''){text('error',msg);show('error',!!msg);}
 function button(label,fn,hint){
  const b=document.createElement('button');b.textContent=label;b.onclick=fn;
  if(hint!==undefined){const p=document.createElement('small');p.textContent=hint;b.className='item';b.append(p);}
  return b;
 }
 function options(id,items,value){
  $(id).replaceChildren(...items.map(o=>new Option(o.label||o.name,o.id)));
  if(value!==undefined)$(id).value=value;
 }
 const vmix=location.pathname==='/vmix.html'&&location.port==='8768';
 if(vmix){show('mic',false);text('status','Looking for vMix…');}
 async function api(path,body){
  if(vmix){
   if(!window.opener||window.opener.closed)throw Error('Open this control window from Presenter.');
   return window.opener.KOGGVMix.request(path,body);
  }
  const post=body!==undefined;
  const r=await fetch('/v1/'+path,{method:post?'POST':'GET',cache:'no-store',signal:AbortSignal.timeout(2300),
   ...(post?{headers:{'Content-Type':'application/json',Authorization:'Bearer '+key,'X-Kogg-Client':client},body:JSON.stringify(body)}:{})});
  const data=await r.json();
  if(!r.ok)throw Error(data.message||(r.status===401||r.status===403?'Copy a fresh control dock URL from source Properties.':'Check KOGG Connect in OBS.'));
  return data;
 }
 function cancel(){
  if(pending)pending.reject(Error('Cancelled'));
  pending=null;
 }
 function action(action,value){
  if(!state)return Promise.reject(Error('Waiting for Presenter.'));
  lastInput=Date.now();
  cancel();error();
  return new Promise((resolve,reject)=>{
   pending={job:{id:random(),action,value,route:state.route},resolve,reject,time:Date.now(),sent:false};
   clearTimeout(timer);poll();
  });
 }
 function lost(msg){
  if(listening)stop();
  cancel();state=null;view++;cue=null;books=null;received=undefined;
  $('list').replaceChildren();$('words').value='';
  show('desk',false);show('monitor');text('status',msg);
 }
 function update(s){
  // Poll replies include the complete, flat status object even when the
  // operator hasn't touched anything. Avoid rebuilding unchanged controls.
  if(state&&Object.keys(s).length===Object.keys(state).length&&Object.keys(s).every(k=>state[k]===s[k]))return;
  const justBlanked=state?.mode==='normal'&&s.mode==='blank';
  const first=!state,changed=state&&state.route!==s.route,edition=state&&state.edition!==s.edition;
  state=s;show('monitor',false);show('desk');
  text('route',s.isolated?(vmix?'vMix only':'OBS only'):'Shared');$('route').dataset.solo=s.isolated;
  $('full').classList.toggle('active',s.layout.startsWith('full'));
  $('lower').classList.toggle('active',s.layout.startsWith('lower'));
  $('surface').value=s.auto?'auto':s.layout.endsWith('transparent')?'transparent':'background';
  const normal=s.mode==='normal',playing=normal&&s.total;
  text('signalLabel',!normal?s.mode.toUpperCase():playing?'LIVE':'READY');
  text('live',s.title);text('count',s.total>1?(s.index+1)+' / '+s.total:'');
  text('blank',normal?'Blank':'Resume');$('blank').classList.toggle('resume',!normal);
  $('prev').disabled=$('next').disabled=!playing;show('player',s.video&&normal);text('play',s.playing?'Pause':'Play');
  $('tag').classList.toggle('active',s.tag);$('notice').classList.toggle('active',s.notice);
  if(listening&&(changed||edition||justBlanked))stop();
  if(first||edition&&tab==='bible'&&pending?.job.action!=='books')openTab('bible');
 }
 async function poll(){
  if(polling||paused)return;
  polling=true;
  let delay=800,submitted;
  try{
   if(!state||Date.now()-lastStatus>2500){
    const s=await api('status');lastStatus=Date.now();
    text('sources',s.sources);
    if(!s.connected||!s.hasState){revision=null;text('signal','—');}
    else if(s.revision!==revision){revision=s.revision;text('signal',new Date().toLocaleTimeString());}
    if(!s.sources){text('hint',vmix?'Paste the input URL into Add Input → Web Browser.':'In OBS, choose Sources → + → KOGG Presenter. Then click Output in Presenter.');lost(vmix?'Waiting for vMix':'Add KOGG Presenter');return;}
    if(!s.connected||!s.hasState){text('hint','Open KOGG Presenter on this computer and click Output. Approve the first connection in OBS.');lost('Waiting for Presenter');return;}
    if(!vmix&&!/^[0-9a-f]{64}$/.test(key)){
     lost('Receiving output');text('hint','Open Docks → KOGG Live in OBS for controls.');return;
    }
   }
   const task=pending;
   const job=task&&!task.sent?task.job:{};
   if(task){task.sent=true;submitted=job.id;}
   const reply=await api('dock',{...job,received});
   if(!reply.state){lost('Waiting for Presenter');text('hint','Keep Presenter open. Select Output and check for updates.');delay=400;return;}
   const r=reply.result;if(r?.id)received=r.id;
   update(reply.state);
   if(pending&&r?.id===pending.job.id){
    const p=pending;pending=null;
    if(r.ok)p.resolve(r.data);else p.reject(Error(r.error||'Check Presenter.'));
   }
   if(pending&&Date.now()-pending.time>19000){pending.reject(Error('Timed out. Check output before retrying.'));pending=null;}
   // The dock lease lasts 4.5 s. A hidden panel still renews it.
   delay=pending?85:document.hidden?1900:listening||Date.now()-lastInput<10000?365:780;
  }catch(e){
   // Only the explicit "busy" response guarantees that the command was never queued.
   if(state&&e.message.includes('busy')){
    if(submitted&&pending?.job.id===submitted){
     if(Date.now()-pending.time<1600){pending.sent=false;delay=110;}
     else{pending.reject(e);pending=null;error(e.message);}
    }
   }
   else{lost('Waiting for connection');text('hint',e.message.includes('Another control dock')?'Use the active KOGG Live panel. You can close this duplicate.':e.message);}
  }finally{polling=false;if(!paused)timer=setTimeout(poll,pending&&!pending.sent&&pending.job.id!==submitted?0:delay);}
 }
 function report(e){if(e.message!=='Cancelled')error(e.message);}
 const command=(a,v)=>action(a,v).catch(report);
 function reset(){
  cue=null;index=0;$('take').disabled=$('edit').disabled=true;show('editor',false);
  $('list').className='';$('list').replaceChildren();$('crumb').replaceChildren();error();
 }
 function crumbs(...items){$('crumb').replaceChildren(...items);}
 function title(label){const t=document.createElement('strong');t.textContent=label;return t;}
 function list(items,kind=''){
  $('list').className=kind;
  $('list').replaceChildren(...(items.length?items:[title('Nothing here yet.')]));
 }
 async function query(a,v,then){
  const step=++view;reset();crumbs(title('Loading…'));
  try{const data=await action(a,v);if(view===step){crumbs();then(data);}}
  catch(e){if(view===step){crumbs();report(e);}}
 }
 function choose(i){
  index=i;
  [...$('list').children].forEach((b,j)=>b.classList.toggle('selected',i===j));
  $('take').disabled=!cue?.rows[i];
  if(cue)$('take').title=cue.rows[i]?.label||cue.title;
 }
 function stage(data){
  cue=data;$('edit').disabled=data.kind!=='song';
  const back=tab==='songs'?()=>songs():tab==='bible'?()=>bookList():()=>decks();
  crumbs(button('‹ Back',back),title(data.title));
  const tiles=data.kind==='deck';
  list(data.rows.map((row,i)=>{
   const b=button(tiles?(row.kind?row.kind.toUpperCase()+' · '+row.label:row.text||row.label):row.label,()=>choose(i),tiles?undefined:row.text);
   b.title=row.text||row.label;b.ondblclick=()=>{choose(i);take();};
   if(tiles){
    if(row.image)b.style.backgroundImage='linear-gradient(#0005,#0005),url('+row.image+')';
    else if(row.bg&&!/url/i.test(row.bg)){b.style.background=row.bg;b.style.color=row.color||'';}
   }
   return b;
  }),tiles?'tiles':'');
  choose(0);$('body').scrollTop=0;
 }
 function take(){
  if(!cue?.rows[index]||pending?.job.action==='take')return;
  action('take',{token:cue.token,index}).catch(report);
 }
 function previewVerse(value,after){
  return query('verse',{...value,edition:books?.edition||state.edition},data=>{stage(data);after?.(data);});
 }
 function chapters(book){
  ++view;reset();crumbs(button('‹ Books',()=>bookList()),title(book.name));
  list(Array.from({length:book.count},(_,i)=>button(i+1,()=>verses(book,i+1))),'numbers');
  $('body').scrollTop=0;
 }
 function verses(book,ch){
  query('verses',{book:book.index,chapter:ch,edition:books.edition},data=>{
   crumbs(button('‹ '+book.name,()=>chapters(book)),title('Chapter '+ch));
   list(data.verses.map(n=>button(n,()=>previewVerse({r:{bookIdx:book.index,ch,vFrom:n,vTo:n}}))),'numbers');
   $('body').scrollTop=0;
  });
 }
 const norm=s=>s.toLowerCase().replace(/[\s.]/g,'');
 function bookList(filter=''){
  if(!books)return;
  ++view;reset();const q=norm(filter),alias=books.aliases[q];
  const found=books.books.filter(b=>[b.name,b.standard].some(n=>norm(n).startsWith(q)||n===alias));
  crumbs(title(q?'Matches':'Choose a book'));
  list(found.map(b=>button(b.name,()=>chapters(b))),'books');
  if(!found.length)list([button('Search the Bible',find)]);
 }
 function loadBooks(edition){
  return query('books',edition,data=>{
   books=data;options('edition',data.editions,data.edition);bookList();
  });
 }
 function history(pinned){
  if(!books)return;
  ++view;reset();crumbs(button('‹ Books',()=>bookList()),title(pinned?'Pinned':'Recent'));
  list((pinned?books.pins:books.recent).map(row=>button(row.label,()=>previewVerse({r:row.r}))));
 }
 function find(){
  const q=$('query').value.trim();
  if(!q)return bookList();
  if(/\d\s*[:. ]\s*\d|\bverse\b/i.test(q))return previewVerse({query:q});
  const m=q.match(/^(.+?)\s*(\d+)$/),book=m&&books?.books.find(b=>norm(b.name)===norm(m[1])||b.standard===books.aliases[norm(m[1])]);
  if(book)return verses(book,+m[2]);
  query('search',q,d=>{
   crumbs(title('Matches · '+d.name));
   list(d.results.map(row=>button(row.label,()=>previewVerse({query:row.label}),row.detail)));
  });
 }
 function songs(online=false){
  query(online?'online':'songs',$('song').value,d=>{
   crumbs(title(online?'Online results':'Library & draft'));
   list(d.results.map(row=>button(row.label,()=>query('song',row.token,stage),row.detail)));
  });
 }
 function deck(){
  const p=$('plan');
  query('deck',{index:+p.value,name:p.selectedOptions[0].textContent},stage);
 }
 function decks(){
  query('decks',null,names=>{
   options('plan',names.map((label,id)=>({label,id})));deck();
  });
 }
 function openTab(name){
  tab=name;
  document.querySelectorAll('[data-tab]').forEach(b=>{
   show(b.dataset.tab,b.dataset.tab===tab);b.classList.toggle('active',b.dataset.tab===tab);
  });
  if(name!=='bible'&&listening)stop();
  show('voice',false);show('target',false);show('overlays',false);
  $('body').scrollTop=0;
  if(tab==='bible')loadBooks();else if(tab==='songs')songs();else decks();
 }
 document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>openTab(b.dataset.tab));
 click('history',()=>loadBooks().then(()=>{if(tab==='bible')history(false);}));
 click('pins',()=>history(true));click('find',find);
 $('edition').onchange=e=>loadBooks(e.target.value);
 $('query').oninput=e=>bookList(e.target.value.replace(/\d+[:\s]*\d*$/,'').trim());
 $('query').onkeydown=e=>{if(e.key==='Enter')find();};
 $('song').onkeydown=e=>{if(e.key==='Enter')songs();};
 click('local',()=>songs());click('online',()=>songs(true));click('reload',decks);
 $('plan').onchange=deck;
 click('setlist',()=>query('deck',{index:1,name:'Service'},data=>stage(data)));
 click('edit',()=>{if(!cue)return;$('words').value=cue.lyrics;show('editor');$('words').focus();});
 click('cancel',()=>show('editor',false));
 click('apply',async()=>{
  if(!cue||!$('words').value.trim())return error('Enter lyrics before applying.');
  try{const revised=await action('edit',{token:cue.token,text:$('words').value});show('editor',false);stage(revised);}
  catch(e){report(e);}
 });
 click('take',take);click('prev',()=>command('previous'));click('next',()=>command('next'));
 click('blank',()=>{if(listening)stop();command(state.mode==='normal'?'blank':'resume');});
 click('play',()=>command(state.playing?'pause':'play'));click('restart',()=>command('restart'));
 function layout(kind){command('layout',kind+'-'+(state.layout.endsWith('transparent')?'transparent':'background'));}
 click('lower',()=>layout('lower'));click('full',()=>layout('full'));
 $('surface').onchange=e=>command('layout',e.target.value==='auto'?'auto':state.layout.split('-')[0]+'-'+e.target.value);
 function panel(id){
  const open=$(id).hidden;
  for(const name of ['target','voice','overlays'])show(name,open&&name===id);
  $('body').scrollTop=0;
  return open;
 }
 click('route',()=>panel('target'));click('graphics',()=>panel('overlays'));
 for(const id of ['separate','shared'])click(id,()=>{if(listening)stop();show('target',false);command('route',id==='separate');});
 click('tag',()=>command('tag',{name:$('name').value,role:$('role').value}));
 click('notice',()=>command('notice',{text:$('noticeText').value}));
 click('hideTag',()=>command('hide-tag'));click('hideNotice',()=>command('hide-notice'));click('logo',()=>command('logo'));
 const assist=(op,source)=>api('assist',{op,source});
 async function sources(){
  try{
   const d=await assist('list');options('source',[{name:'Select audio source',id:''},...d.sources]);
   if(!d.sources.length)text('heard','Add an audio input in OBS, then refresh.');
  }catch(e){report(e);}
 }
 function indicator(active){
  listening=active;
  for(const id of ['source','style','refresh','allow'])$(id).disabled=active;
  $('mic').classList.toggle('on',active);
  text('listen',active?'Stop listening':'Start listening');
 }
 function stop(message='Listening stopped.'){
  voiceSession++;clearTimeout(voiceTimer);
  if(listening)assist('stop').catch(()=>{});
  indicator(false);$('allow').checked=false;$('level').value=0;text('heard',message);
 }
 async function readVoice(session){
  if(session!==voiceSession)return;
  try{
   const d=await assist('read');
   if(session!==voiceSession)return;
   if(!d.active)return stop(d.message||'Check the Windows English speech pack.');
   $('level').value=d.level;
   const mode=$('style').value;
   if(mode==='once'&&Date.now()-started>18000)return stop('No clear reference. Try again or type it.');
   if(!d.heard)text('heard',d.message+' · '+$('source').selectedOptions[0].textContent);
   if(d.heard&&d.seq!==seq){
    seq=d.seq;
    const phrase=d.heard;
    text('heard',phrase+' · '+d.confidence+'%');
    if(!pending&&!document.hidden&&tab==='bible'&&!$('query').matches(':focus')){
     const auto=mode==='auto'&&$('allow').checked&&d.confidence>=92&&/\bchapter\b.*\bverse\b/i.test(phrase);
     const target=state.route,edition=state.edition,at=Date.now();
     $('query').value=phrase;
     previewVerse({query:phrase,spoken:true},data=>{
      if(data.review)text('heard',phrase+' · Check '+data.title+' before Go live');
      if(auto&&data.review===false&&session===voiceSession&&state?.route===target&&state.edition===edition&&!document.hidden&&Date.now()-at<2500)take();
     });
     if(mode==='once')return stop(phrase+' · review before going live.');
    }
   }
   voiceTimer=setTimeout(()=>readVoice(session),275);
  }catch(e){if(session===voiceSession)stop(e.message);}
 }
 click('mic',()=>{
  if(tab!=='bible')openTab('bible');
  if(panel('voice')&&!listening)sources();
 });
 click('refresh',sources);
 $('style').onchange=()=>{show('consent',$('style').value==='auto');$('allow').checked=false;};
 click('listen',async()=>{
  if(listening)return stop();
  const id=$('source').value;
  if(!id)return error('Choose the preacher’s audio source in OBS.');
  if($('style').value==='auto'&&!$('allow').checked)return error('Confirm automatic display or use suggestions.');
  const session=++voiceSession;
  error();indicator(true);started=Date.now();
  try{
   const d=await assist('start',id);
   if(session!==voiceSession)return;
   if(!d.active)return stop(d.message||'Audio unavailable.');
   seq=d.seq;readVoice(session);
  }catch(e){if(session===voiceSession)stop(e.message);}
 });
 function wake(){
  const cold=Date.now()-lastInput>=10000;
  lastInput=Date.now();
  if(!document.hidden&&!polling&&(cold||!state)){clearTimeout(timer);poll();}
 }
 document.addEventListener('pointerdown',wake,{passive:true});
 document.addEventListener('keydown',wake);
 document.addEventListener('visibilitychange',()=>{
  if(document.hidden){if(listening)stop();return;}
  lastInput=0;wake();
 });
 window.addEventListener('pagehide',()=>{paused=true;if(listening)stop();clearTimeout(timer);});
 window.addEventListener('pageshow',()=>{if(paused){paused=false;lastInput=0;wake();}});
 poll();
})();
