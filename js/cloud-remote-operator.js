(()=>{'use strict';
 const status=$('cloudRemoteStatus'),link=$('cloudRemoteLink'),code=$('cloudRemoteCode'),start=$('cloudRemoteStart');
 const dialog=$('phoneRemoteDialog');
 let qrReady;
 const snapshot=()=>window.KOGGCloudSession.snapshot(live);
 function loadQR(){if(window.qrcode)return Promise.resolve();if(!qrReady)qrReady=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='js/vendor/qrcode.js';script.onload=resolve;script.onerror=()=>{script.remove();qrReady=null;reject(Error('Code unavailable. Use Copy link instead.'));};document.head.appendChild(script);});return qrReady;}
 async function showLink(pair){
  code.replaceChildren();code.hidden=true;link.value='';$('cloudRemotePairing').hidden=!pair;start.hidden=!!pair;$('cloudRemoteSteps').hidden=!!pair;$('cloudRemoteCopy').disabled=!pair;$('cloudRemoteStop').disabled=!pair;
  if(!pair)return;
  const base=location.protocol==='https:'?location.href:'https://kogg-presenter.pages.dev/';const url=new URL('cloud-remote.html',base);url.hash='pair='+encodeURIComponent(btoa(JSON.stringify(pair)));link.value=url.href;const expected=url.href;
  try{await loadQR();if(link.value!==expected)return;const qr=window.qrcode(0,'M');qr.addData(expected);qr.make();code.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});code.hidden=false;}catch{if(link.value===expected)status.textContent='Pairing link ready. Use Copy link; the QR code could not load.';}
 }
 const remote=window.KOGGCloudSession.createOperator({transport:window.KOGGCloudTransport,snapshot,currentSlides:()=>live.slides,extended:true,execute:(...args)=>window.KOGGRemoteOperator.execute(...args),onStatus:message=>{if(status.textContent!==message)status.textContent=message;},onLink:showLink});
 async function connect(){
  if(start.disabled||start.hidden)return;
  start.disabled=true;
  try{await remote.start();}
  finally{start.disabled=false;}
 }
 function openPhone(){
  if(!dialog.open)dialog.showModal();
 }
 $('btnConnectPhone').addEventListener('click',()=>{
  openPhone();
  if($('wifiStop').hidden)return connect();
 });
 $('btnStreamPhone').addEventListener('click',openPhone);
 $('btnClosePhoneRemote').addEventListener('click',()=>dialog.close());
 start.addEventListener('click',connect);
 $('cloudRemoteStop').addEventListener('click',()=>remote.stop());
 async function copy(){if(!link.value)return;try{await navigator.clipboard.writeText(link.value);status.textContent='Private pairing link copied. Open it on your phone.';}catch{link.focus();link.select();status.textContent='Select and copy the pairing link.';}}
 $('cloudRemoteCopy').addEventListener('click',copy);
 window.KOGGCloudRemote=remote;window.addEventListener('pagehide',()=>remote.stop());
})();
