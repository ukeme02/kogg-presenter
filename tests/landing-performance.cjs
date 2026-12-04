const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=fs.readFileSync('js/landing.js','utf8');
test('decorative loops pause offscreen and resume before entering view',()=>{let callback,options;const changes=[],element={classList:{toggle:(key,value)=>changes.push([key,value])}};const start=source.indexOf(' // Keep the same visible motion'),end=source.indexOf(' const stageCards=',start);vm.runInNewContext(source.slice(start,end),{window:{IntersectionObserver:true},IntersectionObserver:class{constructor(fn,opts){callback=fn;options=opts}observe(){}},document:{querySelectorAll:()=>[element]}});assert.equal(options.rootMargin,'160px 0px');callback([{target:element,isIntersecting:false}]);callback([{target:element,isIntersecting:true}]);assert.deepEqual(changes,[['motion-offscreen',true],['motion-offscreen',false]]);});

test('the original hero and cards follow the mouse and reset when it leaves',()=>{
 const mock=()=>({events:{},values:new Map(),style:{setProperty(k,v){this.record.values.set(k,v)},removeProperty(k){this.record.values.delete(k)}},classList:{add(){}},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),addEventListener(k,f){this.events[k]=f}});
 const card=mock(),hero=mock();card.style.record=card;hero.style.record=hero;
 const start=source.indexOf(' const stageCards='),end=source.indexOf(' /* The hero runs',start);
 vm.runInNewContext(source.slice(start,end),{motionBlocked:()=>false,window:{matchMedia:()=>({matches:true})},document:{querySelector:()=>hero,querySelectorAll:s=>s.startsWith('.mini-console')?[card]:[]}});
 const pointer={pointerType:'mouse',clientX:80,clientY:20};
 card.events.pointermove(pointer);hero.events.pointermove(pointer);
 assert.equal(card.values.get('--card-x'),'80%');assert.equal(hero.values.get('--glow-y'),'20%');
 assert.notEqual(hero.values.get('--tilt-y'),'0deg');
 card.events.pointerleave();hero.events.pointerleave();
 assert.equal(card.values.get('--card-rx'),'0deg');assert.equal(hero.values.has('--tilt-y'),false);
});
