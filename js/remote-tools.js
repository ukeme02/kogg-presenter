/* Shared controls for the online and direct Wi-Fi phone pages. */
(function(scope){'use strict';
 const speechCommands=new Map([
  ['next','next'],['next slide','next'],['previous','previous'],['previous slide','previous'],['back','previous'],
  ['blank','blank'],['blank screen','blank'],['resume','resume'],['resume slides','resume'],['go live','resume'],
  ['logo','logo'],['show logo','logo'],['play video','play-video'],['pause video','pause-video'],['restart video','restart-video']
 ]);
 function speechIntent(transcript){
  const text=transcript.trim().toLowerCase().replace(/[,.!?]+$/,'').replace(/\s+/g,' ').replace(/^please\s+/,'');
  if(speechCommands.has(text))return {action:speechCommands.get(text)};
  const deck=text.match(/^(?:choose (?:a )?deck|open decks|find deck|search decks)(?: (.+))?$/);
  if(deck)return {action:'deck-list',value:deck[1]||''};
  const bible=text.match(/^(?:search (?:the )?(?:bible|scripture)(?: for)?|find verses? (?:about|with|for))\s+(.+)$/);
  if(bible)return {action:'bible-find',value:bible[1].slice(0,100)};
  const reference=/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|first|second|third)\b/;
  if(text.length<=100&&reference.test(text))return {action:'jump',value:text};
  return null;
 }
 function create({send,badge}){
  const doc=scope.document,$=id=>doc.getElementById(id),buttons=[...doc.querySelectorAll('[data-command]')];
  const tools=$('remoteTools'),speak=$('remoteSpeak'),voiceStatus=$('remoteVoiceStatus');
  const deckToggle=$('remoteDeckToggle'),deckPanel=$('remoteDecks'),deckSearch=$('remoteDeckSearch');
  const results=$('remoteDeckList'),deckPrev=$('remoteDeckPrev'),deckNext=$('remoteDeckNext');
  const jumpInput=$('remoteJumpInput'),Recognition=scope.SpeechRecognition||scope.webkitSpeechRecognition;
  const nativeVoice=scope.KOGGAndroid?.speak&&scope.parent!==scope;
  const voiceAvailable=(!!Recognition||!!nativeVoice)&&scope.isSecureContext!==false;
  let interactive=false,navigation=false,lastState=null,speech=null,deckQuery='',catalog=null;
  speak.hidden=!voiceAvailable;
  const navigationActions=['next','previous','blank','resume','logo'];
  const workspace=scope.KOGGRemoteWorkspace?.create({send:command,canSend:()=>interactive,
   feedback:()=>$('remoteStatus').textContent,jumpInput});
  function voiceMessage(message){voiceStatus.textContent=message;voiceStatus.hidden=!message;}
  function stopVoice(){
   if(!speech)return;
   const current=speech;speech=null;
   scope.clearTimeout(current.timer);
   try{current.rec.abort();}catch{}
   speak.textContent='Speak';speak.setAttribute('aria-pressed','false');voiceMessage('');
  }
  async function command(action,value,offset){stopVoice();return await send(action,value,offset);}
  function disabled(action,state){
   if(!(navigationActions.includes(action)?navigation:interactive))return true;
   if(action==='next')return state.mode!=='normal'||!state.scripture&&state.index>=state.total-1;
   if(action==='previous')return state.mode!=='normal'||!state.scripture&&state.index<=0;
   if(action==='blank')return state.mode==='blank';
   if(action==='logo')return !state.extended||state.mode==='logo';
   if(action==='resume')return state.extended?state.mode==='normal':state.mode!=='blank';
   if(action==='play-video')return state.video!=='paused';
   if(action==='pause-video')return state.video!=='playing';
   if(action==='restart-video')return !state.video;
   return false;
  }
  function deckButtons(){
   deckPrev.disabled=!interactive||!catalog?.offset;
   deckNext.disabled=!interactive||!catalog||catalog.offset+catalog.decks.length>=catalog.total;
   for(const button of results.querySelectorAll('button'))button.disabled=!interactive;
  }
  function deckVisibility(open){deckPanel.hidden=!open;deckToggle.setAttribute('aria-expanded',String(open));}
  function receiveCatalog(data){
   if(data?.kind){workspace?.accept(data);return;}
   if(!lastState?.extended||!Array.isArray(data?.decks))return;
   catalog=data;
   $('remoteDeckStatus').textContent=data.total?`${data.offset+1}–${data.offset+data.decks.length} of ${data.total} decks`:'No matching decks on the laptop.';
   $('remoteDeckPages').hidden=data.total<=data.decks.length;
   results.replaceChildren();
   for(const deck of data.decks){
    const button=doc.createElement('button'),type=doc.createElement('small');
    button.type='button';button.textContent=deck.title;type.textContent=deck.type;button.append(type);
    button.addEventListener('click',async()=>{if(await command('select-deck',deck.id)){deckVisibility(false);deckToggle.focus();}});
    results.append(button);
   }
   deckButtons();
  }
  function findDecks(query,offset=0){
   if(!interactive||!lastState?.extended)return;
   deckVisibility(true);deckQuery=query.trim().slice(0,100);
   $('remoteDeckStatus').textContent='Finding decks…';
   command('deck-list',deckQuery,offset).then(ok=>{if(!ok)$('remoteDeckStatus').textContent='Decks unavailable. Try Search again.';});
  }
  function applySpeech(transcript,alternatives=[]){
   const intent=speechIntent(transcript);
   if(lastState?.workspace&&workspace&&transcript.trim()&&intent?.action!=='deck-list'){
    const action=intent&&intent.action!=='jump'&&(intent.action!=='bible-find'||lastState.workspaceSearch)?intent.action:'';
    workspace.receiveSpeech(intent?.value||transcript.trim().replace(/[,.!?]+$/,'').slice(0,100),action,alternatives);
    if(action!=='bible-find')voiceMessage('Review the match, then tap Go live.');return;
   }
   if(!intent){voiceMessage('Try “Next”, “Show logo”, “Slide three” or “John three sixteen”.');return;}
   if(intent.action==='deck-list'){deckSearch.value=intent.value;findDecks(intent.value);return;}
   if(intent.action==='jump'||intent.action==='bible-find'){
    jumpInput.value=intent.value;voiceMessage('Review what you said, then tap Go live.');return;
   }
   if(disabled(intent.action,lastState)){voiceMessage('That control is unavailable for the current slide.');return;}
   command(intent.action);
  }
  function startVoice(){
   if(speech){stopVoice();return;}
   if(!interactive||!voiceAvailable)return;
   workspace?.pauseLookups();
   if(nativeVoice){
    const current={};speech=current;
    const finish=words=>{
     if(speech!==current)return;
     stopVoice();
     if(words?.length&&interactive)applySpeech(words[0],words.slice(1));
     else voiceMessage('No words heard. Try again.');
    };
    scope.koggRemoteSpeech=finish;
    current.timer=scope.setTimeout(()=>finish([]),20000);
    speak.textContent='Cancel voice';speak.setAttribute('aria-pressed','true');
    scope.KOGGAndroid.speak(scope.parent.document.getElementById('language')?.value||'en-NG');
    return;
   }
   try{
    const rec=new Recognition(),current={rec,heard:[]};speech=current;
    rec.lang=/^en\b/i.test(scope.navigator.language)?scope.navigator.language:'en-US';
    rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=4;
    function finish(message){if(speech!==current)return;stopVoice();voiceMessage(message);}
    function review(){
     if(speech!==current)return;
     if(!current.heard.length){finish('No words heard. Try “John chapter three verse sixteen”.');return;}
     stopVoice();applySpeech(current.heard[0],current.heard.slice(1));
    }
    rec.onstart=()=>{if(speech===current)voiceMessage('Listening… Try “John chapter three verse sixteen”.');};
    rec.onresult=event=>{
     const result=event.results[event.resultIndex||0];
     if(speech!==current||!result)return;
     current.heard=[...new Set(Array.from(result).map(item=>item?.transcript?.trim().slice(0,100)).filter(Boolean))].slice(0,4);
     if(result.isFinal===false){if(current.heard[0])voiceMessage('Heard “'+current.heard[0]+'”');return;}
     review();
    };
    rec.onerror=({error})=>finish(({'not-allowed':'Allow microphone access to use Speak.','service-not-allowed':'Speech is unavailable in this browser.','network':'Speech needs internet in this browser. You can type below.','audio-capture':'Microphone unavailable.'})[error]||'No command heard. Tap Speak to try again.');
    rec.onend=review;
    current.timer=scope.setTimeout(()=>finish('Listening timed out. Tap Speak to try again.'),15000);
    speak.textContent='Cancel voice';speak.setAttribute('aria-pressed','true');voiceMessage('Opening the microphone…');rec.start();
   }catch{stopVoice();voiceMessage('Speech is unavailable. Type a reference or use the controls below.');}
  }
  async function submitJump(){
   if(lastState?.workspace&&workspace)return workspace.goLive();
   const value=jumpInput.value.trim();
   if(value&&await command('jump',value)&&jumpInput.value.trim()===value)jumpInput.value='';
  }
  function render(state,{active,pending,reading}){
   interactive=!!state&&active&&!pending;
   navigation=!!state&&active&&(!pending||reading);
   if(speech&&(!interactive||state.revision!==lastState?.revision))stopVoice();
   lastState=state;
   $('remoteConnection').textContent=pending?'SENDING':active?badge:'NOT CONNECTED';
   $('remoteConnection').dataset.connected=String(active);
   $('remoteLabel').textContent=state?.label||'Your presentation will appear here';
   $('remoteDeckTitle').textContent=state?.title===state?.label?'':state?.title||'';
   $('remoteText').textContent=({blank:'Screen is blank',logo:'Logo screen',countdown:'Countdown running'})[state?.mode]||state?.text||'';
   $('remotePosition').textContent=state?.definitionParts?'Meaning '+(state.definitionPage+1)+' / '+state.definitionParts:state?.total?(state.index+1)+' / '+state.total:'';
   tools.hidden=!state?.extended;$('remoteLogo').hidden=tools.hidden;$('remoteVideo').hidden=tools.hidden||!state?.video;
   speak.disabled=deckToggle.disabled=$('remoteJumpButton').disabled=deckSearch.disabled=$('remoteDeckSubmit').disabled=!interactive;
   jumpInput.disabled=state?.workspace?!active:!interactive;
   if(!state?.extended){catalog=null;results.replaceChildren();deckVisibility(false);}
   buttons.forEach(button=>{button.disabled=disabled(button.dataset.command,state);});deckButtons();
   workspace?.render(state,active);
  }
  buttons.forEach(button=>button.addEventListener('click',()=>command(button.dataset.command)));
  speak.addEventListener('click',startVoice);
  $('remoteJump').addEventListener('submit',event=>{event.preventDefault();submitJump();});
  deckToggle.addEventListener('click',()=>{if(deckPanel.hidden)findDecks(deckSearch.value);else deckVisibility(false);});
  $('remoteDeckForm').addEventListener('submit',event=>{event.preventDefault();findDecks(deckSearch.value);});
  deckPrev.addEventListener('click',()=>{if(catalog)findDecks(deckQuery,Math.max(0,catalog.offset-10));});
  deckNext.addEventListener('click',()=>{if(catalog)findDecks(deckQuery,catalog.offset+catalog.decks.length);});
  scope.addEventListener('pagehide',stopVoice);
  doc.addEventListener('visibilitychange',()=>{if(doc.hidden)stopVoice();});
  return {render,onCatalog:receiveCatalog};
 }
 const api={create,speechIntent};if(typeof module!=='undefined')module.exports=api;else scope.KOGGRemoteTools=api;
})(typeof window!=='undefined'?window:globalThis);
