/* Keep the remote separate from the phone's local service and paired TV. */
(()=>{'use strict';
 const $=id=>document.getElementById(id);
 const options=$('options'),video=$('operatorCamera'),frame=$('remoteFrame');
 const scan=$('remoteScan'),link=$('remoteLink'),panel=$('remoteScreen');
 const status=text=>{$('scanStatus').textContent=text;};
 let generation=0;
 function stop(){
  generation++;
  video.srcObject?.getTracks().forEach(track=>track.stop());
  video.srcObject=null;video.hidden=true;scan.textContent='Scan operator code';
 }
 function join(raw){
  try{
   if(!raw||raw.length>2048)throw Error();
   const url=new URL(raw.trim());
   if(url.origin!=='https://kogg-presenter.pages.dev'||url.username||url.password||
      !/^\/cloud-remote(?:\.html)?$/.test(url.pathname)||!url.hash.startsWith('#pair='))throw Error();
   const pair=JSON.parse(atob(decodeURIComponent(url.hash.slice(6))));
   if(!/^[a-f0-9-]{36}$/i.test(pair.topic)||atob(pair.secret).length!==32||
      !Number.isFinite(pair.expiresAt)||pair.expiresAt<=Date.now())throw Error();
   // Never navigate to arbitrary QR content. Only the bundled remote gets the fragment.
   const local=new URL('../cloud-remote.html',location.href);
   local.hash='pair='+encodeURIComponent(btoa(JSON.stringify({topic:pair.topic,secret:pair.secret,expiresAt:pair.expiresAt})));
   stop();link.value='';options.close();panel.hidden=false;document.querySelector('main').inert=true;
   document.body.classList.add('remote-active');frame.src=local.href;
  }catch{status('Use a fresh online code from Connect phone on the operator.');}
 }
 $('remoteOpen').onclick=()=>join(link.value);
 $('leaveRemote').onclick=()=>{
  frame.contentDocument?.getElementById('remoteDisconnect')?.click();
  frame.removeAttribute('src');panel.hidden=true;document.querySelector('main').inert=false;
  document.body.classList.remove('remote-active');$('remoteMode').focus();
 };
 options.addEventListener('close',()=>{stop();link.value='';status('');});
 window.addEventListener('pagehide',stop);
 scan.onclick=async()=>{
  if(!video.hidden)return stop();
  const n=++generation;status('Opening camera…');
  try{
   if(!window.jsQR)await new Promise((ok,fail)=>{
    const script=document.createElement('script');script.src='../js/vendor/jsqr.js';
    script.onload=ok;script.onerror=fail;document.head.append(script);
   });
   if(n!==generation)return;
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(n!==generation){stream.getTracks().forEach(t=>t.stop());return;}
   video.srcObject=stream;video.hidden=false;await video.play();scan.textContent='Close scanner';
   status('Point at the code on the computer.');
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   function detect(){
    if(n!==generation)return;
    const w=canvas.width=Math.min(video.videoWidth,850),h=canvas.height=Math.round(w*video.videoHeight/video.videoWidth);
    if(w&&h){
     ctx.drawImage(video,0,0,w,h);
     const result=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h);
     if(result?.data)join(result.data);
    }
    if(n===generation)setTimeout(detect,170);
   }
   detect();
  }catch{if(n===generation){stop();status('Camera unavailable. Paste the private link instead.');}}
 };
 // Decode locally, discard metadata and constrain both memory and transport size.
 const input=$('pickImage');
 window.KOGGPickPhoto=(done,error)=>{
  input.value='';
  input.onchange=async()=>{
   const file=input.files[0];if(!file)return;
   if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)return error('Choose a JPG, PNG or WebP up to 20 MB.');
   const url=URL.createObjectURL(file),photo=new Image();
   try{
    photo.src=url;await photo.decode();
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    for(const limit of [1280,960,720,480,320]){
     const scale=Math.min(1,limit/Math.max(photo.naturalWidth,photo.naturalHeight));
     canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
     ctx.drawImage(photo,0,0,canvas.width,canvas.height);
     const image=canvas.toDataURL('image/jpeg',.78);
     if(image.length<=112000&&image.startsWith('data:image/jpeg;base64,')){done(image);return;}
    }
    throw Error();
   }catch{error('This picture could not be opened. Try a smaller JPG.');}
   finally{URL.revokeObjectURL(url);input.value='';}
  };
  input.click();
 };
})();
