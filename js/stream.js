/* Small shared presentation model; no account, encoder or remote-control dependency. */
(function(scope){'use strict';
 const presets={minister:{title:'Now ministering',l1:'Minister name',l2:'Now ministering',style:'banner'},speaker:{title:'Speaker',l1:'Speaker name',l2:'Message title',style:'minimal'},welcome:{title:'Welcome',l1:'Welcome to worship',l2:'Worship without limits',style:'centered'},notice:{title:'Announcement',l1:'Church announcement',l2:'Add the date, time and place',style:'banner'}};
 const tagSizes={tiny:28,compact:40,small:73,medium:100,large:127};
 const tagStyles={banner:'Banner',studio:'Studio',glass:'Glass',ribbon:'Ribbon',pill:'Capsule',ledger:'Editorial',bracket:'Frame',minimal:'Minimal',centered:'Spotlight',keyline:'Keyline',type:'Text only'};
 function look(raw={}){
  const result={
   style:typeof raw.style==='string'&&Object.hasOwn(tagStyles,raw.style)?raw.style:'banner',
   position:['left','center','right'].includes(raw.position)?raw.position:'center',
   size:Object.hasOwn(tagSizes,raw.size)?raw.size:'medium',
   accent:/^#[0-9a-f]{6}$/i.test(raw.accent||'')?raw.accent:'#4f8cff'
  };
  for(const key of ['x','y','scale']){
   if(!Number.isFinite(raw[key]))continue;
   result[key]=Math.min(key==='scale'?300:100,Math.max(key==='scale'?10:0,raw[key]));
  }
  return result;
 }
 // Position is a fraction of the remaining travel after fitting the complete label.
 // Using the same geometry here keeps a projector, OBS and a thumbnail in sync.
 function placeTag(box,tag,settings,width,height,alertHeight=0){
  const t=look(tag), scale=t.scale??tagSizes[t.size], room=Math.max(1,height-alertHeight);
  const ink=t.accent.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  const style=box.style;
  box.dataset.style=t.style;
  style.setProperty('--lt-accent',t.accent);
  style.setProperty('--lt-ink',ink[0]*.2126+ink[1]*.7152+ink[2]*.0722>.179?'#08101e':'#fff');
  style.setProperty('--lt-alpha',String(settings.tagOpacity/100));
  style.maxWidth=(width*.96)+'px';
  let unit=height*.055*scale/100;
  const limit=room*(t.scale==null ? .24 : .94);
  for(let n=0;n<6;n++){
   style.setProperty('--lt-font',unit+'px');
   if(box.offsetHeight<=limit&&box.scrollWidth<=width)break;
   unit*=Math.min(limit/box.offsetHeight,width/box.scrollWidth)*.99;
  }
  const dx=Math.max(0,width-box.offsetWidth),dy=Math.max(0,room-box.offsetHeight);
  const edge=settings.tagInset*height/100;
  const left=t.x!=null?dx*t.x/100:t.position==='center'?dx/2:t.position==='right'?dx-width*.04:width*.04;
  const top=t.y!=null?dy*t.y/100:settings.tagEdge==='top'?edge:dy-edge;
  const x=Math.max(0,Math.min(dx,left)),y=Math.max(0,Math.min(dy,top));
  style.left=x+'px';style.top=y+'px';
  const atTop=t.y!=null?y<dy/2:settings.tagEdge==='top';
  const clearance=(atTop?y+box.offsetHeight:height-y)+height*.025;
  return {x,y,dx,dy,scale,atTop,clearance};
 }
 function normalise(raw={}){return {...look(raw),...(Number.isFinite(raw.tagOpacity)?{tagOpacity:lowerThirdSettings(raw).tagOpacity}:{}),layout:raw.layout==='lower'?'lower':'full',broadcastTheme:typeof raw.broadcastTheme==='string'?raw.broadcastTheme.slice(0,100):'',graphicsTarget:['room','stream','both'].includes(raw.graphicsTarget)?raw.graphicsTarget:'both',l1:typeof raw.l1==='string'?raw.l1.slice(0,160):'',l2:typeof raw.l2==='string'?raw.l2.slice(0,180):'',alert:typeof raw.alert==='string'?raw.alert.slice(0,2000):'',duration:[18,30,45].includes(Number(raw.duration))?Number(raw.duration):30,motion:raw.motion==='static'?'static':'scroll',method:['browser','capture'].includes(raw.method)?raw.method:'plugin',feed:['full','transparent','overlays','broadcast'].includes(raw.feed)?raw.feed:'transparent'};}
 function outputUrl(base,feed){const u=new URL('display.html',base);if(feed==='full')u.searchParams.set('obs','1');else u.searchParams.set('overlay','1');if(feed==='overlays')u.searchParams.set('layers','overlays');if(feed==='broadcast')u.searchParams.set('feed','broadcast');return u.href;}
 function tag(raw,live={}){const n=normalise(raw);if(!n.l1.trim()&&!n.l2.trim())throw new Error('Type a name or message before showing the graphic.');return {...(live.mode==='blank'?{mode:'normal',slides:[],index:0,alert:{on:false}}:{}),...(n.tagOpacity!=null?{lowerThirdSettings:lowerThirdSettings({...live.lowerThirdSettings,tagOpacity:n.tagOpacity})}:{}),lowerThird:{on:true,l1:n.l1.trim(),l2:n.l2.trim(),...look(n),notesKey:'stream-tag'}};}
 function notice(raw,live={}){const n=normalise(raw);if(!n.alert.trim())throw new Error('Type a notice before showing it.');return {...(live.mode==='blank'?{mode:'normal',slides:[],index:0,lowerThird:{on:false}}:{}),alert:{on:true,text:n.alert.trim(),duration:n.duration,motion:n.motion,notesKey:'stream-alert'}};}
 function route(state,broadcast=false){const config=normalise(state.broadcast||{}),out={...state};if(broadcast&&config.broadcastTheme)out.themeId=config.broadcastTheme;if((broadcast&&config.graphicsTarget==='room')||(!broadcast&&config.graphicsTarget==='stream')){out.lowerThird={on:false};out.alert={on:false};}return out;}
 const displayLayouts=['full-background','full-transparent','lower-background','lower-transparent'];
 function lowerThirdSettings(raw={}){
  raw=raw||{};
  const pick=(value,list,fallback)=>list.includes(value)?value:fallback;
  const color=(value,fallback)=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value:fallback;
  const measure=(value,fallback,min,max)=>value!==''&&value!=null&&Number.isFinite(Number(value))?Math.max(min,Math.min(max,Number(value))):fallback;
  return {
   smartFit:raw.smartFit!==false,design:pick(raw.design,['classic','studio','ribbon','frame'],'classic'),
   panelColor:color(raw.panelColor,'#050e1e'),accent:color(raw.accent,'#65d6ff'),
   panelOpacity:measure(raw.panelOpacity,100,0,100),width:measure(raw.width,92,35,100),
   anchor:pick(raw.anchor,['left','center','right'],'center'),
   align:pick(raw.align,['left','center','right'],'theme'),
   wrap:pick(raw.wrap,['flow','lines'],'balance'),
   edge:raw.edge==='top'?'top':'bottom',
   slideInset:measure(raw.slideInset,2,0,24),slideScale:measure(raw.slideScale,100,10,100),
   referenceScale:measure(raw.referenceScale,140,75,200),
   slideOpacity:measure(raw.slideOpacity,90,0,100),showLabel:typeof raw.showLabel==='boolean'?raw.showLabel:null,
   tagInset:measure(raw.tagInset,3,0,24),tagOpacity:measure(raw.tagOpacity,85,0,100),tagEdge:raw.tagEdge==='top'?'top':'bottom'};
 }
 // Bible references follow the theme's base label size, independent of verse and panel scaling.
 function caption(state,slide,theme,settings,band){
  const scripture=!!(state.scripture||slide?.scriptureRef||slide?.isScripture);
  const translation=slide?.scriptureRef?.translation;
  const version=state.scripture?.versionName||(['nlt:NLT','api:NIV','api:ENA'].includes(translation)?translation.split(':')[1]:'');
  const text=[slide?.label,version].filter(Boolean).join(' • ');
  const base=Math.max(1.5,Math.min(5,Number(theme.labelSize)||3));
  const scale=scripture?settings.referenceScale/100:band?Math.max(.3,settings.slideScale/100):1;
  const size=scripture?Math.max(1.5,Math.min(5,Number(theme.referenceSize)||base)):base;
  const color=v=>scripture&&typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v)?v:'';
  return {text,scripture,version,base,size:size*scale,visible:!!text&&(settings.showLabel??(theme.showLabel!==false)),
   above:scripture&&theme.referenceEdge==='top',
   align:scripture&&['left','center','right'].includes(theme.referenceAlign)?theme.referenceAlign:'',
   weight:scripture?Math.max(500,Math.min(900,Number(theme.referenceWeight)||850)):null,
   color:color(theme.referenceColor),versionColor:color(theme.versionColor)};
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
 // A tag can share an edge with a panel without pushing the verse up.
 // Prefer the requested anchor. Only a centred panel can slide sideways.
 function fitPanel(settings,tag,width){
  if(!settings.smartFit||!tag||!width||tag.atTop!==(settings.edge==='top'))return null;
  const w=settings.width,left=tag.x*100/width,right=100-(tag.dx-tag.x)*100/width;
  const start=settings.anchor==='left'?4:settings.anchor==='right'?96-w:(100-w)/2;
  if(start+w+2<=left||start>=right+2)return start;
  if(settings.anchor!=='center')return null;
  if(right+2+w<=96)return 96-w;
  if(left-2-w>=4)return 4;
  return null;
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
 const api={fitPanel,caption,tagStyles,tagSizes,placeTag,strongsPages,panel,route,look,normalise,tag,notice,presets,outputUrl,displayLayouts,displayLayout,lowerThirdSettings};if(typeof module!=='undefined')module.exports=api;else scope.KOGGStream=api;
})(typeof window!=='undefined'?window:globalThis);
