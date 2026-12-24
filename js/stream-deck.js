/* Stream is a lightweight control surface for the shared presentation output. */
(()=>{'use strict';
 const M=window.KOGGStream;let state;
 const fields={layout:'streamLayout',broadcastTheme:'streamTheme',graphicsTarget:'streamGraphicsTarget',l1:'ltLine1',l2:'ltLine2',style:'streamStyle',position:'streamPosition',size:'streamSize',accent:'streamAccent',alert:'streamAlert',duration:'streamDuration',motion:'streamMotion',method:'streamMethod',feed:'streamFeed',platform:'streamPlatform'};
 function store(){return baseLyrics()?sessionStorage:localStorage;}
 function key(){return baseLyrics()?'cp_stream_session':'cp_stream_device';}
 function save(){try{store().setItem(key(),JSON.stringify(state));}catch{$('streamStatus').textContent='Draft could not be saved. Keep this tab open.';}}
 function read(){for(const [k,id] of Object.entries(fields))state[k]=$(id).value;state=M.normalise(state);save();connection();}
 function load(){themeChoices();let raw={};try{raw=JSON.parse(store().getItem(key()))||{};}catch{}state=M.normalise(raw);for(const [k,id] of Object.entries(fields))$(id).value=state[k];$('streamDraftStatus').textContent=baseLyrics()?'Base · drafts kept for this tab session':'Drafts saved on this device';connection();renderLive();}
 function themeChoices(){const select=$('streamTheme'),value=select.value;select.innerHTML='<option value="">Use room theme</option>'+themes.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('');select.value=themes.some(t=>t.id===value)?value:'';}
 function connection(){
  const browser=state.method==='browser';$('streamBrowser').hidden=!browser;$('streamPlugin').hidden=state.method!=='plugin';
  const local=location.hostname==='127.0.0.1'&&location.protocol==='http:'&&location.port!=='8768';
  $('obsUrl').value=M.outputUrl(local?location.href:'http://127.0.0.1:8766/',state.feed);
  const instructions={obs:'Open Output, then add Window Capture in OBS and select that window. On macOS, use macOS Screen Capture. Keep the output visible and check the scene preview.',youtube:'Use OBS or another encoder to send your broadcast to YouTube. Capture the KOGG Output window in the encoder, then start streaming there.',facebook:'Use your streaming software to broadcast to Facebook Live. Capture KOGG Output as a source and check your scene before going live.',streamyard:'Open Output, then choose Present → Share screen in StreamYard. Select the Output window and add the shared screen to your broadcast.',other:'Share or capture the KOGG Output window using your platform’s screen-sharing controls. Browser Sources require a compatible broadcasting application.'};
  $('streamInstructions').textContent=state.method==='plugin'?'Click Output to send to the KOGG Presenter source in OBS. Approve the connection in OBS the first time.':browser?'For software that accepts a Browser Source: start the optional local bridge, open its KOGG operator, then add the URL below.':instructions[state.platform];
  const status=window.KOGGRelay?.status?.();$('streamConnection').textContent=status?.message||(local?'Bridge not checked yet.':'Open KOGG through the local bridge to check its connection. Window Capture works directly from this website.');
 }
 function renderLive(){if(!state)return;preview();themeChoices();connection();const broadcast=$('streamMonitorFeed').value==='broadcast',routed=M.route(live,broadcast),slide=routed.mode==='normal'?routed.slides?.[routed.index]:null,box=$('streamPreview'),theme=themeById(routed.themeId);applyOutputLook(box,theme);projectorPreview(box,slide?esc(stripStrongs(slide.text)):'',slide,routed,theme,{broadcast,overlay:broadcast});$('streamLiveStatus').textContent=(broadcast?'Broadcast':'Room')+': '+routed.mode+' · tag '+(routed.lowerThird?.on?'on':'off')+' · notice '+(routed.alert?.on?'on':'off');}
 $('streamApplyLayout').addEventListener('click',()=>{read();pushLive({broadcast:{layout:state.layout,broadcastTheme:state.broadcastTheme,graphicsTarget:state.graphicsTarget}});$('streamStatus').textContent='Output layouts applied. Use the Separate broadcast Browser Source for the stream.';});
 $('streamMonitorFeed').addEventListener('change',renderLive);
 function act(fn,message){try{read();pushLive(fn(state,live));$('streamStatus').textContent=message;}catch(err){$('streamStatus').textContent=err.message;}}
 Object.values(fields).forEach(id=>$(id).addEventListener('input',read));
 $('streamUsePreset').addEventListener('click',()=>{const preset=M.presets[$('streamPreset').value];if(!preset)return;state=M.normalise({...state,...preset});for(const [k,id] of Object.entries(fields))$(id).value=state[k];save();$('streamStatus').textContent='Template loaded. Edit the name and press Show.';});
 $('btnLtShow').addEventListener('click',()=>act(M.tag,'Name tag is live.'));
 $('btnLtHide').addEventListener('click',()=>pushLive({lowerThird:{on:false}}));
 $('streamShowNotice').addEventListener('click',()=>act(M.notice,'Notice is live.'));
 $('streamHideNotice').addEventListener('click',()=>pushLive({alert:{on:false}}));
 $('streamClear').addEventListener('click',()=>pushLive({lowerThird:{on:false},alert:{on:false}}));
 $('streamOpenOutput').addEventListener('click',()=>openPresentationOutput());
 $('streamCheck').addEventListener('click',async()=>{const b=$('streamCheck');b.disabled=true;$('streamConnection').textContent='Checking…';try{await window.KOGGRelay?.check?.();connection();}finally{b.disabled=false;}});
 $('btnCopyObs').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('obsUrl').value);$('streamStatus').textContent='Source URL copied.';}catch{$('obsUrl').focus();$('obsUrl').select();$('streamStatus').textContent='Select and copy the source URL above.';}});
 const layoutDialog=$('displayLayoutDialog');
 const layoutButtons={
  'full-background':$('displayFullBackground'),
  'full-transparent':$('displayFullTransparent'),
  'lower-background':$('displayLowerBackground'),
  'lower-transparent':$('displayLowerTransparent'),
  auto:$('displayUseSlide'),
 };
 const displayControls={
  slideInset:'displaySlideInset',slideScale:'displaySlideScale',slideOpacity:'displaySlideOpacity',
  tagInset:'displayTagInset',tagOpacity:'displayTagOpacity',tagEdge:'displayTagEdge',showLabel:'displayShowReference',
  width:'displayWidth',anchor:'displayAnchor',edge:'displayEdge',align:'displayAlign',wrap:'displayWrap',
  panelColor:'displayPanelColor',accent:'displayAccent',panelOpacity:'displayPanelOpacity'
 };
 const sliders=new Set(['slideInset','slideScale','slideOpacity','tagInset','tagOpacity','width','panelOpacity']);
 const looks=document.querySelectorAll('[data-panel-look]');
 const monitor=$('displayPreview'),canvas=$('displayCanvas'),draft=$('displayDraft');
 const lookKey='cp_output_look';
 let edits={},previewFrame=0;
 function refreshInsetLabel(id){$(id+'Value').textContent=$(id).value+'%';}
 function syncBandOpacity(){
  $('displaySlideOpacity').value=String(M.lowerThirdSettings(live.lowerThirdSettings).slideOpacity);
  refreshInsetLabel('displaySlideOpacity');
 }
 function sizePreview(){
  if(!layoutDialog.open||!canvas.parentElement)return;
  const [w,h]=$('displayAspect').value.split(':').map(Number);
  const area=canvas.parentElement;
  const width=Math.min(area.clientWidth,area.clientHeight*w/h);
  canvas.style.width=width+'px';
  canvas.style.height=width*h/w+'px';
  monitor.style.width=w*80+'px';
  monitor.style.height=h*80+'px';
  monitor.style.transform='scale('+width/(w*80)+')';
  canvas.classList.toggle('with-guides',$('displayGuides').checked);
 }
 function drawPreview(){
  previewFrame=0;
  if(!layoutDialog.open||!monitor.contentWindow?.renderLayoutPreview)return;
  const source=live.mode==='normal'&&live.slides?.[live.index];
  const sample=!source||source.media;
  const slide=sample?{text:'The Lord is my shepherd; I shall not want.',label:'Psalm 23:1'}:source;
  const view={...live,...edits,mode:'normal',strongsShowing:!sample&&live.strongsShowing,slides:[slide],index:0};
  if(live.textHighlight)view.textHighlight=live.textHighlight.index===live.index?{...live.textHighlight,index:0}:null;
  if(live.mode==='blank'){view.lowerThird=null;view.alert=null;}
  $('displayPreviewLabel').textContent=sample?'Sample slide':'Room preview';
  monitor.contentWindow.renderLayoutPreview(view,outputPreviewTheme());
 }
 function preview(){
  if(layoutDialog.open&&!previewFrame&&typeof requestAnimationFrame==='function')previewFrame=requestAnimationFrame(drawPreview);
 }
 monitor.addEventListener('load',()=>{sizePreview();preview();});
 if(typeof ResizeObserver==='function')new ResizeObserver(sizePreview).observe(canvas.parentElement);
 $('displayAspect').addEventListener('change',sizePreview);
 $('displayGuides').addEventListener('change',sizePreview);
 function syncPanel(){
  const view={...live,...edits},settings=M.lowerThirdSettings(view.lowerThirdSettings);
  const selected=M.displayLayouts.includes(view.outputLayout)?view.outputLayout:'auto';
  for(const [key,button] of Object.entries(layoutButtons))button.setAttribute('aria-pressed',String(key===selected));
  looks.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panelLook===settings.design)));
  for(const [key,id] of Object.entries(displayControls)){
   if(key==='showLabel')$(id).checked=settings.showLabel??outputPreviewTheme().showLabel!==false;
   else $(id).value=String(settings[key]);
   if(sliders.has(key))refreshInsetLabel(id);
  }
  $('displayApply').hidden=!draft.checked;
  $('displayDirect').hidden=draft.checked;
  $('displayTagControls').hidden=draft.checked;
  $('displayLayoutStatus').textContent=selected==='auto'?'Each slide uses its own layout. You can keep adjusting the controls here.':
   selected==='lower-transparent'?'Transparent output keeps all panel artwork clear.':
   selected!=='lower-background'?'Choose a lower third with background to see panel designs.':'';
  preview();
 }
 function changeLayout(patch,commit=true){
  edits={...edits,...patch};
  if(commit&&!draft.checked){pushLive(edits);edits={};}
  if(commit)syncPanel();else preview();
 }
 function changeSetting(key,value,commit){
  const settings=edits.lowerThirdSettings||live.lowerThirdSettings;
  changeLayout({lowerThirdSettings:M.lowerThirdSettings({...settings,[key]:value})},commit);
 }
 for(const [key,id] of Object.entries(displayControls)){
  const field=$(id);
  if(sliders.has(key)||field.type==='color')field.addEventListener('input',()=>{
   if(sliders.has(key))refreshInsetLabel(id);
   if(key!=='slideOpacity')changeSetting(key,field.value,false);
  });
  field.addEventListener('change',()=>{
   if(key==='slideOpacity'){
    pushLive({lowerThirdSettings:M.lowerThirdSettings({...live.lowerThirdSettings,slideOpacity:field.value})});
    return;
   }
   changeSetting(key,key==='showLabel'?field.checked:field.value,true);
  });
 }
 looks.forEach(b=>b.addEventListener('click',()=>changeSetting('design',b.dataset.panelLook,true)));
 draft.addEventListener('change',()=>{edits={};syncPanel();});
 $('displayApply').addEventListener('click',()=>{
  if(Object.keys(edits).length)pushLive(edits);
  edits={};layoutDialog.close();
 });
 $('saveDisplayLook').addEventListener('click',()=>{
  const view={...live,...edits};
  try{
   store().setItem(lookKey,JSON.stringify({outputLayout:view.outputLayout,lowerThirdSettings:M.lowerThirdSettings(view.lowerThirdSettings)}));
   $('displayLayoutStatus').textContent=baseLyrics()?'Look saved for this session.':'Look saved on this device.';
  }catch{$('displayLayoutStatus').textContent='Storage unavailable. Look could not be saved.';}
 });
 $('loadDisplayLook').addEventListener('click',()=>{
  let look;
  try{look=JSON.parse(store().getItem(lookKey));}catch{}
  if(!look){$('displayLayoutStatus').textContent='Save a look first.';return;}
  changeLayout({outputLayout:M.displayLayouts.includes(look.outputLayout)?look.outputLayout:null,lowerThirdSettings:M.lowerThirdSettings(look.lowerThirdSettings)});
 });
 $('resetDisplayLook').addEventListener('click',()=>changeLayout({lowerThirdSettings:M.lowerThirdSettings()}));
 function tagFields(){
  return {position:$('displayTagPosition').value,size:$('displayTagSize').value,style:$('displayTagStyle').value,accent:$('displayTagAccent').value};
 }
 function syncTag(){
  for(const [key,val] of Object.entries(tagFields()))$(fields[key]).value=val;
  read();
 }
 $('displayGraphicsTarget').addEventListener('change',()=>{
  $('streamGraphicsTarget').value=$('displayGraphicsTarget').value;
  read();
  pushLive({broadcast:{...live.broadcast,graphicsTarget:state.graphicsTarget}});
 });
 for(const id of ['displayTagPosition','displayTagSize','displayTagStyle','displayTagAccent']){
  $(id).addEventListener('change',()=>{
   syncTag();
   if(live.lowerThird?.on)pushLive({lowerThird:{...live.lowerThird,...tagFields()}});
  });
 }
 $('btnDisplayShowTag').addEventListener('click',()=>{
  try{
   const patch=M.tag({...tagFields(),l1:$('displayTagLine1').value,l2:$('displayTagLine2').value},live);
   $('ltLine1').value=patch.lowerThird.l1;
   $('ltLine2').value=patch.lowerThird.l2;
   syncTag();pushLive(patch);
   $('displayTagStatus').textContent='Name tag is live.';
  }catch(error){$('displayTagStatus').textContent=error.message;}
 });
 $('btnDisplayHideTag').addEventListener('click',()=>{
  pushLive({lowerThird:{...live.lowerThird,on:false}});
  $('displayTagStatus').textContent='Name tag hidden.';
 });
 $('btnDisplayLayout').addEventListener('click',()=>{
  edits={};draft.checked=false;
  const tag=live.lowerThird?.on?live.lowerThird:state;
  $('displayTagLine1').value=tag.l1||'';
  $('displayTagLine2').value=tag.l2||'';
  for(const [key,val] of Object.entries(M.look(tag)))$('displayTag'+key[0].toUpperCase()+key.slice(1)).value=val;
  $('displayGraphicsTarget').value=M.normalise(live.broadcast).graphicsTarget;
  $('displayTagStatus').textContent='';
  layoutDialog.showModal();
  if(!monitor.src)monitor.src='display.html?preview=1';
  sizePreview();syncPanel();
 });
 layoutDialog.addEventListener('close',()=>{edits={};draft.checked=false;monitor.removeAttribute?.('src');});
 $('btnCloseDisplayLayout').addEventListener('click',()=>layoutDialog.close());
 for(const [layout,button] of Object.entries(layoutButtons)){
  button.addEventListener('click',()=>{
   changeLayout({outputLayout:layout==='auto'?null:layout});
   if(layout!=='auto'&&!draft.checked)layoutDialog.close();
  });
 }
 document.querySelectorAll('[data-stream-pane]').forEach(b=>b.addEventListener('click',()=>{
  if(b.dataset.streamPane==='layout')syncBandOpacity();
  document.querySelectorAll('[data-stream-pane]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('streamPane-'+x.dataset.streamPane).hidden=!selected;});
 }));
 document.querySelectorAll('[data-tools-page]').forEach(b=>b.addEventListener('click',()=>{document.querySelector('.tools-content').scrollTop=0;document.querySelectorAll('[data-tools-page]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('tools-'+x.dataset.toolsPage).hidden=!selected;});}));
 function refreshLayout(){if(layoutDialog.open)syncPanel();}
 window.KOGGStreamDeck={load,renderLive,refreshLayout};load();
})();
