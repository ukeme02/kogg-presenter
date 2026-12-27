(()=>{'use strict';
 const status=$('wifiStatus'),offer=$('wifiOffer'),reply=$('wifiReply'),qr=$('wifiCode'),steps=$('wifiSteps');let peer=null,remote=null,scanStop=null,run=0;
 const start=$('wifiStart'),stopButton=$('wifiStop'),manual=$('wifiManual');
 const phonePage=wifiPhonePage();
 const snapshot=()=>({...KOGGCloudSession.snapshot(live),bibleEdition:loadedBibleFile});
 const stopCamera=()=>{scanStop?.();scanStop=null;$('wifiCancelScan').hidden=true;qr.hidden=false;$('wifiScan').hidden=false;};
 function clearPairing(){
  stopCamera();
  offer.value='';reply.value='';qr.replaceChildren();steps.hidden=true;manual.open=false;
 }
 function showIdle(){
  clearPairing();
  start.hidden=false;start.disabled=false;stopButton.hidden=true;
  $('wifiIntro').hidden=false;$('phoneOnline').disabled=false;
 }
 function stop(){
  run++;remote?.stop('Wi-Fi remote stopped.');peer?.close();peer=null;remote=null;
  showIdle();status.textContent='Wi-Fi remote stopped.';
 }
 async function accept(value){
  const endpoint=peer;
  try{
   if(!endpoint)throw Error('Start Wi-Fi pairing first.');
   await endpoint.accept(value);
   if(endpoint!==peer||steps.hidden)return;
   clearPairing();status.textContent='Reply received. Connecting over local Wi-Fi…';
  }catch(error){if(endpoint===peer)status.textContent=error.message;}
 }
 async function startPairing(){
  stop();const current=run;start.hidden=true;stopButton.hidden=false;
  $('wifiIntro').hidden=true;$('wifiPrep').open=false;$('phoneOnline').disabled=true;
  const transport={createPair:()=>({expiresAt:Date.now()+12*60*60*1000}),async connect(pair,receive,onStatus){
   peer=KOGGWiFiTransport.create({onPacket:receive,onStatus(value,reason){
    onStatus(value);
    if(current===run&&value==='closed'){showIdle();status.textContent=reason||'Wi-Fi connection closed. Start pairing again.';}
   }});const endpoint=peer;
   const token=await endpoint.offer();if(current!==run){endpoint.close();throw Error('Pairing stopped.');}
   const url=new URL(phonePage);url.hash='offer='+token;offer.value=url.href;steps.hidden=false;
   try{await KOGGWiFiUI.qr(qr,url.href,()=>current===run&&!steps.hidden);}
   catch{if(current===run&&!steps.hidden){manual.open=true;status.textContent='QR unavailable. Copy the pairing link instead.';}}
   if(current!==run)throw Error('Pairing stopped.');
   if(!manual.open)status.textContent='This pairing code is valid for 5 minutes.';
   return endpoint.ready;
  }};
  let connected=false;
  remote=KOGGCloudSession.createOperator({
   transport,snapshot,currentSlides:()=>live.slides,pairingMessage:false,extended:true,workspace:true,workspaceSearch:true,execute:(...args)=>KOGGRemoteOperator.execute(...args),
   onStatus:message=>{if(current===run)status.textContent=message;},
   onLink:pair=>{
    if(current!==run||!pair)return;
    connected=true;clearPairing();stopButton.textContent='Disconnect Wi-Fi phone';
    status.textContent='Phone connected over Wi-Fi.';
   }
  });
  stopButton.textContent='Stop Wi-Fi pairing';
  await remote.start();
  if(current===run&&!connected)showIdle();
 }
 stopButton.addEventListener('click',stop);
 $('wifiScan').addEventListener('click',()=>{stopCamera();$('wifiCancelScan').hidden=false;qr.hidden=true;$('wifiScan').hidden=true;status.textContent='Hold the phone’s reply code in front of this laptop’s camera.';scanStop=KOGGWiFiUI.scanner($('wifiCamera'),value=>{stopCamera();accept(value);},error=>{stopCamera();status.textContent=error.message;manual.open=true;},{facingMode:'user'});});
 $('wifiCancelScan').addEventListener('click',()=>{stopCamera();status.textContent='Waiting for the phone’s reply.';});
 $('phoneRemoteDialog').addEventListener('close',stopCamera);
 $('wifiUseReply').addEventListener('click',()=>accept(reply.value));$('wifiCopy').addEventListener('click',()=>KOGGWiFiUI.copy(offer,status));
 async function prepare(){$('wifiPreparePanel').hidden=false;await KOGGWiFiUI.qr($('wifiPrepareCode'),phonePage.href).catch(error=>{status.textContent=error.message;});}
 window.KOGGWiFiRemote={publish:()=>remote?.publish(),stop,start:startPairing,prepare};window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
})();
