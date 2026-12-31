/* Rehearsal is a private snapshot. Never publish a slide from here. */
(()=>{
 'use strict';
 const dialog=$('rehearsalDialog'),list=$('rehearsalItems'),search=$('rehearsalSearch');
 let plan=null,index=0,run=0,issues=[],buttons=[],checking=false,lastButton=null;
 function draw(){
  const frame=plan?.frames[index],box=$('rehearsalPreview');
  $('rehearsalPrev').disabled=!frame||index===0;
  $('rehearsalNext').disabled=!frame||index===plan.frames.length-1;
  $('rehearsalPosition').textContent=frame?(index+1)+' / '+plan.frames.length+' · '+frame.title:'No slides to rehearse';
  if(!frame){box.replaceChildren();return;}
  const theme=plan.themes.find(x=>x.id===frame.themeId)||plan.themes[0];
  if(!theme)return;
  applyOutputLook(box,theme);
  const slide=frame.slide;
  const html=slide.bullets?'<ul>'+slide.text.split('\n').filter(Boolean).map(line=>'<li>'+esc(line.replace(/^•\s*/,''))+'</li>').join('')+'</ul>':esc(stripStrongs(slide.text));
  const settings={mode:'normal',lowerThird:{on:false},alert:{on:false},outputLayout:live.outputLayout,
   lowerThirdSettings:live.lowerThirdSettings,lyricsLayout:frame.lyricsLayout,lyricsKey:frame.lyricsKey};
  projectorPreview(box,html,slide,settings,theme);
  if(buttons[index]!==lastButton){
   lastButton?.setAttribute('aria-pressed','false');
   lastButton=buttons[index];
   lastButton?.setAttribute('aria-pressed','true');
   if(lastButton&&!lastButton.hidden){
    const y=lastButton.offsetTop-list.offsetTop;
    if(y<list.scrollTop||y+lastButton.offsetHeight>list.scrollTop+list.clientHeight)list.scrollTop=Math.max(0,y-list.clientHeight/3);
   }
  }
 }
 function filter(){
  const term=search.value.trim().toLowerCase();
  let matched=0;
  buttons.forEach((button,i)=>{
   button.hidden=!!term&&!button.textContent.toLowerCase().includes(term)&&!plan.frames[i].slide.text.toLowerCase().includes(term);
   if(!button.hidden)matched++;
  });
  $('rehearsalNoMatch').hidden=!term||!!matched;
 }
 function checks(){
  if(!plan)return;
  const offline=window.KOGGOffline?.status?.(),output=outputWindowOpen();
  const rows=issues.map(text=>({text,kind:'attention'}));
  rows.push({text:offline?.ready?'Offline library ready on this device.':'Connect to the internet to finish offline setup.',kind:offline?.ready?'ready':'attention'},
   {text:output?'Output is open. Check the physical display.':'Output is closed. Check the projector before you start.',kind:output?'info':'attention'});
  if(plan.sessionOnly)rows.push({text:'This plan has temporary items. Keep this tab open.',kind:'attention'});
  $('rehearsalChecks').replaceChildren(...rows.map(row=>{
   const li=document.createElement('li');li.textContent=row.text;li.dataset.kind=row.kind;return li;
  }));
  const count=rows.filter(x=>x.kind==='attention').length;
  $('rehearsalCheckSummary').textContent=checking?'Checking files…':count?count+' '+(count===1?'item':'items')+' to review':'Checks complete';
 }
 async function load(itemIndex=0){
  const token=++run;
  plan=window.KOGGRehearsal.prepare(service,themes,currentThemeId);
  const start=plan.frames.findIndex(frame=>frame.itemIndex===itemIndex);
  index=start<0?0:start;
  issues=[...plan.issues];
  checking=true;search.value='';lastButton=null;
  buttons=plan.frames.map((frame,i)=>{
   const button=document.createElement('button');
   button.type='button';
   button.textContent=(i+1)+'. '+frame.title+(frame.slide.label!==frame.title?' · '+frame.slide.label:'');
   button.dataset.rehearsalIndex=String(i);
   button.setAttribute('aria-pressed','false');
   return button;
  });
  list.replaceChildren(...buttons);filter();draw();checks();
  const seen=new Set(),used=new Set(plan.frames.map(f=>f.themeId));
  for(const frame of plan.frames){
   const file=frame.slide.media;
   if(!file||seen.has(file.id))continue;
   seen.add(file.id);
   let ready=false;
   try{ready=await window.KOGGServiceMedia.verify(file);}catch{}
   if(token!==run)return;
   if(!ready)issues.push(frame.title+' is missing. Choose Relink file in Service.');
   else if(file.kind==='video')issues.push('Check picture and sound on Output for '+frame.title+'.');
  }
  const ids=new Set(plan.themes.filter(t=>used.has(t.id)).map(t=>t.bgImageId).filter(Boolean));
  for(const id of ids){
   try{
    const data=await window.KOGGAssets?.get(id);
    if(token!==run)return;
    if(!data)issues.push('A saved theme background is missing. Upload it again before service.');
    else previewBgCache.set(id,data);
   }catch{if(token!==run)return;issues.push('Could not read a saved background.');}
  }
  if(token!==run)return;
  checking=false;draw();checks();window.KOGGOffline?.requestStatus?.();
 }
 function open(itemIndex=0){dialog.showModal();load(itemIndex);}
 function move(step){
  if(!plan)return;
  if(search.value){search.value='';filter();}
  index=Math.max(0,Math.min(plan.frames.length-1,index+step));
  draw();
 }
 window.KOGGRehearsalDeck={open};
 $('btnRehearseService').addEventListener('click',()=>open());
 $('rehearsalClose').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{run++;plan=null;buttons=[];lastButton=null;list.replaceChildren();$('rehearsalPreview').replaceChildren();});
 search.addEventListener('input',filter);
 list.addEventListener('click',e=>{
  const button=e.target.closest('button[data-rehearsal-index]');
  if(!button||!plan)return;
  index=Number(button.dataset.rehearsalIndex);draw();
 });
 $('rehearsalRefresh').addEventListener('click',()=>load(plan?.frames[index]?.itemIndex));
 $('rehearsalPrev').addEventListener('click',()=>move(-1));
 $('rehearsalNext').addEventListener('click',()=>move(1));
 dialog.addEventListener('keydown',event=>{
  if(event.target?.tagName==='INPUT'||event.isComposing)return;
  if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();move(event.key==='ArrowRight'?1:-1);}
 });
 window.KOGGOffline?.subscribe?.(()=>{if(dialog.open)checks();});
 const redraw=()=>{if(dialog.open)draw();};
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(redraw).observe($('rehearsalPreview'));
 else window.addEventListener('resize',redraw);
})();
