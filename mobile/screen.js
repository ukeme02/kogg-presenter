(()=>{'use strict';
 const clean=value=>typeof value==='string'?value.trim():'';
 function display(el,slide,standby){
  el.replaceChildren();el.classList.remove('black','blue','paper');
  if(!clean(slide?.text)||slide.text.length>2400){
   if(standby){const hint=document.createElement('span');hint.className='idle';hint.textContent=standby;el.append(hint);}
   return;
  }
  el.classList.add(['paper','blue'].includes(slide.look)?slide.look:'black');
  const frame=document.createElement('div'),words=document.createElement('div'),ref=document.createElement('div');
  frame.className='frame';words.className='words';ref.className='ref';
  words.textContent=slide.text.trim();ref.textContent=clean(slide.label).slice(0,150);
  frame.append(words,ref);el.append(frame);
  const fit=()=>{
   if(!frame.isConnected||!el.clientWidth)return;
   // A mirrored phone can reserve room for controls inside the full canvas.
   const width=el.clientWidth-(parseFloat(el.style.paddingLeft)||0)-(parseFloat(el.style.paddingRight)||0);
   const height=el.clientHeight-(parseFloat(el.style.paddingTop)||0)-(parseFloat(el.style.paddingBottom)||0);
   const unit=Math.min(width,height*1.9)/100;
   let low=1,high=unit*([5,6,8].includes(slide.size)?slide.size:6);
   ref.style.fontSize=Math.min(unit*3.7,height*.065)+'px';
   for(let i=0;i<10;i++){
    const mid=(low+high)/2;words.style.fontSize=mid+'px';
    if(frame.scrollHeight<=height*.88&&frame.scrollWidth<=frame.clientWidth+1)low=mid;
    else high=mid;
   }
   words.style.fontSize=low+'px';
  };
  fit();document.fonts?.ready.then(fit);return fit;
 }
 window.KOGGScreen=display;
})();
