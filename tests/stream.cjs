const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),M=require('../js/stream.js');
test('stream actions preserve content and suppress hidden old passages when unblanking',()=>{
 const patch=M.tag({l1:' Pastor ',l2:'Minister',style:'minimal',position:'left'},{mode:'normal'});
 assert.equal(patch.slides,undefined);assert.equal(patch.lowerThird.l1,'Pastor');assert.equal(patch.lowerThird.style,'minimal');assert.equal(patch.alert,undefined);
 assert.deepEqual(M.notice({alert:'Welcome'},{mode:'blank'}).slides,[]);assert.equal(M.tag({l1:'Name'},{mode:'blank'}).mode,'normal');assert.throws(()=>M.tag({l1:' '}));assert.throws(()=>M.notice({alert:' '}));
});
test('smart fit keeps a gap beside a tag or reserves a separate row',()=>{
 const panel=M.lowerThirdSettings({width:48}),tag={x:50,dx:700,atTop:false};
 assert.equal(M.fitPanel(panel,tag,1000),48);
 assert.equal(M.fitPanel(panel,{...tag,x:650},1000),4);
 for(const opts of [{width:92},{smartFit:false},{edge:'top'},{anchor:'left'}]){
  assert.equal(M.fitPanel({...panel,...opts},tag,1000),null);
 }
 assert.equal(M.fitPanel(panel,null,1000),null);
});
test('showing one layer from blank cannot revive another or change slide settings',()=>{
 const off={mode:'blank',alert:{on:true,text:'old'},lowerThird:{on:true,l1:'old'},lowerThirdSettings:{width:48,smartFit:false}};
 const tag=M.tag({l1:'New reader',tagOpacity:65},off);
 assert.equal(tag.alert.on,false);
 assert.equal(tag.lowerThirdSettings.width,48);
 assert.equal(tag.lowerThirdSettings.smartFit,false);
 assert.equal(tag.lowerThirdSettings.tagOpacity,65);
 assert.equal(M.notice({alert:'Welcome'},off).lowerThird.on,false);
 assert.equal(M.notice({alert:'Welcome'},{...off,mode:'normal'}).lowerThird,undefined);
});
test('feed URLs isolate transparent graphics from full slide output',()=>{
 assert.equal(M.outputUrl('http://127.0.0.1:8766/index.html','full'),'http://127.0.0.1:8766/display.html?obs=1');
 assert.equal(M.outputUrl('http://127.0.0.1:8766/','overlays'),'http://127.0.0.1:8766/display.html?overlay=1&layers=overlays');
 assert.equal(M.outputUrl('http://127.0.0.1:8766/','transparent'),'http://127.0.0.1:8766/display.html?overlay=1');
});
test('style and timing values are constrained before being rendered',()=>{
 const n=M.normalise({style:'injected',position:'wrong',size:'giant',accent:'red;display:none',duration:-1,motion:'fast'});
 assert.deepEqual(M.look(n),{style:'banner',position:'center',size:'medium',accent:'#4f8cff'});assert.equal(n.duration,30);assert.equal(n.motion,'scroll');
});
test('graphics-only output hides scripture and definitions while rendering tags and notices',()=>{
 const src=fs.readFileSync('js/display.js','utf8'),start=src.indexOf('function render(state)'),end=src.indexOf('/* word highlight',start),nodes=new Map();
 const node=id=>{if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(k,v){this[k]=v;}}});return nodes.get(id);};let tag,notice;
 const c=vm.createContext({$:node,outputLayout:()=> 'full-transparent',OVERLAY:true,OVERLAYS_ONLY:true,textEl:node('text'),labelEl:node('label'),contentEl:node('content'),renderNotesAlert:x=>notice=x,renderLowerThird:x=>tag=x,renderLogo(){},applyTheme:()=>({fontSize:15}),renderSlideText:()=>'',plain:x=>x,fitText(){},displayNumber:()=>1});
 vm.runInContext(src.slice(start,end),c);c.render({mode:'normal',slides:[{text:'Verse',label:'Reference'}],index:0,strongsShowing:true,strongsCard:{word:'test'},lowerThird:{on:true,l1:'Name'},alert:{on:true,text:'Notice'}});
 assert.equal(node('text').style.display,'none');assert.equal(node('label').style.display,'none');assert.equal(node('strongsCard').classList.on,false);assert.equal(tag.l1,'Name');assert.equal(notice.text,'Notice');
 c.render({mode:'blank',slides:[],index:0});assert.equal(tag,null);assert.equal(notice,null);
});
test('relay check recovers after failure and never probes a hosted site',async()=>{
 const src=fs.readFileSync('js/relay.js','utf8');let online=false,calls=0,posts=0;
 const window={KOGGLibrary:{portableSettings:x=>x,assetIds:()=>[]}};
 const c=vm.createContext({window,location:{hostname:'127.0.0.1',protocol:'http:',pathname:'/index.html'},AbortController,setTimeout,clearTimeout,console,localStorage:{getItem:k=>k==='cp_themes'?'[{"id":"t1"}]':null},fetch:async(url)=>{calls++;if(!online)throw Error('offline');if(url.endsWith('/state')){posts++;return {ok:true};}return {ok:true,json:async()=>({relay:true,readers:2})};}});
 vm.runInContext(src,c);await window.KOGGRelay.check();assert.equal(window.KOGGRelay.status().ready,false);online=true;await window.KOGGRelay.check();await new Promise(r=>setImmediate(r));assert.equal(window.KOGGRelay.status().ready,true);assert.match(window.KOGGRelay.status().message,/2 connected/);assert.ok(posts>0);
 c.location.hostname='example.org';const before=calls;vm.runInContext(src,c);await window.KOGGRelay.check();assert.equal(calls,before);
});

test('live tag reserves its measured height before fitting text and releases space when hidden',()=>{
 const source=fs.readFileSync('js/display.js','utf8'),a=source.indexOf('function renderLowerThird('),b=source.indexOf('function applyBackdrops(',a);
 const root={classList:{toggle(k,v){this[k]=v;}},style:{setProperty(k,v){this[k]=v;}}};
 const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{offsetHeight:id==='lowerThird'?100:0,style:{setProperty(k,v){this[k]=v;}},classList:{contains:()=>false,toggle(){},remove(){},add(){}},setAttribute(k,v){this[k]=v;}});return nodes.get(id);};
 const c=vm.createContext({$:node,document:{documentElement:root},window:{KOGGStream:M,innerHeight:1000},getComputedStyle:()=>({bottom:'90px'})});vm.runInContext(source.slice(a,b),c);
 c.renderLowerThird({on:true,l1:'Name',l2:'Now ministering',style:'minimal'});assert.equal(root.style['--live-tag-clearance'],'215px');assert.equal(root.classList['has-live-tag'],true);assert.equal(node('lowerThird')['data-style'],'minimal');
 c.renderLowerThird(null);assert.equal(root.classList['has-live-tag'],false);
});

test('broadcast layout and theme leave the room intact and route graphics explicitly',()=>{const state={mode:'normal',themeId:'room',slides:[{text:'Verse'}],lowerThird:{on:true,l1:'Name'},alert:{on:true,text:'Welcome'},broadcast:{layout:'lower',broadcastTheme:'camera',graphicsTarget:'stream'}};const room=M.route(state,false),stream=M.route(state,true);assert.equal(room.themeId,'room');assert.equal(room.lowerThird.on,false);assert.equal(room.alert.on,false);assert.equal(stream.themeId,'camera');assert.equal(stream.lowerThird.on,true);assert.equal(stream.slides,state.slides);assert.equal(state.lowerThird.on,true);assert.equal(M.route({...state,broadcast:{graphicsTarget:'room'}},true).lowerThird.on,false);assert.equal(M.route({...state,broadcast:undefined},false).lowerThird.on,true);assert.match(M.outputUrl('http://127.0.0.1:8766/','broadcast'),/overlay=1&feed=broadcast$/);});
test('invalid layout and graphic targets fall back to the existing shared output',()=>{const config=M.normalise({layout:'injected',graphicsTarget:'none',broadcastTheme:7});assert.equal(config.layout,'full');assert.equal(config.graphicsTarget,'both');assert.equal(config.broadcastTheme,'');});

test('panel placement, contrast, safe values and transparent layers are independent',()=>{
 const settings={width:60,anchor:'right',panelColor:'#ffffff',slideOpacity:25,panelOpacity:90};
 const solid=M.panel(settings,'lower-background');
 assert.equal(solid.left,36);
 assert.equal(solid.ink,'#0c1526');
 assert.equal(solid.alpha,.9);
 assert.equal(M.panel(settings,'broadcast-lower').alpha,.25);
 assert.equal(M.panel(settings,'lower-transparent').alpha,0);
 assert.equal(M.panel({slideOpacity:0},'lower-background').alpha,1);
 const safe=M.lowerThirdSettings({width:120,design:'other',panelColor:'url(bad)',edge:'other',slideScale:-7});
 assert.equal(safe.panelColor,'#050e1e');assert.equal(safe.width,100);assert.equal(safe.slideScale,10);
 assert.equal(safe.design,'classic');assert.equal(safe.edge,'bottom');
});

test('Strong’s pages preserve the complete meaning and prefer natural breaks',()=>{
 const card={def:'A longer meaning with several clauses, including examples of usage and interpretation. '.repeat(6).trim()};
 const pieces=M.strongsPages(card);
 assert.ok(pieces.length>1);assert.ok(pieces.every(s=>s.length<=166));assert.equal(pieces.join(' '),card.def);
 assert.deepEqual(M.strongsPages({def:'',kjv:'Kindness'}),['Kindness']);
});

test('custom tags preserve design, restrict extreme settings and keep old tag data compatible',()=>{
 for(const style of ['studio','glass','pill','ledger','ribbon','bracket']){
  const tag=M.tag({l1:'Speaker',style,x:0,y:82.5,scale:152}).lowerThird;
  assert.deepEqual([tag.style,tag.x,tag.y,tag.scale],[style,0,82.5,152]);
 }
 const tag=M.look({x:-5,y:101,scale:800});assert.deepEqual([tag.x,tag.y,tag.scale],[0,100,300]);
 assert.equal(M.look({scale:0}).scale,10);assert.equal(M.look({x:null}).x,undefined);
});

test('reference scale stays independent of lower-third size and ordinary captions',()=>{
 const slide={label:'John 3:16'},live={scripture:{versionName:'KJV'}},theme={labelSize:3};
 const compact=M.lowerThirdSettings({slideScale:10});
 assert.equal(compact.referenceScale,140);
 const full=M.caption(live,slide,theme,compact,false);
 assert.equal(full.text,'John 3:16 • KJV');
 assert.ok(Math.abs(full.size-4.2)<.001);
 assert.equal(M.caption(live,slide,theme,compact,true).size,full.size);
 assert.equal(M.caption({},{...slide,isScripture:true},theme,compact,true).size,full.size);
 assert.equal(M.caption({},slide,theme,compact,false).size,3);
 assert.equal(M.caption(live,slide,theme,{...compact,showLabel:false},false).visible,false);
 assert.equal(M.caption(live,slide,{...theme,showLabel:false},{...compact,showLabel:true},true).visible,true);
 assert.equal(M.lowerThirdSettings({referenceScale:-50}).referenceScale,75);
 assert.equal(M.lowerThirdSettings({referenceScale:'300'}).referenceScale,200);
 assert.equal(M.lowerThirdSettings({referenceScale:'bad'}).referenceScale,140);
});

test('reference styling never changes non-scripture labels and sanitises theme imports',()=>{
 const s=M.lowerThirdSettings({referenceScale:150}),t={referenceEdge:'top',referenceAlign:'right',referenceWeight:750,referenceSize:4,referenceColor:'#ffd93d',versionColor:'#40eeee'};
 const a=M.caption({scripture:{versionName:'KJV'}},{label:'John 3:16'},t,s,true);
 assert.equal(a.above,true);assert.equal(a.align,'right');assert.equal(a.size,6);assert.equal(a.base,3);
 assert.equal(a.color,t.referenceColor);assert.equal(a.versionColor,t.versionColor);assert.equal(a.weight,750);
 const b=M.caption({},{label:'Verse 2'},t,s,false);
 assert.equal(b.above,false);assert.equal(b.align,'');assert.equal(b.color,'');assert.equal(b.versionColor,'');assert.equal(b.size,3);
 const bad=M.caption({scripture:{}},{label:'Test'},{referenceSize:500,referenceAlign:'bad',versionColor:'bad',referenceColor:'url(test)'},s,false);
 assert.equal(bad.size,7.5);assert.equal(bad.align,'');assert.equal(bad.versionColor,'');assert.equal(bad.color,'');
});
