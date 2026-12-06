const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
test('theme edits reach an existing output without waiting for another verse',()=>{
 const src=fs.readFileSync('js/display.js','utf8'),a=src.indexOf('const channel ='),b=src.indexOf('// The operator owns',a),renders=[],listeners={};let receiver;
 const c=vm.createContext({window:{BroadcastChannel:true,addEventListener:(name,fn)=>listeners[name]=fn},BroadcastChannel:class{constructor(){receiver=this;}},EMBEDDED:false,publishedThemes:null,render:s=>renders.push(s),getLive:()=>({mode:'normal',index:0})});
 vm.runInContext(src.slice(a,b),c);receiver.onmessage({data:{type:'themes-update',themes:[{id:'t1',fontScale:.95}]}});
 assert.equal(vm.runInContext('publishedThemes[0].fontScale',c),.95);assert.equal(renders.length,1);
 listeners.storage({key:'cp_themes',newValue:JSON.stringify([{id:'t1',fontScale:1}])});assert.equal(vm.runInContext('publishedThemes[0].fontScale',c),1);assert.equal(renders.length,2);
});
test('overlay boot makes root transparent and blank suppresses active lower thirds',()=>{const nodes=new Map();const node=id=>{if(!nodes.has(id))nodes.set(id,{style:{},classList:{values:new Map(),add(k){this.values.set(k,true);},toggle(k,v){this.values.set(k,v);},remove(k){this.values.set(k,false);}}});return nodes.get(id);};const live={mode:'blank',slides:[],index:0,lowerThird:{on:true,l1:'Must hide'}};const c=vm.createContext({window:{addEventListener(){}},document:{getElementById:node,body:node('body'),documentElement:node('html'),addEventListener(){}},location:{search:'?overlay=1'},URLSearchParams,localStorage:{getItem:k=>k==='cp_live'?JSON.stringify(live):null},setInterval(){},requestAnimationFrame(){}});vm.runInContext(fs.readFileSync('js/display.js','utf8'),c);assert.equal(node('html').classList.values.get('overlay'),true);assert.equal(node('body').classList.values.get('overlay'),true);assert.equal(node('lowerThird').classList.values.get('lt-hidden'),true);assert.equal(node('slideText').style.display,'none');});

test('KOGG Audio capture has a distinct title and leaves the OBS renderer alone',()=>{
 const src=fs.readFileSync('js/display.js','utf8');
 const setup=src.slice(src.indexOf('const displayOptions'),src.indexOf('let publishedThemes'));
 for(const [search,keyed] of [
  ['?overlay=1',false],
  ['?capture=other',false],
  ['?overlay=1&capture=kogg-audio',true],
  ['?feed=broadcast&capture=kogg-audio',true],
  ['?obsconnect=1&overlay=1&capture=kogg-audio',false]
 ]){
  const classes=new Set();
  const document={title:'KOGG Presenter — Output',documentElement:{classList:classes}};
  vm.runInNewContext(setup,{document,location:{search},URLSearchParams});
  assert.equal(classes.has('kogg-audio-capture'),keyed);
  assert.equal(document.title,keyed?'KOGG Presenter — Transparent output':'KOGG Presenter — Output');
 }
});

test('screen-fill enlarges short text, fits long passages and preserves explicit manual size',()=>{
 const source=fs.readFileSync('js/display.js','utf8'),start=source.indexOf('function fitText('),end=source.indexOf('\nfunction render(',start);
 function fit(lines,enlarge,fillScreen=true,scale=1){const textEl={style:{fontSize:'50px'},clientHeight:600,clientWidth:1000};const contentEl={get scrollHeight(){return parseFloat(textEl.style.fontSize)*1.35*lines;},get scrollWidth(){return 500;}};const c=vm.createContext({textEl,contentEl,window:{innerHeight:720},getComputedStyle:()=>({fontSize:'50px',paddingTop:'40px',paddingBottom:'40px',paddingLeft:'60px',paddingRight:'60px'})});vm.runInContext(source.slice(start,end),c);c.fitText(enlarge,fillScreen,scale);return {size:parseFloat(textEl.style.fontSize),height:contentEl.scrollHeight};}
 assert.ok(fit(1,true).size>75);assert.ok(fit(25,true).height<=521);assert.ok(fit(1,false).size>200);assert.ok(fit(1,false,false).size<=50);assert.ok(fit(1,false,true,.9).size<fit(1,false,true,1).size);
 assert.match(fs.readFileSync('display.html','utf8'),/id="slideText"><div id="slideContent"/);
});

test('alerts escape text, repeat seamlessly, preserve their track across verse changes and support static notices',()=>{
 const src=fs.readFileSync('js/display.js','utf8'),start=src.indexOf('function renderNotesAlert('),end=src.indexOf('function renderLowerThird(',start);let writes=0,markup='',moving=false;
 const track={get innerHTML(){return markup;},set innerHTML(value){writes++;markup=value;},style:{},classList:{toggle(k,v){moving=v;}}},nodes={notesAlert:{hidden:true},notesAlertTrack:track};
 const c=vm.createContext({$:id=>nodes[id],esc:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'),document:{body:{classList:{toggle(){}}}}});vm.runInContext(src.slice(start,end),c);
 const alert={on:true,text:'<img src=x> announcement',duration:30};c.renderNotesAlert(alert);assert.equal(nodes.notesAlert.hidden,false);assert.match(markup,/&lt;img/);assert.doesNotMatch(markup,/<img/);assert.match(markup,/aria-hidden="true"/);assert.equal(moving,true);assert.equal(track.style.animationDuration,'30s');
 c.renderNotesAlert(alert);assert.equal(writes,1);c.renderNotesAlert({...alert,motion:'static'});assert.equal(moving,false);assert.doesNotMatch(markup,/aria-hidden/);c.renderNotesAlert(null);assert.equal(nodes.notesAlert.hidden,true);
});
test('display controls affect background fit, contrast, text positioning and label visibility',()=>{const source=fs.readFileSync('js/display.js','utf8'),a=source.indexOf('function displayNumber('),b=source.indexOf('function fitText(',a);const t={bg:'#123456',bgImage:'data:image/png;base64,IMAGE',dim:40,imageFit:'contain',font:'Georgia',fontSize:8,vertical:'bottom',lineHeight:1.6,spacing:.04,margin:12,labelSize:4,showLabel:false,shadow:false};const screenEl={style:{}},textEl={style:{}},labelEl={style:{}};const c=vm.createContext({themeBgUrl:t=>t.bgImage,themeById:()=>t,getThemes:()=>[t],OVERLAY:false,screenEl,textEl,labelEl});vm.runInContext(source.slice(a,b),c);c.applyTheme({});assert.match(screenEl.style.background,/center\/contain/);assert.match(screenEl.style.background,/0.4/);assert.equal(textEl.style.alignItems,'flex-end');assert.equal(textEl.style.padding,'4vh 12vw');assert.equal(textEl.style.lineHeight,1.6);assert.equal(labelEl.style.visibility,'hidden');assert.equal(labelEl.style.fontSize,'4vh');assert.equal(textEl.style.textShadow,'none');});
test('logo output renders all three presets and an uploaded logo without losing the upload',async()=>{const source=fs.readFileSync('js/display.js','utf8'),a=source.indexOf('let logoToken ='),b=source.indexOf('function renderNotesAlert',a);const nodes=Object.fromEntries(['logoScreen','logoImg','logoSvg','logoName','logoTagline'].map(id=>[id,{hidden:false,style:{},classList:{toggle(){}}}]));let settings={logoImage:'data:image/png;base64,CUSTOM',logoStyle:'combination'};const c=vm.createContext({$:id=>nodes[id],getSettings:()=>settings,OVERLAY:false,window:{}});vm.runInContext(source.slice(a,b),c);for(const style of ['combination','wordmark','mark']){settings.logoStyle=style;await c.renderLogo({mode:'logo'});assert.equal(nodes.logoImg.hidden,true);assert.equal(nodes.logoSvg.hidden,style==='wordmark');assert.equal(nodes.logoName.hidden,style==='mark');assert.equal(nodes.logoScreen.className,'on logo-'+style);}settings.logoStyle='custom';await c.renderLogo({mode:'logo'});assert.equal(nodes.logoImg.hidden,false);assert.equal(nodes.logoImg.src,settings.logoImage);assert.equal(nodes.logoSvg.hidden,true);assert.equal(nodes.logoTagline.hidden,true);});
test('a delayed custom-logo load cannot overwrite a newer preset selection',async()=>{const source=fs.readFileSync('js/display.js','utf8'),a=source.indexOf('let logoToken ='),b=source.indexOf('function renderNotesAlert',a);const nodes=Object.fromEntries(['logoScreen','logoImg','logoSvg','logoName','logoTagline'].map(id=>[id,{hidden:false,classList:{toggle(){}}}]));let settings={logoStyle:'custom',logoId:'asset'},finish;const c=vm.createContext({$:id=>nodes[id],getSettings:()=>settings,OVERLAY:false,window:{KOGGAssets:{get:()=>new Promise(r=>finish=r)}}});vm.runInContext(source.slice(a,b),c);const first=c.renderLogo({mode:'logo'});settings={logoStyle:'mark'};await c.renderLogo({mode:'logo'});finish('data:image/png;base64,OLD');await first;assert.equal(nodes.logoScreen.className,'on logo-mark');assert.equal(nodes.logoImg.hidden,true);assert.equal(nodes.logoSvg.hidden,false);});

test('Notes bullets render semantic escaped list items and retain auto-fit sizing',()=>{const src=fs.readFileSync('js/display.js','utf8'),a=src.indexOf('function renderSlideText('),b=src.indexOf('function renderStrongsCard(',a);const c=vm.createContext({plain:s=>s,esc:s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')});vm.runInContext(src.slice(a,b),c);const html=c.renderSlideText({bullets:true,text:'• First\n• <img src=x onerror=alert(1)>'},{});assert.match(html,/<ul class="notes-bullet-list"><li>First<\/li>/);assert.match(html,/&lt;img/);assert.doesNotMatch(html,/<img/);assert.match(src,/if\(slide.bullets\)textEl.style.textAlign='left'/);});
test('Notes yellow emphasis counts words across bullets and never leaks onto different text or slides',()=>{const src=fs.readFileSync('js/display.js','utf8'),a=src.indexOf('function renderSlideText('),b=src.indexOf('function renderStrongsCard(',a),c=vm.createContext({plain:s=>s,esc:s=>s.replace(/</g,'&lt;').replace(/>/g,'&gt;')});vm.runInContext(src.slice(a,b),c);const slide={text:'• First point\n• Second <word>',bullets:true},state={notesKey:'n',index:0,textHighlight:{key:'n',index:0,text:slide.text,from:2,to:3}};const html=c.renderSlideText(slide,state);assert.match(html,/<mark class="whl">point<\/mark>/);assert.match(html,/<mark class="whl">Second<\/mark>/);assert.match(html,/&lt;word&gt;/);assert.doesNotMatch(c.renderSlideText(slide,{...state,index:1}),/<mark/);assert.doesNotMatch(c.renderSlideText({...slide,text:'• Changed text'},state),/<mark/);assert.match(c.renderSlideText({text:'Full screen message'},{notesKey:'n',index:0,textHighlight:{key:'n',index:0,text:'Full screen message',from:1,to:2}}),/<mark class="whl">Full<\/mark> <mark class="whl">screen<\/mark>/);});
test('Lyrics slides carry the same yellow emphasis mechanism as Notes on the output',()=>{
 const src=fs.readFileSync('js/display.js','utf8'),a=src.indexOf('function renderSlideText('),b=src.indexOf('function renderStrongsCard(',a),c=vm.createContext({plain:s=>s,esc:s=>s.replace(/</g,'&lt;').replace(/>/g,'&gt;')});
 vm.runInContext(src.slice(a,b),c);
 const slide={text:'First lyric line'},state={lyricsKey:'song1',index:0,textHighlight:{key:'song1',index:0,text:slide.text,from:1,to:2}};
 const html=c.renderSlideText(slide,state);
 assert.match(html,/<mark class="whl">First<\/mark> <mark class="whl">lyric<\/mark>/);
 assert.doesNotMatch(c.renderSlideText(slide,{...state,index:1}),/<mark/);
 assert.doesNotMatch(c.renderSlideText({...slide,text:'Changed line'},state),/<mark/);
});

test('the output renders all four toolbar layouts and restores a saved lyric layout',()=>{
 const M=require('../js/stream.js'),nodes=new Map();
 const node=id=>{
  if(!nodes.has(id))nodes.set(id,{style:{},classList:{toggle(key,value){this[key]=value;},add(key){this[key]=true;}}});
  return nodes.get(id);
 };
 const c=vm.createContext({
  window:{KOGGStream:M,addEventListener(){}},
  document:{getElementById:node,body:node('body'),documentElement:node('html'),addEventListener(){}},
  location:{search:''},navigator:{},URLSearchParams,localStorage:{getItem:()=>null},setInterval(){},requestAnimationFrame(){},
  getComputedStyle:()=>({fontSize:'60'})
 });
 vm.runInContext(fs.readFileSync('js/display.js','utf8'),c);
 const slide={text:'Live verse',label:'Scripture 1:1'};
 for(const [layout,lower,clear,band] of [
  ['full-background',false,false,false],['full-transparent',false,true,false],
  ['lower-background',true,true,true],['lower-transparent',true,true,false]
 ]){
  c.render({mode:'normal',slides:[slide],index:0,outputLayout:layout});
  assert.equal(node('body').classList['output-lower'],lower);
  assert.equal(node('html').classList['output-clear'],clear);
  assert.equal(node('body').classList['output-lower-background'],band);
  assert.equal(node('screen').style.background==='transparent',clear);
  assert.equal(node('slideContent').innerHTML,'Live verse');
 }
 const lyric={mode:'normal',slides:[slide],index:0,lyricsKey:'song',lyricsLayout:'lower'};
 c.render({...lyric,outputLayout:'full-transparent'});
 assert.equal(node('body').classList['output-lower'],false);
 c.render(lyric);
 assert.equal(node('body').classList['output-lower-background'],true);
 c.render({mode:'blank',slides:[],index:0,outputLayout:'full-transparent'});
 assert.equal(node('blankScreen').classList.on,false);
 const broadcast={...lyric,lyricsKey:null,outputLayout:'full-background',broadcast:{layout:'lower'}};
 assert.equal(M.displayLayout(broadcast,{broadcast:true,overlay:true}),'full-background');
 assert.equal(M.displayLayout({...broadcast,outputLayout:null},{broadcast:true,overlay:true}),'broadcast-lower');
});
