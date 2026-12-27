/* QR presentation and camera scanning are local; video is never sent to a server. */
(()=>{'use strict';
 const root=new URL('../',document.currentScript.src),loads=new Map();
 function load(path){if(!loads.has(path))loads.set(path,new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=new URL(path,root);script.onload=resolve;script.onerror=()=>{loads.delete(path);script.remove();reject(Error('Scanner is not saved offline yet. Connect to internet once and prepare this page.'));};document.head.appendChild(script);}));return loads.get(path);}
 async function qr(element,text,isCurrent=()=>true){
  await load('js/vendor/qrcode.js');if(!isCurrent())return;
  const code=qrcode(0,'M');code.addData(text);code.make();
  // Keep a full quiet zone and align the dense Wi-Fi code to whole device pixels.
  element.innerHTML=code.createSvgTag({cellSize:4,margin:16,scalable:true});
  element.hidden=false;
  const svg=element.querySelector('svg');
  svg.setAttribute('shape-rendering','crispEdges');
  const modules=code.getModuleCount()+8,dpr=window.devicePixelRatio||1;
  const step=Math.floor(svg.getBoundingClientRect().width*dpr/modules);
  if(step>=3)svg.style.maxWidth=modules*step/dpr+'px';
 }
 function scanner(video,onValue,onError,{facingMode='environment'}={}){
  let active=true,stream=null,timer=null;
  const stop=()=>{active=false;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true;};
  (async()=>{try{
   await load('js/vendor/jsqr.js');if(!active)return;
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Use the code option below.');
   stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:facingMode},width:{ideal:1920},height:{ideal:1080}}});
   if(!active){stream.getTracks().forEach(t=>t.stop());return;}
   video.srcObject=stream;video.hidden=false;await video.play();
   const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   let detector=null,frame=0;
   try{detector=new window.BarcodeDetector({formats:['qr_code']});}catch{}
   async function readFrame(){
    if(detector){
     try{const result=await detector.detect(video);if(result[0]?.rawValue)return result[0].rawValue;}
     catch{detector=null;}
    }
    if(!active)return;
    // Avoid downsampling the QR to a blur on a widescreen laptop camera.
    const w=video.videoWidth,h=video.videoHeight;
    const crop=frame++%3!==2,side=Math.min(w,h);
    const width=crop?side:w,height=crop?side:h;
    const scale=Math.min(1,1280/width);
    canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
    ctx.drawImage(video,(w-width)/2,(h-height)/2,width,height,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height);
    return jsQR(pixels.data,pixels.width,pixels.height,{inversionAttempts:'dontInvert'})?.data;
   }
   async function tick(){
    if(!active)return;
    try{
     const value=video.readyState>=2&&video.videoWidth?await readFrame():null;
     if(!active)return;
     if(value){stop();onValue(value);return;}
     timer=setTimeout(tick,180);
    }catch(error){if(active){stop();onError(error);}}
   }
   tick();
  }catch(error){
   if(!active)return;
   stop();onError(Error(error.name==='NotAllowedError'?'Allow camera access or use the code option below.':error.message||'Camera unavailable. Use the code option below.'));
  }})();
  return stop;
 }
 async function copy(input,status){try{await navigator.clipboard.writeText(input.value);status.textContent='Code copied.';}catch{input.focus();input.select();status.textContent='Select and copy this code.';}}
 window.KOGGWiFiUI={qr,scanner,copy};
})();
