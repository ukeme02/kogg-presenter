(()=>{'use strict';const $=id=>document.getElementById(id);let pair;
 try{const saved=location.hash.startsWith('#pair=')?decodeURIComponent(location.hash.slice(6)):sessionStorage.getItem('kogg-cloud-pair');if(saved){pair=JSON.parse(atob(saved));try{sessionStorage.setItem('kogg-cloud-pair',saved);}catch{}history.replaceState(null,'',location.pathname);}}catch{}
 const controls=window.KOGGRemoteTools.create({badge:'CONNECTED',send:(...args)=>remote.command(...args)});
 const remote=window.KOGGCloudSession.createPhone({pair,transport:window.KOGGCloudTransport,
  onForget(){try{sessionStorage.removeItem('kogg-cloud-pair');}catch{}$('remoteReconnect').hidden=true;},
  onStatus(message){if($('remoteStatus').textContent!==message)$('remoteStatus').textContent=message;},
  onState:controls.render,onCatalog:controls.onCatalog
 });

 $('remoteDisconnect').addEventListener('click',()=>remote.disconnect());$('remoteReconnect').addEventListener('click',()=>remote.start());
 window.addEventListener('pagehide',()=>remote.stop('Disconnected.'));
 window.addEventListener('pageshow',event=>{if(event.persisted)remote.wake();});window.addEventListener('online',()=>remote.wake());
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)remote.wake();});
 if(pair){$('remoteReconnect').hidden=false;remote.start();}else{remote.stop('On the laptop, choose Connect phone in the top toolbar, then scan the QR code. No account needed.');$('remoteReconnect').hidden=true;}
})();
