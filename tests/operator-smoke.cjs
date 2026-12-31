const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('index.html','utf8'),app=fs.readFileSync('js/app.js','utf8');

test('the operator defaults to light and reopens with the chosen mode',()=>{
 const {context,elements,storage}=boot();
 assert.equal(context.document.body.classList.contains('light'),true);
 assert.equal(elements.get('studioTheme').title,'Switch to dark mode');
 elements.get('studioTheme').click();
 assert.equal(JSON.parse(storage.get('cp_settings')).light,false);
 const reopened=boot({saved:new Map([['cp_settings',storage.get('cp_settings')]])});
 assert.equal(reopened.context.document.body.classList.contains('light'),false);
 assert.equal(reopened.elements.get('studioTheme').title,'Switch to light mode');
 reopened.elements.get('studioTheme').click();
 assert.equal(JSON.parse(reopened.storage.get('cp_settings')).light,true);
});

test('a delayed Strong’s lookup cannot overlay a newer output, and the latest word click wins',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 let resolve;context.fetch=()=>new Promise(r=>resolve=r);
 const click=sn=>elements.get('liveText').handlers.click[0]({target:{closest:s=>s==='sup[data-sn]'||s==='sup.sn'?{dataset:{sn},classList:{add(){}}}:null}});
 const stale=click('G1');vm.runInContext("pushLive({slides:[{text:'New announcement',label:'Notice'}],index:0})",context);
 resolve({ok:true,json:async()=>({G1:{w:'First'},G2:{w:'Second'}})});await stale;
 assert.equal(JSON.parse(storage.get('cp_live')).strongsShowing,false);
 const first=click('G1'),second=click('G2');await Promise.all([first,second]);
 assert.equal(JSON.parse(storage.get('cp_live')).strongsCard.sn,'G2');
});

test('a translation loading in the background cannot replace a newer announcement',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 let resolve;context.fetch=()=>new Promise(r=>resolve=r);
 elements.get('translationSelect').value='data/bsb.json';elements.get('translationSelect').handlers.change[0]();
 vm.runInContext("pushLive({slides:[{text:'Keep this announcement',label:'Notice'}],index:0})",context);
 resolve({ok:true,json:async()=>JSON.parse(fs.readFileSync('data/bsb.json','utf8'))});
 await new Promise(r=>setImmediate(r));
 assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'Keep this announcement');
});

test('Base Ibibio selects, searches, projects both testaments and reopens without an optional registration',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 assert.ok(elements.get('translationSelect').options.some(o=>o.value==='data/ibibio.json'));
 assert.equal(await vm.runInContext("loadBible('data/ibibio.json')",context),true);
 assert.equal(elements.get('bookSelect').options.length,66);
 const data=JSON.parse(fs.readFileSync('data/ibibio.json','utf8'));
 for(const bi of [0,42]){
  await vm.runInContext(`goLiveScripture({bookIdx:${bi},ch:1,vFrom:1,vTo:1})`,context);
  const live=JSON.parse(storage.get('cp_live'));
  assert.equal(live.slides[0].text,data.books[bi].chapters[0][0]);
  assert.equal(live.scripture.translation,'data/ibibio.json');
 }
 assert.ok(vm.runInContext("searchBible('Abasi',5).length",context));
 assert.ok(!(JSON.parse(storage.get('cp_settings')).downloadedBibles||[]).some(b=>b.file==='data/ibibio.json'));
 const reopened=boot({saved:new Map([['cp_settings',storage.get('cp_settings')]])});await new Promise(r=>setImmediate(r));
 assert.equal(reopened.elements.get('translationSelect').value,'data/ibibio.json');
});

test('Efik optional NT starts at Matthew, searches Efik text, and keeps OT projection intact',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext('goLiveScripture({bookIdx:18,ch:23,vFrom:1,vTo:1})',context);const old=storage.get('cp_live');
 assert.equal(await vm.runInContext("loadBible('data/efik-nt.json')",context),true);
 assert.equal(elements.get('bookSelect').value,'39');assert.equal(elements.get('bookSelect').options.length,27);
 assert.doesNotMatch(elements.get('bookChips').innerHTML,/Old Testament|title="Genesis"/);
 assert.equal(await vm.runInContext('goLiveScripture({bookIdx:18,ch:23,vFrom:1,vTo:1})',context),false);
 assert.equal(storage.get('cp_live'),old);assert.match(elements.get('modeHint').textContent,/New Testament only/);
 elements.get('btnPrevChapter').handlers.click[0]();vm.runInContext('stepVerse(-1)',context);assert.equal(elements.get('bookSelect').value,'39');
 assert.equal(vm.runInContext("suggestBook('gen').length",context),0);
 vm.runInContext("commitJump('John 3:16')",context);const live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].label,'John 3:16');assert.match(live.slides[0].text,/Abasi/);
 assert.equal(live.scripture.translation,'data/efik-nt.json');assert.ok(vm.runInContext("searchBible('Abasi',5).every(h=>h.bi>=39)",context));
 const reopened=boot({saved:new Map([['cp_settings',storage.get('cp_settings')]])});await new Promise(r=>setImmediate(r));
 assert.equal(reopened.elements.get('translationSelect').value,'data/efik-nt.json');assert.equal(reopened.elements.get('bookSelect').value,'39');
 await vm.runInContext("loadBible('data/kjv.json')",context);assert.equal(elements.get('bookSelect').options.length,66);
});

test('downloaded Bibles remain selectable after restart and project the original Unicode',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 assert.equal(await vm.runInContext("loadBible('data/yoruba.json')",context),true);
 assert.equal(elements.get('translationSelect').value,'data/yoruba.json');
 assert.ok(elements.get('translationSelect').options.some(o=>o.value==='data/yoruba.json'));
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 assert.match(JSON.parse(storage.get('cp_live')).slides[0].text,/Ọlọ́run/);
 const saved=new Map([['cp_settings',storage.get('cp_settings')]]),reopened=boot({saved});await new Promise(r=>setImmediate(r));
 assert.equal(reopened.elements.get('translationSelect').value,'data/yoruba.json');
 assert.equal(vm.runInContext('bible.translation',reopened.context),'OYCB');
 assert.equal(JSON.parse(storage.get('cp_settings')).downloadedBibles.length,1);
});

test('absent translation verses never replace the projector or shift the next reference',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext("loadBible('data/hausa.json')",context);
 await vm.runInContext('goLiveScripture({bookIdx:39,ch:17,vFrom:20,vTo:20})',context);const prior=storage.get('cp_live');
 assert.equal(await vm.runInContext('goLiveScripture({bookIdx:39,ch:17,vFrom:21,vTo:21})',context),false);
 assert.equal(storage.get('cp_live'),prior);
 await vm.runInContext('goLiveScripture({bookIdx:39,ch:17,vFrom:22,vTo:22})',context);
 assert.equal(JSON.parse(storage.get('cp_live')).slides[0].label,'Matthew 17:22');
 assert.match(elements.get('verseDots').innerHTML,/data-v="21" disabled/);
});
test('progressive results keep their buttons and selection stable while slower results arrive',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));context.navigator.onLine=true;elements.get('songSearch').value='Example';let update,finish;
 context.window.KOGGLyricsSources.search=async(q,options)=>{update=options.onUpdate;return new Promise(r=>finish=r);};
 const first={title:'First',author:'Writer',lyrics:'First chosen words',source:{name:'Fixture'}};
 const running=elements.get('btnSearchLyricsOnline').handlers.click[0]();update({items:[first],completed:1,total:2,available:true});const button=elements.get('lyricsOnlineResults').children[0].children[0].children[0];
 update({items:[first,{title:'Second',author:'Writer',lyrics:'Second words',source:{name:'Fixture'}}],completed:2,total:2,available:true});assert.equal(elements.get('lyricsOnlineResults').children[0].children[0].children[0],button);
 await elements.get('lyricsOnlineResults').handlers.click[0]({target:{closest:()=>button}});assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'First chosen words');finish({items:[],completed:2,total:2,available:true});await running;assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'First chosen words');
});
test('song packs import into Base session or saved Local library without changing projection',async()=>{
 for(const mode of ['base','local']){const {context,elements,storage,session}=boot();await new Promise(r=>setImmediate(r));vm.runInContext(`setWorkMode('${mode}')`,context);const before=storage.get('cp_live');const pack={format:'kogg-song-pack',version:1,name:'Church pack',contributor:'Writer',permission:'Original words may be shared.',permissionConfirmed:true,songs:[{title:'Pack song',lyrics:'Fixture pack words'}]};elements.get('lyricsPackFile').files=[{size:300,text:async()=>JSON.stringify(pack)}];await elements.get('lyricsPackFile').handlers.change[0]();const saved=JSON.parse(mode==='base'?session.get('cp_lyrics_session'):storage.get('cp_songs'));assert.ok((mode==='base'?saved.songs:saved).some(s=>s.title==='Pack song'));assert.equal(storage.get('cp_live'),before);if(mode==='base')assert.ok(!JSON.parse(storage.get('cp_songs')||'[]').some(s=>s.title==='Pack song'));}
});
test('a remembered source becomes visible when its words arrive instead of staying in collapsed matches',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));context.navigator.onLine=true;
 storage.set('cp_lyrics_sources',JSON.stringify([{title:'Remembered song',author:'Writer',at:Date.now(),source:{url:'https://lrclib.net/api/get/1'}}]));elements.get('songSearch').value='Remembered';
 context.window.KOGGLyricsSources.search=async(q,options)=>({items:[{title:'Remembered song',author:'Writer',lyrics:'Loaded words',source:{name:'LRCLIB',url:'https://lrclib.net/api/get/1'}}],completed:2,total:2,available:true});
 await elements.get('btnSearchLyricsOnline').handlers.click[0]();const ready=elements.get('lyricsOnlineResults').children[0];assert.equal(ready.children.length,1);assert.match(ready.children[0].innerHTML,/lyrics ready/);assert.equal(ready.children[0].children[0].dataset.importLyric,'0');
});
class Element {
 showModal(){this.open=true;} close(){this.open=false;} select(){}
 constructor(id=''){this.id=id;this.handlers={};this.style={};this.dataset={};this.options=[];this.children=[];this.hidden=false;this.textContent='';this._value='';this.parentNode={insertBefore(){}};this.classList={toggle(){},add(){},remove(){},contains(){return false;}};}
 addEventListener(t,fn){(this.handlers[t] ||= []).push(fn);} removeEventListener(){} dispatchEvent(e){for(const fn of this.handlers[e.type]||[])fn(e);} click(){this.dispatchEvent({type:'click',target:this,stopPropagation(){}});} focus(){} scrollIntoView(){} setAttribute(){} getBoundingClientRect(){return {left:0,top:0,width:500,height:300,bottom:300};} querySelector(){return new Element();} querySelectorAll(){return [];} appendChild(v){this.children.push(v);return v;} replaceChildren(...values){this.children=values;this._html="";this.textContent="";}
 set innerHTML(value){this._html=value;const opts=[...value.matchAll(/<option(?:\s+value="([^"]*)")?[^>]*>(.*?)<\/option>/g)];if(opts.length){this.options=opts.map(m=>({value:m[1]??m[2],text:m[2]}));this._value=this.options[0].value;}}
 get innerHTML(){return (this._html||'')+this.children.map(child=>child.innerHTML||child.textContent||'').join('');} set value(v){this._value=String(v);} get value(){return this._value;}
}
function boot({recognition,session=new Map(),saved=new Map()}={}){
 const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element(m[1])]));
 elements.get('mediaPrivatePreview').querySelector=()=>null;
 const lyricsSheet=elements.get('lyricsFullEdit');
 lyricsSheet.showModal=()=>{lyricsSheet.open=true;};
 lyricsSheet.close=()=>{lyricsSheet.open=false;};
 for(const m of html.matchAll(/<select[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g))elements.get(m[1]).innerHTML=m[2];
 // Model the native select's flattened options when a dynamic optgroup changes.
 const baseOptions=[...elements.get('translationSelect').options],groups=['downloadedVersionsGroup','customVersionsGroup','connectedVersionsGroup','freeVersionsGroup'];
 for(const id of groups){const group=elements.get(id),descriptor=Object.getOwnPropertyDescriptor(Element.prototype,'innerHTML');Object.defineProperty(group,'innerHTML',{get(){return descriptor.get.call(this);},set(value){this.options=[];descriptor.set.call(this,value);for(const option of this.options)option.parentElement=this;elements.get('translationSelect').options=[...baseOptions,...groups.flatMap(key=>elements.get(key).options)];}});}
 const storage=new Map([['cp_settings',JSON.stringify({mode:'local',starterSeeded:true,hymnPackVersion:'traditional-basic-v1'})],...saved]);
 const tabs=[...html.matchAll(/class="tab(?: active)?" data-tab="([^"]+)"/g)].map(match=>Object.assign(new Element(),{dataset:{tab:match[1]}}));
 const document={getElementById:id=>elements.get(id)||null,querySelector:()=>null,querySelectorAll:selector=>selector==='.tab'?tabs:[],createElement:()=>new Element(),addEventListener(){},removeEventListener(){},body:new Element(),head:new Element()};
 const bodyClasses=new Set();
 document.body.classList={
  toggle(name,on){if(on)bodyClasses.add(name);else bodyClasses.delete(name);},
  contains:name=>bodyClasses.has(name),
 };
 const context=vm.createContext({console,document,window:{matchMedia:()=>({matches:false}),SpeechRecognition:recognition,innerWidth:1280,innerHeight:720,KOGGSync:{configured:false},KOGGMedia:require('../js/media.js'),KOGGLibrary:require('../js/library.js'),KOGGScripture:require('../js/scripture-tools.js'),KOGGContent:require('../js/content.js'),KOGGBibleDownloads:require('../js/bible-downloads.js'),KOGGNotes:require('../js/notes.js'),KOGGSlides:require('../js/slides.js'),KOGGStream:require('../js/stream.js'),KOGGLyrics:require('../js/lyrics.js'),KOGGLyricsSources:require('../js/lyrics-sources.js'),addEventListener(){}},navigator:{onLine:false,userAgent:'Audit',platform:'',maxTouchPoints:0},location:{href:'http://127.0.0.1/index.html',protocol:'http:',pathname:'/index.html',search:'',hash:''},sessionStorage:{getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)},AbortController,localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},setTimeout:()=>1,clearTimeout(){},URL,URLSearchParams,Blob,requestAnimationFrame(){},getComputedStyle:()=>({}),alert(){},confirm:()=>true,Event:class{constructor(type){this.type=type;}},fetch:async file=>({ok:true,json:async()=>JSON.parse(fs.readFileSync(file,'utf8'))})});
 const sources=require('../js/lyrics-sources.js');context.window.KOGGLyricsSources={...sources,search:(q,o)=>sources.search(q,{...o,fetcher:(...a)=>context.fetch(...a)}),lookup:(song,o)=>sources.lookup(song,{...o,fetcher:(...a)=>context.fetch(...a)}),importLink:(raw,o)=>sources.importLink(raw,{...o,fetcher:(...a)=>context.fetch(...a)})};
 context.window.fetch=(...args)=>context.fetch(...args);context.window.crypto=require('node:crypto').webcrypto;
 Object.defineProperty(context.localStorage,'length',{get:()=>storage.size});context.localStorage.key=i=>[...storage.keys()][i];
 vm.runInContext(fs.readFileSync('js/licensed-scripture.js','utf8'),context);vm.runInContext(fs.readFileSync('js/bible-providers.js','utf8'),context);
 vm.runInContext(app,context);vm.runInContext(fs.readFileSync('js/slides-deck.js','utf8'),context);vm.runInContext(fs.readFileSync('js/stream-deck.js','utf8'),context);return {context,elements,storage,session,openDeck:name=>tabs.find(tab=>tab.dataset.tab===name).click()};
}

test('live changes skip hidden previews and refresh them when their deck opens',()=>{
 const {context,elements,openDeck}=boot();
 const notes=elements.get('notesLiveLabel'),stream=elements.get('streamLiveStatus');
 notes.textContent='waiting';stream.textContent='waiting';
 vm.runInContext("pushLive({mode:'normal',slides:[{text:'Live words',label:'Live slide'}],index:0})",context);
 assert.equal(notes.textContent,'waiting');assert.equal(stream.textContent,'waiting');
 openDeck('notes');assert.match(notes.textContent,/Live slide/);assert.equal(stream.textContent,'waiting');
 openDeck('stream');assert.match(stream.textContent,/normal/);
});

test('Docks settings use modal open/close and cancel restores the closed state',async()=>{const {elements}=boot();await new Promise(r=>setImmediate(r));const menu=elements.get('dockMenu');let opened=0,closed=0;menu.showModal=()=>opened++;menu.close=()=>closed++;menu.hidden=true;elements.get('btnDocks').click();assert.equal(opened,1);assert.equal(menu.hidden,false);menu.handlers.cancel[0]({preventDefault(){}});assert.equal(closed,1);assert.equal(menu.hidden,true);});

test('quick edit retains repeated song order and leaves the live slide unchanged until Display',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));fillLyrics(elements,'Test','First line\n\nSecond line');vm.runInContext('lyricsOrder=[0,1,0];displayLyrics(0);openLyricsQuickEdit(0)',context);const before=storage.get('cp_live');elements.get('lyricsQuickText').value='Updated line';elements.get('btnLyricsQuickSave').click();assert.equal(storage.get('cp_live'),before);assert.deepEqual(Array.from(vm.runInContext('lyricsOrder',context)),[0,1,0]);assert.match(vm.runInContext('editorSong().lyrics',context),/Updated line/);vm.runInContext('displayLyrics(2)',context);assert.equal(JSON.parse(storage.get('cp_live')).slides[2].text,'Updated line');
});

test('quick edit cannot apply over a newer draft or silently introduce extra slides',async()=>{const {elements,context}=boot();await new Promise(r=>setImmediate(r));fillLyrics(elements,'Test','Original');vm.runInContext('openLyricsQuickEdit(0)',context);elements.get('lyricsQuickText').value='One\n\nTwo';elements.get('btnLyricsQuickSave').click();assert.equal(vm.runInContext('editorSong().lyrics',context),'Original');vm.runInContext('openLyricsQuickEdit(0);openSongEditor({title:"Recent",lyrics:"Newer"})',context);elements.get('lyricsQuickText').value='Stale';elements.get('btnLyricsQuickSave').click();assert.equal(vm.runInContext('editorSong().lyrics',context),'Newer');});

test('local lyrics filter separates offline hymnary from saved songs',async()=>{const {elements,context}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("songs=[{id:'traditional-a',title:'Grace hymn',lyrics:'Hymn words'},{id:'mine',title:'Grace song',lyrics:'My words'}]",context);elements.get('songSearch').value='Grace';elements.get('lyricsLocalFilter').value='hymns';vm.runInContext('renderSongList()',context);assert.match(elements.get('songList').innerHTML,/Grace hymn/);assert.doesNotMatch(elements.get('songList').innerHTML,/Grace song/);elements.get('lyricsLocalFilter').value='saved';vm.runInContext('renderSongList()',context);assert.match(elements.get('songList').innerHTML,/Saved song/);assert.doesNotMatch(elements.get('songList').innerHTML,/Grace hymn/);});

test('Notes Ctrl-Enter presents bullets and its monitor retains a screen composition',async()=>{const {elements,storage}=boot();await new Promise(r=>setImmediate(r));elements.get('notesBody').value='Faith\nHope\nLove';elements.get('notesBody').handlers.keydown[0]({ctrlKey:true,key:'Enter',preventDefault(){}});const live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].bullets,true);assert.match(elements.get('notesLiveText').innerHTML,/preview-content/);assert.match(elements.get('notesLiveText').innerHTML,/preview-caption/);assert.match(elements.get('notesLiveText').innerHTML.replace(/<[^>]+>/g,''),/Love/);});
test('operator boots, loads all books, projects a range, advances preview and blanks',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));assert.equal(elements.get('bookSelect').options.length,66);vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:17})',context);assert.equal(JSON.parse(storage.get('cp_live')).slides.length,2);assert.match(elements.get('liveText').innerHTML,/John 3:16/);vm.runInContext('next()',context);assert.match(elements.get('liveText').innerHTML,/John 3:17/);elements.get('btnBlank').click();assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');assert.equal(elements.get('liveText').textContent,'Screen blank');});
test('visible Docks button opens the single menu',async()=>{const {elements}=boot();await new Promise(resolve=>setImmediate(resolve));elements.get('dockMenu').hidden=true;elements.get('btnDocks').click();assert.equal(elements.get('dockMenu').hidden,false);assert.match(elements.get('dockMenu').innerHTML,/Docks on screen/);});
test('rapid translation requests cannot overwrite the newer selection',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let first,second;context.fetch=file=>new Promise(resolve=>{if(file==='first')first=resolve;else second=resolve;});const old=context.old=JSON.parse(fs.readFileSync('data/kjv.json','utf8'));const fresh=context.fresh=JSON.parse(fs.readFileSync('data/bsb.json','utf8'));const a=vm.runInContext('loadBible("first")',context);const b=vm.runInContext('loadBible("second")',context);second({ok:true,json:async()=>fresh});assert.equal(await b,true);first({ok:true,json:async()=>old});assert.equal(await a,false);assert.equal(elements.get('translationSelect').value,'second');});
test('actual export and import handlers round-trip settings, themes, service and binary assets',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));const assets=new Map([['logo','data:image/png;base64,AAA'],['bg','data:image/png;base64,BBB'],['bible',fs.readFileSync('data/kjv.json','utf8')]]);context.window.KOGGAssets={get:async id=>assets.get(id),put:async(id,v)=>{assets.set(id,v);return true;}};context.URL=class extends URL {static createObjectURL(blob){context.exported=blob;return 'blob:audit';} static revokeObjectURL(){}};vm.runInContext(`songs=[{id:'roundtrip',title:'Round trip',lyrics:'Line one\\nLine two'}];themes=[{id:'custom',name:'Image',bg:'#000',bgImageId:'bg',textColor:'#fff',font:'Arial',fontSize:7}];service=[{id:'item',title:'Round trip',type:'song',slides:[{text:'Line one',label:'Round trip'}]}];LS.set(K.settings,{mode:'local',logoId:'logo',customVersions:[{name:'Custom',assetId:'bible'}],starterSeeded:true});`,context);await elements.get('btnExport').handlers.click[0]();const saved=JSON.parse(await context.exported.text());assert.equal(saved.version,2);assert.deepEqual(Object.keys(saved.assets).sort(),['bg','bible','logo']);assets.clear();vm.runInContext('songs=[];service=[];',context);elements.get('importFile').files=[{size:context.exported.size,text:async()=>JSON.stringify(saved)}];await elements.get('importFile').handlers.change[0]();assert.equal(vm.runInContext('songs[0].title',context),'Round trip');assert.equal(vm.runInContext('service[0].id',context),'item');assert.equal(JSON.parse(storage.get('cp_settings')).logoId,'logo');assert.equal(assets.size,3);assert.equal(vm.runInContext('themes.some(t=>t.bgImageId==="bg")',context),true);});
test('previous chapter crosses backwards to the previous book final chapter',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));vm.runInContext("$('bookSelect').value=1;fillChapters();$('chapterSelect').value=1",context);elements.get('btnPrevChapter').click();assert.equal(elements.get('bookSelect').value,'0');assert.equal(elements.get('chapterSelect').value,'50');});
test('failed translation load preserves the successfully loaded choice',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));context.fetch=async()=>({ok:false,status:503});assert.equal(await vm.runInContext('loadBible("bad")',context),false);assert.equal(elements.get('translationSelect').value,'data/kjv.json');assert.equal(JSON.parse(storage.get('cp_settings')).currentTranslation,'data/kjv.json');});
test('blocked output popup is reported without requesting screen permission',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let permission=false;context.window.open=()=>null;context.window.getScreenDetails=()=>{permission=true;};await elements.get('btnOpenDisplay').handlers.click[0]();assert.equal(permission,false);assert.match(elements.get('btnOpenDisplay').textContent,/Allow popups/);});

test('the Output button launches the display and starts OBS from the same click',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const actions=[];
 context.window.KOGGOBS={output:()=>{actions.push('OBS');return new Promise(()=>{});}};
 context.window.open=()=>{actions.push('display');return {focus(){}};};
 await elements.get('btnOpenDisplay').handlers.click[0]();
 assert.deepEqual(actions,['OBS','display']);
});

test('display layout controls move lower thirds and edit a tag across feeds without replacing the slide',async()=>{
 const {elements,storage,context}=boot();await new Promise(resolve=>setImmediate(resolve));
 vm.runInContext("pushLive({mode:'normal',slides:[{text:'Live verse',label:'Reference'}],index:0})",context);
 elements.get('displayLayoutDialog').showModal=()=>{};
 elements.get('btnDisplayLayout').click();
 elements.get('displaySlideInset').value='1';elements.get('displaySlideInset').handlers.change[0]();
 elements.get('displayShowReference').checked=false;elements.get('displayShowReference').handlers.change[0]();
 assert.equal(JSON.parse(storage.get('cp_live')).lowerThirdSettings?.slideInset??2,2);
 elements.get('displayApply').click();
 elements.get('displayDesignTag').click();
 for(const [key,value] of [['tagName','Speaker'],['tagRole','Topic']]){
  elements.get(key).value=value;elements.get(key).dispatchEvent({type:'input'});
 }
 elements.get('tagTake').click();
 const live=JSON.parse(storage.get('cp_live'));
 assert.equal(live.slides[0].text,'Live verse');
 assert.equal(live.lowerThirdSettings.slideInset,1);
 assert.equal(live.lowerThirdSettings.showLabel,false);
 assert.equal(live.lowerThird.l1,'Speaker');
 assert.equal(live.lowerThird.l2,'Topic');
 assert.equal(require('../js/stream.js').route(live,true).lowerThird.on,true);
});

test('both Docks launchers close the menu on the second click',async()=>{const {elements}=boot();await new Promise(resolve=>setImmediate(resolve));for(const id of ['btnDocks','feDocks']){elements.get('dockMenu').hidden=true;elements.get(id).click();assert.equal(elements.get('dockMenu').hidden,false);elements.get(id).click();assert.equal(elements.get('dockMenu').hidden,true);}});

test('output navigates before waiting for extended-screen permission',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let permissionResolve,opened;const popup={closed:false,focus(){},moveTo(x,y){this.position=[x,y];},resizeTo(w,h){this.size=[w,h];}};context.location.hostname='kogg-presenter.pages.dev';context.location.href='https://kogg-presenter.pages.dev/';context.window.open=url=>{opened=url;return popup;};context.window.getScreenDetails=()=>new Promise(resolve=>{permissionResolve=resolve;});const opening=elements.get('btnOpenDisplay').handlers.click[0]();assert.equal(opened,'https://kogg-presenter.pages.dev/display?managed=1');permissionResolve({currentScreen:{left:0,top:0},screens:[{left:0,top:0},{left:1920,top:0,width:1280,height:720}]});await opening;assert.deepEqual(popup.position,[1920,0]);assert.deepEqual(popup.size,[1280,720]);});
test('denying screen permission leaves the output window open',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let opened;context.window.open=url=>{opened=url;return {focus(){}};};context.window.getScreenDetails=async()=>{throw new Error('denied');};await elements.get('btnOpenDisplay').handlers.click[0]();assert.match(opened,/display\.html\?managed=1$/);assert.match(elements.get('outputStatus').textContent,/move it manually/);});
test('Base and Local mode never initialise the cloud client on startup',async()=>{const {context}=boot();await new Promise(resolve=>setImmediate(resolve));let calls=0;context.window.KOGGSync={configured:true,currentUser:async()=>{calls++;return null;},getClient:async()=>{calls++;throw new Error('must not load');}};await vm.runInContext('setWorkMode("base");refreshUser()',context);await vm.runInContext('setWorkMode("local");refreshUser()',context);assert.equal(calls,0);});

test('Rearrange docks explicitly clears a saved lock',async()=>{
 const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));
 vm.runInContext('LS.set(K.settings,{...LS.get(K.settings,{}),panesLocked:true})',context);
 elements.get('dockMenu').handlers.click[0]({target:{closest:()=>({dataset:{dockkey:'__arrange'}})}});
 assert.equal(JSON.parse(storage.get('cp_settings')).panesLocked,false);
});

test('Quick jump completes a book, advances with Right Arrow, and displays only on Enter',async()=>{
 const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));
 const input=elements.get('bookSearch'),before=storage.get('cp_live');
 input.value='Joh';input.handlers.input[0]({inputType:'insertText'});assert.equal(input.value,'John ');
 assert.match(elements.get('jumpHint').textContent,/chapters 1–21/);
 input.value='John 3';input.handlers.keydown[0]({key:'ArrowRight',preventDefault(){}});assert.equal(input.value,'John 3:');
 input.value+='16';input.handlers.input[0]({inputType:'insertText'});assert.equal(storage.get('cp_live'),before);
 input.handlers.keydown[0]({key:'Enter',preventDefault(){}});
 assert.match(elements.get('liveText').innerHTML,/John 3:16/);
});
test('Quick jump inserts the colon after a pause, preserving multi-digit chapters',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const input=elements.get('bookSearch');let pending;context.setTimeout=fn=>{pending=fn;return 1;};context.document.activeElement=input;
 input.value='Psalms 119';input.handlers.input[0]({inputType:'insertText'});assert.equal(input.value,'Psalms 119');
 pending();assert.equal(input.value,'Psalms 119:');assert.match(elements.get('jumpHint').textContent,/verses 1–176/);
});
test('Quick jump supports numbered books and verse ranges with Tab advancement',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const input=elements.get('bookSearch');input.value='1 Cor';input.handlers.input[0]({inputType:'insertText'});assert.equal(input.value,'1 Corinthians ');
 input.value+='13';input.handlers.keydown[0]({key:'Tab',preventDefault(){}});assert.equal(input.value,'1 Corinthians 13:');
 input.value+='4-7';input.handlers.keydown[0]({key:'Enter',preventDefault(){}});
 assert.equal(vm.runInContext('live.slides.length',context),4);assert.match(elements.get('liveText').innerHTML,/1 Corinthians 13:4/);assert.equal(vm.runInContext('live.slides[3].label',context),'1 Corinthians 13:7');
});
test('Quick jump rejects invalid verses and never changes live output on invalid Enter',async()=>{
 const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));
 const input=elements.get('bookSearch'),before=storage.get('cp_live');input.value='John 3:999';input.handlers.keydown[0]({key:'Enter',preventDefault(){}});
 assert.equal(storage.get('cp_live'),before);
 input.value='John 99';assert.equal(vm.runInContext('advanceJumpChapter()',context),false);assert.equal(input.value,'John 99');
});
test('Quick jump keeps ambiguous book prefixes selectable and allows deleting a colon',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const input=elements.get('bookSearch');input.value='Jo';input.handlers.input[0]({inputType:'insertText'});
 assert.equal(input.value,'Jo');assert.equal(elements.get('quickBookSug').hidden,false);
 let timers=0;context.setTimeout=()=>{timers++;return 1;};input.value='John 3';input.handlers.input[0]({inputType:'deleteContentBackward'});
 assert.equal(input.value,'John 3');assert.equal(timers,0);
});

test('regional recognition reviews alternatives, rejects guesses and cancels stale choices',async()=>{
 const sessions=[];class Recognition{constructor(){sessions.push(this);}start(){}abort(){}}
 const {context,storage,elements}=boot({recognition:Recognition});await new Promise(resolve=>setImmediate(resolve));
 const locale=elements.get('speechLocale'),review=elements.get('speechReview'),choices=elements.get('voiceChoices');
 locale.value='en-NG';locale.dispatchEvent({type:'change'});
 elements.get('btnVoiceJump').click();
 const say=(...phrases)=>sessions.at(-1).onresult({results:[phrases.map(transcript=>({transcript}))]});
 assert.equal(sessions[0].lang,'en-NG');assert.equal(sessions[0].maxAlternatives,4);
 const before=storage.get('cp_live');
 say('John chapter tree verse sixteen','John 3:16');
 assert.equal(storage.get('cp_live'),before);assert.equal(choices.hidden,false);
 assert.deepEqual(choices.children.map(c=>c.textContent).slice(1),['Go live · John 3:16','Cancel']);
 const old=choices.children[1];
 say('John three fifteen','John three sixteen','John chapter three verse fifteen','John three ninety nine');
 assert.equal(choices.children.length,4);old.click();assert.equal(storage.get('cp_live'),before);
 choices.children[2].click();assert.equal(JSON.parse(storage.get('cp_live')).title,'John 3:16');
 assert.equal(choices.hidden,true);
 review.checked=true;review.dispatchEvent({type:'change'});elements.get('btnVoice2').click();
 say('Romans eight twenty-eight');
 assert.equal(choices.hidden,false);assert.equal(JSON.parse(storage.get('cp_live')).title,'John 3:16');
 const stale=choices.children[1];vm.runInContext("pushLive({mode:'blank'})",context);
 stale.click();assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');
 say('random background speech','go live','next');assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');
});

test('voice Quick jump recognises a spoken reference and searches remembered words',async()=>{
 const sessions=[];class Recognition{constructor(){sessions.push(this);}start(){this.started=true;}stop(){}}
 const {elements}=boot({recognition:Recognition});await new Promise(resolve=>setImmediate(resolve));
 elements.get('btnVoiceJump').click();assert.equal(sessions[0].started,true);
 sessions[0].onresult({results:[[{transcript:'show John chapter three verse sixteen'}]]});
 assert.match(elements.get('liveText').innerHTML,/John 3:16/);
 elements.get('btnVoiceSearch').click();sessions[1].onresult({results:[[{transcript:'sheep hear my voice'}]]});
 assert.equal(elements.get('bibleSearch').value,'sheep hear my voice');assert.match(elements.get('bibleResults').innerHTML,/John/);
});
test('voice navigation starts, advances, and stops without restarting after a microphone failure',async()=>{
 const sessions=[];class Recognition{constructor(){sessions.push(this);}start(){this.starts=(this.starts||0)+1;}stop(){this.stopped=true;}}
 const {context,elements}=boot({recognition:Recognition});await new Promise(resolve=>setImmediate(resolve));
 vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:17})',context);
 elements.get('btnVoice2').click();assert.equal(vm.runInContext('voiceOn',context),true);
 const event={resultIndex:0,results:[Object.assign([{transcript:'next'}],{isFinal:true})]};sessions[0].onresult(event);
 assert.match(elements.get('liveText').innerHTML,/John 3:17/);
 sessions[0].onerror({error:'audio-capture'});sessions[0].onend();
 assert.equal(vm.runInContext('voiceOn',context),false);assert.equal(sessions[0].starts,1);assert.match(elements.get('feVoice').textContent,/Microphone unavailable/);
});

function fillLyrics(elements,title='Example',lyrics='[Verse 1]\nOne\nTwo\n\n[Chorus]\nThree\nFour'){
 elements.get('btnFullLyricsEdit').click();
 elements.get('songTitle').value=title;elements.get('songLyrics').value=lyrics;elements.get('songLyrics').handlers.input[0]();
 elements.get('btnApplyLyricsSheet').click();
}
test('Full edit stages changes privately, preserves an existing arrangement, and discards a cancelled new song',()=>{
 const {context,elements,storage}=boot();
 fillLyrics(elements);
 vm.runInContext('lyricsOrder=[0,1,0];displayLyrics(0)',context);
 const onAir=storage.get('cp_live');
 elements.get('btnNewSong').click();
 elements.get('songLyrics').value='Discard me';
 elements.get('btnCloseLyricsSheet').click();
 assert.match(vm.runInContext('editorSong().lyrics',context),/Chorus/);
 fillLyrics(elements,'Example','One\n\nRevised chorus');
 assert.deepEqual(JSON.parse(storage.get('cp_lyrics_draft')).order,[0,1,0]);
 assert.equal(storage.get('cp_live'),onAir);
 elements.get('btnFullLyricsEdit').click();
 vm.runInContext('openSongEditor({title:"Other",lyrics:"Other lyrics"})',context);
 elements.get('songLyrics').value='Stale change';
 elements.get('btnApplyLyricsSheet').click();
 assert.match(elements.get('lyricsSheetStatus').textContent,/changed/);
 assert.equal(vm.runInContext('editorSong().lyrics',context),'Other lyrics');
});
test('lyrics paste produces escaped cards and direct slide display without publishing edits',async()=>{
 const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));const before=storage.get('cp_live');
 fillLyrics(elements,'Test','[Verse]\n<hello>\n\n[Chorus]\nWorld');assert.match(elements.get('songSlidesPreview').innerHTML,/&lt;hello&gt;/);assert.equal(storage.get('cp_live'),before);
 vm.runInContext('displayLyrics(1)',context);assert.equal(JSON.parse(storage.get('cp_live')).slides[1].text,'World');assert.equal(JSON.parse(storage.get('cp_live')).index,1);assert.match(elements.get('lyricsLiveText').innerHTML,/data-lyric-word="1">World</);
 fillLyrics(elements,'Test','Changed');assert.match(elements.get('lyricsLiveText').innerHTML,/data-lyric-word="1">World</);
});
test('Local and Sync save lyrics with order and source for offline use',async()=>{
 for(const mode of ['local','sync']){const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));vm.runInContext(`LS.set(K.settings,{...LS.get(K.settings,{}),mode:'${mode}'})`,context);
 fillLyrics(elements);vm.runInContext("lyricsOrder=[0,1,0,1];lyricsSource={name:'Imported text',credits:'Writer'}",context);elements.get('btnSaveSong').click();
 const song=JSON.parse(storage.get('cp_songs'))[0];assert.deepEqual(song.order,[0,1,0,1]);assert.equal(song.source.credits,'Writer');assert.equal(vm.runInContext('songToSlides(songs[0]).length',context),4);
 }
});
test('Base session songs and queue survive refresh, stay out of permanent storage, and end cleanly',async()=>{
 const {context,elements,storage,session}=boot();await new Promise(resolve=>setImmediate(resolve));vm.runInContext("setWorkMode('base')",context);
 fillLyrics(elements,'Temporary');elements.get('btnSaveSong').click();elements.get('btnAddLyricsService').click();elements.get('btnLiveSong').click();
 assert.equal(storage.has('cp_songs'),false);assert.deepEqual(JSON.parse(storage.get('cp_service')),[]);assert.equal(JSON.parse(session.get('cp_lyrics_session')).songs.length,1);
 storage.set('cp_last_scripture',JSON.stringify({r:{bookIdx:42,ch:3,vFrom:16,vTo:16},translation:'data/kjv.json'}));
 const refreshed=boot({session,saved:storage});await new Promise(resolve=>setImmediate(resolve));assert.equal(vm.runInContext('lyricSession.songs.length',refreshed.context),1);assert.equal(vm.runInContext('service.filter(s=>s.sessionOnly).length',refreshed.context),1);assert.equal(JSON.parse(refreshed.storage.get('cp_live')).slides[0].text,'One\nTwo');
 refreshed.elements.get('btnEndLyricsSession').click();assert.equal(vm.runInContext('lyricSession.songs.length',refreshed.context),0);assert.equal(vm.runInContext('service.length',refreshed.context),0);assert.equal(JSON.parse(refreshed.storage.get('cp_live')).mode,'blank');
 const nextSession=boot({saved:storage});await new Promise(resolve=>setImmediate(resolve));assert.equal(vm.runInContext('lyricSession.songs.length',nextSession.context),0);assert.equal(JSON.parse(nextSession.storage.get('cp_live')).mode,'blank');
});
test('ending a Base session preserves an existing Local library',async()=>{
 const saved=new Map([['cp_songs',JSON.stringify([{id:'permanent',title:'Keep me',lyrics:'Saved words'}])]]);const {context,elements,storage}=boot({saved});await new Promise(resolve=>setImmediate(resolve));vm.runInContext("setWorkMode('base')",context);fillLyrics(elements,'Temporary','Session words');elements.get('btnSaveSong').click();elements.get('btnEndLyricsSession').click();assert.equal(JSON.parse(storage.get('cp_songs'))[0].title,'Keep me');
});
test('slide edit undo restores the previous text and order',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));fillLyrics(elements);const original=vm.runInContext('editorSong().lyrics',context);vm.runInContext('applyLyricsSections(LY.operation(LY.parse(editorSong().lyrics),0,"delete"))',context);assert.notEqual(vm.runInContext('editorSong().lyrics',context),original);elements.get('btnLyricsUndo').click();assert.equal(vm.runInContext('editorSong().lyrics',context),original);
});
test('lyrics online search filters unusable records and reports service errors without losing drafts',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));fillLyrics(elements);context.navigator.onLine=true;elements.get('songSearch').value='Example';
 context.fetch=async url=>new Response(JSON.stringify(url.startsWith('/api/')?{items:[{title:'Example',author:'Singer',lyrics:'One\n\nTwo',source:{name:'LRCLIB'}}],available:true}:[]),{headers:{'Content-Type':'application/json'}});await elements.get('btnSearchLyricsOnline').handlers.click[0]();assert.match(elements.get('lyricsOnlineResults').innerHTML,/Singer/);assert.doesNotMatch(elements.get('lyricsOnlineResults').innerHTML,/Instrumental/);
 context.fetch=async()=>new Response('{}',{status:503,headers:{'Content-Type':'application/json'}});await elements.get('btnSearchLyricsOnline').handlers.click[0]();assert.match(elements.get('lyricsSearchStatus').textContent,/unavailable/);assert.match(vm.runInContext('editorSong().lyrics',context),/One/);
});


test('output follows a late projector without moving again on unchanged events',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const handlers={},home={left:0,top:0},details={currentScreen:home,screens:[home],addEventListener(t,fn){handlers[t]=fn;}};
 let moves=0;const popup={closed:false,focus(){},moveTo(x,y){moves++;this.position=[x,y];},resizeTo(){}};
 context.window.open=()=>popup;context.window.getScreenDetails=async()=>details;
 await elements.get('btnOpenDisplay').handlers.click[0]();assert.equal(moves,0);
 assert.match(elements.get('outputStatus').textContent,/waiting for an extended screen/);
 details.screens=[{left:0,top:0},{left:-1920,top:0,width:1920,height:1080}];
 await handlers.screenschange();assert.deepEqual(popup.position,[-1920,0]);assert.equal(moves,1);
 await handlers.screenschange();assert.equal(moves,1);
 details.screens=[home];await handlers.screenschange();
 details.screens=[home,{left:1920,top:0,width:1280,height:720}];await handlers.screenschange();
 assert.deepEqual(popup.position,[1920,0]);assert.equal(moves,3); // includes windowed return after unplug
});
test('output awaits fullscreen exit before moving to a replacement screen',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));const order=[];
 const popup={closed:false,focus(){},document:{fullscreenElement:{},async exitFullscreen(){order.push('exit');}},moveTo(){order.push('move');},resizeTo(){}};
 context.window.open=()=>popup;context.window.getScreenDetails=async()=>({currentScreen:{left:0,top:0},screens:[{left:0,top:0},{left:1920,top:0,width:1280,height:720}]});
 await elements.get('btnOpenDisplay').handlers.click[0]();assert.deepEqual(order,['exit','move']);
});

test('repeated Output clicks reuse the popup without navigating or dropping fullscreen',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let opens=0,requests=0;const popup={closed:false,focus(){},postMessage(m){if(m.type==='output-fullscreen')requests++;}};context.window.open=()=>{opens++;return popup;};await elements.get('btnOpenDisplay').handlers.click[0]();await elements.get('btnOpenDisplay').handlers.click[0]();assert.equal(opens,1);assert.equal(requests,1);popup.closed=true;await elements.get('btnOpenDisplay').handlers.click[0]();assert.equal(opens,2);});

test('Send to screen preserves fullscreen when choosing the same projector and windows the console screen',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 const createElement=context.document.createElement;
 context.document.createElement=tag=>Object.assign(createElement(tag),{append(...children){children.forEach(child=>this.appendChild(child));}});
 const home={left:0,top:0,width:1280,height:800,label:'Console'},projector={left:1280,top:0,width:1280,height:720,label:'Projector'};
 const actions=[];
 const popup={closed:false,focus(){},document:{fullscreenElement:null,exitFullscreen(){this.fullscreenElement=null;actions.push('exit');}},
  moveTo(x){actions.push(x);},resizeTo(){},postMessage(m){if(m.type==='output-fullscreen')actions.push('fullscreen');}};
 context.window.open=()=>popup;
 context.window.getScreenDetails=async()=>({currentScreen:home,screens:[home,projector]});
 elements.get('screenPicker').hidden=true;
 await elements.get('btnScreens').handlers.click[0]();
 const [chooseHome,chooseProjector]=elements.get('screenPickerList').children.filter(child=>child.className?.startsWith('screen-option'));
 await chooseProjector.handlers.click[0]();
 assert.deepEqual(actions,[1280,'fullscreen']);
 popup.document.fullscreenElement={};
 actions.length=0;
 await chooseProjector.handlers.click[0]();
 assert.deepEqual(actions,[]);
 await chooseHome.handlers.click[0]();
 await elements.get('btnOpenDisplay').handlers.click[0]();
 assert.deepEqual(actions,['exit',0]);
});

test('More Bibles opens outside dock clipping and stays within viewport width',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));const panel=elements.get('extraBiblePanel');panel.hidden=true;elements.get('btnMoreBibles').getBoundingClientRect=()=>({left:1200,top:520,bottom:562});await elements.get('btnMoreBibles').handlers.click[0]();assert.equal(panel.hidden,false);assert.ok(context.document.body.children.includes(panel));assert.equal(panel.style.position,'fixed');assert.ok(parseFloat(panel.style.left)+parseFloat(panel.style.width)<=context.window.innerWidth-12);assert.match(elements.get('extraBibleButtons').innerHTML,/class="bible-menu-row"/);});


test('Notes points display directly, keep editing private, and use device/session storage',async()=>{const {context,elements,storage,session}=boot();await new Promise(resolve=>setImmediate(resolve));elements.get('notesTitle').value='Sunday message';elements.get('notesBody').value='First point\n\nSecond <point>';elements.get('notesBody').handlers.input[0]();assert.match(elements.get('notesCards').innerHTML,/Second &lt;point&gt;/);assert.equal(JSON.parse(storage.get('cp_live')||'{"mode":"blank"}').mode,'blank');vm.runInContext('notesState.index=1;displayNotes()',context);let output=JSON.parse(storage.get('cp_live'));assert.equal(output.slides[1].text,'• Second <point>');assert.equal(output.index,1);elements.get('notesBody').value='Edited in preview';elements.get('notesBody').handlers.input[0]();assert.equal(JSON.parse(storage.get('cp_live')).slides[1].text,'• Second <point>');assert.ok(storage.has('cp_notes_device'));vm.runInContext('setWorkMode("base")',context);elements.get('notesBody').value='Session only';elements.get('notesBody').handlers.input[0]();assert.ok(session.has('cp_notes_session'));assert.doesNotMatch(storage.get('cp_notes_device'),/Session only/);});
test('Notes tag and alert preserve Scripture and Hide notes keeps the verse',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);const before=JSON.parse(storage.get('cp_live'));for(const mode of ['tag','alert']){elements.get('notesMode').value=mode;elements.get('notesBody').value=mode==='tag'?'Pastor Example':'Please silence phones';elements.get('notesMode').handlers.change[0]();elements.get('btnNotesDisplay').click();const after=JSON.parse(storage.get('cp_live'));assert.deepEqual(after.slides,before.slides);assert.deepEqual(after.scripture,before.scripture);}elements.get('btnStopNotesAlert').click();elements.get('btnHideNotesTag').click();const after=JSON.parse(storage.get('cp_live'));assert.deepEqual(after.slides,before.slides);assert.equal(after.alert.on,false);assert.equal(after.lowerThird.on,false);});
test('online lyric selection imports and immediately displays its first slide',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));context.window.KOGGLyricsSources.lookup=async()=>({title:'Result',author:'Writer',lyrics:'[Verse]\nFirst online slide\n\n[Chorus]\nSecond online slide'});vm.runInContext("lyricsOnline=[{title:'Result'}]",context);const button={dataset:{importLyric:'0'},disabled:false};await elements.get('lyricsOnlineResults').handlers.click[0]({target:{closest:()=>button}});const live=JSON.parse(storage.get('cp_live'));assert.equal(live.mode,'normal');assert.equal(live.slides[0].text,'First online slide');assert.equal(live.index,0);});
test('a local lyrics miss schedules online search, but local matches and offline misses do not',async()=>{const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));let queued=[];context.setTimeout=(fn,ms)=>{if(ms===650)queued.push(fn);return 1;};context.navigator.onLine=true;elements.get('songSearch').value='A completely unknown title';elements.get('songSearch').handlers.input[0]();assert.equal(queued.length,1);queued=[];vm.runInContext("songs=[{id:'known',title:'Known hymn',lyrics:'Words'}]",context);elements.get('songSearch').value='Known';elements.get('songSearch').handlers.input[0]();assert.equal(queued.length,0);context.navigator.onLine=false;elements.get('songSearch').value='Unknown again';elements.get('songSearch').handlers.input[0]();assert.equal(queued.length,0);});

test('Notes live typing updates only its own live item and never takes over later Scripture',async()=>{const {context,elements,storage}=boot();await new Promise(resolve=>setImmediate(resolve));elements.get('notesBody').value='Initial note';elements.get('notesBody').handlers.input[0]();elements.get('btnNotesDisplay').click();elements.get('notesFollow').checked=true;let queued=[];context.setTimeout=(fn,ms)=>{if(ms===180)queued.push(fn);return 1;};elements.get('notesBody').value='Updated live note';elements.get('notesBody').handlers.input[0]();assert.equal(queued.length,1);queued.shift()();assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'• Updated live note');elements.get('notesBody').value='Pending edit';elements.get('notesBody').handlers.input[0]();vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);queued.shift()();assert.match(JSON.parse(storage.get('cp_live')).slides[0].label,/John 3:16/);});
test('image background stays selected after reload and Apply saves new display controls',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("themes[0].bgImage='data:image/png;base64,BG';renderThemesTab()",context);assert.equal(elements.get('themeBg').value,'image');elements.get('themeFontSize').value='9';elements.get('themeDim').value='35';elements.get('themeVertical').value='bottom';elements.get('themeImageFit').value='contain';elements.get('themeShowLabel').checked=false;elements.get('btnApplyTheme').click();const t=JSON.parse(storage.get('cp_themes'))[0];assert.equal(t.bgImage,'data:image/png;base64,BG');assert.equal(t.fontSize,9);assert.equal(t.dim,35);assert.equal(t.vertical,'bottom');assert.equal(t.imageFit,'contain');assert.equal(t.showLabel,false);assert.equal(JSON.parse(storage.get('cp_live')).themeId,t.id);});
test('custom image upload decodes, resizes and selects image before Save',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('renderThemesTab()',context);let canvas,encoding;const original=context.document.createElement;context.document.createElement=tag=>tag==='canvas'?(canvas={getContext:()=>({drawImage(){}}),toDataURL:type=>{encoding=type;return 'data:image/jpeg;base64,BG';}}):original(tag);context.FileReader=class{readAsDataURL(){this.result='data:image/png;base64,INPUT';this.onload();}};context.Image=class{constructor(){this.naturalWidth=4000;this.naturalHeight=2000;}set src(v){this.onload();}};elements.get('themeBgImage').files=[{type:'image/png',size:1000}];await elements.get('themeBgImage').handlers.change[0]();assert.equal(canvas.width,2560);assert.equal(canvas.height,1280);assert.equal(encoding,'image/jpeg');assert.equal(elements.get('themeBg').value,'image');elements.get('btnSaveTheme').click();assert.match(JSON.parse(storage.get('cp_themes'))[0].bgImage,/base64,BG/);});
test('invalid upload preserves existing theme background',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("themes[0].bgImage='data:image/png;base64,KEEP';renderThemesTab()",context);elements.get('themeBgImage').files=[{type:'text/plain',size:5}];await elements.get('themeBgImage').handlers.change[0]();assert.match(elements.get('themeStatus').textContent,/Choose a PNG/);assert.equal(vm.runInContext('themes[0].bgImage',context),'data:image/png;base64,KEEP');});
test('logo presets and cycle retain custom upload; remove restores default',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("LS.set(K.settings,{...LS.get(K.settings,{}),logoImage:'data:image/png;base64,CUSTOM'});refreshLogoStatus()",context);assert.equal(elements.get('logoStyle').value,'custom');for(const [id,style] of [['btnLogoCombination','combination'],['btnLogoWordmark','wordmark'],['btnLogoMark','mark']]){elements.get(id).click();const s=JSON.parse(storage.get('cp_settings'));assert.equal(s.logoStyle,style);assert.equal(s.logoImage,'data:image/png;base64,CUSTOM');}elements.get('btnCycleLogo').click();assert.equal(elements.get('logoStyle').value,'combination');elements.get('logoStyle').value='custom';elements.get('logoStyle').handlers.change[0]();elements.get('btnPreviewLogo').click();assert.equal(JSON.parse(storage.get('cp_live')).mode,'logo');elements.get('btnLogoClear').click();const s=JSON.parse(storage.get('cp_settings'));assert.equal(s.logoStyle,'combination');assert.equal(s.logoImage,'');});
test('logo upload preserves transparency and avoids displaying file name',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));let canvas,encoding;context.document.createElement=()=>canvas={getContext:()=>({drawImage(){}}),toDataURL:type=>{encoding=type;return 'data:image/png;base64,LOGO';}};context.FileReader=class{readAsDataURL(){this.result='data:image/png;base64,INPUT';this.onload();}};context.Image=class{constructor(){this.naturalWidth=3200;this.naturalHeight=1600;}set src(v){this.onload();}};elements.get('logoFile').files=[{type:'image/png',size:1000,name:'private-file-name.png'}];await elements.get('logoFile').handlers.change[0]();const s=JSON.parse(storage.get('cp_settings'));assert.equal(encoding,'image/png');assert.equal(canvas.width,1600);assert.equal(s.logoStyle,'custom');assert.equal(s.logoName,'');assert.equal(s.logoImage,'data:image/png;base64,LOGO');});
test('large background upload uses IndexedDB and remains linked after Save',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('renderThemesTab()',context);const assets=new Map();context.window.KOGGAssets={put:async(id,data)=>{assets.set(id,data);return true;},get:async id=>assets.get(id)};context.readPresentationImage=async()=> 'data:image/jpeg;base64,'+'A'.repeat(170000);elements.get('themeBgImage').files=[{type:'image/jpeg',size:170000}];await elements.get('themeBgImage').handlers.change[0]();elements.get('btnSaveTheme').click();const t=JSON.parse(storage.get('cp_themes'))[0];assert.ok(t.bgImageId);assert.equal(t.bgImage,'');assert.ok(assets.has(t.bgImageId));vm.runInContext('loadThemeForm()',context);assert.equal(elements.get('themeBg').value,'image');});
test('a delayed background upload belongs to the original theme after selection changes',async()=>{const {context,elements}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('renderThemesTab()',context);let finish;context.readPresentationImage=()=>new Promise(r=>finish=r);elements.get('themeBgImage').files=[{type:'image/png',size:1000}];const pending=elements.get('themeBgImage').handlers.change[0]();elements.get('themeSelect').value='t2';elements.get('themeSelect').handlers.change[0]();finish('data:image/jpeg;base64,FIRST');await pending;assert.equal(vm.runInContext('themes[0].bgImage',context),'data:image/jpeg;base64,FIRST');assert.equal(vm.runInContext('themes[1].bgImage',context),'');assert.notEqual(elements.get('themeBg').value,'image');});

test('Notes Enter adds bullets on one slide and split control groups points without changing private output',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));elements.get('notesBody').value='One\nTwo\nThree\nFour';elements.get('notesBody').handlers.input[0]();elements.get('btnNotesDisplay').click();let live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides.length,1);assert.equal(live.slides[0].bullets,true);assert.equal(live.slides[0].text,'• One\n• Two\n• Three\n• Four');elements.get('notesSplit').value='3';elements.get('notesSplit').handlers.change[0]();assert.equal(JSON.parse(storage.get('cp_live')).slides.length,1);elements.get('btnNotesDisplay').click();live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides.length,2);assert.equal(live.slides[1].text,'• Four');});
test('Notes emphasis activates from live preview, reaches output and clears on a new slide',async()=>{const {context,elements,storage,openDeck}=boot();await new Promise(r=>setImmediate(r));openDeck('notes');elements.get('notesBody').value='First point\nSecond point\n\nAnother slide';elements.get('notesBody').handlers.input[0]();elements.get('btnNotesDisplay').click();elements.get('btnNotesAnnotate').click();assert.match(elements.get('notesLiveText').innerHTML,/data-note-word="2"/);const word={dataset:{noteWord:'2'}};elements.get('notesLiveText').handlers.pointerdown[0]({target:{closest:()=>word},pointerId:1,preventDefault(){}});let live=JSON.parse(storage.get('cp_live'));assert.equal(live.textHighlight.from,2);assert.equal(live.textHighlight.key,live.notesKey);assert.match(elements.get('notesLiveText').innerHTML,/note-word marked/);elements.get('btnNotesClearHighlight').click();assert.equal(JSON.parse(storage.get('cp_live')).textHighlight,null);elements.get('notesLiveText').handlers.pointerdown[0]({target:{closest:()=>word},pointerId:1,preventDefault(){}});elements.get('btnNotesNext').click();assert.equal(JSON.parse(storage.get('cp_live')).textHighlight,null);});
test('background darkening slider updates its percentage and saves the chosen opacity',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('renderThemesTab()',context);elements.get('themeDim').value='67';await elements.get('themeDim').handlers.input[0]();assert.equal(elements.get('themeDimValue').textContent,'67%');elements.get('btnApplyTheme').click();assert.equal(JSON.parse(storage.get('cp_themes'))[0].dim,67);assert.match(html,/id="themeDim" type="range"/);});
test('Lyrics preview emphasis marks words live and mirrors the output theme',async()=>{
 const {context,elements,storage,openDeck}=boot();await new Promise(r=>setImmediate(r));openDeck('songs');
 fillLyrics(elements);elements.get('btnLiveSong').click();
 const box=elements.get('lyricsLiveText');
 assert.match(box.innerHTML,/data-lyric-word="1"/);
 assert.ok(box.style.fontFamily);assert.ok(box.style.background);   // WYSIWYG: live theme applied
 const word={dataset:{lyricWord:'2'}};
 box.handlers.pointerdown[0]({target:{closest:()=>word},pointerId:1,preventDefault(){}});
 assert.match(box.innerHTML,/class="lyw marked"/);
 assert.equal(JSON.parse(storage.get('cp_live')).textHighlight.from,2);
 box.handlers.pointerup[0]();
 box.handlers.pointerdown[0]({target:{closest:()=>word},pointerId:1,preventDefault(){}});
 box.handlers.pointerup[0]();
 assert.equal(JSON.parse(storage.get('cp_live')).textHighlight ?? null,null);   // same-word tap toggles off
 box.handlers.pointerdown[0]({target:{closest:()=>null},pointerId:1,preventDefault(){}});
 assert.equal(JSON.parse(storage.get('cp_live')).textHighlight ?? null,null);
});
test('service items remember their theme and fire with it on any device',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext("currentThemeId='t2';goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})",context);
 elements.get('btnAddScripture').click();
 assert.equal(JSON.parse(storage.get('cp_service'))[0].themeId,'t2');
 vm.runInContext("currentThemeId='t1'",context);
 const fire=()=>{const id=JSON.parse(storage.get('cp_service'))[0].id;const btn={dataset:{act:'live'},closest:s=>s==='li'?{dataset:{id}}:btn};elements.get('serviceList').handlers.click[0]({target:{closest:()=>btn}});};
 fire();
 assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t2');   // the prepared look travels with the schedule
 vm.runInContext("service[0].themeId='theme-not-on-this-device'",context);
 fire();
 assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t1');   // missing theme falls back to this device's choice
});
test('gate signup shows a prominent friendly error and re-enables the buttons',async()=>{
 const {context,elements}=boot();await new Promise(r=>setImmediate(r));
 context.window.KOGGSync={configured:true,getClient:async()=>({}),signUp:async()=>{throw new Error('email rate limit exceeded');}};
 elements.get('btnGateUp').textContent='Create Account';elements.get('btnGateIn').textContent='Sign In';
 elements.get('gateEmail').value='you@church.org';elements.get('gatePass').value='secret1';elements.get('gatePass2').value='secret1';
 await elements.get('btnGateUp').handlers.click[0]();await new Promise(r=>setImmediate(r));
 assert.match(elements.get('gateStatus').textContent,/email service is busy/);
 assert.equal(elements.get('btnGateUp').disabled,false);
 assert.equal(elements.get('btnGateUp').textContent,'Create Account');
 context.window.KOGGSync.signIn=async()=>{throw new Error('Invalid login credentials');};
 await elements.get('btnGateIn').handlers.click[0]();await new Promise(r=>setImmediate(r));
 assert.match(elements.get('gateStatus').textContent,/Wrong email or password/);
});
test('gate signup double-confirms the password before calling the cloud',async()=>{
 const {context,elements}=boot();await new Promise(r=>setImmediate(r));
 let calls=0;context.window.KOGGSync={configured:true,getClient:async()=>({}),signUp:async()=>{calls++;return {session:null};}};
 elements.get('btnGateUp').textContent='Create Account';
 elements.get('gateEmail').value='you@church.org';elements.get('gatePass').value='secret1';elements.get('gatePass2').value='different1';
 await elements.get('btnGateUp').handlers.click[0]();await new Promise(r=>setImmediate(r));
 assert.match(elements.get('gateStatus').textContent,/match/);assert.equal(calls,0);
 assert.equal(elements.get('btnGateUp').disabled,false);
 elements.get('gatePass2').value='secret1';
 await elements.get('btnGateUp').handlers.click[0]();await new Promise(r=>setImmediate(r));
 assert.equal(calls,1);
 assert.match(elements.get('gateStatus').textContent,/Almost there/);
});
test('Sync to Base stops all cloud work, and back to Sync resumes without re-typing',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 context.navigator.onLine=true;let userCalls=0;context.window.KOGGSync={configured:true,getClient:async()=>({}),currentUser:async()=>{userCalls++;return {id:'u1',email:'a@b.org'};},signUp:async()=>({}),signIn:async()=>({}),subscribe:async()=>{},unsubscribe(){},isOwnWrite:()=>false,push:async()=>{throw new Error('no push');},pull:async()=>{throw new Error('no pull');}};
 await vm.runInContext("setWorkMode('sync')",context);await new Promise(r=>setImmediate(r));
 assert.ok(vm.runInContext('window._koggUser',context),'signed in');
 vm.runInContext("markDirty()",context);   // a pending change while signed in
 vm.runInContext("setWorkMode('base')",context);await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('window._koggUser',context),null,'base holds no cloud identity');
 assert.equal(JSON.parse(storage.get('cp_settings')).dirtyLibrary,true,'base still keeps the local change');
 assert.equal(JSON.parse(storage.get('cp_settings')).mode,'base');
 vm.runInContext("setWorkMode('sync')",context);await new Promise(r=>setImmediate(r));
 assert.equal(vm.runInContext('window._koggUser && window._koggUser.id',context),'u1','back to Sync re-signs-in from the persisted session');
 assert.match(elements.get('modeChip').textContent,/Base • online|Sync/);
});
test('delayed identity check cannot re-enter Sync after choosing Base',async()=>{const {context,storage}=boot();await new Promise(r=>setImmediate(r));let finish;context.navigator.onLine=true;context.window.KOGGSync={configured:true,currentUser:()=>new Promise(r=>finish=r),unsubscribe(){},getClient:async()=>({})};vm.runInContext("LS.set(K.settings,{...LS.get(K.settings,{}),mode:'sync'})",context);const pending=vm.runInContext('refreshUser()',context);vm.runInContext("setWorkMode('base')",context);finish({id:'u',email:'audit@example.test'});await pending;assert.equal(context.window._koggUser,null);assert.equal(JSON.parse(storage.get('cp_settings')).mode,'base');assert.notEqual(JSON.parse(storage.get('cp_settings')).mode,'sync');});
test('cloud result arriving after mode switch cannot replace the local library',async()=>{const {context,storage}=boot();await new Promise(r=>setImmediate(r));let finish,accepts=0;context.navigator.onLine=true;context.window.KOGGSync={configured:true,pull:()=>new Promise(r=>finish=r),accept(){accepts++;},unsubscribe(){}};vm.runInContext("LS.set(K.settings,{...LS.get(K.settings,{}),mode:'sync'});window._koggUser={id:'u'};songs=[{id:'keep',title:'Keep',lyrics:'local'}];",context);const pending=vm.runInContext('pullCloud(true)',context);vm.runInContext("setWorkMode('base')",context);finish({songs:[],themes:[],service:[],plans:{}});await pending;assert.equal(vm.runInContext('songs[0].title',context),'Keep');assert.equal(accepts,0);assert.equal(vm.runInContext('syncInFlight',context),false);});
test('service theme and session identities survive every entry point and item boundary',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("currentThemeId='t1';service=[{id:'a',type:'song',title:'A',slides:[{text:'A',label:'A'}],themeId:'t2'},{id:'b',type:'song',title:'B',slides:[{text:'B',label:'B'}],themeId:'t3'}]",context);elements.get('btnLiveService').click();assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t2');vm.runInContext('next()',context);assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t3');elements.get('feSizeUp').click();assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t3');vm.runInContext('prev()',context);assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t2');vm.runInContext("quickGoLive({type:'service',id:'b'})",context);assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t3');});
test('ending Base session blanks temporary songs started as a whole service',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("setWorkMode('base');service=[{id:'temp',type:'song',title:'Temporary',slides:[{text:'Temporary lyric',label:'Temporary'}],sessionOnly:true,lyricsSession:lyricSession.id}]",context);elements.get('btnLiveService').click();assert.ok(JSON.parse(storage.get('cp_live')).lyricsSession);elements.get('btnEndLyricsSession').click();assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');assert.equal(vm.runInContext('service.length',context),0);});
test('projection defaults fill the screen and quick sizing scales the active look predictably',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));assert.equal(vm.runInContext('themes[0].fillScreen',context),true);assert.equal(vm.runInContext('themes[0].margin',context),4);vm.runInContext("pushLive({mode:'normal',slides:[{text:'Visibility',label:'Test'}],index:0,themeId:'t2'})",context);elements.get('feSizeDown').click();assert.equal(vm.runInContext('themes[1].fontScale',context),.95);assert.equal(JSON.parse(storage.get('cp_live')).themeId,'t2');elements.get('feSizeUp').click();assert.equal(vm.runInContext('themes[1].fontScale',context),1);elements.get('feSizeUp').click();assert.equal(vm.runInContext('themes[1].fontScale',context),1);});
test('Lyrics tap emphasis persists once and toggles off on the second completed tap',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));fillLyrics(elements,'Test','Amazing grace');vm.runInContext('displayLyrics()',context);const box=elements.get('lyricsLiveText'),event={preventDefault(){},pointerId:1,target:{closest:()=>({dataset:{lyricWord:'1'}})}};box.handlers.pointerdown[0](event);box.handlers.pointerup[0]();assert.equal(JSON.parse(storage.get('cp_live')).textHighlight.from,1);box.handlers.pointerdown[0](event);box.handlers.pointerup[0]();assert.equal(JSON.parse(storage.get('cp_live')).textHighlight,null);});
test('surplus output windows close after extended screen count shrinks',async()=>{const {context}=boot();await new Promise(r=>setImmediate(r));const placements=[],main={left:0,top:0,width:1280,height:720},other={left:1280,top:0,width:1920,height:1080};context.details={currentScreen:main,screens:[main,other]};context.makePopup=()=>({closed:false,document:{},moveTo(x,y){placements.push([x,y]);},resizeTo(){},postMessage(){},close(){this.closed=true;}});vm.runInContext("LS.set(K.settings,{...LS.get(K.settings,{}),outputAllScreens:true});displayWindow=makePopup();displayWindows=[makePopup()];outputScreensDetails=details;",context);await vm.runInContext('placeOutputOnScreens(false)',context);assert.equal(placements.length,1);assert.equal(vm.runInContext('displayWindows.length',context),0);});
test('paragraph spacing survives preview tokenization and accepted install updates feedback',async()=>{const {context,elements}=boot();await new Promise(r=>setImmediate(r));assert.equal(vm.runInContext("stripStrongs('First\\n\\nSecond')",context),'First\n\nSecond');context.mockInstall={prompt:async()=>{},userChoice:Promise.resolve({outcome:'accepted'})};vm.runInContext('installEvent=mockInstall',context);await elements.get('btnInstallApp').handlers.click[0]();assert.match(elements.get('localDetect').innerHTML,/Installed/);assert.equal(elements.get('installNative').hidden,true);});
test('app Explorer opens and closes quick settings without a permanent dock',async()=>{const {elements}=boot();await new Promise(r=>setImmediate(r));assert.equal(elements.get('floatEdit').hidden,true);elements.get('appExplorer').click();assert.equal(elements.get('floatEdit').hidden,false);elements.get('feClose').click();assert.equal(elements.get('floatEdit').hidden,true);elements.get('btnFloatEditToggle').click();assert.equal(elements.get('floatEdit').hidden,false);});


test('Slides display uses snapshots, advances styles and adds portable Service items',async()=>{
 const {elements,storage,context}=boot();await new Promise(r=>setImmediate(r));
 elements.get('slidesDisplay').click();let live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides.length,4);assert.equal(live.slides[0].text,'Welcome');const oldTheme=live.themeId;
 elements.get('slidesUniform').checked=false;elements.get('slidesUniform').dispatchEvent({type:'change'});
 elements.get('slidesBackground').value='gold';elements.get('slidesBackground').dispatchEvent({type:'input'});
 assert.equal(JSON.parse(storage.get('cp_live')).themeId,oldTheme);assert.notEqual(JSON.parse(storage.get('cp_themes')).find(t=>t.id===oldTheme).bg,require('../js/slides.js').backgrounds.gold);
 elements.get('slidesDisplay').click();live=JSON.parse(storage.get('cp_live'));assert.notEqual(live.themeId,oldTheme);const firstTheme=live.themeId;
 elements.get('slidesNext').click();live=JSON.parse(storage.get('cp_live'));assert.equal(live.index,1);assert.notEqual(live.themeId,firstTheme);
 elements.get('slidesAddService').click();const queue=JSON.parse(storage.get('cp_service'));assert.equal(queue.length,4);assert.equal(queue[0].type,'text');assert.equal(queue[0].themeId,firstTheme);
 vm.runInContext('presentServiceItems(service)',context);assert.equal(JSON.parse(storage.get('cp_live')).themeId,firstTheme);
});

test('Slides Base and Local drafts remain separate; Base queue items stay session-only',async()=>{
 const {elements,storage,session,context}=boot();await new Promise(r=>setImmediate(r));
 elements.get('slidesTitle').value='Local title';elements.get('slidesTitle').dispatchEvent({type:'input'});
 vm.runInContext("setWorkMode('base')",context);assert.equal(elements.get('slidesTitle').value,'Welcome');
 elements.get('slidesTitle').value='Base title';elements.get('slidesTitle').dispatchEvent({type:'input'});elements.get('slidesOneService').click();
 assert.equal(JSON.parse(storage.get('cp_service')).length,0);assert.equal(JSON.parse(session.get('cp_title_slides_session')).items[0].title,'Base title');
 vm.runInContext("setWorkMode('local')",context);assert.equal(elements.get('slidesTitle').value,'Local title');
});

test('Local entry keeps its next step visible instead of trapping the operator behind a blank gate',async()=>{
 const {elements,context}=boot();await new Promise(r=>setImmediate(r));elements.get('gateLocal').hidden=true;
 vm.runInContext('showLocalPanel()',context);assert.equal(elements.get('startGate').hidden,false);assert.equal(elements.get('gateLocal').hidden,false);elements.get('btnGateLocalGo').click();assert.equal(elements.get('startGate').hidden,true);
});

test('Notes templates set the format, visible bullets and contextual controls; Enter adds a real point',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext("applyNotesTemplate('sermon')",context);const body=elements.get('notesBody');assert.match(body.value,/^• The main thought/);assert.equal(elements.get('notesMode').value,'points');assert.equal(elements.get('notesAlertControls').hidden,true);
 body.selectionStart=body.selectionEnd=body.value.length;body.handlers.keydown[0]({key:'Enter',preventDefault(){}});assert.match(body.value,/\n• $/);
 body.value+='A fourth point';body.dispatchEvent({type:'input'});elements.get('btnNotesDisplay').click();let live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].text.split('\n').length,4);assert.equal(live.slides[0].bullets,true);
 vm.runInContext("applyNotesTemplate('alert')",context);assert.equal(elements.get('notesMode').value,'alert');assert.equal(elements.get('notesSplitControls').hidden,true);assert.equal(elements.get('notesAlertControls').hidden,false);elements.get('btnNotesDisplay').click();live=JSON.parse(storage.get('cp_live'));assert.equal(live.alert.motion,'scroll');assert.equal(live.slides[0].bullets,true);
 elements.get('notesAlertMotion').value='static';elements.get('notesAlertMotion').dispatchEvent({type:'change'});elements.get('btnNotesDisplay').click();assert.equal(JSON.parse(storage.get('cp_live')).alert.motion,'static');
 elements.get('btnStopNotesAlert').click();assert.equal(JSON.parse(storage.get('cp_live')).alert.on,false);assert.equal(JSON.parse(storage.get('cp_live')).slides[0].bullets,true);
});
test('lyrics library and online panes are distinct and online actions reveal online status',async()=>{
 const {elements}=boot();await new Promise(r=>setImmediate(r));elements.get('lyricsOnlineTab').click();assert.equal(elements.get('lyricsLocalPane').hidden,true);assert.equal(elements.get('lyricsOnlinePane').hidden,false);elements.get('lyricsLocalTab').click();assert.equal(elements.get('lyricsLocalPane').hidden,false);elements.get('btnSearchLyricsOnline').click();assert.equal(elements.get('lyricsOnlinePane').hidden,false);
});

test('template undo restores the draft without touching live content, and mode switches clear the undo stack',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));elements.get('notesBody').value='Original note';elements.get('notesBody').dispatchEvent({type:'input'});elements.get('btnNotesDisplay').click();const live=storage.get('cp_live');
 vm.runInContext("applyNotesTemplate('alert')",context);assert.equal(elements.get('btnUndoNotesTemplate').hidden,false);elements.get('btnUndoNotesTemplate').click();assert.match(elements.get('notesBody').value,/Original note/);assert.equal(storage.get('cp_live'),live);
 vm.runInContext("applyNotesTemplate('welcome');setWorkMode('base')",context);assert.equal(elements.get('btnUndoNotesTemplate').hidden,true);
});

test('typing on Scripture starts Quick Jump without blanking B books or stealing editor input',async()=>{
 const {context,elements}=boot();await new Promise(r=>setImmediate(r));elements.get('startGate').hidden=true;elements.get('tab-scripture').classList.contains=()=>true;
 context.ev={key:'J',target:{tagName:'BODY'},preventDefault(){this.prevented=true;}};vm.runInContext('handleOperatorKeydown(ev)',context);assert.equal(elements.get('bookSearch').value,'J');assert.equal(context.ev.prevented,true);
 context.ev={key:'b',target:{tagName:'BODY'},preventDefault(){}};vm.runInContext('handleOperatorKeydown(ev)',context);assert.equal(elements.get('bookSearch').value,'b');
 for(const extra of [{target:{tagName:'TEXTAREA'}},{ctrlKey:true},{isComposing:true}]){context.ev={key:'x',target:{tagName:'BODY'},preventDefault(){},...extra};vm.runInContext('handleOperatorKeydown(ev)',context);assert.equal(elements.get('bookSearch').value,'b');}
 elements.get('startGate').hidden=false;context.ev={key:'x',target:{tagName:'BODY'},preventDefault(){}};vm.runInContext('handleOperatorKeydown(ev)',context);assert.equal(elements.get('bookSearch').value,'b');
});
test('Stream drafts do not go live until Show, preserve passage and survive mode round trip',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);const before=storage.get('cp_live');
 elements.get('streamDesignTag').click();
 elements.get('streamPreset').value='speaker';elements.get('streamPreset').dispatchEvent({type:'change'});
 elements.get('btnCloseDisplayLayout').click();elements.get('discardEdits').click();assert.equal(context.window.KOGGStreamDeck.draft().l1,'');
 elements.get('streamDesignTag').click();
 elements.get('tagName').value='Pastor Example';elements.get('tagName').dispatchEvent({type:'input'});
 elements.get('tagSave').click();elements.get('btnCloseDisplayLayout').click();
 assert.equal(storage.get('cp_live'),before);assert.equal(elements.get('tagDraftName').textContent,'Pastor Example');
 elements.get('btnLtShow').click();let live=JSON.parse(storage.get('cp_live'));assert.equal(live.lowerThird.l1,'Pastor Example');assert.equal(live.slides[0].label,'John 3:16');
 elements.get('streamDesignAlert').click();elements.get('streamAlert').value='Welcome to worship';elements.get('streamAlert').dispatchEvent({type:'input'});elements.get('alertSave').click();elements.get('btnCloseDisplayLayout').click();elements.get('streamShowNotice').click();live=JSON.parse(storage.get('cp_live'));assert.equal(live.alert.text,'Welcome to worship');assert.equal(live.lowerThird.on,true);
 elements.get('streamClear').click();live=JSON.parse(storage.get('cp_live'));assert.equal(live.alert.on,false);assert.equal(live.lowerThird.on,false);assert.equal(live.slides[0].label,'John 3:16');
 vm.runInContext('setWorkMode("base")',context);assert.equal(context.window.KOGGStreamDeck.draft().l1,'');vm.runInContext('setWorkMode("local")',context);assert.equal(context.window.KOGGStreamDeck.draft().l1,'Pastor Example');
});

test('paired phone actions use existing navigation and explicit blank/resume without toggling twice',async()=>{const {context,storage}=boot();await new Promise(r=>setImmediate(r));let command;context.window.KOGGRelay={setCommandHandler:fn=>command=fn,publish(){}};vm.runInContext(fs.readFileSync('js/remote-operator.js','utf8'),context);vm.runInContext("pushLive({mode:'normal',slides:[{text:'One'},{text:'Two'}],index:0})",context);await command('next');assert.equal(JSON.parse(storage.get('cp_live')).index,1);await command('blank');await command('blank');assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');await assert.rejects(command('next'),/Resume/);await command('resume');await command('previous');assert.equal(JSON.parse(storage.get('cp_live')).index,0);await assert.rejects(command('delete'),/Unsupported/);});

test('service rehearsal advances a private snapshot without writing live state',async()=>{const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));context.window.KOGGRehearsal=require('../js/rehearsal.js');context.window.KOGGOffline={status:()=>({ready:true}),subscribe(){},requestStatus(){}};const dialog=elements.get('rehearsalDialog');dialog.showModal=()=>dialog.open=true;dialog.close=()=>dialog.open=false;vm.runInContext("service=[{id:'private',title:'Test service',themeId:themes[0].id,slides:[{text:'Private first',label:'One'},{text:'Private second',label:'Two'}]}]",context);vm.runInContext(fs.readFileSync('js/rehearsal-deck.js','utf8'),context);const before=storage.get('cp_live');elements.get('btnRehearseService').click();await new Promise(r=>setImmediate(r));assert.equal(dialog.open,true);assert.match(elements.get('rehearsalPreview').innerHTML,/Private first/);elements.get('rehearsalNext').click();assert.match(elements.get('rehearsalPreview').innerHTML,/Private second/);assert.equal(elements.get('rehearsalNext').disabled,true);assert.equal(storage.get('cp_live'),before);assert.equal(vm.runInContext('service[0].slides[0].text',context),'Private first');});


test('remote navigation waits for a connected chapter and cannot overwrite a newer live selection',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));
 let resolve;context.window.KOGGBibles={...context.window.KOGGBibles,ensureChapter:()=>new Promise(r=>resolve=r)};
 vm.runInContext("bible.provider='test';bible.books[42].chapters[3]=[];goLiveScripture({bookIdx:42,ch:3,vFrom:36,vTo:36});",context);
 const before=storage.get('cp_live');const pending=vm.runInContext('next()',context);assert.equal(typeof pending.then,'function');assert.equal(storage.get('cp_live'),before);
 vm.runInContext("pushLive({mode:'normal',title:'Newer message',slides:[{text:'Keep this message',label:'New'}],index:0,scripture:null});bible.books[42].chapters[3]=['Next chapter'];",context);
 resolve();await pending;assert.equal(JSON.parse(storage.get('cp_live')).title,'Newer message');
});

test('NLT uses the managed connection, adds reference-only service items and rehydrates them on another device',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));const calls=[];
 const response={data:{content:[{name:'verse',attrs:{number:'1'}},{text:'Fixture NLT words'}],copyright:'Publisher credit'},expiresAt:Date.now()+86400000,report:{token:'view-fixture',expiresAt:Date.now()+86400000,signature:'fixture'}};
 context.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>response};};
 await vm.runInContext("loadBible('nlt:NLT')",context);await new Promise(r=>setImmediate(r));
 assert.equal(await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:1,vTo:1})',context),true);
 let live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].text,'Fixture NLT words');assert.equal(live.slides[0].license.copyright,'Publisher credit');assert.ok(calls.some(c=>c.url.endsWith('?chapter=JHN.3')));assert.ok(calls.every(c=>!c.options?.headers?.['api-key']));
 elements.get('btnAddVerseService').click();const saved=JSON.parse(storage.get('cp_service'));assert.equal(saved[0].slides[0].text,'');assert.equal(saved[0].slides[0].license,undefined);
 vm.runInContext("service=JSON.parse(localStorage.getItem('cp_service'));pushLive({mode:'blank'});presentServiceItems(service);",context);await new Promise(r=>setImmediate(r));
 live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].text,'Fixture NLT words');assert.ok(live.slides[0].license.report.token);
  elements.get('bibleSearch').value='Fixture';vm.runInContext('renderBibleSearch()',context);assert.match(elements.get('bibleResults').innerHTML,/Publisher credit.*API.Bible/);
  assert.equal(await vm.runInContext('goLiveScripture({bookIdx:999,ch:3,vFrom:1,vTo:1})',context),false);
  vm.runInContext("bible.licenses['42:3'].expiresAt=Date.now()-1;renderBibleSearch()",context);assert.doesNotMatch(elements.get('bibleResults').innerHTML,/John 3:1/);assert.match(elements.get('bibleResults').innerHTML,/Genesis 1:1/);
});

test('a slow NLT request cannot replace a later deck selection',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));let resolve;
 context.fetch=()=>new Promise(r=>resolve=r);
 await vm.runInContext("loadBible('nlt:NLT')",context);
 const pending=vm.runInContext('goLiveScripture({bookIdx:0,ch:1,vFrom:1,vTo:1})',context);
 vm.runInContext("pushLive({mode:'normal',slides:[{text:'New announcement',label:'Notice'}],index:0})",context);
 resolve({ok:true,json:async()=>({data:{content:[{name:'verse',attrs:{number:'1'}},{text:'Late verse'}],copyright:'Publisher'},expiresAt:Date.now()+10000,report:{token:'fixture'}})});
 assert.equal(await pending,false);assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'New announcement');
});

test('NIV uses the managed connection, adds reference-only service items and rehydrates them on another device',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));const calls=[];
 const response={data:{content:[{name:'verse',attrs:{number:'1'}},{text:'Fixture NIV words'}],copyright:'Publisher credit'},expiresAt:Date.now()+86400000,report:{token:'view-fixture',expiresAt:Date.now()+86400000,signature:'fixture'}};
 context.fetch=async(url,options)=>{calls.push({url,options});return {ok:true,json:async()=>response};};
 await vm.runInContext("loadBible('api:NIV')",context);await new Promise(r=>setImmediate(r));
 assert.equal(await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:1,vTo:1})',context),true);
 let live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].text,'Fixture NIV words');assert.equal(live.slides[0].license.copyright,'Publisher credit');assert.ok(calls.some(c=>c.url.endsWith('?chapter=JHN.3&edition=NIV')));assert.ok(calls.every(c=>!c.options?.headers?.['api-key']));
 elements.get('btnAddVerseService').click();const saved=JSON.parse(storage.get('cp_service'));assert.equal(saved[0].slides[0].text,'');assert.equal(saved[0].slides[0].license,undefined);
 vm.runInContext("service=JSON.parse(localStorage.getItem('cp_service'));pushLive({mode:'blank'});presentServiceItems(service);",context);await new Promise(r=>setImmediate(r));
 live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[0].text,'Fixture NIV words');assert.ok(live.slides[0].license.report.token);
  elements.get('bibleSearch').value='Fixture';vm.runInContext('renderBibleSearch()',context);assert.match(elements.get('bibleResults').innerHTML,/Publisher credit.*API.Bible/);
  assert.equal(await vm.runInContext('goLiveScripture({bookIdx:999,ch:3,vFrom:1,vTo:1})',context),false);
  vm.runInContext("bible.licenses['42:3'].expiresAt=Date.now()-1;renderBibleSearch()",context);assert.doesNotMatch(elements.get('bibleResults').innerHTML,/John 3:1/);assert.match(elements.get('bibleResults').innerHTML,/Genesis 1:1/);
});

test('a slow NIV request cannot replace a later deck selection',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));let resolve;
 context.fetch=()=>new Promise(r=>resolve=r);
 await vm.runInContext("loadBible('api:NIV')",context);
 const pending=vm.runInContext('goLiveScripture({bookIdx:0,ch:1,vFrom:1,vTo:1})',context);
 vm.runInContext("pushLive({mode:'normal',slides:[{text:'New announcement',label:'Notice'}],index:0})",context);
 resolve({ok:true,json:async()=>({data:{content:[{name:'verse',attrs:{number:'1'}},{text:'Late verse'}],copyright:'Publisher'},expiresAt:Date.now()+10000,report:{token:'fixture'}})});
 assert.equal(await pending,false);assert.equal(JSON.parse(storage.get('cp_live')).slides[0].text,'New announcement');
});

test('search and account forms prevent page navigation without triggering an extra sign-in',()=>{
 const {elements}=boot();let prevented=0,signins=0;elements.get('btnSignIn').click=()=>signins++;
 for(const id of ['quickGoForm','quickJumpForm'])elements.get(id).handlers.submit[0]({preventDefault(){prevented++;}});
 assert.equal(signins,0);elements.get('authForm').handlers.submit[0]({preventDefault(){prevented++;}});assert.equal(signins,0);assert.equal(prevented,3);
});

test('Quick Go projects the submitted reference while the previous results are still visible',async()=>{
 const {context,elements,storage}=boot();
 await new Promise(r=>setImmediate(r));
 const input=elements.get('quickGo');
 input.value='John 3:16';
 vm.runInContext('renderQuickResults()',context);
 input.value='Psalm 23:1';
 input.handlers.keydown[0]({key:'Enter',preventDefault(){}});
 assert.equal(JSON.parse(storage.get('cp_live')).slides[0].label,'Psalms 23:1');
 input.value='John 1:1';
 elements.get('quickGoForm').handlers.submit[0]({preventDefault(){}});
 assert.equal(JSON.parse(storage.get('cp_live')).slides[0].label,'John 1:1');
});

test('switching Base and Local does not revoke the explicitly paired guest remote or start Sync',async()=>{
 const {context}=boot();await new Promise(r=>setImmediate(r));let stops=0,cloud=0;context.window.KOGGCloudRemote={stop(){stops++;}};context.window.KOGGSync={configured:true,currentUser:async()=>{cloud++;return null;},getClient:async()=>{cloud++;throw Error('No Sync expected');}};
 vm.runInContext('setWorkMode("base");setWorkMode("local");setWorkMode("base");',context);await new Promise(r=>setImmediate(r));assert.equal(stops,0);assert.equal(cloud,0);
});

test('mixed schedules traverse text, images and videos with fresh playback and named-plan snapshots',async()=>{
 const {elements,storage,context}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext(`service=[{id:'verse',type:'scripture',title:'Passage',slides:[{text:'Verse one',label:'Passage 1'},{text:'Verse two',label:'Passage 2'}]},window.KOGGMedia.serviceItem({id:'media-video',kind:'video',name:'Welcome video'},{id:'video'}),window.KOGGMedia.serviceItem({id:'media-image',kind:'image',name:'Flyer'},{id:'image'}),{id:'song',type:'song',title:'Song',slides:[{text:'Chorus',label:'Song'}]}];presentServiceItems(service,1)`,context);
 let live=JSON.parse(storage.get('cp_live'));assert.equal(live.index,2);assert.equal(live.mediaControl.playing,true);const firstSession=live.mediaControl.session;
 vm.runInContext('next()',context);live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[live.index].media.kind,'image');assert.equal(live.mediaControl.playing,false);
 vm.runInContext('next()',context);live=JSON.parse(storage.get('cp_live'));assert.equal(live.slides[live.index].text,'Chorus');assert.equal(live.mediaControl,null);
 vm.runInContext('prev();prev()',context);live=JSON.parse(storage.get('cp_live'));assert.equal(live.mediaControl.position,0);assert.notEqual(live.mediaControl.session,firstSession);
 vm.runInContext("pushLive({mode:'blank'});pushLive({mode:'normal'})",context);assert.equal(JSON.parse(storage.get('cp_live')).mediaControl.playing,false);
 elements.get('planName').value='Sunday';elements.get('btnSavePlan').click();vm.runInContext('service.reverse()',context);assert.equal(JSON.parse(storage.get('cp_plans')).Sunday[0].id,'verse');
 elements.get('planSelect').value='Sunday';elements.get('btnLoadPlan').click();vm.runInContext('service[0].title="Edited queue"',context);assert.equal(JSON.parse(storage.get('cp_plans')).Sunday[0].title,'Passage');
});

test('paired remote Next crosses into and out of scheduled video using shared playback logic',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));vm.runInContext(fs.readFileSync('js/remote-operator.js','utf8'),context);
 vm.runInContext(`service=[{id:'start',title:'Start',type:'text',slides:[{text:'Welcome',label:'Start'}]},window.KOGGMedia.serviceItem({id:'media-remote',kind:'video',name:'Video'},{id:'video'}),{id:'end',title:'End',type:'text',slides:[{text:'Blessing',label:'End'}]}];presentServiceItems(service)`,context);
 await vm.runInContext("window.KOGGRemoteOperator.execute('next')",context);assert.equal(JSON.parse(storage.get('cp_live')).mediaControl.playing,true);
 await vm.runInContext("window.KOGGRemoteOperator.execute('next')",context);assert.equal(JSON.parse(storage.get('cp_live')).mediaControl,null);assert.equal(JSON.parse(storage.get('cp_live')).index,2);
});

test('paired remote waits for a scheduled connected verse before confirming Next',async()=>{
 const {context,storage}=boot();
 await new Promise(r=>setImmediate(r));
 vm.runInContext(fs.readFileSync('js/remote-operator.js','utf8'),context);
 let supplyChapter;
 context.fetch=()=>new Promise(resolve=>{supplyChapter=resolve;});
 vm.runInContext(`service=[
  {id:'intro',type:'text',title:'Welcome',slides:[{text:'Welcome',label:'Welcome'}]},
  {id:'reading',type:'scripture',title:'Reading',slides:[{text:'',label:'John 3:1',scriptureRef:{translation:'api:NIV',bookIdx:42,ch:3,vFrom:1,vTo:1}}]}
 ];presentServiceItems(service)`,context);
 let completed=false;
 const command=vm.runInContext("window.KOGGRemoteOperator.execute('next')",context);
 command.then(()=>{completed=true;},()=>{completed=true;});
 await new Promise(r=>setImmediate(r));
 assert.equal(completed,false);
 assert.equal(JSON.parse(storage.get('cp_live')).index,0);
 supplyChapter({ok:true,json:async()=>({data:{content:[{name:'verse',attrs:{number:'1'}},{text:'Ready verse'}],copyright:'Publisher'},expiresAt:Date.now()+10000,report:{token:'fixture'}})});
 await command;
 const current=JSON.parse(storage.get('cp_live'));
 assert.equal(current.index,1);
 assert.equal(current.slides[1].text,'Ready verse');
});

test('paired remote browses and presents decks, jumps to a slide or spoken reference, and resumes from logo',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext(fs.readFileSync('js/remote-operator.js','utf8'),context);
 const run=source=>vm.runInContext(source,context),read=()=>JSON.parse(storage.get('cp_live'));
 run(`service=[{id:'opening',title:'Opening words',type:'text',slides:[{text:'Welcome',label:'Welcome'},{text:'Good morning',label:'Greeting'}]}]; LS.set(K.plans,{'Evening service':service});`);
 const decks=await run(`window.KOGGRemoteOperator.execute('deck-list','evening',0)`);
 assert.equal(decks.total,1);assert.equal(decks.decks[0].type,'Saved service');
 await run(`window.KOGGRemoteOperator.execute('select-deck',${JSON.stringify(decks.decks[0].id)})`);
 assert.equal(read().slides[0].text,'Welcome');
 await run(`window.KOGGRemoteOperator.execute('jump','slide two')`);assert.equal(read().index,1);
 await run(`window.KOGGRemoteOperator.execute('logo')`);assert.equal(read().mode,'logo');
 await run(`window.KOGGRemoteOperator.execute('resume')`);assert.equal(read().mode,'normal');assert.equal(read().index,1);
 await run(`window.KOGGRemoteOperator.execute('jump','John chapter three verse sixteen')`);
 assert.equal(read().title,'John 3:16');
 await assert.rejects(run(`window.KOGGRemoteOperator.execute('jump','John 999:999')`),/valid reference/);
 assert.equal(read().title,'John 3:16');
 run(`LS.set(K.plans,{})`);
 await assert.rejects(run(`window.KOGGRemoteOperator.execute('select-deck',${JSON.stringify(decks.decks[0].id)})`),/no longer available/);
});


test('Windows presenter never advertises its private host as an OBS bridge',async()=>{
 const {context,elements}=boot();await new Promise(resolve=>setImmediate(resolve));
 Object.assign(context.location,{hostname:'127.0.0.1',protocol:'http:',port:'8768',href:'http://127.0.0.1:8768/index.html'});
 context.window.KOGGStreamDeck.load();elements.get('methodBrowser').click();assert.match(elements.get('obsUrl').value,/^http:\/\/127\.0\.0\.1:8766\//);
 Object.assign(context.location,{port:'8766',href:'http://127.0.0.1:8766/index.html'});
 context.window.KOGGStreamDeck.load();elements.get('methodBrowser').click();assert.match(elements.get('obsUrl').value,/^http:\/\/127\.0\.0\.1:8766\//);
});


test('Base restart clears temporary decks and live output while preserving saved work',async()=>{
 const {context,elements,storage,session}=boot();await new Promise(r=>setImmediate(r));let reloads=0,stops=0;context.location.reload=()=>reloads++;context.window.KOGGCloudRemote={stop:()=>stops++,publish(){}};
 vm.runInContext("setWorkMode('base');service=[{id:'keep',title:'Saved queue',slides:[]},{id:'temp',sessionOnly:true,slides:[]}];LS.set(K.service,service)",context);
 storage.set('cp_songs','[{"id":"saved","title":"Saved song","lyrics":"Keep"}]');storage.set('cp_notes_device','saved notes');storage.set('cp_plans','saved plans');
 for(const key of ['cp_notes_session','cp_media_session','cp_stream_session','cp_title_slides_session'])session.set(key,'temporary');
 const before=storage.get('cp_songs');elements.get('btnRestartBase').click();assert.equal(reloads,1);assert.equal(stops,1);assert.equal(storage.get('cp_songs'),before);assert.equal(storage.get('cp_notes_device'),'saved notes');assert.equal(storage.get('cp_plans'),'saved plans');assert.equal(session.has('cp_lyrics_session'),false);assert.equal(session.has('cp_notes_session'),false);assert.equal(session.has('cp_media_session'),false);assert.equal(JSON.parse(storage.get('cp_service')).length,1);assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');assert.deepEqual(JSON.parse(storage.get('cp_live')).slides,[]);
});
test('Base restart cancellation and Local mode leave the workspace untouched',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));let reloads=0;context.location.reload=()=>reloads++;elements.get('btnRestartBase').click();assert.equal(reloads,0);vm.runInContext("setWorkMode('base')",context);context.confirm=()=>false;const before=JSON.stringify([...storage]);elements.get('btnRestartBase').click();assert.equal(reloads,0);assert.equal(JSON.stringify([...storage]),before);
});
test('cancelled lyric load cannot replace the live slide when a late response arrives',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));let finish;context.window.KOGGLyricsSources.lookup=()=>new Promise(r=>finish=r);vm.runInContext("lyricsOnline=[{title:'Pending'}]",context);const before=storage.get('cp_live');const button={dataset:{importLyric:'0'},disabled:false};const loading=elements.get('lyricsOnlineResults').handlers.click[0]({target:{closest:()=>button}});assert.equal(elements.get('lyricsProgress').hidden,false);elements.get('lyricsCancelLoad').click();assert.equal(elements.get('lyricsProgress').hidden,true);finish({title:'Late',lyrics:'Do not show'});await loading;assert.equal(storage.get('cp_live'),before);assert.equal(button.disabled,false);
});
test('Base scripture additions are temporary and excluded from saved service storage',async()=>{
 const {context,elements,storage,session}=boot();await new Promise(r=>setImmediate(r));vm.runInContext("setWorkMode('base')",context);elements.get('btnAddScripture').click();assert.equal(JSON.parse(storage.get('cp_service')).length,0);assert.equal(JSON.parse(session.get('cp_lyrics_session')).service[0].sessionOnly,true);
});


test('Base reading history is temporary and switching back restores Local history',async()=>{
 const {context,storage,session}=boot();await new Promise(r=>setImmediate(r));vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);const saved=storage.get('cp_scripture_history');vm.runInContext("setWorkMode('base');goLiveScripture({bookIdx:18,ch:23,vFrom:1,vTo:1})",context);assert.equal(storage.get('cp_scripture_history'),saved);assert.ok(session.has('cp_scripture_history_session'));vm.runInContext("setWorkMode('local')",context);assert.equal(vm.runInContext('memory[0].r.bookIdx',context),42);
});


test('Bible menu inspects cache without fetching optional text and reports cleared downloads honestly',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 const calls=[],fetch=context.fetch;context.fetch=async file=>{calls.push(file);return fetch(file);};
 context.window.caches={keys:async()=>[]};
 vm.runInContext("LS.set(K.settings,{...LS.get(K.settings,{}),downloadedBibles:[{file:'data/efik-nt.json',name:'ELNT'}]})",context);
 elements.get('extraBiblePanel').hidden=true;await elements.get('btnMoreBibles').handlers.click[0]();
 assert.deepEqual(calls,['data/content-catalog.json']);
 assert.match(elements.get('extraBibleButtons').innerHTML,/Not saved on this device/);
 assert.doesNotMatch(elements.get('extraBibleButtons').innerHTML,/Saved offline/);
 assert.doesNotMatch(html+elements.get('extraBibleButtons').innerHTML,/bible\.com\/versions\/2570|Read ENA/);
 assert.match(elements.get('enaStatus').textContent,/Go online/);
 assert.doesNotMatch(elements.get('extraBibleButtons').innerHTML,/Full Bible located/);
});

test('optional removal preserves the live output and refuses the Bible currently in use',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext("loadBible('data/efik-nt.json');",context);
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);const live=storage.get('cp_live');
 const removed=[];context.window.KOGGBibleDownloads={create:()=>({status:async()=>new Map([['data/efik-nt.json',true]]),remove:async file=>removed.push(file)})};
 elements.get('extraBiblePanel').hidden=true;await elements.get('btnMoreBibles').handlers.click[0]();
 const event={target:{closest:selector=>selector.includes('bible-remove')?{dataset:{bibleRemove:'data/efik-nt.json'}}:null}};
 await elements.get('extraBiblePanel').handlers.click[0](event);assert.equal(removed.length,0);
 await vm.runInContext("loadBible('data/kjv.json')",context);
 await elements.get('extraBiblePanel').handlers.click[0](event);
 assert.deepEqual(removed,['data/efik-nt.json']);assert.equal(storage.get('cp_live'),live);
 assert.ok(!JSON.parse(storage.get('cp_settings')).downloadedBibles.some(b=>b.file==='data/efik-nt.json'));
 assert.equal(elements.get('extraBibleProgress').hidden,true);
});

test('failed optional download releases loading controls and preserves current projection',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 context.window.caches={keys:async()=>[]};elements.get('extraBiblePanel').hidden=true;await elements.get('btnMoreBibles').handlers.click[0]();
 const live=storage.get('cp_live');let fail;
 context.fetch=()=>new Promise((resolve,reject)=>{fail=reject;});
 const button={dataset:{bibleFile:'data/efik-nt.json'}};
 const event={target:{closest:selector=>selector.includes('bible-file')?button:null}};
 const loading=elements.get('extraBiblePanel').handlers.click[0](event);
 assert.equal(elements.get('extraBibleProgress').hidden,false);
 await elements.get('extraBiblePanel').handlers.click[0](event); // duplicate is ignored
 fail(Error('Connection lost'));await loading;
 assert.equal(elements.get('extraBibleProgress').hidden,true);assert.equal(storage.get('cp_live'),live);
 assert.match(elements.get('extraBibleStatus').textContent,/Could not load/);
});


test('lyrics layout changes live without resetting the slide and survives service navigation',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext('openSongEditor('+JSON.stringify({id:'layout-song',title:'Layout song',lyrics:'First stanza\n\nSecond stanza',linesPerSlide:4,displayLayout:'lower'})+');displayLyrics(1)',context);
 assert.equal(elements.get('lyricsDisplayLayout').value,'lower');
 let state=JSON.parse(storage.get('cp_live'));assert.equal(state.index,1);assert.equal(state.lyricsLayout,'lower');
 elements.get('lyricsDisplayLayout').value='transparent';elements.get('lyricsDisplayLayout').handlers.change[0]();
 state=JSON.parse(storage.get('cp_live'));assert.equal(state.index,1);assert.equal(state.lyricsLayout,'transparent');
 vm.runInContext('addLyricsService();presentServiceItems(service)',context);
 state=JSON.parse(storage.get('cp_live'));assert.equal(state.lyricsLayout,'transparent');assert.equal(state.serviceFrames[1].lyricsLayout,'transparent');
 elements.get('lyricsDisplayLayout').value='lower';elements.get('lyricsDisplayLayout').handlers.change[0]();vm.runInContext('advanceLiveSlide(1)',context);
 state=JSON.parse(storage.get('cp_live'));assert.equal(state.lyricsLayout,'lower');assert.equal(state.index,1);
 vm.runInContext("pushLive({mode:'normal',slides:[{text:'Scripture',label:'John 1:1'}],index:0})",context);
 assert.equal(JSON.parse(storage.get('cp_live')).lyricsKey,null);
});


test('Quick Go retains saved lyric layouts and previews reflect the actual lower third',async()=>{
 const {context,elements,storage,openDeck}=boot();await new Promise(r=>setImmediate(r));openDeck('songs');
 const classes=new Set();elements.get('lyricsLiveText').classList={toggle(k,on){on?classes.add(k):classes.delete(k);},contains:k=>classes.has(k)};
 const song={id:'quick-layout',title:'Quick layout',lyrics:'One line',displayLayout:'transparent',linesPerSlide:4};
 vm.runInContext('quickGoLive({type:"song",song:'+JSON.stringify(song)+'})',context);
 let state=JSON.parse(storage.get('cp_live'));assert.equal(state.lyricsLayout,'transparent');assert.ok(state.lyricsKey);
 assert.equal(elements.get('lyricsLiveText').classList.contains('preview-output-lower'),true);
 assert.equal(elements.get('lyricsLiveText').classList.contains('preview-output-transparent'),true);
 vm.runInContext('pushLive({slides:[{label:"Notice",text:"Full screen"}],index:0})',context);
 assert.equal(elements.get('lyricsLiveText').classList.contains('preview-output-lower'),false);
});

test('toolbar layout updates current output without replacing the slide and follows across decks',async()=>{
 const {context,elements,storage}=boot();
 await new Promise(resolve=>setImmediate(resolve));
 await vm.runInContext("goLiveScripture({bookIdx:0,ch:1,vFrom:1,vTo:1})",context);
 const before=JSON.parse(storage.get('cp_live'));
 const dialog=elements.get('displayLayoutDialog');
 dialog.showModal=()=>{dialog.open=true;};
 dialog.close=()=>{dialog.open=false;};
 elements.get('btnDisplayLayout').click();
 assert.equal(dialog.open,true);
 elements.get('displayLowerTransparent').click();
 assert.equal(dialog.open,true);
 assert.deepEqual(JSON.parse(storage.get('cp_live')),before);
 elements.get('displayApply').click();
 const after=JSON.parse(storage.get('cp_live'));
 assert.equal(dialog.open,true);
 assert.equal(after.outputLayout,'lower-transparent');
 assert.deepEqual(after.slides,before.slides);
 assert.equal(after.index,before.index);
 vm.runInContext("pushLive({slides:[{label:'Notice',text:'Next deck'}],notesKey:'note',index:0})",context);
 assert.equal(JSON.parse(storage.get('cp_live')).outputLayout,'lower-transparent');
 elements.get('displayUseSlide').click();elements.get('displayApply').click();
 assert.equal(JSON.parse(storage.get('cp_live')).outputLayout,null);
 assert.equal(dialog.open,true,'Use slide settings keeps the layout inspector available');
 elements.get('displayUseSlide').click();elements.get('displayApply').click();
 assert.equal(dialog.open,true,'selecting slide settings again keeps the dialog open');
 elements.get('btnCloseDisplayLayout').click();
 assert.equal(dialog.open,false);
});

test('changing translation updates only visible Scripture and never replaces a blank, logo or song',async()=>{
 const {elements,context,storage}=boot();
 const tick=()=>new Promise(r=>setImmediate(r));
 await tick();
 const switchTo=async file=>{
  const select=elements.get('translationSelect');
  select.value=file;select.handlers.change[0]();await tick();
  assert.equal(vm.runInContext('loadedBibleFile',context),file);
 };
 vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 await switchTo('data/bsb.json');
 assert.equal(JSON.parse(storage.get('cp_live')).scripture.translation,'data/bsb.json');
 for(const mode of ['blank','logo','normal']){
  if(mode==='normal')vm.runInContext("pushLive({mode:'normal',title:'Offering',slides:[{label:'Song',text:'A hymn'}],index:0})",context);
  else vm.runInContext("pushLive({mode:'"+mode+"'})",context);
  const before=storage.get('cp_live');
  await switchTo(mode==='logo'?'data/bsb.json':'data/kjv.json');
  assert.equal(storage.get('cp_live'),before);
 }
 assert.equal(elements.get('btnBookmarkScripture').disabled,true);
});

test('changing a search clears old clickable results and Escape cancels pending searches',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));
 const timers=new Set();
 context.setTimeout=fn=>{timers.add(fn);return fn;};
 context.clearTimeout=fn=>timers.delete(fn);
 for(const [id,results,render] of [['quickGo','quickGoResults','renderQuickResults'],['bibleSearch','bibleResults','renderBibleSearch']]){
  const field=elements.get(id),list=elements.get(results);
  field.value='God so loved';vm.runInContext(render+'()',context);
  assert.equal(list.hidden,false);
  field.value='shepherd';field.handlers.input[0]({});
  assert.equal(list.hidden,true);assert.equal(list.innerHTML,'');
  assert.equal(timers.size,1);
  field.handlers.keydown[0]({key:'Escape',preventDefault(){}});
  assert.equal(timers.size,0);
 }
 const before=storage.get('cp_live');
 elements.get('quickGoResults').handlers.click[0]({target:{closest:()=>({dataset:{i:'0'}})}});
 assert.equal(storage.get('cp_live'),before);
});

test('Esc dismisses screen and Bible menus without resuming a blanked presentation',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));
 vm.runInContext("pushLive({mode:'blank'})",context);
 const before=storage.get('cp_live');
 elements.get('startGate').hidden=true;
 for(const id of ['screenPicker','extraBiblePanel']){
  elements.get(id).hidden=false;
  vm.runInContext("handleOperatorKeydown({key:'Escape',target:{tagName:'BODY'},preventDefault(){}})",context);
  assert.equal(elements.get(id).hidden,true);
  assert.equal(storage.get('cp_live'),before);
 }
});

test('unavailable secondary screens do not overwrite a working placement or open another output',async()=>{
 const {elements,context,storage}=boot();await new Promise(r=>setImmediate(r));
 const screen={left:0,top:0,width:1024,height:720};
 context.window.getScreenDetails=async()=>({currentScreen:screen,screens:[screen]});
 const before=storage.get('cp_settings');
 await elements.get('btnAllScreens').handlers.click[0]();
 assert.equal(storage.get('cp_settings'),before);
 assert.match(elements.get('outputStatus').textContent,/No secondary screens/);
});

test('ambiguous Quick jump preserves the typed verse and requires a book and Enter before projection',async()=>{
 const {elements,storage}=boot();await new Promise(r=>setImmediate(r));
 const input=elements.get('bookSearch'),before=storage.get('cp_live');
 const enter=()=>input.handlers.keydown[0]({key:'Enter',preventDefault(){}});
 input.value='Jo 3:16';input.handlers.input[0]({inputType:'insertText'});enter();
 const menu=elements.get('quickBookSug');
 assert.equal(menu.hidden,false);
 assert.match(menu.innerHTML,/John/);
 assert.equal(storage.get('cp_live'),before);
 menu.handlers.click[0]({target:{closest:()=>({dataset:{s:'42'}})}});
 assert.equal(input.value,'John 3:16');
 assert.equal(storage.get('cp_live'),before);
 enter();
 assert.equal(JSON.parse(storage.get('cp_live')).slides[0].label,'John 3:16');
});

test('a pin can be removed while a different passage is on air without changing output or history',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 const run=code=>vm.runInContext(code,context);
 run('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})');elements.get('btnBookmarkScripture').click();
 run('goLiveScripture({bookIdx:44,ch:8,vFrom:28,vTo:28})');
 const current=storage.get('cp_live'),history=storage.get('cp_scripture_history');
 assert.match(elements.get('bookmarkChips').innerHTML,/Unpin John 3:16/);
 elements.get('bookmarkChips').handlers.click[0]({target:{closest:key=>key==='button[data-unpin]'?{dataset:{unpin:'0'}}:null}});
 assert.equal(storage.get('cp_scripture_bookmarks'),'[]');assert.equal(storage.get('cp_live'),current);
 assert.equal(storage.get('cp_scripture_history'),history);
});
test('online editions are listed without fetching their text and opened editions only appear once',async()=>{
 const {context,elements}=boot();await new Promise(r=>setImmediate(r));
 const files=[],fetch=context.fetch;context.fetch=file=>{files.push(file);return fetch(file);};context.navigator.onLine=true;
 await vm.runInContext('loadFreeEditions()',context);
 assert.deepEqual(files,['data/content-catalog.json']);
 assert.equal(elements.get('freeVersionsGroup').options.length,15);
 await vm.runInContext("loadBible('data/web.json')",context);
 assert.equal(elements.get('translationSelect').options.filter(o=>o.value==='data/web.json').length,1);
 context.navigator.onLine=false;vm.runInContext('renderFreeEditions()',context);
 assert.equal(elements.get('freeVersionsGroup').hidden,true);assert.equal(elements.get('translationSelect').value,'data/web.json');
});
test('live microphone requires whole commands and complete references without falling back to verse one',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));
 const speak=words=>vm.runInContext('processVoice('+JSON.stringify(words)+')',context);
 for(const [words,title] of [['show John chapter three verse sixteen','John 3:16'],['First Corinthians thirteen four through eight','1 Corinthians 13:4-8'],['Psalm twenty-three verse one','Psalms 23:1'],['Romans eight twenty-eight','Romans 8:28'],['John three sixteen to eighteen','John 3:16-18']]){
  speak(words);assert.equal(JSON.parse(storage.get('cp_live')).title,title);
 }
 const before=storage.get('cp_live');
 for(const phrase of ['John three ninety-nine','That was our next speaker','Welcome back everyone','Please hide the microphone','black and white','the logo looks good','John 3:0']){speak(phrase);assert.equal(storage.get('cp_live'),before);}
 speak('blank');speak('blank');assert.equal(JSON.parse(storage.get('cp_live')).mode,'blank');
 speak('resume');assert.equal(JSON.parse(storage.get('cp_live')).mode,'normal');
});

test('ENA availability adds a connected option only after a positive response without switching the live edition',async()=>{
 const {context,elements,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 const old=storage.get('cp_live'),edition=elements.get('translationSelect').value;
 context.navigator.onLine=true;
 for(const available of [false,true]){
  context.fetch=async url=>{assert.match(url,/edition=ENA&availability=1$/);return {ok:true,json:async()=>({available})};};
  await vm.runInContext('checkEnaAccess()',context);
  assert.equal(elements.get('translationSelect').options.some(o=>o.value==='api:ENA'),available);
  assert.equal(elements.get('translationSelect').value,edition);assert.equal(storage.get('cp_live'),old);
 }
});
test('theme reference edits preview separately, apply, reload, duplicate and revert',async()=>{
 const {elements,storage,openDeck}=boot();await new Promise(r=>setImmediate(r));openDeck('themes');
 const set=(id,v)=>{const el=elements.get(id);el.value=v;el.handlers.input.forEach(f=>f());};
 const old=storage.get('cp_live');
 set('themeReferenceSize','4');set('themeReferenceEdge','top');set('themeReferenceAlign','right');
 set('themeReferenceColor','#ffcc00');set('themeVersionColor','#008877');set('themeScale','85');
 assert.equal(storage.get('cp_live'),old);elements.get('btnApplyTheme').click();
 const theme=JSON.parse(storage.get('cp_themes')).find(t=>t.id===elements.get('themeSelect').value);
 assert.equal(theme.referenceSize,4);assert.equal(theme.referenceEdge,'top');assert.equal(theme.referenceAlign,'right');
 assert.equal(theme.referenceColor,'#ffcc00');assert.equal(theme.versionColor,'#008877');assert.equal(theme.fontScale,.85);
 const applied=storage.get('cp_live');elements.get('btnDuplicateTheme').click();
 assert.notEqual(elements.get('themeSelect').value,theme.id);
 set('themeReferenceAlign','left');elements.get('btnRevertTheme').click();assert.equal(elements.get('themeReferenceAlign').value,'right');
 assert.equal(storage.get('cp_live'),applied);
});

test('shortcut choices are independent of the full picker, preserve live output and allow a one-session override',async()=>{
 const {context,elements,session,storage}=boot();await new Promise(r=>setImmediate(r));
 await vm.runInContext('goLiveScripture({bookIdx:42,ch:3,vFrom:16,vTo:16})',context);
 const before=storage.get('cp_live'),choices=elements.get('translationSelect').options.map(o=>o.value);
 const row=elements.get('versionChips'),click=id=>elements.get(id).click();
 const choose=value=>elements.get('shortcutChoices').handlers.change[0]({target:{type:'checkbox',checked:true,value}});
 click('editShortcuts');click('clearShortcuts');choose('api:NIV');choose('data/kjv.json');
 elements.get('shortcutScope').value='device';click('applyShortcuts');
 assert.equal((row.innerHTML.match(/data-val=/g)||[]).length,2);
 assert.ok(row.innerHTML.indexOf('api:NIV')<row.innerHTML.indexOf('data/kjv.json'));
 click('editShortcuts');click('clearShortcuts');click('cancelShortcuts');
 assert.equal((row.innerHTML.match(/data-val=/g)||[]).length,2);
 click('editShortcuts');elements.get('shortcutScope').value='session';click('clearShortcuts');click('applyShortcuts');
 assert.equal(row.hidden,true);assert.equal(storage.get('cp_live'),before);
 assert.deepEqual(elements.get('translationSelect').options.map(o=>o.value),choices);
 session.clear();vm.runInContext('renderVersionChips()',context);
 assert.equal(row.hidden,false);assert.equal((row.innerHTML.match(/data-val=/g)||[]).length,2);
 click('editShortcuts');click('defaultShortcuts');click('applyShortcuts');assert.match(row.innerHTML,/data\/bsb.json/);
 assert.equal(storage.has('cp_bible_shortcuts'),false);
});
test('accent and partial book suggestions always wait for an explicit choice',async()=>{
 const {context,storage,elements}=boot();await new Promise(r=>setImmediate(r));
 const before=storage.get('cp_live');
 const cases=[
  ['Please turn your Bibles to the book of John, chapter tree, verse number sixteen','John 3:16'],
  ['some chapter twenty three verse won','Psalms 23:1'],
  ['romance chapter ate versus twenty eight','Romans 8:28'],
  ['First Corinthians chapter thirteen from verse four to verse eight','1 Corinthians 13:4-8'],
  ['jon chapter tree verse six teen','John 3:16'],
  ['fast John chapter won verse nine','1 John 1:9'],
  ['Joh three sixteen','John 3:16'],
  ['John chapter chapter three verse verse sixteen','John 3:16']
 ];
 for(const [phrase,label] of cases){
  vm.runInContext('handleSpeech("control",'+JSON.stringify(phrase)+')',context);
  assert.equal(storage.get('cp_live'),before,phrase);
  const box=elements.get('voiceChoices');
  assert.equal(box.hidden,false,phrase);
  assert.equal(box.children[1].textContent,'Go live · '+label,phrase);
  box.children.at(-1).click();
 }
 for(const phrase of ['next speaker please','go on to the next verse','some chapter two verse ninety nine','blank canvas','show john zero verse one']){
  vm.runInContext('handleSpeech("control",'+JSON.stringify(phrase)+')',context);
  assert.equal(storage.get('cp_live'),before,phrase);
 }
});
test('voice alternatives for a paired phone remain private until confirmed',async()=>{
 const {context,storage}=boot();await new Promise(r=>setImmediate(r));
 const before=storage.get('cp_live');
 vm.runInContext(fs.readFileSync('js/remote-operator.js','utf8'),context);
 const response=await vm.runInContext('window.KOGGRemoteOperator.execute("quick-speech",["romance chapter ate versus twenty eight","john chapter tree verse sixteen"])',context);
 assert.deepEqual(Array.from(response.results,x=>x.label),['Romans 8:28','John 3:16']);
 assert.equal(storage.get('cp_live'),before);
});
test('a low confidence recognizer result leaves an exact verse for review',async()=>{
 const sessions=[];class Recognition{constructor(){sessions.push(this);}start(){}abort(){}}
 const {storage,elements}=boot({recognition:Recognition});await new Promise(r=>setImmediate(r));
 const before=storage.get('cp_live');
 elements.get('btnVoiceJump').click();
 sessions[0].onresult({results:[[{transcript:'John 3:16',confidence:0.4}]]});
 assert.equal(storage.get('cp_live'),before);
 assert.equal(elements.get('voiceChoices').children[1].textContent,'Go live · John 3:16');
});
