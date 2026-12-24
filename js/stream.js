/* Small shared presentation model; no account, encoder or remote-control dependency. */
(function(scope){'use strict';
 const presets={minister:{title:'Now ministering',l1:'Minister name',l2:'Now ministering',style:'banner'},speaker:{title:'Speaker',l1:'Speaker name',l2:'Message title',style:'minimal'},welcome:{title:'Welcome',l1:'Welcome to worship',l2:'Worship without limits',style:'centered'},notice:{title:'Announcement',l1:'Church announcement',l2:'Add the date, time and place',style:'banner'}};
 function look(raw={}){return {style:['banner','minimal','centered','keyline','type'].includes(raw.style)?raw.style:'banner',position:['left','center','right'].includes(raw.position)?raw.position:'center',size:['tiny','compact','small','medium','large'].includes(raw.size)?raw.size:'medium',accent:/^#[0-9a-f]{6}$/i.test(raw.accent||'')?raw.accent:'#4f8cff'};}
 function normalise(raw={}){return {...look(raw),layout:raw.layout==='lower'?'lower':'full',broadcastTheme:typeof raw.broadcastTheme==='string'?raw.broadcastTheme.slice(0,100):'',graphicsTarget:['room','stream','both'].includes(raw.graphicsTarget)?raw.graphicsTarget:'both',l1:typeof raw.l1==='string'?raw.l1.slice(0,160):'',l2:typeof raw.l2==='string'?raw.l2.slice(0,180):'',alert:typeof raw.alert==='string'?raw.alert.slice(0,2000):'',duration:[18,30,45].includes(Number(raw.duration))?Number(raw.duration):30,motion:raw.motion==='static'?'static':'scroll',method:['browser','plugin'].includes(raw.method)?raw.method:'capture',feed:['full','transparent','overlays','broadcast'].includes(raw.feed)?raw.feed:'transparent',platform:['obs','youtube','facebook','streamyard','other'].includes(raw.platform)?raw.platform:'obs'};}
 function outputUrl(base,feed){const u=new URL('display.html',base);if(feed==='full')u.searchParams.set('obs','1');else u.searchParams.set('overlay','1');if(feed==='overlays')u.searchParams.set('layers','overlays');if(feed==='broadcast')u.searchParams.set('feed','broadcast');return u.href;}
 function tag(raw,live={}){const n=normalise(raw);if(!n.l1.trim()&&!n.l2.trim())throw new Error('Type a name or message before showing the graphic.');return {...(live.mode==='blank'?{mode:'normal',slides:[],index:0}:{}),lowerThird:{on:true,l1:n.l1.trim(),l2:n.l2.trim(),...look(n),notesKey:'stream-tag'}};}
 function notice(raw,live={}){const n=normalise(raw);if(!n.alert.trim())throw new Error('Type a notice before showing it.');return {...(live.mode==='blank'?{mode:'normal',slides:[],index:0}:{}),alert:{on:true,text:n.alert.trim(),duration:n.duration,motion:n.motion,notesKey:'stream-alert'}};}
 function route(state,broadcast=false){const config=normalise(state.broadcast||{}),out={...state};if(broadcast&&config.broadcastTheme)out.themeId=config.broadcastTheme;if((broadcast&&config.graphicsTarget==='room')||(!broadcast&&config.graphicsTarget==='stream')){out.lowerThird={on:false};out.alert={on:false};}return out;}
 const displayLayouts=['full-background','full-transparent','lower-background','lower-transparent'];
 function lowerThirdSettings(raw={}){
  raw=raw||{};
  const pick=(value,list,fallback)=>list.includes(value)?value:fallback;
  const color=(value,fallback)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  const measure=(value,fallback,min,max)=>value!==''&&value!=null&&Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
  return {
   design:pick(raw.design,['classic','studio','ribbon','frame'],'classic'),
   panelColor:color(raw.panelColor,'#050e1e'),accent:color(raw.accent,'#65d6ff'),
   panelOpacity:measure(raw.panelOpacity,100,0,100),width:measure(raw.width,92,35,100),
   anchor:pick(raw.anchor,['left','center','right'],'center'),
   align:pick(raw.align,['left','center','right'],'theme'),
   wrap:pick(raw.wrap,['flow','lines'],'balance'),
   edge:raw.edge==='top'?'top':'bottom',
   slideInset:measure(raw.slideInset,2,0,24),slideScale:measure(raw.slideScale,100,10,100),
   slideOpacity:measure(raw.slideOpacity,90,0,100),showLabel:typeof raw.showLabel==='boolean'?raw.showLabel:null,
   tagInset:measure(raw.tagInset,3,0,24),tagOpacity:measure(raw.tagOpacity,85,0,100),tagEdge:raw.tagEdge==='top'?'top':'bottom'};
 }
 function displayLayout(state,{broadcast=false,overlay=false}={}){
  if(displayLayouts.includes(state.outputLayout))return state.outputLayout;
  const full=overlay?'full-transparent':'full-background';
  if(!['normal','blank'].includes(state.mode)||state.slides?.[state.index]?.media||state.strongsShowing)return full;
  if(state.lyricsKey&&state.lyricsLayout==='lower')return 'lower-background';
  if(state.lyricsKey&&state.lyricsLayout==='transparent')return 'lower-transparent';
  if(broadcast&&!state.lyricsKey&&state.broadcast?.layout==='lower'&&state.mode==='normal')return 'broadcast-lower';
  return full;
 }
 // Return the rendered geometry as percentages, shared by the operator and Output.
 function panel(settings,layout){
  const s=lowerThirdSettings(settings),side=Math.min(4,(100-s.width)/2);
  const left=s.anchor==='left'?side:s.anchor==='right'?100-s.width-side:(100-s.width)/2;
  const alpha=(layout==='broadcast-lower'?s.slideOpacity:layout==='lower-background'?s.panelOpacity:0)/100;
  const rgb=[1,3,5].map(i=>parseInt(s.panelColor.slice(i,i+2),16));
  const luminance=rgb.reduce((sum,c,i)=>sum+[.2126,.7152,.0722][i]*(c<=10?c/3294.6:((c/255+.055)/1.055)**2.4),0);
  return {left,width:s.width,alpha,background:'rgba('+rgb.join(',')+','+alpha+')',
   ink:alpha>=.65&&luminance>.22?'#0c1526':'#ffffff'};
 }
 // Split long meanings at natural breaks so the operator controls the reading pace.
 function strongsPages(card){
  let text=String(card.def||card.kjv||card.translit||card.word||card.sn||'').trim();
  const pages=[];
  while(text.length>165){
   const end=text.slice(0,166);
   const breakAt=[end.lastIndexOf('; '),end.lastIndexOf(', '),end.lastIndexOf(' ')].find(i=>i>=95);
   const n=breakAt==null?165:breakAt+1;
   pages.push(text.slice(0,n).trim());text=text.slice(n).trim();
  }
  return pages.concat(text);
 }
 const api={strongsPages,panel,route,look,normalise,tag,notice,presets,outputUrl,displayLayouts,displayLayout,lowerThirdSettings};if(typeof module!=='undefined')module.exports=api;else scope.KOGGStream=api;
})(typeof window!=='undefined'?window:globalThis);
