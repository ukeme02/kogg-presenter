(()=>{'use strict';
 const status=$('wifiStatus'),offer=$('wifiOffer'),reply=$('wifiReply'),qr=$('wifiCode'),steps=$('wifiSteps');let peer=null,remote=null,scanStop=null,run=0;
 const start=$('wifiStart'),stopButton=$('wifiStop'),manual=$('wifiManual');
 // A phone cannot load a page at the laptop's loopback address.
 const phonePage=new URL('wifi-remote/',location.protocol==='https:'?location.href:'https://kogg-presenter.pages.dev/');
 $('wifiPrepareLink').href=phonePage.href;
 const snapshot=()=>KOGGCloudSession.snapshot(live);
 const stopCamera=()=>{scanStop?.();scanStop=null;$('wifiCancelScan').hidden=true;};
 function clearPairing(){
  stopCamera();
  offer.value='';reply.value='';qr.replaceChildren();steps.hidden=true;manual.open=false;
 }
 function showIdle(){
  clearPairing();
  start.hidden=false;start.disabled=false;stopButton.hidden=true;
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
   reply.value='';stopCamera();status.textContent='Reply received. Connecting…';
  }catch(error){if(endpoint===peer)status.textContent=error.message;}
 }
 start.addEventListener('click',async()=>{
  stop();const current=run;start.hidden=true;stopButton.hidden=false;
  const transport={createPair:()=>({expiresAt:Date.now()+12*60*60*1000}),async connect(pair,receive,onStatus){
   peer=KOGGWiFiTransport.create({onPacket:receive,onStatus(value){
    onStatus(value);
    if(current===run&&value==='closed'){showIdle();status.textContent='Wi-Fi connection closed. Start pairing again.';}
   }});const endpoint=peer;
   const token=await endpoint.offer();if(current!==run){endpoint.close();throw Error('Pairing stopped.');}
   const url=new URL(phonePage);url.hash='offer='+token;offer.value=url.href;steps.hidden=false;
   try{await KOGGWiFiUI.qr(qr,url.href,()=>current===run&&!steps.hidden);}
   catch{if(current===run&&!steps.hidden){manual.open=true;status.textContent='QR unavailable. Copy the pairing link instead.';}}
   if(current!==run)throw Error('Pairing stopped.');
   if(!manual.open)status.textContent='Waiting for the phone’s reply.';
   return endpoint.ready;
  }};
  let connected=false;
  remote=KOGGCloudSession.createOperator({
   transport,snapshot,currentSlides:()=>live.slides,pairingMessage:false,extended:true,execute:(...args)=>KOGGRemoteOperator.execute(...args),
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
 });
 stopButton.addEventListener('click',stop);
 $('wifiScan').addEventListener('click',()=>{stopCamera();$('wifiCancelScan').hidden=false;status.textContent='Hold the phone’s reply code in front of this laptop’s camera.';scanStop=KOGGWiFiUI.scanner($('wifiCamera'),accept,error=>{status.textContent=error.message;manual.open=true;$('wifiCancelScan').hidden=true;},{facingMode:'user'});});
 $('wifiCancelScan').addEventListener('click',stopCamera);
 $('phoneRemoteDialog').addEventListener('close',stopCamera);
 $('wifiUseReply').addEventListener('click',()=>accept(reply.value));$('wifiCopy').addEventListener('click',()=>KOGGWiFiUI.copy(offer,status));
 $('wifiPrepare').addEventListener('click',async()=>{$('wifiPreparePanel').hidden=false;await KOGGWiFiUI.qr($('wifiPrepareCode'),phonePage.href).catch(error=>{status.textContent=error.message;});});
 window.KOGGWiFiRemote={publish:()=>remote?.publish(),stop};window.addEventListener('pagehide',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
})();
