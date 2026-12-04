const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const html=fs.readFileSync('landing.html','utf8');
function boot(reduce=false){const nodes=new Map(),all=[],timers=new Map(),observers=[],events={};let serial=0;
 function element(tag='div'){return {tagName:tag.toUpperCase(),attrs:{},dataset:{},events:{},children:[],textContent:'',value:'',open:false,parentElement:null,style:{setProperty(k,v){this[k]=v;}},classList:{values:new Map(),toggle(k,v){this.values.set(k,v)}},setAttribute(k,v){this.attrs[k]=String(v);},getAttribute(k){return this.attrs[k];},addEventListener(t,fn){(this.events[t]??=[]).push(fn);},fire(t,e={}){for(const fn of this.events[t]||[])fn(e);},click(){this.fire('click');},focus(){document.activeElement=this;},contains(n){return n===this||this.focusInside;},replaceChildren(){this.children=[];this.textContent='';},appendChild(n){this.children.push(n);},animate(){return {cancel(){}};}};}
 for(const m of html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*)>/gi)){const e=element(m[1]);for(const a of m[2].matchAll(/([\w-]+)="([^"]*)"/g)){e.attrs[a[1]]=a[2];if(a[1]==='id'){e.id=a[2];nodes.set(a[2],e);}if(a[1].startsWith('data-'))e.dataset[a[1].slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]=a[2];}all.push(e);}
 const query=s=>{const name=s.match(/^\[([^\]]+)\]$/)?.[1];return name?all.filter(e=>name in e.attrs):[]};
 const document={body:{classList:{contains:()=>reduce}},hidden:false,activeElement:null,getElementById:id=>nodes.get(id),querySelectorAll:query,createElement:element,addEventListener:(t,fn)=>{(events[t]??=[]).push(fn)}};
 const window={addEventListener(){},dispatchEvent(){}};
 vm.runInNewContext(fs.readFileSync('js/landing-experience.js','utf8'),{document,window,location:{hash:''},matchMedia:()=>({matches:reduce,addEventListener(){}}),setTimeout:(fn,ms)=>{timers.set(++serial,{fn,ms});return serial},clearTimeout:id=>timers.delete(id),Event:class{},IntersectionObserver:class{constructor(fn){observers.push(fn)}observe(){}}});
 return {nodes,query,timers,observers,document,events};
}
test('service sequence presents each content type and creates real bullet nodes',()=>{const b=boot();const buttons=b.query('[data-service-step]');assert.equal(buttons.length,5);buttons[1].click();assert.match(b.nodes.get('storyText').textContent,/Amazing grace/);buttons[3].click();assert.equal(b.nodes.get('storyDeck').textContent,'Notes');assert.deepEqual(b.nodes.get('storyText').children[0].children.map(n=>n.textContent),['Walk in faith','Serve with love','Carry the light']);buttons[4].fire('keydown',{key:'Home',preventDefault(){}});assert.equal(b.nodes.get('storyDeck').textContent,'Slides');assert.equal(buttons[0].attrs['aria-pressed'],'true');});
test('service autoplay only runs when visible and never replaces a focused selection',()=>{const b=boot();assert.equal(b.timers.size,0);b.observers[0]([{isIntersecting:true}]);assert.equal(b.timers.size,1);b.nodes.get('service-story').focusInside=true;b.nodes.get('service-story').fire('focusin');assert.equal(b.timers.size,0);const reduced=boot(true);reduced.observers[0]([{isIntersecting:true}]);assert.equal(reduced.timers.size,0);});
test('phone navigation updates both outputs and blank/resume retains the selected verse',()=>{const b=boot(),n=id=>b.nodes.get(id);n('phoneNext').click();assert.equal(n('connectionRoomRef').textContent,'Psalm 23:2 · KJV');assert.equal(n('connectionBroadcastText').textContent,n('connectionRoomText').textContent);n('phoneBlank').click();assert.equal(n('connectionRoom').classList.values.get('is-blank'),true);assert.equal(n('connectionBroadcast').classList.values.get('is-blank'),true);assert.equal(n('phoneNext').disabled,true);n('phoneBlank').click();assert.equal(n('phoneReference').textContent,'Psalm 23:2 · KJV');n('connectionReset').click();assert.equal(n('connectionBroadcast').dataset.feed,'lower-transparent');assert.equal(n('phonePrev').disabled,true);});
test('all four layout options and the lower-third inset apply to both previews',()=>{
 const b=boot(),n=id=>b.nodes.get(id),choices=b.query('[data-connection-feed]');
 assert.equal(choices.length,4);
 for(const button of choices){
  const layout=button.dataset.connectionFeed;
  button.click();
  assert.equal(n('connectionRoom').dataset.feed,layout);
  assert.equal(n('connectionBroadcast').dataset.feed,layout);
  assert.equal(n('connectionInset').disabled,layout.startsWith('full-'));
 }
 n('connectionInset').value='14';n('connectionInset').fire('input');
 assert.equal(n('connectionRoom').style['--sample-inset'],'14%');
 assert.equal(n('connectionBroadcast').style['--sample-inset'],'14%');
 assert.equal(n('connectionInsetValue').textContent,'14%');
});
test('deep links reveal their guide and the full tour without changing app state',()=>{const b=boot();const link={getAttribute:()=>'#obs'};b.events.click[0]({target:{closest:()=>link}});assert.equal(b.nodes.get('obs').open,true);link.getAttribute=()=>'#demo';b.events.click[0]({target:{closest:()=>link}});assert.equal(b.nodes.get('fullTour').open,true);});

test('links to grouped sections open their disclosure',()=>{const b=boot(),parent={tagName:'DETAILS',open:false};b.nodes.get('modes').parentElement=parent;const link={getAttribute:()=>'#modes'};b.events.click[0]({target:{closest:()=>link}});assert.equal(parent.open,true);});
