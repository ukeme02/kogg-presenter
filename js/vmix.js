/* A separate control desk and an opt-in local, read-only browser feed. */
(()=>{'use strict';
 const invoke=window.KOGGDesktop.vmix,{createOutputGate,snapshotFor}=window.KOGGOutputs;
 const gate=createOutputGate(),note=msg=>$('vmixMessage').textContent=msg||'';
 let state={},seq=0,job=0,timer,desk,child,session=0;
 const current=()=>desk.output()||live;
 const inputs=$('vmixInput');
 function clearInputs(){
  inputs.replaceChildren(new Option('Find inputs first',''));
  inputs.disabled=$('vmixOn').disabled=$('vmixOff').disabled=true;
 }
 inputs.onchange=()=>{$('vmixOn').disabled=$('vmixOff').disabled=!inputs.value;};
 function sync(next){
  if(next.epoch!==state.epoch||!!next.readers!==!!state.readers){
   clearInputs();
   gate.reset();desk.reset();job++;seq++;
  }
  state=next;
  $('vmixStart').hidden=state.active;$('vmixRunning').hidden=!state.active;
  $('vmixTake').disabled=$('vmixBlank').disabled=!state.readers;
  if($('vmixUrl').value!==state.url)$('vmixUrl').value=state.url||'';
  $('vmixStatus').textContent=!state.active?'Output stopped':!state.readers?'Waiting for Web Browser input':
   state.readers+' connected · '+(gate.view(current()).mode==='blank'?'Clear':'Sending')+(desk.output()?' · vMix only':' · Shared');
 }
 async function send(patch,data){
  if(!state.active||!state.readers)return;
  if(data)gate.accept(data,patch);
  const n=++seq,{epoch,readerId}=state;
  try{
   const snapshot=await snapshotFor(gate.view(current()));
   if(n!==seq)return;
   if(snapshot.live.slides[0]?.media&&!snapshot.mediaData)throw Error('Missing media or over 10 MB. Use a vMix media input.');
   const updated=await invoke('send',{n,epoch,readerId,snapshot});
   if(n===seq)sync(updated);
  }catch(e){note(e.message);throw e;}
 }
 desk=window.KOGGCreateDesk({publish:send,view:gate.view},$('vmixJoin'));
 const run=fn=>async()=>{note('');try{await fn();}catch(e){note(e.message);}};
 async function start(){
  const id=++session;
  clearTimeout(timer);note('');sync(await invoke('start'));
  const tick=async()=>{
   if(id!==session)return;
   try{const next=await invoke('status');if(id===session&&next.revision>=state.revision)sync(next);}
   catch(e){note(e.message);}
   if(id===session)timer=setTimeout(tick,700);
  };
  tick();
 }
 async function request(path,body){
  if(path==='status')return {...state,connected:state.active,hasState:true,sources:state.readers};
  if(path!=='dock'||!state.active||!state.readers)return {};
  let result;
  if(body?.id){
   const id=++job;
   try{
    const data=await desk.execute(body,()=>id===job&&state.active&&!!state.readers);
    result={id:body.id,ok:true,data};
   }catch(e){result={id:body.id,ok:false,error:e.message};}
  }
  return {state:desk.status(),result};
 }
 $('vmixDock').onclick=run(()=>{
  if(!child||child.closed)child=window.open('vmix.html','koggVmix','width=402,height=734,resizable=yes');
  if(!child)throw Error('Allow the KOGG Live window and try again.');
  child.focus();
 });
 $('vmixCopy').onclick=run(async()=>{await navigator.clipboard.writeText(state.url);note('Input URL copied.');});
 $('vmixTake').onclick=run(async()=>{
  if(live.mode!=='normal'||!live.slides?.[live.index])throw Error('Choose a room slide first.');
  if(desk.output())desk.reset();
  job++;gate.reset();await send({slides:live.slides},live);
 });
 $('vmixBlank').onclick=run(async()=>{
  job++;gate.reset();await send();
 });
 $('vmixStop').onclick=run(async()=>{
  session++;clearTimeout(timer);child?.close();sync(await invoke('stop'));
 });
 $('vmixList').onclick=run(async()=>{
  clearInputs();
  const {epoch,readerId}=state;
  const doc=new DOMParser().parseFromString(await invoke('inputs'),'application/xml');
  if(!state.active||state.epoch!==epoch||state.readerId!==readerId)return;
  for(const el of doc.querySelectorAll('inputs input')){
   if(!/^(WebBrowser|Browser)$/i.test(el.getAttribute('type'))||!el.getAttribute('key'))continue;
   inputs.add(new Option(el.getAttribute('number')+' · '+el.getAttribute('title'),el.getAttribute('key')));
  }
  if(inputs.length===1)throw Error('No browser inputs found. Add the copied URL to vMix first.');
  inputs.options[0].text='Choose the KOGG input';
  inputs.disabled=false;note('Select your KOGG input before showing it.');
 });
 for(const [id,show] of [['vmixOn',true],['vmixOff',false]])$(id).onclick=run(async()=>{
  await invoke('overlay',{key:$('vmixInput').value,slot:Number($('vmixSlot').value),show});note('Overlay command sent. Check vMix.');
 });
 window.KOGGVMix={start,request,follow(patch,data){if(!desk.output())send(patch,data).catch(()=>{});}};
})();
