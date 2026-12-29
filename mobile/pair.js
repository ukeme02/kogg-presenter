/* A separate TV can see confirmed frames only. The pairing
   secret stays in a short-lived QR fragment, outside browser storage. */
(()=>{'use strict';
 const $=id=>document.getElementById(id),tv=$('tv'),transport=window.KOGGCloudTransport;
 const id=()=>crypto.randomUUID();
 let partial=null;
 let session,interval,ackTimer,side,peer,link,expires,gen=0,frame,order=0,seen=0,last=0,connected=false;
 const notify=msg=>{
  if(tv)$('pairStatus').textContent=msg;
  else{
   $('linkStatus').textContent=msg;$('disconnect').hidden=!session;
   $('out').textContent=connected?'TV linked':'Display';
  }
 };
 const paint=slide=>{frame=slide;if(tv)window.KOGGScreen(tv,frame);};
 function end(msg,leave=false){
  gen++;clearInterval(interval);clearTimeout(ackTimer);
  const goodbye=leave&&peer&&link?{kind:'leave',from:side,to:peer,link}:null;
  const s=session;session=null;connected=false;peer=null;order=seen=0;link=null;
  partial=null;paint(null);
  if(tv){$('pair').hidden=false;$('qr').replaceChildren();}
  notify(msg);
  if(!s||!goodbye){s?.close();return;}
  // Release local controls immediately, but let the transport finish sending
  // the leave message. Closing synchronously cancels its pending send.
  let done=false;
  const close=()=>{if(done)return;done=true;clearTimeout(deadline);s.close();};
  const deadline=setTimeout(close,1800);
  return s.send(goodbye).then(close,close);
 }
 function send(kind,data={}){
  if(!session)return;
  const owner=gen;
  session.send({kind,from:side,to:peer,link,...data}).catch(()=>{if(owner===gen)end('Connection interrupted. Scan a new code.');});
 }
 function receive(packet){
  if(!session||!packet||typeof packet.from!=='string'||packet.from===side)return;
  if(tv&&packet.kind==='join'&&!peer&&Date.now()<expires){
   peer=packet.from;link=id();last=Date.now();$('qr').replaceChildren();
   notify('Pairing phone…');send('welcome');return;
  }
  if(packet.to!==side||peer&&packet.from!==peer)return;
  if(!tv&&!peer&&packet.kind==='welcome'&&packet.link){
   peer=packet.from;link=packet.link;send('confirm');last=Date.now();return;
  }
  if(!peer||packet.link!==link)return;
  if(packet.kind==='leave')return end('Disconnected. Choose New code on the TV to pair again.');
  if(tv&&packet.kind==='confirm'){
   if(!connected){connected=true;$('pair').hidden=true;paint(null);}
   last=Date.now();send('ready');return;
  }
  if(!tv&&packet.kind==='ready'){
   connected=true;last=Date.now();notify('TV connected. Tap Go live to send a slide.');return;
  }
  if(!connected)return;
  if(packet.kind==='pulse'){last=Date.now();return;}
  if(tv&&packet.kind==='part'&&Number.isSafeInteger(packet.order)&&packet.order>seen){
   const {order:n,total,index,chunk}=packet;
   if(!Number.isInteger(total)||total<1||total>12||!Number.isInteger(index)||index<0||index>=total||
      typeof chunk!=='string'||chunk.length>11000||n<(partial?.n||0))return;
   if(partial?.n!==n)partial={n,total,pieces:new Map()};
   if(partial.total!==total)return;
   partial.pieces.set(index,chunk);last=Date.now();
   if(partial.pieces.size!==total)return;
   try{
    const slide=JSON.parse(Array.from({length:total},(_,i)=>partial.pieces.get(i)).join(''));
    if(typeof slide?.image!=='string'||slide.image.length>112000)return;
    packet={kind:'frame',order:n,slide};
   }catch{return;}
  }
  if(tv&&packet.kind==='frame'&&Number.isSafeInteger(packet.order)&&packet.order>seen){
   if(partial?.n>packet.order)return;
   partial=null;
   seen=packet.order;last=Date.now();paint(packet.slide);send('ack',{order:seen});
  }
  if(!tv&&packet.kind==='ack'&&packet.order===order){last=Date.now();clearTimeout(ackTimer);notify('TV received the latest change.');}
 }
 async function start(pair){
  end('Connecting…');
  const owner=gen;
  try{
   side=id();expires=Date.now()+180000;
   const s=await transport.connect(pair,packet=>{if(owner===gen)receive(packet);},status=>{
    if(owner===gen&&['TIMED_OUT','CHANNEL_ERROR','CLOSED'].includes(status))end('TV connection lost. Scan a new code.');
   });
   if(owner!==gen){s.close();return;}
   session=s;last=Date.now();
   if(tv){
    const url=new URL('mobile/',location.href);
    url.hash='pair='+encodeURIComponent(JSON.stringify({...pair,until:expires}));
    const qr=window.qrcode(0,'M');qr.addData(url.href);qr.make();$('qr').innerHTML=qr.createSvgTag({cellSize:5,margin:20,scalable:true});
    notify('Scan with your phone camera within three minutes. Both devices need internet.');
   }else{notify('Waiting for the TV…');send('join');}
   interval=setInterval(()=>{
    if(owner!==gen)return;
    if(Date.now()>pair.expiresAt||!connected&&Date.now()>expires)return end('Code expired. Choose New code on the TV.');
    if((peer||!tv)&&Date.now()-last>8000)return end('TV connection lost. Scan a new code.');
    if(connected)send('pulse');
    else if(!tv)send(peer?'confirm':'join');
    else if(peer)send('welcome');
   },1800);
  }catch(e){if(owner===gen)end('Unable to pair. Check internet access and create a new code.');}
 }
 window.addEventListener('pagehide',()=>end('Disconnected. Scan a new code.',true));
 if(tv){
  const fresh=()=>{try{start(transport.createPair());}catch{end('Use an up-to-date browser over HTTPS.');}};
  $('retry').onclick=fresh;
  const fullscreen=()=>document.documentElement.requestFullscreen?.().catch(()=>{});
  document.addEventListener('click',fullscreen);
  document.addEventListener('keydown',e=>{if(e.key==='Enter')fullscreen();if(e.key.toLowerCase()==='r')fresh();});
  window.addEventListener('resize',()=>paint(frame));fresh();
 }else{
  window.KOGGTV={show(slide){
   if(!connected)return;
   // A new pairing starts at frame one again. Retire the previous session's
   // pending acknowledgement before arming the current frame's timeout.
   const n=++order,owner=gen;
   clearTimeout(ackTimer);
   ackTimer=setTimeout(()=>{if(owner===gen&&connected&&n===order)end('No confirmation from TV. Pair again before sending.');},slide?.image?9500:4600);
   if(!slide?.image)return send('frame',{order:n,slide});
   const json=JSON.stringify(slide),total=Math.ceil(json.length/11000);
   for(let index=0;index<total;index++)setTimeout(()=>{
    if(owner===gen&&n===order&&connected)send('part',{order:n,total,index,chunk:json.slice(index*11000,(index+1)*11000)});
   },index*155);
  }};
  $('disconnect').onclick=()=>end('TV disconnected.',true);
  if(window.KOGGAndroid){
   const scan=$('scan'),video=$('camera'),canvas=document.createElement('canvas');
   scan.hidden=false;
   let scanId=0;
   function stop(){
    scanId++;video.srcObject?.getTracks().forEach(t=>t.stop());video.srcObject=null;
    video.hidden=true;scan.textContent='Scan TV code';
   }
   $('options').addEventListener('close',stop);
   window.addEventListener('pagehide',stop);
   scan.onclick=async()=>{
    if(!video.hidden)return stop();
    const n=++scanId;
    try{
     if(!window.jsQR)await new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='../js/vendor/jsqr.js';
      script.onload=resolve;script.onerror=reject;document.head.append(script);
     });
     if(n!==scanId)return;
     const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
     if(n!==scanId){stream.getTracks().forEach(t=>t.stop());return;}
     video.hidden=false;video.srcObject=stream;await video.play();scan.textContent='Close scanner';
     const ctx=canvas.getContext('2d',{willReadFrequently:true});
     function detect(){
      if(n!==scanId)return;
      const w=canvas.width=Math.min(video.videoWidth,850),h=canvas.height=Math.round(w*video.videoHeight/video.videoWidth);
      if(w&&h){
       ctx.drawImage(video,0,0,w,h);const code=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h);
       if(code?.data){
        try{
         const u=new URL(code.data);
         if(!['https://kogg-presenter.pages.dev','https://mobile-test.kogg-presenter.pages.dev'].includes(u.origin)||u.pathname!=='/mobile/'||!u.hash.startsWith('#pair='))throw Error();
         const pair=JSON.parse(decodeURIComponent(u.hash.slice(6)));
         if(!Number.isFinite(pair.until)||pair.until<Date.now()||pair.until>Date.now()+210000)throw Error();
         stop();start(pair);return;
        }catch{notify('Use a fresh KOGG TV code.');}
       }
      }
      setTimeout(detect,150);
     }
     detect();
    }catch{stop();notify('Allow camera access to scan the TV code.');}
   };
  }
  if(location.hash.startsWith('#pair=')){
   const hash=location.hash.slice(6);
   history.replaceState(null,'',location.pathname);
   $('preferences').hidden=true;$('options').showModal();
   try{
    const pair=JSON.parse(decodeURIComponent(hash));
    if(!Number.isFinite(pair.until)||pair.until<Date.now()||pair.until>Date.now()+210000)throw Error();
    start(pair);
   }catch{end('Code expired. Request a new code on the TV.');}
  }
 }
})();
