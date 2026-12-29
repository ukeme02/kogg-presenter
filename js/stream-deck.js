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
 const fields={layout:'streamLayout',broadcastTheme:'streamTheme',graphicsTarget:'streamGraphicsTarget',alert:'streamAlert',duration:'streamDuration',motion:'streamMotion',feed:'streamFeed'};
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
  describeDesign();$(id==='btnLtHide'?'streamStatus':'displayTagStatus').textContent='Name tag hidden.';
 });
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
  referenceScale:'displayReferenceScale',
  width:'displayWidth',anchor:'displayAnchor',edge:'displayEdge',align:'displayAlign',wrap:'displayWrap',
  panelColor:'displayPanelColor',accent:'displayAccent',panelOpacity:'displayPanelOpacity'
 };
 const sliders=new Set(['referenceScale','slideInset','slideScale','slideOpacity','tagInset','tagOpacity','width','panelOpacity']);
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
  const slide=sample?{text:'The Lord is my shepherd; I shall not want.',label:'Psalm 23:1',isScripture:true}:source;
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
  $('displayReferenceScale').disabled=!$('displayShowReference').checked;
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
  if(commit&&(key==='tagEdge'||key==='tagInset')){
   delete state.y;save();describeDesign();
   if(live.lowerThird?.on)edits.lowerThird={...live.lowerThird,y:undefined};
  }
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
 function describeDesign(){
  const tag=live.lowerThird?.on?live.lowerThird:null;
  const filled=!!(state.l1.trim()||state.l2.trim());
  const current=tag&&tag.l1===state.l1.trim()&&tag.l2===state.l2.trim()&&JSON.stringify(M.look(tag))===JSON.stringify(M.look(state));
  $('streamClear').hidden=!(tag&&live.alert?.on);
  $('streamTagSummary').hidden=!filled;
  $('tagDraftLabel').textContent=(current?'Live':'Draft')+' · '+M.tagStyles[state.style];
  $('tagDraftName').textContent=state.l1;
  $('tagDraftRole').textContent=state.l2;
  $('streamTagSummary').style.borderInlineStartColor=state.accent;
  $('streamDesignTag').textContent=filled?'Edit name tag':'Create name tag';
  $('displayDesignTag').textContent=tag?'Edit live tag':filled?'Edit name tag':'Create name tag';
  $('btnLtShow').hidden=!filled||!!current;
  $('btnLtShow').textContent=tag?'Replace live tag':'Show live';
  $('btnLtHide').hidden=$('btnDisplayHideTag').hidden=!tag;
 }
 $('btnDisplayLayout').addEventListener('click',()=>{
  edits={};draft.checked=false;
  describeDesign();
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
  $('streamStatus').textContent='';
  if(b.dataset.streamPane==='layout')syncBandOpacity();
  document.querySelectorAll('[data-stream-pane]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('streamPane-'+x.dataset.streamPane).hidden=!selected;});
 }));
 document.querySelectorAll('[data-tools-page]').forEach(b=>b.addEventListener('click',()=>{document.querySelector('.tools-content').scrollTop=0;document.querySelectorAll('[data-tools-page]').forEach(x=>{const selected=x===b;x.setAttribute('aria-pressed',String(selected));$('tools-'+x.dataset.toolsPage).hidden=!selected;});}));
 const designer=$('tagDesigner'),stage=$('tagStage'),art=$('tagArt'),grip=$('tagDrag');
 let design,geometry,drag,fromLayout;
 const axes={scale:'tagScale',x:'tagX',y:'tagY'};
 const pct=(offset,travel)=>travel?Math.round(1000*offset/travel)/10:50;
 function paintTag(){
  if(!designer.open||!stage.clientWidth)return;
  const empty=!design.l1.trim()&&!design.l2.trim();
  $('tagMain').textContent=empty?'Speaker name':design.l1.trim();
  $('tagSub').textContent=empty?'Now ministering':design.l2.trim();
  $('tagTake').disabled=empty;
  $('tagMessage').textContent=empty?'Sample text · enter a name to go live.':'Save draft keeps the current output unchanged.';
  geometry=M.placeTag(art,design,M.lowerThirdSettings(live.lowerThirdSettings),stage.clientWidth,stage.clientHeight);
  const {x,y,dx,dy,scale}=geometry;
  $('tagSizePreset').value=design.scale==null?design.size:'';
  Object.assign(grip.style,{left:x+'px',top:y+'px',width:art.offsetWidth+'px',height:art.offsetHeight+'px'});
  const values={scale,x:design.x??pct(x,dx),y:design.y??pct(y,dy)};
  for(const [key,id] of Object.entries(axes)){
   $(id).value=String(values[key]);$(id+'Value').textContent=$(id).value+'%';
  }
  for(const b of $('tagStyles').children)b.setAttribute('aria-pressed',String(b.dataset.style===design.style));
  for(const b of $('tagSnap').children)b.setAttribute('aria-pressed',String(+b.dataset.x===values.x&&+b.dataset.y===values.y));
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
 function openDesigner(layout){
  if(!$('tagStyles').children.length)buildChoices();
  fromLayout=layout;drag=null;
  const source=layout&&live.lowerThird?.on?live.lowerThird:state;
  design={...M.look(source),l1:source.l1||'',l2:source.l2||''};
  $('streamPreset').value='';
  $('tagName').value=design.l1;$('tagRole').value=design.l2;$('tagColor').value=design.accent;
  designer.showModal();designer.scrollTop=0;paintTag();
 }
 $('streamDesignTag').addEventListener('click',()=>openDesigner(false));
 $('displayDesignTag').addEventListener('click',()=>openDesigner(true));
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
 $('tagCancel').addEventListener('click',()=>designer.close());
 function finishDesign(show){
  const next=M.normalise({...state,x:undefined,y:undefined,scale:undefined,...design});
  let patch;
  if(show)try{patch=M.tag(next,live);}catch(e){$('tagMessage').textContent=e.message;return;}
  state=next;
  const saved=save();
  designer.close();
  if(show)pushLive(patch);
  describeDesign();
  const status=$(fromLayout?'displayTagStatus':'streamStatus');
  status.textContent=saved?(show?'Name tag is live.':'Draft saved.'):$('streamStatus').textContent;
 }
 $('tagSave').addEventListener('click',()=>finishDesign(false));
 $('tagTake').addEventListener('click',()=>finishDesign(true));
 const clamp=(v,lo=0,hi=100)=>Math.min(hi,Math.max(lo,v));
 grip.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary)return;
  e.preventDefault();grip.focus({preventScroll:true});grip.setPointerCapture(e.pointerId);
  drag={...geometry,id:e.pointerId,cx:e.clientX,cy:e.clientY,corner:Number(e.target.dataset.corner)||0,w:art.offsetWidth,h:art.offsetHeight};
 });
 grip.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  const {x,y,dx,dy,cx,cy,corner,scale,w,h}=drag;
  if(corner){
   const amount=((e.clientX-cx)*corner*w+(e.clientY-cy)*h)/(w*w+h*h);
   design.scale=clamp(Math.round(scale*(1+amount)),10,300);
   paintTag();
   design.x=clamp(pct(x+(corner<0?w-art.offsetWidth:0),geometry.dx));
   design.y=clamp(pct(y,geometry.dy));
  }else{
   design.x=clamp(pct(x+e.clientX-cx,dx));design.y=clamp(pct(y+e.clientY-cy,dy));
  }
  paintTag();
 });
 grip.addEventListener('lostpointercapture',()=>{drag=null;});
 grip.addEventListener('keydown',e=>{
  const step=e.shiftKey?5:1;
  if(['+','=','-'].includes(e.key))design.scale=clamp(geometry.scale+(e.key==='-'?-step:step),10,300);
  else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
   const key=['ArrowLeft','ArrowRight'].includes(e.key)?'x':'y';
   design[key]=clamp(Number($(axes[key]).value)+(['ArrowUp','ArrowLeft'].includes(e.key)?-step:step));
  }else return;
  e.preventDefault();e.stopPropagation();paintTag();
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(paintTag).observe(stage);
 document.fonts?.addEventListener?.('loadingdone',paintTag);
 function refreshLayout(){if(layoutDialog.open)syncPanel();}
 window.KOGGStreamDeck={load,renderLive,refreshLayout,draft:()=>({...state})};load();
})();
