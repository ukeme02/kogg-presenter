(()=>{'use strict';
 const clean=value=>typeof value==='string'?value.trim():'';
 function display(el,slide,standby){
  el.replaceChildren();el.classList.remove('black','blue','paper');
  el.style.backgroundImage='';el.style.backgroundSize='';el.style.backgroundPosition='';el.style.backgroundRepeat='';
  const photo=slide?.image;
  if(typeof photo==='string'&&photo.length<=112000&&/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(photo)){
   const text=clean(slide.text);
   el.style.backgroundImage=(text?'linear-gradient(#0009,#0009),':'')+'url("'+photo+'")';
   el.style.backgroundPosition='center';el.style.backgroundSize=text?'cover':'contain';el.style.backgroundRepeat='no-repeat';
   el.classList.add('black');
   if(!text)return;
  }
  if(!clean(slide?.text)||slide.text.length>2400){
   if(standby){const hint=document.createElement('span');hint.className='idle';hint.textContent=standby;el.append(hint);}
   return;
  }
  if(!el.style.backgroundImage)el.classList.add(['paper','blue'].includes(slide.look)?slide.look:'black');
  const frame=document.createElement('div'),words=document.createElement('div'),ref=document.createElement('div');
  frame.className='frame';words.className='words';ref.className='ref';
  words.textContent=slide.text.trim();ref.textContent=clean(slide.label).slice(0,150);
  if(slide.refTop==='top')frame.append(ref,words);else frame.append(words,ref);el.append(frame);
  const fit=()=>{
   if(!frame.isConnected||!el.clientWidth)return;
   // A mirrored phone can reserve room for controls inside the full canvas.
   const width=el.clientWidth-(parseFloat(el.style.paddingLeft)||0)-(parseFloat(el.style.paddingRight)||0);
   const height=el.clientHeight-(parseFloat(el.style.paddingTop)||0)-(parseFloat(el.style.paddingBottom)||0);
   const unit=Math.min(width,height*1.9)/100;
   let low=1,high=unit*([5,6,8].includes(slide.size)?slide.size:6);
   ref.style.fontSize=Math.min(unit*([3.7,4.6,5.5].includes(slide.refSize)?slide.refSize:3.7),height*.095)+'px';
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
