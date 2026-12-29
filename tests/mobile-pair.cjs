const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');

async function pairedPhone(onLeave){
 const nodes={options:{showModal(){}},preferences:{},out:{},disconnect:{},linkStatus:{}};
 const sent=[],timeouts=new Set();
 let receive,closed=false;
 const ctx={
  crypto,location:{hash:'#pair='+encodeURIComponent(JSON.stringify({until:Date.now()+60000}))},
  history:{replaceState(){}},document:{getElementById:id=>nodes[id]},addEventListener(){},
  setTimeout(fn){timeouts.add(fn);return fn;},clearTimeout(fn){timeouts.delete(fn);},
  setInterval(){return 1;},clearInterval(){},
  KOGGCloudTransport:{async connect(pair,handler){
   receive=handler;
   return {async send(packet){sent.push(packet);if(packet.kind==='leave'&&onLeave)await onLeave();},close(){closed=true;}};
  }}
 };
 ctx.window=ctx;
 vm.runInNewContext(fs.readFileSync('mobile/pair.js','utf8'),ctx);
 await new Promise(r=>setImmediate(r));
 const reply=(kind,order)=>receive({from:'tv',to:sent[0].from,link:'current',kind,order});
 reply('welcome');reply('ready');
 assert.equal(nodes.out.textContent,'TV linked');
 return {show:ctx.KOGGTV.show,reply,timeouts,nodes,closed:()=>closed};
}

test('TV acknowledges only the latest frame and cancels its timeout',async()=>{
 const p=await pairedPhone();
 p.show({text:'First'});p.show(null);
 assert.equal(p.timeouts.size,1);
 p.reply('ack',1);assert.equal(p.timeouts.size,1);
 p.reply('ack',2);assert.equal(p.timeouts.size,0);
 assert.equal(p.closed(),false);
});

test('disconnect retires pending TV confirmations before pairing again',async()=>{
 const p=await pairedPhone();
 p.show({text:'First'});assert.equal(p.timeouts.size,1);
 await p.nodes.disconnect.onclick();
 assert.equal(p.closed(),true);assert.equal(p.timeouts.size,0);
 assert.equal(p.nodes.out.textContent,'Display');
});

test('phone retires controls at once but keeps the channel until leave is sent',async()=>{
 let complete;
 const p=await pairedPhone(()=>new Promise(resolve=>{complete=resolve;}));
 const wait=p.nodes.disconnect.onclick();
 assert.equal(p.nodes.out.textContent,'Display');
 assert.equal(p.closed(),false);
 complete();await wait;
 assert.equal(p.closed(),true);assert.equal(p.timeouts.size,0);
});

test('disconnect still closes a stalled transport after its deadline',async()=>{
 const p=await pairedPhone(()=>new Promise(()=>{}));
 p.nodes.disconnect.onclick();
 const [expire]=p.timeouts;expire();
 assert.equal(p.closed(),true);assert.equal(p.timeouts.size,0);
});

test('a missing confirmation still ends the session and alerts the operator',async()=>{
 const p=await pairedPhone();
 p.show(null);
 const [expire]=p.timeouts;expire();
 assert.equal(p.closed(),true);
 assert.match(p.nodes.linkStatus.textContent,/No confirmation/);
});
