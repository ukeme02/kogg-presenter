/* Configure the registered custom Web Receiver ID at release time. */
(()=>{'use strict';
 const receiverId='',namespace='urn:x-cast:com.kogg.presenter',btn=document.getElementById('cast');
 if(!/^[0-9A-F]{8}$/i.test(receiverId)||window.KOGGAndroid)return;
 let context,active;
 const send=slide=>active?.sendMessage(namespace,{slide}).catch(()=>{active=null;btn.textContent='Reconnect Cast';});
 window.KOGGCast={show:send};
 window.__onGCastApiAvailable=available=>{
  if(!available)return;
  context=cast.framework.CastContext.getInstance();
  context.setOptions({receiverApplicationId:receiverId,autoJoinPolicy:chrome.cast.AutoJoinPolicy.PAGE_SCOPED});
  context.addEventListener(cast.framework.CastContextEventType.SESSION_STATE_CHANGED,e=>{
   active=['SESSION_STARTED','SESSION_RESUMED'].includes(e.sessionState)?context.getCurrentSession():null;
   btn.textContent=active?'Stop Cast':'Connect Google Cast';
   if(active)send(null);
  });
  btn.onclick=()=>active?context.endCurrentSession(true):context.requestSession().catch(()=>{btn.textContent='Try Cast again';});
  btn.hidden=false;
 };
 const script=document.createElement('script');script.src='https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';document.head.append(script);
})();
