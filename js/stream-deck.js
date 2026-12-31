/* Stream is a lightweight control surface for the shared presentation output. */
(()=>{'use strict';
 const M=window.KOGGStream;let state;
 if(window.KOGGDesktop?.vmix){
  $('vmixWeb').hidden=true;$('vmixNative').hidden=false;
  $('vmixStart').onclick=async()=>{
   $('vmixStart').disabled=true;
   try{
    if(!window.KOGGOBS)await loadOperatorScript('obs-connect');
    if(!window.KOGGOBSDock)await loadOperatorScript('obs-desk');
    if(!window.KOGGVMix)await loadOperatorScript('vmix');
    await window.KOGGVMix.start();
   }catch(e){$('vmixMessage').textContent=e.message;}
   finally{$('vmixStart').disabled=false;}
  };
 }
 const fields={layout:'streamLayout',broadcastTheme:'streamTheme',graphicsTarget:'streamGraphicsTarget',feed:'streamFeed'};
 const methods={plugin:['methodPlugin','streamPlugin'],capture:['methodCapture','streamCapture'],browser:['methodBrowser','streamBrowser']};
 for(const [method,[id]] of Object.entries(methods))$(id).addEventListener('click',()=>{
  state.method=method;save();connection();
 });
 function store(){return baseLyrics()?sessionStorage:localStorage;}
 function key(){return baseLyrics()?'cp_stream_session':'cp_stream_device';}
 function save(){
  try{store().setItem(key(),JSON.stringify(state));return true;}
  catch{$('streamStatus').textContent='Draft could not be saved. Keep this tab open.';return false;}
 }
 function read(){
  for(const [k,id] of Object.entries(fields))state[k]=$(id).value;state=M.normalise(state);save();connection();describeDesign();}
 function load(){themeChoices();let raw={};try{raw=JSON.parse(store().getItem(key()))||{};}catch{}state=M.normalise(raw);for(const [k,id] of Object.entries(fields))$(id).value=state[k];$('streamDraftStatus').textContent=baseLyrics()?'Base · drafts kept for this tab session':'Drafts saved on this device';connection();renderLive();}
 function themeChoices(){const select=$('streamTheme'),value=select.value;select.innerHTML='<option value="">Use room theme</option>'+themes.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>').join('');select.value=themes.some(t=>t.id===value)?value:'';}
 function connection(){
  for(const [method,[button,panel]] of Object.entries(methods)){
   $(button).setAttribute('aria-pressed',String(state.method===method));
   $(panel).hidden=state.method!==method;
  }
  if(state.method!=='browser')return;
  const local=location.hostname==='127.0.0.1'&&location.protocol==='http:'&&location.port!=='8768';
  $('obsUrl').value=M.outputUrl(local?location.href:'http://127.0.0.1:8766/',state.feed);
  const status=window.KOGGRelay?.status?.();$('streamConnection').textContent=status?.message||(local?'Bridge not checked yet.':'Bridge unavailable here. Try Window capture.');
 }
 function renderLive(){if(!state)return;describeDesign();preview();themeChoices();connection();const broadcast=$('streamMonitorFeed').value==='broadcast',routed=M.route(live,broadcast),slide=routed.mode==='normal'?routed.slides?.[routed.index]:null,box=$('streamPreview'),theme=themeById(routed.themeId);applyOutputLook(box,theme);projectorPreview(box,slide?esc(stripStrongs(slide.text)):'',slide,routed,theme,{broadcast,overlay:broadcast});$('streamLiveStatus').textContent=(broadcast?'Broadcast':'Room')+': '+routed.mode+' · tag '+(routed.lowerThird?.on?'on':'off')+' · notice '+(routed.alert?.on?'on':'off');}
 $('streamApplyLayout').addEventListener('click',()=>{read();pushLive({broadcast:{layout:state.layout,broadcastTheme:state.broadcastTheme,graphicsTarget:state.graphicsTarget}});$('streamStatus').textContent='Feed settings applied.';});
 $('streamMonitorFeed').addEventListener('change',renderLive);
 function act(fn,message){try{read();pushLive(fn(state,live));$('streamStatus').textContent=message;}catch(err){$('streamStatus').textContent=err.message;}}
 Object.values(fields).forEach(id=>$(id).addEventListener('input',read));
 $('btnLtShow').addEventListener('click',()=>act(M.tag,'Name tag is live.'));
 for(const id of ['btnLtHide','btnDisplayHideTag'])$(id).addEventListener('click',()=>{
  pushLive({lowerThird:{...live.lowerThird,on:false}});
  returnToSlides('tag');
  describeDesign();$('streamStatus').textContent='Name tag hidden.';
 });
 $('streamShowNotice').addEventListener('click',()=>act(M.notice,'Notice is live.'));
 $('streamHideNotice').addEventListener('click',()=>pushLive({alert:{on:false}}));
 function returnToSlides(hidden){
  if(!layoutDialog.open||layer==='slides'||hidden!==layer)return;
  if(!isEdited(layer))selectLayer('slides');
  else $(layer+'Message').textContent='Off air. Your draft is still here.';
 }
 $('btnDisplayStopAlert').addEventListener('click',()=>{pushLive({alert:{on:false}});returnToSlides('alert');});
 for(const id of ['streamClear','btnDisplayClear'])$(id).addEventListener('click',()=>{
  pushLive({lowerThird:{...live.lowerThird,on:false},alert:{on:false}});
  returnToSlides(layer);
 });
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
  smartFit:'displaySmartFit',showLabel:'displayShowReference',
  referenceScale:'displayReferenceScale',
  width:'displayWidth',anchor:'displayAnchor',edge:'displayEdge',align:'displayAlign',wrap:'displayWrap',
  panelColor:'displayPanelColor',accent:'displayAccent',panelOpacity:'displayPanelOpacity'
 };
 const sliders=new Set(['referenceScale','slideInset','slideScale','slideOpacity','width','panelOpacity']);
 const looks=document.querySelectorAll('[data-panel-look]');
 const monitor=$('displayPreview'),canvas=$('displayCanvas'),draft=$('displayDraft');
 const lookKey='cp_output_look';
 let edits={},previewFrame=0,layer='slides',design,notice,geometry,drag;
 let initialTag,initialAlert;
 const grip=$('tagDrag'),axes={scale:'tagScale',x:'tagX',y:'tagY'};
 const slideKeys=[...Object.keys(displayControls).filter(k=>k!=='slideOpacity'),'design'];
 const slideSettings=raw=>{
  const settings=M.lowerThirdSettings(raw);
  return Object.fromEntries(slideKeys.map(k=>[k,settings[k]]));
 };
 // Stage deltas, never a stale snapshot of the other graphics or live slide.
 function layoutPatch(){
  const patch={...edits};
  if(edits.lowerThirdSettings)patch.lowerThirdSettings=M.lowerThirdSettings({...live.lowerThirdSettings,...edits.lowerThirdSettings});
  return patch;
 }
 function isEdited(key){
  if(key==='slides')return !!Object.keys(edits).length;
  if(key==='tag')return !!design&&JSON.stringify(design)!==initialTag;
  return !!notice&&JSON.stringify(notice)!==initialAlert;
 }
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
  const sample=(!source||source.media)&&layer==='slides';
  const slide=sample?{text:'The Lord is my shepherd; I shall not want.',label:'Psalm 23:1',isScripture:true}:source;
  const view={...live,...(layer==='slides'?layoutPatch():{}),mode:'normal',strongsShowing:!!source&&!sample&&live.strongsShowing,slides:slide&&!slide.media?[slide]:[],index:0};
  if(live.textHighlight)view.textHighlight=live.textHighlight.index===live.index?{...live.textHighlight,index:0}:null;
  if(live.mode==='blank'){view.lowerThird=null;view.alert=null;}
  if(layer==='tag'){
   const empty=!design.l1.trim()&&!design.l2.trim();
   view.lowerThird={...design,on:true,...(empty?{l1:'Speaker name',l2:'Now ministering'}:{})};
   view.lowerThirdSettings={...live.lowerThirdSettings,tagOpacity:design.tagOpacity};
  }
  if(layer==='alert')view.alert={on:true,text:notice.alert.trim()||'Your announcement goes here',motion:notice.motion,duration:notice.duration};
  const stream=live.broadcast?.graphicsTarget==='stream';
  $('displayPreviewLabel').textContent=sample?'Sample slide':source?.media?'Graphics only':stream?'Stream preview':'Room preview';
  const bounds=monitor.contentWindow.renderLayoutPreview(view,stream&&live.broadcast.broadcastTheme?themeById(live.broadcast.broadcastTheme):outputPreviewTheme());
  $('displayCanvas').dataset.fit=bounds?.side?'beside':'';
  const lower=M.displayLayout(view).startsWith('lower-');
  $('fitSummary').textContent=lower&&bounds&&slide?(bounds.side?'Side by side':'Separate rows'):'';
  grip.hidden=layer!=='tag'||!bounds;
  if(!grip.hidden){
   const ratio=canvas.getBoundingClientRect().width/monitor.contentWindow.innerWidth;
   geometry=Object.fromEntries(['x','y','dx','dy','w','h'].map(k=>[k,bounds[k]*ratio]));
   const {x,y,w,h}=geometry;
   Object.assign(grip.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
   tagValues();
  }
 }
 function preview(){
  if(layoutDialog.open&&!previewFrame&&typeof requestAnimationFrame==='function')previewFrame=requestAnimationFrame(drawPreview);
 }
 monitor.addEventListener('load',()=>{
  sizePreview();preview();
  monitor.contentDocument?.fonts?.ready.then(preview);
 });
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{sizePreview();preview();}).observe(canvas.parentElement);
 $('displayAspect').addEventListener('change',()=>{sizePreview();preview();});
 $('displayGuides').addEventListener('change',sizePreview);
 function updateActions(){
  const pending=isEdited('slides');
  $('displayApply').hidden=!draft.checked;
  $('displayApply').disabled=!pending;
  $('layoutRevert').hidden=!pending;
  draft.disabled=pending;
  for(const [key,id] of Object.entries({slides:'displaySlides',tag:'displayDesignTag',alert:'displayAlerts'})){
   $(id).dataset.pending=String(isEdited(key));
  }
 }
 function syncPanel(){
  const view={...live,...layoutPatch()},settings=M.lowerThirdSettings(view.lowerThirdSettings);
  const selected=M.displayLayouts.includes(view.outputLayout)?view.outputLayout:'auto';
  const layout=M.displayLayout(view);
  $('lowerSettings').hidden=!layout.startsWith('lower-');
  $('panelSettings').hidden=layout!=='lower-background';
  for(const [key,button] of Object.entries(layoutButtons))button.setAttribute('aria-pressed',String(key===selected));
  looks.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.panelLook===settings.design)));
  for(const [key,id] of Object.entries(displayControls)){
   if(key==='showLabel')$(id).checked=settings.showLabel??outputPreviewTheme().showLabel!==false;
   else if(key==='smartFit')$(id).checked=settings.smartFit;
   else $(id).value=String(settings[key]);
   if(sliders.has(key))refreshInsetLabel(id);
  }
  $('displayReferenceScale').disabled=!$('displayShowReference').checked;
  updateActions();
  $('displayLayoutStatus').textContent=!draft.checked?'Live editing is on':isEdited('slides')?'Private preview · layout only':
   selected==='auto'?'Following slide settings':'Changes stay private until applied';
  preview();
 }
 function changeLayout(patch,commit=true){
  edits={...edits,...patch};
  if(commit&&!draft.checked){const update=layoutPatch();edits={};pushLive(update);}
  if(commit)syncPanel();else {updateActions();preview();}
 }
 function changeSetting(key,value,commit){
  changeLayout({lowerThirdSettings:{...edits.lowerThirdSettings,[key]:value}},commit);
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
   changeSetting(key,['smartFit','showLabel'].includes(key)?field.checked:field.value,true);
  });
 }
 looks.forEach(b=>b.addEventListener('click',()=>changeSetting('design',b.dataset.panelLook,true)));
 draft.addEventListener('change',syncPanel);
 $('layoutRevert').addEventListener('click',()=>{edits={};syncPanel();});
 $('displayApply').addEventListener('click',()=>{
  if(!isEdited('slides'))return;
  const patch=layoutPatch();edits={};pushLive(patch);syncPanel();
  $('displayLayoutStatus').textContent='Layout applied.';
 });
 $('saveDisplayLook').addEventListener('click',()=>{
  const view={...live,...layoutPatch()};
  try{
   store().setItem(lookKey,JSON.stringify({outputLayout:view.outputLayout,lowerThirdSettings:slideSettings(view.lowerThirdSettings)}));
   $('displayLayoutStatus').textContent=baseLyrics()?'Layout saved for this session.':'Layout saved on this device.';
  }catch{$('displayLayoutStatus').textContent='Storage unavailable. Layout could not be saved.';}
 });
 $('loadDisplayLook').addEventListener('click',()=>{
  let look;
  try{look=JSON.parse(store().getItem(lookKey));}catch{}
  if(!look){$('displayLayoutStatus').textContent='Save a layout first.';return;}
  changeLayout({outputLayout:M.displayLayouts.includes(look.outputLayout)?look.outputLayout:null,lowerThirdSettings:slideSettings(look.lowerThirdSettings)});
 });
 $('resetDisplayLook').addEventListener('click',()=>changeLayout({lowerThirdSettings:slideSettings()}));
 const liveTag=()=>live.mode!=='blank'&&live.lowerThird?.on?live.lowerThird:null;
 const liveAlert=()=>live.mode!=='blank'&&live.alert?.on?live.alert:null;
 function describeDesign(){
  const tag=liveTag(),alert=liveAlert();
  const filled=!!(state.l1.trim()||state.l2.trim()),hasText=!!state.alert.trim();
  const current=tag&&tag.l1===state.l1.trim()&&tag.l2===state.l2.trim()&&JSON.stringify(M.look(tag))===JSON.stringify(M.look(state))
    &&(state.tagOpacity==null||state.tagOpacity===M.lowerThirdSettings(live.lowerThirdSettings).tagOpacity);
  const sameAlert=alert&&alert.text===state.alert.trim()&&alert.motion===state.motion&&(alert.motion==='static'||alert.duration===state.duration);
  $('streamTagSummary').hidden=!filled;
  $('tagDraftLabel').textContent=(current?'Live':'Draft')+' · '+M.tagStyles[state.style];
  $('tagDraftName').textContent=state.l1;
  $('tagDraftRole').textContent=state.l2;
  $('streamTagSummary').style.borderInlineStartColor=state.accent;
  $('streamDesignTag').textContent=filled||tag?'Edit name tag':'Create name tag';
  $('btnLtShow').hidden=!filled||!!current;
  $('btnLtShow').textContent=tag?'Replace live tag':'Show live';
  $('streamAlertSummary').hidden=!hasText;
  $('alertDraftText').textContent=state.alert;
  $('alertDraftLabel').textContent=sameAlert?'Live':'Draft';
  $('streamDesignAlert').textContent=hasText||alert?'Edit alert':'Create alert';
  $('streamShowNotice').hidden=!hasText||!!sameAlert;
  $('streamShowNotice').textContent=alert?'Replace live alert':'Show live';
  $('btnLtHide').hidden=$('btnDisplayHideTag').hidden=!tag;
  $('streamHideNotice').hidden=$('btnDisplayStopAlert').hidden=!alert;
  $('streamClear').hidden=$('btnDisplayClear').hidden=!(tag&&alert);
  $('displayDesignTag').dataset.live=String(!!tag);
  $('displayAlerts').dataset.live=String(!!alert);
  $('tagSources').hidden=!(tag&&filled&&!current);
  $('alertSources').hidden=!(alert&&hasText&&!sameAlert);
  $('tagTake').textContent=tag?'Update tag':'Show live';
  $('alertTake').textContent=alert?'Update alert':'Show live';
  $('displayTagStatus').textContent=tag?'Live · '+(tag.l1||tag.l2):'Name tag off';
  $('alertStatus').textContent=alert?'Live · '+alert.text:'Alert off';
  const target=live.broadcast?.graphicsTarget;
  $('layerStatus').textContent=live.mode==='blank'?'Output blank':(tag||alert?'Live · ':'')+(target==='room'?'Room only':target==='stream'?'Stream only':'Room + stream');
  $('layerStatus').dataset.on=String(!!(tag||alert));
 }
 for(const [layout,button] of Object.entries(layoutButtons)){
  button.addEventListener('click',()=>changeLayout({outputLayout:layout==='auto'?null:layout}));
 }
 document.querySelectorAll('[data-stream-pane]').forEach(b=>b.addEventListener('click',()=>{
  $('streamStatus').textContent='';
  if(b.dataset.streamPane==='layout')syncBandOpacity();
  document.querySelectorAll('[data-stream-pane]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('streamPane-'+x.dataset.streamPane).hidden=!selected;});
 }));
 document.querySelectorAll('[data-tools-page]').forEach(b=>b.addEventListener('click',()=>{document.querySelector('.tools-content').scrollTop=0;document.querySelectorAll('[data-tools-page]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('tools-'+x.dataset.toolsPage).hidden=!selected;});}));
 const pct=(offset,travel)=>travel?Math.round(1000*offset/travel)/10:50;
 function tagValues(){
  const values={scale:design.scale??M.tagSizes[design.size],x:design.x??(geometry?pct(geometry.x,geometry.dx):50),y:design.y??(geometry?pct(geometry.y,geometry.dy):95)};
  for(const [key,id] of Object.entries(axes)){
   $(id).value=String(values[key]);$(id+'Value').textContent=$(id).value+'%';
  }
  for(const b of $('tagSnap').children)b.setAttribute('aria-pressed',String(+b.dataset.x===values.x&&+b.dataset.y===values.y));
 }
 function paintTag(){
  const empty=!design.l1.trim()&&!design.l2.trim();
  $('tagTake').disabled=empty;
  $('tagMessage').textContent=empty?'Enter a name or role to show it.':live.mode==='blank'?'Show live ends blank with just this tag.':'Only the name tag will change.';
  $('tagSizePreset').value=design.scale==null?design.size:'';
  $('displayTagOpacity').value=String(design.tagOpacity);
  $('displayTagOpacity').disabled=design.style==='type';
  refreshInsetLabel('displayTagOpacity');
  for(const b of $('tagStyles').children)b.setAttribute('aria-pressed',String(b.dataset.style===design.style));
  tagValues();updateActions();preview();
 }
 function buildChoices(){
  for(const [key,preset] of Object.entries(M.presets)){
   const option=document.createElement('option');option.value=key;option.textContent=preset.title;
   $('streamPreset').appendChild(option);
  }
  for(const [style,label] of Object.entries(M.tagStyles)){
   const b=document.createElement('button');b.type='button';b.dataset.style=style;
   b.innerHTML='<div class="tag-sample" aria-hidden="true"><div class="air-tag" data-style="'+style+'"><b>Name</b><small>Speaker</small></div></div>'+esc(label);
   b.addEventListener('click',()=>{design.style=style;paintTag();});
   $('tagStyles').appendChild(b);
  }
  for(const [row,y] of [['Top',5],['Middle',50],['Bottom',95]]){
   for(const [col,x] of [['left',5],['center',50],['right',95]]){
    const b=document.createElement('button');b.type='button';b.title=row+' '+col;
    b.setAttribute('aria-label',b.title);b.dataset.x=x;b.dataset.y=y;
    b.addEventListener('click',()=>{Object.assign(design,{x,y});paintTag();});$('tagSnap').appendChild(b);
   }
  }
 }
 function loadTag(source){
  design={...M.look(source),l1:source.l1||'',l2:source.l2||'',
   tagOpacity:source.tagOpacity??M.lowerThirdSettings(live.lowerThirdSettings).tagOpacity};
  geometry=null;
  $('streamPreset').value='';
  $('tagName').value=design.l1;$('tagRole').value=design.l2;$('tagColor').value=design.accent;
  if(!initialTag)initialTag=JSON.stringify(design);
  paintTag();
 }
 function paintAlert(){
  const empty=!notice.alert.trim();
  $('alertTake').disabled=empty;
  $('alertSpeed').hidden=notice.motion==='static';
  $('alertMessage').textContent=empty?'Enter a message to show it.':live.mode==='blank'?'Show live ends blank with just this alert.':'Only the alert will change.';
  $('alertHint').textContent=notice.motion==='static'&&notice.alert.length>160?'Long messages may be hard to read. Try scrolling.':'Alerts stay at the bottom. Slides and name tags leave room automatically.';
  updateActions();preview();
 }
 function loadAlert(source){
  const n=M.normalise({...source,alert:source.text??source.alert});
  notice={alert:n.alert,motion:n.motion,duration:n.duration};
  if(!initialAlert)initialAlert=JSON.stringify(notice);
  $('streamAlert').value=n.alert;$('streamMotion').value=n.motion;$('streamDuration').value=String(n.duration);
  paintAlert();
 }
 for(const [key,id] of Object.entries({alert:'streamAlert',duration:'streamDuration',motion:'streamMotion'})){
  const change=()=>{notice[key]=key==='duration'?Number($(id).value):$(id).value;paintAlert();};
  $(id).addEventListener(key==='alert'?'input':'change',change);
 }
 $('tagUseDraft').addEventListener('click',()=>loadTag(state));
 $('tagUseLive').addEventListener('click',()=>loadTag(liveTag()||state));
 $('alertUseDraft').addEventListener('click',()=>loadAlert(state));
 $('alertUseLive').addEventListener('click',()=>loadAlert(liveAlert()||state));
 function actions(discard=false){
  $('discardActions').hidden=!discard;
  for(const id of ['slide','tag','alert'])$(id+'Actions').hidden=discard||id!==(layer==='slides'?'slide':layer);
 }
 function selectLayer(next,fromStream=false){
  layer=next;drag=null;grip.hidden=true;
  const tags=layer==='tag',alerts=layer==='alert';
  for(const [key,id] of Object.entries({slides:'displaySlides',tag:'displayDesignTag',alert:'displayAlerts'})){
   $(id).setAttribute('aria-pressed',String(key===layer));
  }
  $('slideSettings').hidden=$('slideFormats').hidden=tags||alerts;
  $('tagDesigner').hidden=$('tagLooks').hidden=!tags;
  $('alertDesigner').hidden=!alerts;
  if(tags){
   if(!$('tagStyles').children.length)buildChoices();
   if(!design)loadTag((fromStream&&(state.l1||state.l2)?state:liveTag())||state);
  }
  if(alerts&&!notice)loadAlert((fromStream&&state.alert?state:liveAlert())||state);
  $('layoutInspector').scrollTop=0;
  $('layoutWorkbench').scrollTop=0;
  layoutDialog.scrollTop=0;
  actions();describeDesign();syncPanel();sizePreview();
 }
 function openLayout(next){
  edits={};design=notice=initialTag=initialAlert=geometry=null;
  draft.checked=true;
  layoutDialog.showModal();
  const feed=live.broadcast?.graphicsTarget==='stream'?'&feed=broadcast&overlay=1':'';
  monitor.src='display.html?preview=1'+feed;
  selectLayer(next,next!=='slides');
 }
 $('btnDisplayLayout').addEventListener('click',()=>openLayout('slides'));
 $('streamDesignTag').addEventListener('click',()=>openLayout('tag'));
 $('streamDesignAlert').addEventListener('click',()=>openLayout('alert'));
 $('displaySlides').addEventListener('click',()=>selectLayer('slides'));
 $('displayDesignTag').addEventListener('click',()=>selectLayer('tag'));
 $('displayAlerts').addEventListener('click',()=>selectLayer('alert'));
 function closeLayout(){
  if(['slides','tag','alert'].some(isEdited)){actions(true);$('keepEditing').focus();return;}
  layoutDialog.close();
 }
 $('btnCloseDisplayLayout').addEventListener('click',closeLayout);
 $('keepEditing').addEventListener('click',()=>actions());
 $('discardEdits').addEventListener('click',()=>layoutDialog.close());
 layoutDialog.addEventListener('cancel',e=>{e.preventDefault();closeLayout();});
 layoutDialog.addEventListener('close',()=>{edits={};design=notice=geometry=drag=null;monitor.removeAttribute?.('src');});
 $('displayTagOpacity').addEventListener('input',()=>{design.tagOpacity=Number($('displayTagOpacity').value);paintTag();});
 for(const [key,id] of Object.entries({l1:'tagName',l2:'tagRole',accent:'tagColor',...axes})){
  $(id).addEventListener('input',()=>{design[key]=axes[key]?Number($(id).value):$(id).value;paintTag();});
 }
 $('streamPreset').addEventListener('change',()=>{
  const preset=M.presets[$('streamPreset').value];if(!preset)return;
  Object.assign(design,{l1:preset.l1,l2:preset.l2,style:preset.style});
  $('tagName').value=design.l1;$('tagRole').value=design.l2;
  $('streamPreset').value='';paintTag();$('tagName').select();
 });
 $('tagSizePreset').addEventListener('change',()=>{
  design.size=$('tagSizePreset').value;delete design.scale;paintTag();
 });
 $('tagReset').addEventListener('click',()=>{
  Object.assign(design,{position:'center',size:'medium',scale:undefined,x:undefined,y:undefined});paintTag();
 });
 function finishDesign(show){
  const tag=layer==='tag',message=$(tag?'tagMessage':'alertMessage');
  const next=M.normalise(tag?{...state,x:undefined,y:undefined,scale:undefined,...design}:{...state,...notice});
  let patch;
  if(show)try{patch=tag?M.tag(next,live):M.notice(next,live);}catch(e){message.textContent=e.message;return;}
  state=next;
  const saved=save();
  if(tag)initialTag=JSON.stringify(design);else initialAlert=JSON.stringify(notice);
  if(show)pushLive(patch);
  describeDesign();updateActions();preview();
  message.textContent=!saved?'Draft could not be stored.':show?(tag?'Name tag is live.':'Alert is live.'):'Draft saved. Output unchanged.';
 }
 for(const id of ['tag','alert']){
  $(id+'Save').addEventListener('click',()=>finishDesign(false));
  $(id+'Take').addEventListener('click',()=>finishDesign(true));
 }
 const clamp=(v,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
 grip.addEventListener('pointerdown',e=>{
  if(!geometry||e.button!==0||!e.isPrimary)return;
  e.preventDefault();grip.focus({preventScroll:true});grip.setPointerCapture(e.pointerId);
  drag={...geometry,id:e.pointerId,cx:e.clientX,cy:e.clientY,corner:Number(e.target.dataset.corner)||0,scale:design.scale??M.tagSizes[design.size]};
 });
 grip.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {x,y,dx,dy,cx,cy,corner,scale,w,h}=drag;
  if(corner){
   const amount=((e.clientX-cx)*corner*w+(e.clientY-cy)*h)/(w*w+h*h);
   design.scale=clamp(Math.round(scale*(1+amount)),10,300);
   const ratio=design.scale/scale;
   design.x=clamp(pct(x+(corner<0?w*(1-ratio):0),Math.max(0,dx+w*(1-ratio))));
   design.y=clamp(pct(y,Math.max(0,dy+h*(1-ratio))));
  }else{
   design.x=clamp(pct(x+e.clientX-cx,dx));design.y=clamp(pct(y+e.clientY-cy,dy));
  }
  paintTag();
 });
 grip.addEventListener('lostpointercapture',()=>{drag=null;});
 grip.addEventListener('keydown',e=>{
  const step=e.shiftKey?5:1;
  if(['+','=','-'].includes(e.key))design.scale=clamp((design.scale??M.tagSizes[design.size])+(e.key==='-'?-step:step),10,300);
  else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   const key=['ArrowLeft','ArrowRight'].includes(e.key)?'x':'y';
   design[key]=clamp(Number($(axes[key]).value)+(['ArrowUp','ArrowLeft'].includes(e.key)?-step:step));
  }else return;
  e.preventDefault();e.stopPropagation();paintTag();
 });
 function refreshLayout(){
  if(!layoutDialog.open)return;
  describeDesign();syncPanel();
 }
 window.KOGGStreamDeck={load,renderLive,refreshLayout,draft:()=>({...state})};load();
})();
