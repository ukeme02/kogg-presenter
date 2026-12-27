(()=>{'use strict';const $=id=>document.getElementById(id);let peer=null,remote=null,scanStop=null,run=0;
 const controls=window.KOGGRemoteTools.create({badge:'DIRECT WI-FI',send:(...args)=>remote?.command(...args)});
 const status=message=>{$('remoteStatus').textContent=message;};
 const stopCamera=()=>{scanStop?.();scanStop=null;$('wifiCancelScan').hidden=true;};
 function reset(){run++;stopCamera();remote?.disconnect();peer?.close();remote=null;peer=null;controls.render(null,{active:false,pending:false});$('wifiReply').value='';$('wifiReplyCode').replaceChildren();$('wifiReplyStep').hidden=true;$('wifiScanStep').hidden=false;$('wifiPairing').hidden=false;$('wifiControls').hidden=true;$('wifiUseOffer').disabled=false;status('Scan a new code from Connect phone → Local Wi-Fi on the laptop.');}
 async function pair(token){
  reset();const current=run;status('Creating your reply…');$('wifiUseOffer').disabled=true;
  const transport={async connect(pair,receive,onStatus){
   peer=KOGGWiFiTransport.create({onPacket:receive,onStatus(value,reason){
    onStatus(value);
    if(value==='closed'&&current===run&&!$('wifiControls').hidden){
     reset();status(reason||'Connection closed. Start Wi-Fi pairing again.');
    }
   }});const endpoint=peer;const answer=await endpoint.answer(token);if(current!==run){endpoint.close();throw Error('Pairing stopped.');}
   $('wifiOffer').value='';$('wifiReply').value=answer;$('wifiScanStep').hidden=true;$('wifiReplyStep').hidden=false;
   try{
    await KOGGWiFiUI.qr($('wifiReplyCode'),answer,()=>current===run&&!$('wifiReplyStep').hidden);
    if(current===run)status('Show this reply code to the laptop’s camera.');
   }catch{if(current===run)status('QR unavailable. Use Copy reply code.');}
   if(current!==run)throw Error('Pairing stopped.');
   try{return await endpoint.ready;}
   catch(error){
    if(current===run){$('wifiReplyStep').hidden=true;$('wifiScanStep').hidden=false;$('wifiReply').value='';$('wifiReplyCode').replaceChildren();}
    throw error;
   }
  }};
  remote=KOGGCloudSession.createPhone({pair:{expiresAt:Date.now()+12*60*60*1000},transport,onStatus:message=>{if(current===run)status(message);},onCatalog:data=>{if(current===run)controls.onCatalog(data);},onState:(state,flags)=>{
   if(current!==run)return;
   controls.render(state,flags);
   if(flags.active){$('wifiPairing').hidden=true;$('wifiControls').hidden=false;$('wifiReply').value='';$('wifiReplyCode').replaceChildren();}
  }});
  await remote.start();if(current===run)$('wifiUseOffer').disabled=false;
 }
 $('wifiScan').addEventListener('click',()=>{stopCamera();status('Center the laptop’s pairing code in the camera.');$('wifiCancelScan').hidden=false;scanStop=KOGGWiFiUI.scanner($('wifiCamera'),pair,error=>{status(error.message);$('wifiCancelScan').hidden=true;});});
 $('wifiCancelScan').addEventListener('click',stopCamera);$('wifiUseOffer').addEventListener('click',()=>pair($('wifiOffer').value));$('wifiCopy').addEventListener('click',()=>KOGGWiFiUI.copy($('wifiReply'),$('remoteStatus')));
 $('wifiRestart').addEventListener('click',reset);$('wifiPairAgain').addEventListener('click',reset);$('remoteDisconnect').addEventListener('click',reset);
 window.addEventListener('pagehide',reset);document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();else if(!$('wifiControls').hidden)remote?.wake();});
 const token=new URLSearchParams(location.hash.slice(1)).get('offer');if(token){history.replaceState(null,'',location.pathname);pair(token);}
 async function prepare(){try{if(!('serviceWorker'in navigator))throw Error('Offline saving is not supported here.');const reg=await navigator.serviceWorker.register('sw.js');const check=()=>{(reg.active||reg.waiting)?.postMessage({type:'wifi-ready'});};navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='wifi-ready')$('wifiOfflineStatus').textContent=event.data.ready?'Phone ready offline · bookmark this page.':'Still saving this phone. Keep internet connected.';});if(reg.active)check();const worker=reg.installing||reg.waiting;if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='activated')check();if(worker.state==='redundant')$('wifiOfflineStatus').textContent='Offline preparation failed. Reconnect and reload before your service.';});}catch{$('wifiOfflineStatus').textContent='Not saved offline yet. Open this page online once and reload.';}}
 prepare();
})();
