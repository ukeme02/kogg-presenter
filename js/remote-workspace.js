/* Fast, touch-friendly Scripture and lyrics controls for the paired phone. */
((scope)=>{
 'use strict';
 function create({send,canSend,feedback,jumpInput}) {
  const doc=scope.document,$=id=>doc.getElementById(id),jumpForm=$('remoteJump');
  const layoutBar=doc.createElement('div');
  layoutBar.id='remoteLayout';layoutBar.hidden=true;
  layoutBar.setAttribute('role','group');layoutBar.setAttribute('aria-label','Live display layout');
  layoutBar.innerHTML='<button type="button" data-layout="auto" aria-label="Use slide settings">Auto</button>'+
   '<button type="button" data-layout="full">Full screen</button>'+
   '<button type="button" data-layout="lower">Lower third</button>'+
   '<button type="button" data-layout="transparent">Transparent</button>';
  $('remoteTools').prepend(layoutBar);
  const definitionBar=doc.createElement('div');
  definitionBar.className='remote-nav remote-secondary';definitionBar.hidden=true;
  definitionBar.innerHTML='<button type="button" data-part="previous">Previous part</button><button type="button" data-part="next">Next part</button><button type="button" data-part="verse">Back to verse</button>';
  layoutBar.after(definitionBar);
  const projector=doc.createElement('div');
  projector.id='remoteProjector';projector.hidden=true;
  projector.setAttribute('role','group');projector.setAttribute('aria-label','Windows projector');
  projector.innerHTML='<span>Projector</span><button type="button" data-projector="fullscreen">Fullscreen</button>'+
    '<button type="button" data-projector="restore">Restore window</button>';
  layoutBar.before(projector);
  const project=projector.querySelector('[data-projector=fullscreen]'),restore=projector.querySelector('[data-projector=restore]');
  for(const button of [project,restore])button.addEventListener('click',async()=>{
   if(await request('projector',button.dataset.projector,'Changing projector window…'))status('');
  });
  const partButtons=[...definitionBar.querySelectorAll('[data-part]')];
  for(const button of partButtons)button.addEventListener('click',()=>request('definition',button.dataset.part));
  const layoutButtons=[...layoutBar.querySelectorAll('[data-layout]')];
  let selectedLayout='auto',effectiveLayout='full-background';
  for(const button of layoutButtons)button.addEventListener('click',()=>{
   const choice=button.dataset.layout;
   const [size,surface]=effectiveLayout.split('-');
   const value=choice==='auto'?'auto':choice==='transparent'?
    size+'-'+(surface==='transparent'?'background':'transparent'):choice+'-'+surface;
   if(selectedLayout!==value)request('layout',value,'Changing layout…').then(ok=>{if(ok)status('');});
  });
  const workspace=doc.createElement('section');workspace.id='remoteWorkspace';workspace.hidden=true;
  workspace.innerHTML='<div class="remote-workspace-tabs" role="group" aria-label="Content controls">'+
   '<button type="button" data-workspace="quick" aria-pressed="true">Quick Go</button>'+
   '<button type="button" data-workspace="scripture" aria-pressed="false">Scripture</button>'+
   '<button type="button" data-workspace="bible" aria-pressed="false" hidden>Bible search</button>'+
   '<button type="button" data-workspace="lyrics" aria-pressed="false">Lyrics</button></div>'+
   '<div id="remoteQuickPane"><div id="remoteBookSuggestions" class="remote-book-suggestions" aria-label="Suggested Bible books"></div><div id="remoteQuickResults" class="remote-results"></div></div>'+
   '<div id="remoteScripturePane" hidden><div class="remote-picker-head"><strong id="remotePickTitle">Choose a book</strong>'+
   '<button id="remotePickBack" type="button" hidden>Back</button></div><p id="remotePickHint" class="help"></p>'+
   '<input id="remoteBookSearch" type="search" aria-label="Find a book" placeholder="Find a book" autocomplete="off">'+
   '<div id="remotePickGrid" class="remote-pick-grid"></div></div>'+
   '<div id="remoteBiblePane" hidden><form class="remote-form" id="remoteBibleForm"><label for="remoteBibleSearch">Search by words or an exact phrase</label>'+
   '<div><input id="remoteBibleSearch" type="search" maxlength="100" placeholder="Words you remember" autocomplete="off" autocapitalize="sentences">'+
   '<button type="submit" data-content-control>Search</button></div></form>'+
   '<p id="remoteBibleCoverage" class="help">Use quotes for an exact phrase.</p><div id="remoteBibleResults" class="remote-results"></div>'+
   '<div class="remote-bible-actions"><button id="remoteBiblePrev" type="button" data-content-control hidden>Previous results</button>'+
   '<button id="remoteBibleMore" type="button" data-content-control hidden>More results</button><button id="remoteBibleLive" type="button" disabled>Go live</button></div></div>'+
   '<div id="remoteLyricsPane" hidden><form class="remote-form" id="remoteLyricsForm"><label for="remoteLyricsSearch">Find lyrics</label>'+
   '<div><input id="remoteLyricsSearch" type="search" maxlength="100" placeholder="Song, artist, or words" autocomplete="off">'+
   '<button type="submit" data-content-control>Search</button></div></form>'+
   '<button id="remoteLyricsOnline" type="button" data-content-control>Search online</button>'+
   '<div id="remoteLyricsResults" class="remote-results"></div></div>'+
   '<p class="help" id="remoteWorkspaceStatus" role="status"></p>';
  $('remoteDeckToggle').parentElement.before(workspace);$('remoteQuickPane').prepend(jumpForm);
  const voice=$('remoteSpeak'),voiceStatus=$('remoteVoiceStatus');$('remoteJumpButton').before(voice);jumpForm.after(voiceStatus);
  const dialog=doc.createElement('dialog');
  dialog.id='remoteLyricsEdit';dialog.setAttribute('aria-labelledby','remoteEditTitle');
  dialog.innerHTML='<div class="remote-picker-head"><h2 id="remoteEditTitle">Quick edit</h2><form method="dialog"><button>Cancel</button></form></div>'+
   '<p class="help">Leave a blank line between slides. Apply edits to the laptop draft, or go live when ready.</p>'+
   '<label for="remoteEditText" class="remote-edit-label">Song lyrics</label>'+
   '<textarea id="remoteEditText" maxlength="10000" rows="8" spellcheck="true"></textarea>'+
   '<p id="remoteEditStatus" class="help" role="status"></p>'+
   '<div class="remote-edit-actions"><button id="remoteApplyLyrics" type="button">Apply to draft</button>'+
   '<button id="remoteDisplayLyrics" type="button">Go live</button></div>';
  workspace.after(dialog);
  const pickGrid=$('remotePickGrid'),bookInput=$('remoteBookSearch'),lyricInput=$('remoteLyricsSearch');
  const quickResults=$('remoteQuickResults'), lyricResults=$('remoteLyricsResults'),editText=$('remoteEditText');
  const suggestions=$('remoteBookSuggestions'),bibleInput=$('remoteBibleSearch'),bibleResults=$('remoteBibleResults');
  const scripture=scope.KOGGScripture;
  const tabs=[...workspace.querySelectorAll('[data-workspace]')];
  let pane='quick',pickStep='books',books=null,book=null,chapter=null,verses=[],editor=null,quickToken='';
  let available=false,quickTimer,lyricsTimer,queuedQuick=null,queuedLyrics=null,voiceAction='';
  let searchTools=false,edition,loadingBooks=false,bibleTimer,biblePage=null,bibleToken='',queuedBible=null,queuedSpeech=null;

  function status(message){$('remoteWorkspaceStatus').textContent=message;}
  function action(label,onClick,className){
   const button=doc.createElement('button');button.type='button';button.textContent=label;
   if(className)button.className=className;
   button.setAttribute('data-content-control','');button.disabled=!canSend();
   button.addEventListener('click',onClick);return button;
  }
  async function request(name,value,message,target=status,offset){
   if(!canSend())return false;
   target(message||'');
   const ok=await send(name,value,offset);
   if(!ok)target(feedback()==='Sending…'?'':feedback()||'No confirmation from the laptop. Try again.');
   return ok;
  }
  function openPane(next){
   pane=next;status('');
   for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.workspace===pane));
   $('remoteQuickPane').hidden=pane!=='quick';$('remoteScripturePane').hidden=pane!=='scripture';$('remoteLyricsPane').hidden=pane!=='lyrics';
   $('remoteBiblePane').hidden=pane!=='bible';
   if(pane==='scripture'&&!books)loadBooks();
   if(pane==='bible'&&queuedBible)lookupBible(queuedBible.offset);
   if(pane==='quick'&&queuedQuick!==null)runQuick();
   if(pane==='lyrics'&&!lyricResults.childElementCount)lookupLyrics();
  }
  async function loadBooks(){
   if(loadingBooks||!canSend())return;
   loadingBooks=true;
   try{
    if(pane==='scripture')await request('scripture-books',undefined,'Loading Bible books…');
    else await send('scripture-books');
   }finally{loadingBooks=false;}
  }
  function quickBooks(query){
   const parts=scripture?.referenceParts(query);
   if(!parts||!books||scripture.bookKey(parts.name).replace(/^\d/,'').length<2)return [];
   if(parts.chapter===0||parts.verse===0||parts.end===0)return [];
   return scripture.bookMatches(books.books,parts.name,books.aliases)
    .filter(entry=>!parts.chapter||parts.chapter<=entry.count).map(entry=>({entry,parts}));
  }
  function chooseBook(entry,parts={}){
   if(parts.verse){
    jumpInput.value=entry.standard+' '+parts.chapter+':'+parts.verse+(parts.end?'-'+parts.end:'');
    runQuick();return;
   }
   openPane('scripture');book=entry;pickStep='chapters';renderPicker();pickGrid.scrollTop=0;
   if(parts.chapter)request('scripture-verses',{edition:books.edition,book:entry.index,chapter:parts.chapter},'Loading verses…')
    .then(ok=>{if(!ok)invalidateBibleIfNeeded();});
  }
  function renderBookSuggestions(){
   suggestions.replaceChildren();
   const go=$('remoteJumpButton');
   go.textContent='Go live';
   if(voiceAction)return;
   const matches=quickBooks(jumpInput.value);
   if(matches.length===1&&!matches[0].parts.verse&&!quickToken)go.textContent='Open';
   if(matches.length===1&&matches[0].parts.verse)return;
   for(const {entry,parts} of matches){
    const label=entry.name+(parts.chapter?' '+parts.chapter+(parts.verse?':'+parts.verse+(parts.end?'-'+parts.end:''):''):'');
    const button=action(label,()=>chooseBook(entry,parts));
    button.setAttribute('aria-label',(parts.verse?'Choose ':parts.chapter?'See verses in ':'See chapters in ')+label);
    suggestions.append(button);
   }
  }
  function lookupBible(offset=0){
   const query=bibleInput.value.trim();
   bibleToken='';$('remoteBibleLive').disabled=true;
   if(query.length<3){queuedBible=null;bibleResults.replaceChildren();status(query?'Type at least three characters.':'');return;}
   queuedBible={query,offset};
   if(!canSend())return;
   queuedBible=null;
   request('bible-find',query,'Searching Bible…',status,offset);
  }
  function renderBiblePage(data){
   biblePage=data;bibleToken='';
   $('remoteBibleCoverage').textContent=data.name+' · Whole Bible'+(data.alternate?' · Go live uses KJV for this verse.':'');
   $('remoteBiblePrev').hidden=!data.offset;$('remoteBibleMore').hidden=!data.more;
   $('remoteBibleLive').disabled=true;
   bibleResults.replaceChildren();
   for(const result of data.results){
    const button=action('',()=>{
     bibleToken=result.token;
     for(const row of bibleResults.children)row.setAttribute('aria-pressed',String(row===button));
     $('remoteBibleLive').disabled=!canSend();status('Selected '+result.label+'. Tap Go live.');
    });
    button.setAttribute('aria-pressed','false');
    const name=doc.createElement('span');name.textContent=result.label;button.append(name);
    if(result.detail){const detail=doc.createElement('small');detail.textContent=result.detail;button.append(detail);}
    bibleResults.append(button);
   }
   bibleResults.scrollTop=0;
   status(data.results.length?'Matches '+(data.offset+1)+'–'+(data.offset+data.results.length):'No verses match. Try fewer or different words.');
  }
  function renderPicker(){
   if(!books)return;
   pickGrid.replaceChildren();
   pickGrid.classList.toggle('remote-pick-books',pickStep==='books');
   const title=$('remotePickTitle'),hint=$('remotePickHint');
   $('remotePickBack').hidden=pickStep==='books';
   bookInput.hidden=pickStep!=='books';
   if(pickStep==='books'){
    title.textContent='Choose a book';hint.textContent=books.name;
    const query=bookInput.value.toLocaleLowerCase().trim();
    const filtered=query&&scripture?scripture.bookMatches(books.books,query,books.aliases):books.books;
    for(const entry of filtered)pickGrid.append(action(entry.name,()=>{
     book=entry;pickStep='chapters';renderPicker();pickGrid.scrollTop=0;
    }));
    if(!filtered.length)hint.textContent='No books match. Try another name.';
   }else if(pickStep==='chapters'){
    title.textContent=book.name+' · Chapter';hint.textContent=books.name;
    for(let number=1;number<=book.count;number++){
     const button=action(String(number),async()=>{
      const selected=book;
      if(!await request('scripture-verses',{edition:books.edition,book:selected.index,chapter:number},'Loading verses…'))invalidateBibleIfNeeded();
     });
     button.setAttribute('aria-label','Chapter '+number);pickGrid.append(button);
    }
   }else{
    title.textContent=book.name+' '+chapter+' · Verse';
    hint.textContent=verses.length?'Tap a verse to go live.':'No verses available for this chapter.';
    for(const verse of verses){
     const button=action(String(verse),async()=>{
      if(await request('scripture-display',{edition:books.edition,book:book.index,chapter,verse})){
       for(const item of pickGrid.children)item.removeAttribute('aria-current');
       button.setAttribute('aria-current','true');
      }else invalidateBibleIfNeeded();
     });
     button.setAttribute('aria-label','Verse '+verse);pickGrid.append(button);
    }
   }
  }
  function invalidateBibleIfNeeded(){
   if(!/changed Bible/i.test(feedback()))return;
   books=null;book=null;chapter=null;pickStep='books';pickGrid.replaceChildren();loadBooks();
  }
  function renderResults(kind,results){
   const quick=kind==='quick',list=quick?quickResults:lyricResults;list.replaceChildren();
   for(const result of results){
    const row=doc.createElement('div');row.className='remote-result';
    const primary=action('',()=>{
     if(!quick){request('lyrics-display',result.token,'Opening song…');return;}
     quickToken=result.token;
     $('remoteJumpButton').textContent='Go live';
     for(const button of list.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button===primary));
     status('Selected '+result.label+'. Tap Go live.');
    });
    const title=doc.createElement('span');title.textContent=result.label;primary.append(title);
    if(quick)primary.setAttribute('aria-pressed','false');
    else primary.setAttribute('aria-label','Display '+result.label);
    if(result.detail){const hint=doc.createElement('small');hint.textContent=result.detail;primary.append(hint);}
    row.append(primary);
    if(!quick){
     const edit=action('Edit',()=>request('lyrics-open',result.token,'Opening quick edit…'));
     edit.setAttribute('aria-label','Edit '+result.label);row.append(edit);
    }
    list.append(row);
   }
   if(!results.length&&!suggestions.childElementCount)status(quick?'No matches. Try a reference, words, or a title.':'No lyrics match. Try different words or Search online.');
  }
  function runQuick(){
   const query=jumpInput.value.trim();queuedQuick=null;quickToken='';quickResults.replaceChildren();
   renderBookSuggestions();
   if(!query){status('');return;}
   if(quickBooks(query).some(({parts})=>!parts.verse)){status('Choose a book or enter a verse number.');return;}
   queuedQuick=query;
   if(!canSend())return;
   queuedQuick=null;request('quick-find',query,'Searching…');
  }
  function lookupLyrics(){
   const query=lyricInput.value.trim();queuedLyrics=query;lyricResults.replaceChildren();
   if(!canSend())return;
   queuedLyrics=null;request('lyrics-find',query,'Finding saved lyrics…');
  }
  async function goLive(){
   const query=jumpInput.value.trim();if(!query)return false;
   const selection=quickToken;
   scope.clearTimeout(quickTimer);queuedQuick=null;
   const matches=voiceAction||selection?[]:quickBooks(query);
   if(matches.length&&(!matches[0].parts.verse||matches.length>1)){
    if(matches.length===1){chooseBook(matches[0].entry,matches[0].parts);return true;}
    status('Choose the book you mean.');return false;
   }
   const ok=await request(voiceAction||(selection?'quick-select':'quick-display'),selection||query,'Sending to Presenter…');
   if(ok&&query===jumpInput.value.trim()){
    jumpInput.value='';quickToken='';voiceAction='';quickResults.replaceChildren();renderBookSuggestions();
   }
   return ok;
  }
  function accept(data){
   if(!data?.kind)return;
   if(data.edition && edition && data.edition!==edition)return;
   if(data.kind==='quick'&&data.query!==jumpInput.value.trim())return;
   if(data.kind==='lyrics'&&data.query!==lyricInput.value.trim())return;
   if(data.kind==='bible'&&(data.query!==bibleInput.value.trim()||data.edition!==edition))return;
   if(data.kind==='speech'&&data.query!==jumpInput.value.trim())return;
   if(data.kind!=='books'||pane==='scripture')status(data.message||'');
   if(data.kind==='books'){
    books=data;pickStep='books';book=null;chapter=null;renderPicker();renderBookSuggestions();
   }else if(data.kind==='verses'&&pickStep==='chapters'&&book?.index===data.book&&books?.edition===data.edition){
    chapter=data.chapter;verses=data.verses;pickStep='verses';renderPicker();pickGrid.scrollTop=0;
   }else if(data.kind==='bible'){
    renderBiblePage(data);
   }else if(data.kind==='speech'){
    if(data.matched)jumpInput.value=data.matched;
    renderBookSuggestions();renderResults('quick',data.results);
    if(data.matched&&data.results.length)status('Heard '+data.matched+'. Review it, then tap Go live.');
   }else if(data.kind==='quick'||data.kind==='lyrics'){
    if(data.kind==='quick'&&!jumpInput.value.trim())return;
    renderResults(data.kind,data.results);
   }else if(data.kind==='editor'){
    editor={token:data.token,text:data.text};editText.value=data.text;
    $('remoteEditTitle').textContent=data.title;$('remoteEditStatus').textContent='';
    if(!dialog.open)dialog.showModal();
   }
  }
  async function applyEdits(live){
   if(!editor)return;
   const value={token:editor.token,text:editText.value.trim()}, setStatus=message=>{$('remoteEditStatus').textContent=message;};
   if(!value.text){setStatus('Add lyrics before applying this edit.');return;}
   if(new TextEncoder().encode(JSON.stringify(value)).length>10000){setStatus('This edit is too large for the phone. Use Full edit on the laptop.');return;}
   if(await request(live?'lyrics-apply-live':'lyrics-apply',value,'Sending edits…',setStatus))dialog.close();
  }
  tabs.forEach(tab=>tab.addEventListener('click',()=>openPane(tab.dataset.workspace)));
  jumpInput.addEventListener('input',()=>{
   scope.clearTimeout(quickTimer);quickToken='';voiceAction='';queuedQuick=queuedSpeech=null;quickResults.replaceChildren();renderBookSuggestions();quickTimer=scope.setTimeout(runQuick,230);
  });
  bibleInput.addEventListener('input',()=>{
   scope.clearTimeout(bibleTimer);queuedBible=null;bibleResults.replaceChildren();biblePage=null;bibleToken='';
   $('remoteBibleLive').disabled=true;$('remoteBiblePrev').hidden=$('remoteBibleMore').hidden=true;
   bibleTimer=scope.setTimeout(()=>lookupBible(),270);
  });
  $('remoteBibleForm').addEventListener('submit',event=>{event.preventDefault();scope.clearTimeout(bibleTimer);lookupBible();});
  $('remoteBiblePrev').addEventListener('click',()=>{if(biblePage)lookupBible(Math.max(0,biblePage.offset-12));});
  $('remoteBibleMore').addEventListener('click',()=>{if(biblePage)lookupBible(biblePage.offset+12);});
  $('remoteBibleLive').addEventListener('click',async()=>{
   if(bibleToken&&await request('quick-select',bibleToken,'Sending verse to Presenter…'))status('Verse is live.');
  });
  bookInput.addEventListener('input',renderPicker);
  $('remotePickBack').addEventListener('click',()=>{
   pickStep=pickStep==='verses'?'chapters':'books';renderPicker();pickGrid.scrollTop=0;
  });
  lyricInput.addEventListener('input',()=>{
   scope.clearTimeout(lyricsTimer);queuedLyrics=null;lyricResults.replaceChildren();lyricsTimer=scope.setTimeout(lookupLyrics,230);
  });
  $('remoteLyricsForm').addEventListener('submit',event=>{event.preventDefault();scope.clearTimeout(lyricsTimer);lookupLyrics();});
  $('remoteLyricsOnline').addEventListener('click',()=>{
   const query=lyricInput.value.trim();
   if(query.length<3){status('Type at least three characters to search online.');return;}
   scope.clearTimeout(lyricsTimer);queuedLyrics=null;lyricResults.replaceChildren();
   request('lyrics-online',query,'Searching online lyrics…');
  });
  $('remoteApplyLyrics').addEventListener('click',()=>applyEdits(false));
  $('remoteDisplayLyrics').addEventListener('click',()=>applyEdits(true));
  dialog.addEventListener('close',()=>{editor=null;editText.value='';});
  editText.addEventListener('keydown',event=>{
   if(event.key!=='Enter'||event.shiftKey||event.isComposing||event.metaKey||event.ctrlKey||event.altKey)return;
   event.preventDefault();editText.setRangeText('\n\n',editText.selectionStart,editText.selectionEnd,'end');
  });
  function lookupSpeech(){
   if(!queuedSpeech||!canSend())return;
   const values=queuedSpeech;queuedSpeech=null;
   if(values[0]===jumpInput.value.trim())request('quick-speech',values,'Matching spoken reference…');
  }
  function receiveSpeech(value,action='',alternatives=[]){
   if(action==='bible-find'&&searchTools){
    queuedBible=null;bibleInput.value=value;openPane('bible');lookupBible();return;
   }
   openPane('quick');jumpInput.value=value;voiceAction=action;
   scope.clearTimeout(quickTimer);queuedSpeech=null;
   $('remoteJumpButton').textContent='Go live';
   if(action){
    queuedQuick=null;quickToken='';quickResults.replaceChildren();suggestions.replaceChildren();
   }else if(searchTools){
    queuedQuick=null;quickToken='';quickResults.replaceChildren();suggestions.replaceChildren();
    queuedSpeech=[value,...alternatives].slice(0,4);lookupSpeech();
   }else runQuick();
  }
  function render(state,active){
   available=state?.workspace===true;workspace.hidden=!available;
   layoutBar.hidden=!available||!state?.layout;
   const mode=state?.projector;
   projector.hidden=!available||!['closed','window','fullscreen','mixed'].includes(mode);
   project.disabled=!canSend()||mode==='fullscreen';
   restore.disabled=!canSend()||!['fullscreen','mixed'].includes(mode);
   project.setAttribute('aria-pressed',String(mode==='fullscreen'));
   restore.setAttribute('aria-pressed',String(mode==='window'));
   definitionBar.hidden=!available||!state?.definitionParts;
   for(const b of partButtons){
    const part=b.dataset.part;
    b.hidden=part!=='verse'&&!(state?.definitionParts>1);
    b.disabled=!canSend()||(part==='previous'&&!state?.definitionPage)||(part==='next'&&state?.definitionPage+1>=state?.definitionParts);
   }
   selectedLayout=state?.layout||'auto';
   effectiveLayout=state?.effective||'full-background';
   for(const button of layoutButtons){
    const choice=button.dataset.layout;
    const on=choice==='transparent'?effectiveLayout.endsWith('-transparent'):
     choice==='auto'?selectedLayout==='auto':selectedLayout.startsWith(choice+'-');
    button.setAttribute('aria-pressed',String(on));
    button.disabled=!canSend();
   }
   searchTools=state?.workspaceSearch===true;
   workspace.querySelector('[data-workspace=bible]').hidden=!searchTools;
   if(edition!==state?.bibleEdition){
    const hadEdition=!!edition;
    edition=state?.bibleEdition;
    // Clear the previous picker before enabling controls for a new edition.
    books=book=chapter=biblePage=null;
    pickStep='books';verses=[];quickToken=bibleToken='';
    pickGrid.replaceChildren();quickResults.replaceChildren();bibleResults.replaceChildren();
    $('remotePickBack').hidden=bookInput.hidden=$('remoteBiblePrev').hidden=$('remoteBibleMore').hidden=true;
    $('remotePickTitle').textContent='Choose a book';
    $('remotePickHint').textContent=edition?'Loading books…':'';
    $('remoteBibleCoverage').textContent='Use quotes for an exact phrase.';
    if(hadEdition){
     scope.clearTimeout(bibleTimer);scope.clearTimeout(quickTimer);
     queuedBible=queuedSpeech=queuedQuick=null;
     if(!voiceAction && jumpInput.value.trim())queuedQuick=jumpInput.value.trim();
     if(bibleInput.value.trim().length>=3)queuedBible={query:bibleInput.value.trim(),offset:0};
     status(edition?'Bible changed. Review the new results.':'');
    }
    renderBookSuggestions();
   }
   if(!searchTools&&pane==='bible')openPane('quick');
   if(!available&&!dialog.open){
    workspace.before(jumpForm);$('remoteDeckToggle').after(voice);$('remoteDeckToggle').parentElement.after(voiceStatus);
   }else if(available&&jumpForm.parentElement!==$('remoteQuickPane')){
    $('remoteQuickPane').prepend(jumpForm);$('remoteJumpButton').before(voice);jumpForm.after(voiceStatus);
   }
   for(const control of workspace.querySelectorAll('[data-content-control]'))control.disabled=!canSend();
   $('remoteBibleLive').disabled=!bibleToken||!canSend();
   $('remoteApplyLyrics').disabled=$('remoteDisplayLyrics').disabled=!canSend();
   if(!active&&dialog.open)$('remoteEditStatus').textContent='Disconnected. Keep this edit open and reconnect to apply it.';
   if(!state&&available===false){books=null;pickStep='books';quickToken='';}
   if(available&&canSend()){
    if(!books&&!loadingBooks&&(edition||pane==='scripture'))scope.setTimeout(()=>{if(!books)loadBooks();},0);
    if(pane==='quick'&&queuedQuick!==null)scope.setTimeout(()=>{if(queuedQuick!==null&&canSend())runQuick();},0);
    if(pane==='lyrics'&&queuedLyrics!==null)scope.setTimeout(()=>{if(queuedLyrics!==null&&canSend())lookupLyrics();},0);
    if(pane==='bible'&&queuedBible?.query===bibleInput.value.trim())scope.setTimeout(()=>{if(queuedBible&&canSend())lookupBible(queuedBible.offset);},0);
    if(pane==='quick'&&queuedSpeech)scope.setTimeout(lookupSpeech,0);
   }
  }
  function pauseLookups(){
   scope.clearTimeout(quickTimer);scope.clearTimeout(bibleTimer);scope.clearTimeout(lyricsTimer);
   queuedQuick=queuedBible=queuedLyrics=queuedSpeech=null;
  }
  return {accept,goLive,receiveSpeech,render,pauseLookups};
 }
 scope.KOGGRemoteWorkspace={create};
})(window);
