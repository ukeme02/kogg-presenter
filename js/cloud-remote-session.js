/* Online remote lifecycle. Transport carries encrypted packets; no library writes. */
(function(scope){'use strict';
 const failed=['CHANNEL_ERROR','TIMED_OUT','CLOSED','closed'];
 const actions=['next','previous','blank','resume'];
 const extendedActions=['jump','logo','deck-list','select-deck','play-video','pause-video','restart-video'];
 function validCommand(action,value,offset,extended){
  if(actions.includes(action))return true;
  if(!extended||!extendedActions.includes(action))return false;
  if(action==='jump'||action==='select-deck')return typeof value==='string'&&value.length<=(action==='jump'?100:240)&&value.trim().length>0;
  if(action==='deck-list')return typeof value==='string'&&value.length<=100&&Number.isSafeInteger(offset)&&offset>=0;
  return true;
 }
 const HEARTBEAT_MS=2000,STALE_MS=7000,ACK_MS=6000,CLOSE_MS=1000;
 const expired=(pair,now)=>pair?.expiresAt && now()>=pair.expiresAt;
 function snapshot(live){
  const slide=live.slides?.[live.index],title=String(live.title||'').slice(0,200);
  return {mode:live.mode,index:live.index||0,total:live.slides?.length||0,scripture:!!live.scripture,
   video:live.mode==='normal'&&slide?.media?.kind==='video'?(live.mediaControl?.playing?'playing':'paused'):'',
   title,label:String(slide?.label||title||'No slide').slice(0,200),text:String(slide?.text||'').slice(0,2500)};
 }
 // Revoke locally first; network delivery must never prevent transport cleanup.
 function closeAfter(session,packet,set,clear){
  if(!session)return;
  let closed=false,timer;
  const close=()=>{if(closed)return;closed=true;clear(timer);session.close();};
  timer=set(close,CLOSE_MS);
  Promise.resolve().then(()=>session.send(packet)).catch(()=>{}).finally(close);
 }
 function createOperator(o){
  const now=o.now||Date.now,set=o.setTimer||setTimeout,clear=o.clearTimer||clearTimeout;
  let connection=null,generation=0,revision=0,view={},slides,busy=false,timer=null,lastPhone=0,ready=false,publishing=null,published=-1;
  const handled=new Map();
  const status=message=>o.onStatus?.(message);
  function refresh(){
   const next=o.snapshot(),nextSlides=o.currentSlides?.(),keys=Object.keys(next);
   // Different decks can open on the same title and first slide.
   if(nextSlides!==slides||keys.length!==Object.keys(view).length||keys.some(key=>next[key]!==view[key])){
    slides=nextSlides;view=next;revision++;
   }
   return {type:'state',...view,extended:!!o.extended,revision};
  }
  async function sendState(session,state){
   await session.send(state);
   if(session===connection)published=Math.max(published,state.revision);
  }
  async function publish(){
   const session=connection;
   if(!session||!ready||!lastPhone)return;
   if(publishing)return publishing;
   let state=refresh();
   if(state.revision===published)return;
   const task=(async()=>{
    while(session===connection&&ready&&state.revision!==published){
     await sendState(session,state);
     if(session!==connection)return;
     state=refresh();
    }
   })().catch(()=>{if(session===connection)status('Connection interrupted. Reconnecting…');}).finally(()=>{if(publishing===task)publishing=null;});
   publishing=task;
   return task;
  }
  function stop(message='Phone disconnected.'){
   generation++;const old=connection;connection=null;ready=false;busy=false;lastPhone=0;publishing=null;published=-1;clear(timer);handled.clear();o.onLink?.('');status(message);
   // The laptop stops accepting commands immediately, even if revocation cannot be delivered.
   closeAfter(old,{type:'ended'},set,clear);
  }
  async function start(){
   stop('Connecting…');const run=generation;let session;
   try{
    await o.canStart?.();if(run!==generation)return;const pair=o.transport.createPair();
    const receive=async packet=>{
     if(run!==generation||!connection||!ready||!packet)return;
     if(expired(pair,now)){stop('Pairing expired. Start a new remote connection.');return;}
     if(packet.type==='hello'){
      if(!lastPhone)status('Phone connected · ready to control this presentation.');
      lastPhone=now();
      const state=refresh();
      if(packet.revision===state.revision)await session.send({type:'pulse',revision:state.revision});
      else await sendState(session,state);
      return;
     }
     if(packet.type==='bye'){lastPhone=0;status('Phone disconnected. Scan or share the link to reconnect.');return;}
     if(packet.type!=='command'||typeof packet.id!=='string'||!/^[a-zA-Z0-9-]{12,80}$/.test(packet.id))return;
     lastPhone=now();
     if(!handled.has(packet.id)){
      const task=(async()=>{
       let error='',catalog;refresh();
       if(busy)error='Another command is still finishing.';
       else if(packet.action!=='deck-list'&&packet.revision!==revision)error='Output changed. Review the preview and try again.';
       else if(!validCommand(packet.action,packet.value,packet.offset,o.extended))error='Unsupported command.';
       else {busy=true;try{catalog=await o.execute(packet.action,packet.value,packet.offset);}catch(e){error=e.message||'The command could not finish.';}finally{if(run===generation)busy=false;}}
       if(packet.action==='deck-list'&&!error)return {type:'ack',id:packet.id,ok:true,message:'Choose a deck to display.',catalog};
       return {type:'ack',id:packet.id,ok:!error,message:error||'Operator confirmed.',state:refresh()};
      })();
      handled.set(packet.id,task);if(handled.size>200)handled.delete(handled.keys().next().value);
     }
     const ack=await handled.get(packet.id);if(run===generation&&connection===session)await session.send(ack);
    };
    session=await o.transport.connect(pair,receive,state=>{
     if(run!==generation)return;ready=state==='SUBSCRIBED';
     if(failed.includes(state)){lastPhone=0;published=-1;status('Connection interrupted. Waiting to reconnect…');}
     if(state==='SUBSCRIBED'&&connection)status('Connection restored. Waiting for the phone…');
    });
    if(run!==generation){session.close();return;}
    connection=session;ready=true;revision=0;view={};refresh();o.onLink?.(pair);if(o.pairingMessage!==false)status('Scan the QR code with your phone camera.');
    function tick(){if(run!==generation)return;if(expired(pair,now)){stop('Pairing expired. Start a new online remote.');return;}if(lastPhone&&now()-lastPhone>STALE_MS){lastPhone=0;status('Phone is not responding. Its controls will reconnect when it returns.');}timer=set(tick,HEARTBEAT_MS);}
    tick();
   }catch(error){if(session)session.close();if(run===generation){connection=null;ready=false;o.onLink?.('');status(error.message);}}
  }
  return {start,stop,publish};
 }
 function createPhone(o){
  const now=o.now||Date.now,set=o.setTimer||setTimeout,clear=o.clearTimer||clearTimeout;
  let pair=o.pair,connection=null,generation=0,revision=-1,seen=0,ready=false,stopped=true,timer=null,pending=null,lastState=null,pinging=null;
  const status=message=>o.onStatus?.(message);
  function active(){return !!connection&&ready&&!stopped&&seen>0&&now()-seen<STALE_MS;}
  function draw(){o.onState?.(lastState,{active:active(),pending:!!pending});}
  function accept(state){
   if(!Number.isInteger(state?.revision)||state.revision<revision)return;
   const changed=revision!==state.revision,wasActive=active();
   lastState=state;revision=state.revision;seen=now();
   if(changed||wasActive!==active())draw();
   if(!wasActive&&active()&&!pending)status('Connected · ready');
  }
  function stop(message='Disconnected.',forget=false,notify=false){
   generation++;stopped=true;ready=false;pinging=null;clear(timer);const old=connection;connection=null;
   if(notify)closeAfter(old,{type:'bye'},set,clear);else old?.close();
   if(pending){clear(pending.timer);pending.resolve(false);pending=null;}seen=0;if(forget){pair=null;lastState=null;o.onForget?.();}status(message);draw();
  }
  async function start(){
   stop('Connecting…');stopped=false;revision=-1;lastState=null;const run=generation;draw();
   try{
    if(!pair)throw Error('Choose Connect phone on the laptop and scan its QR code.');
    if(expired(pair,now)){stop('Pairing expired. Scan a new code from the laptop.',true);return;}
    const session=await o.transport.connect(pair,packet=>{
     if(run!==generation||!packet)return;
     if(packet.type==='ended'){stop('The laptop ended this session. Scan a new pairing code to reconnect.',true);return;}
     if(packet.type==='state')accept(packet);
     else if(packet.type==='pulse'&&lastState&&packet.revision===revision)accept(lastState);
     else if(packet.type==='ack'&&pending?.id===packet.id){if(packet.state)accept(packet.state);clear(pending.timer);pending.resolve(packet.ok);pending=null;status(packet.message||'Operator confirmed.');draw();if(packet.ok&&packet.catalog)o.onCatalog?.(packet.catalog);}
    },state=>{
     if(run!==generation)return;
     ready=state==='SUBSCRIBED';
     if(!ready){seen=0;pinging=null;status('Connection interrupted. Controls paused.');draw();}
     if(ready&&connection)ping();
    });
    if(run!==generation){session.close();return;}
    connection=session;ready=true;
    if(active()){draw();status('Connected · ready');}
    ping();
   }catch(error){if(run===generation){stop(error.message);}}
  }
  function ping(){
   clear(timer);if(!connection||stopped)return;
   if(expired(pair,now)){stop('Pairing expired. Scan a new code from the laptop.',true);return;}
   // Schedule before sending: a stalled network must not freeze expiry/stale checks.
   timer=set(ping,HEARTBEAT_MS);
   if(!seen||now()-seen>=STALE_MS){status('Waiting for the laptop. Controls paused.');draw();}
   if(!ready||pinging)return;
   const session=connection,packet=active()?{type:'hello',revision}:{type:'hello'};
   const task=Promise.resolve().then(()=>session.send(packet)).catch(()=>{}).finally(()=>{if(pinging===task)pinging=null;});
   pinging=task;
  }
  async function command(action,value,offset=0){
   if(expired(pair,now)){stop('Pairing expired. Scan a new code from the laptop.',true);return false;}
   if(!active()||pending)return false;
   if(!validCommand(action,value,offset,lastState?.extended))return false;
   if(['next','previous'].includes(action)&&lastState?.mode!=='normal')return false;
   const run=generation,id=(o.uuid||(()=>crypto.randomUUID()))(),session=connection;
   let resolve;const result=new Promise(r=>resolve=r);
   pending={id,resolve,timer:set(()=>{if(pending?.id!==id)return;pending=null;seen=0;status('No confirmation received. Check the laptop before trying again.');draw();resolve(false);},ACK_MS)};
   status('Sending…');draw();
   const packet={type:'command',id,action,revision};
   if(['jump','select-deck','deck-list'].includes(action))packet.value=value.trim();
   if(action==='deck-list')packet.offset=offset;
   // A transport failure may arrive after delivery. Keep the acknowledgement window open.
   Promise.resolve().then(()=>{if(run===generation&&pending?.id===id)return session.send(packet);}).catch(()=>{
    if(run===generation&&pending?.id===id)status('Waiting for confirmation from the laptop…');
   });
   return result;
  }
  function disconnect(){stop('Disconnected. Scan a pairing code to reconnect.',true,true);}
  return {start,stop,command,disconnect,wake(){if(stopped){if(pair)start();}else ping();}};
 }
 const api={createOperator,createPhone,snapshot};if(typeof module!=='undefined')module.exports=api;else scope.KOGGCloudSession=api;
})(typeof window!=='undefined'?window:globalThis);
