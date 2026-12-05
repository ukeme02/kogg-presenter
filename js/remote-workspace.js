/* Fast, touch-friendly Scripture and lyrics controls for the paired phone. */
((scope)=>{
 'use strict';
 function create({send,canSend,feedback,jumpInput}) {
  const doc=scope.document,$=id=>doc.getElementById(id),jumpForm=$('remoteJump');
  const workspace=doc.createElement('section');workspace.id='remoteWorkspace';workspace.hidden=true;
  workspace.innerHTML='<div class="remote-workspace-tabs" role="group" aria-label="Content controls">'+
   '<button type="button" data-workspace="quick" aria-pressed="true">Quick Go</button>'+
   '<button type="button" data-workspace="scripture" aria-pressed="false">Scripture</button>'+
   '<button type="button" data-workspace="lyrics" aria-pressed="false">Lyrics</button></div>'+
   '<div id="remoteQuickPane"><div id="remoteQuickResults" class="remote-results"></div></div>'+
   '<div id="remoteScripturePane" hidden><div class="remote-picker-head"><strong id="remotePickTitle">Choose a book</strong>'+
   '<button id="remotePickBack" type="button" hidden>Back</button></div><p id="remotePickHint" class="help"></p>'+
   '<input id="remoteBookSearch" type="search" aria-label="Find a book" placeholder="Find a book" autocomplete="off">'+
   '<div id="remotePickGrid" class="remote-pick-grid"></div></div>'+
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
  const tabs=[...workspace.querySelectorAll('[data-workspace]')];
  let pane='quick',pickStep='books',books=null,book=null,chapter=null,verses=[],editor=null,quickToken='';
  let available=false,quickTimer,lyricsTimer,queuedQuick=null,queuedLyrics=null,voiceAction='';

  function status(message){$('remoteWorkspaceStatus').textContent=message;}
  function action(label,onClick,className){
   const button=doc.createElement('button');button.type='button';button.textContent=label;
   if(className)button.className=className;
   button.setAttribute('data-content-control','');button.disabled=!canSend();
   button.addEventListener('click',onClick);return button;
  }
  async function request(name,value,message,target=status){
   if(!canSend())return false;
   target(message||'');
   const ok=await send(name,value);
   if(!ok)target(feedback()==='Sending…'?'':feedback()||'No confirmation from the laptop. Try again.');
   return ok;
  }
  function openPane(next){
   pane=next;status('');
   for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.workspace===pane));
   $('remoteQuickPane').hidden=pane!=='quick';$('remoteScripturePane').hidden=pane!=='scripture';$('remoteLyricsPane').hidden=pane!=='lyrics';
   if(pane==='scripture'&&!books)loadBooks();
   if(pane==='lyrics'&&!lyricResults.childElementCount)lookupLyrics();
  }
  function loadBooks(){
   request('scripture-books',undefined,'Loading Bible books…');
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
    const filtered=books.books.filter(item=>[item.name,item.standard].some(name=>name.toLocaleLowerCase().includes(query)));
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
   if(!results.length)status(quick?'No matches on the laptop. Try a reference, words, or a title.':'No lyrics match. Try different words or Search online.');
  }
  function runQuick(){
   const query=jumpInput.value.trim();queuedQuick=null;quickToken='';quickResults.replaceChildren();
   if(!query){status('');return;}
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
   const ok=await request(voiceAction||(selection?'quick-select':'quick-display'),selection||query,'Sending to Presenter…');
   if(ok&&query===jumpInput.value.trim()){
    jumpInput.value='';quickToken='';voiceAction='';quickResults.replaceChildren();
   }
   return ok;
  }
  function accept(data){
   if(!data?.kind)return;
   if(data.kind==='quick'&&data.query!==jumpInput.value.trim())return;
   if(data.kind==='lyrics'&&data.query!==lyricInput.value.trim())return;
   status(data.message||'');
   if(data.kind==='books'){
    books=data;pickStep='books';book=null;chapter=null;renderPicker();
   }else if(data.kind==='verses'&&pickStep==='chapters'&&book?.index===data.book&&books?.edition===data.edition){
    chapter=data.chapter;verses=data.verses;pickStep='verses';renderPicker();pickGrid.scrollTop=0;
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
   scope.clearTimeout(quickTimer);quickToken='';voiceAction='';quickResults.replaceChildren();quickTimer=scope.setTimeout(runQuick,230);
  });
  bookInput.addEventListener('input',renderPicker);
  $('remotePickBack').addEventListener('click',()=>{
   pickStep=pickStep==='verses'?'chapters':'books';renderPicker();pickGrid.scrollTop=0;
  });
  lyricInput.addEventListener('input',()=>{
   scope.clearTimeout(lyricsTimer);lyricResults.replaceChildren();lyricsTimer=scope.setTimeout(lookupLyrics,230);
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
  function receiveSpeech(value,action=''){
   openPane('quick');jumpInput.value=value;voiceAction=action;
   if(action){
    scope.clearTimeout(quickTimer);queuedQuick=null;quickToken='';quickResults.replaceChildren();
   }else runQuick();
  }
  function render(state,active){
   available=state?.workspace===true;workspace.hidden=!available;
   if(!available&&!dialog.open){
    workspace.before(jumpForm);$('remoteDeckToggle').after(voice);$('remoteDeckToggle').parentElement.after(voiceStatus);
   }else if(available&&jumpForm.parentElement!==$('remoteQuickPane')){
    $('remoteQuickPane').prepend(jumpForm);$('remoteJumpButton').before(voice);jumpForm.after(voiceStatus);
   }
   for(const control of workspace.querySelectorAll('[data-content-control]'))control.disabled=!canSend();
   $('remoteApplyLyrics').disabled=$('remoteDisplayLyrics').disabled=!canSend();
   if(!active&&dialog.open)$('remoteEditStatus').textContent='Disconnected. Keep this edit open and reconnect to apply it.';
   if(!state&&available===false){books=null;pickStep='books';quickToken='';}
   if(available&&canSend()){
    if(pane==='quick'&&queuedQuick!==null)scope.setTimeout(()=>{if(queuedQuick!==null&&canSend())runQuick();},0);
    if(pane==='lyrics'&&queuedLyrics!==null)scope.setTimeout(()=>{if(queuedLyrics!==null&&canSend())lookupLyrics();},0);
   }
  }
  return {accept,goLive,receiveSpeech,render};
 }
 scope.KOGGRemoteWorkspace={create};
})(window);
