const test=require('node:test'),assert=require('node:assert/strict'),{createOperator,createPhone}=require('../js/cloud-remote-session.js');
const settle=()=>new Promise(r=>setImmediate(r));
function fixture(extended=false,workspace=false){
 let time=100000,pair,live={mode:'normal',index:0,total:3,label:'First',text:'One'},slides=['One','Two','Three'],executions=0,delay=null;
 const timers=[],clients=[],packets=[],phoneStatus=[],operatorStatus=[],states=[],auth=[];
 const setTimer=(fn,ms)=>{const t={fn,ms};timers.push(t);return t;},clearTimer=t=>{if(t)t.cancelled=true;};
 const transport={createPair:()=>({topic:'test-session',expiresAt:time+100000}),async connect(pair,receive,status){const c={receive,status,closed:false,async send(packet){if(c.closed)throw Error('closed');packets.push(packet);await Promise.all(clients.filter(x=>x!==c&&!x.closed).map(x=>x.receive(packet)));},close(){c.closed=true;status('closed');}};clients.push(c);status('SUBSCRIBED');return c;}};
 const catalogs=[];
 const operator=createOperator({transport,extended,workspace,now:()=>time,setTimer,clearTimer,snapshot:()=>({...live}),currentSlides:()=>slides,async execute(action,value,offset){executions++;if(delay)await delay;if(action==='next')live={...live,index:live.index+1,text:'Two'};if(action==='previous')live={...live,index:live.index-1};if(action==='blank')live={...live,mode:'blank'};if(action==='resume')live={...live,mode:'normal'};if(action==='select-deck'||action==='jump')live={...live,label:value};if(action==='deck-list')return {decks:[{id:'song:g',title:value}],offset,total:20};if(action==='quick-find')return {kind:'quick',query:value,results:[]};},onLink:p=>pair=p,onStatus:s=>operatorStatus.push(s)});
 let phone;async function connect(){await operator.start();phone=createPhone({pair,transport,now:()=>time,setTimer,clearTimer,uuid:()=>crypto.randomUUID(),onStatus:s=>phoneStatus.push(s),onState:(state,flags)=>states.push({state,...flags}),onCatalog:data=>catalogs.push(data),onForget:()=>auth.push('forgot')});await phone.start();await settle();return phone;}
 return {operator,connect,get phone(){return phone},clients,packets,timers,states,phoneStatus,operatorStatus,auth,catalogs,get count(){return executions},get live(){return live},setDelay:p=>delay=p,advance:n=>time+=n,setLive:x=>live={...live,...x},replaceDeck:()=>{slides=['One','Different second slide','Three'];}};
}
test('phone follows live state, confirms next and supports explicit blank/resume',async()=>{
 const x=fixture(),phone=await x.connect();assert.equal(x.states.at(-1).active,true);assert.match(x.operatorStatus.at(-1),/Phone connected/);
 assert.equal(await phone.command('next'),true);assert.equal(x.live.index,1);assert.equal(x.states.at(-1).state.index,1);assert.equal(x.states.at(-1).pending,false);
 await phone.command('blank');assert.equal(x.live.mode,'blank');assert.equal(await phone.command('next'),false);await phone.command('resume');assert.equal(x.live.mode,'normal');phone.disconnect();x.operator.stop();
});
test('catalog requests are read-only, and the paired phone can present a selected deck or reference',async()=>{
 const x=fixture(true),phone=await x.connect();
 assert.equal(x.states.at(-1).state.extended,true);
 x.setLive({text:'A newer slide on the laptop'});
 assert.equal(await phone.command('deck-list','Grace',10),true);
 assert.deepEqual(x.catalogs,[{decks:[{id:'song:g',title:'Grace'}],offset:10,total:20}]);
 assert.equal(x.live.text,'A newer slide on the laptop');
 phone.wake();await settle();
 assert.equal(await phone.command('select-deck','song:g'),true);
 assert.equal(x.live.label,'song:g');
 assert.equal(await phone.command('jump','John 3:16'),true);
 assert.equal(x.live.label,'John 3:16');
 assert.equal(await phone.command('jump','x'.repeat(101)),false);
 assert.equal(await phone.command('deck-list','',-1),false);
 phone.disconnect();x.operator.stop();
});
test('a basic operator still navigates but never accepts extended commands',async()=>{
 const x=fixture(),phone=await x.connect();
 assert.equal(await phone.command('select-deck','song:g'),false);
 assert.equal(await phone.command('deck-list',''),false);
 assert.equal(x.count,0);
 assert.equal(await phone.command('next'),true);
 phone.disconnect();x.operator.stop();
});
test('Blank interrupts a slow lookup and ignores the cancelled reply',async()=>{
 const x=fixture(true,true),phone=await x.connect();let finish;
 assert.equal(x.states.at(-1).state.workspace,true);
 assert.equal(await phone.command('scripture-verses',{edition:'KJV',book:66,chapter:1}),false);
 assert.equal(await phone.command('lyrics-apply',{token:'long-enough-token',text:'📖'.repeat(4000)}),false);
 x.setDelay(new Promise(resolve=>finish=resolve));
 const search=phone.command('quick-find','Romans 8:28');await settle();
 assert.equal(x.states.at(-1).reading,true);
 x.setDelay(null);
 assert.equal(await phone.command('blank'),true);
 assert.equal(await search,false);
 assert.equal(x.live.mode,'blank');
 finish();await settle();
 assert.deepEqual(x.catalogs,[]);
 phone.disconnect();x.operator.stop();
});
test('asynchronous command is confirmed only after completion and duplicate IDs execute once',async()=>{
 const x=fixture(),phone=await x.connect();let finish;x.setDelay(new Promise(r=>finish=r));const action=phone.command('next');await settle();
 const packet=x.packets.find(p=>p.type==='command');const duplicate=x.clients[0].receive(packet);await settle();assert.equal(x.count,1);assert.equal(x.packets.some(p=>p.type==='ack'),false);assert.equal(x.states.at(-1).pending,true);
 finish();await action;await duplicate;assert.equal(x.count,1);assert.equal(x.live.index,1);assert.equal(x.packets.filter(p=>p.type==='ack').length,2);phone.disconnect();x.operator.stop();
});
test('stale phone commands cannot advance a newer operator selection',async()=>{
 const x=fixture(),phone=await x.connect();x.setLive({text:'A newer laptop selection'});assert.equal(await phone.command('next'),false);assert.equal(x.count,0);assert.match(x.phoneStatus.at(-1),/Output changed/);assert.equal(x.states.at(-1).state.text,'A newer laptop selection');phone.disconnect();x.operator.stop();
});
test('a deck replacement invalidates stale commands when the preview looks identical',async()=>{
 const x=fixture(true),phone=await x.connect();
 x.replaceDeck();
 assert.equal(await phone.command('next'),false);
 assert.equal(x.count,0);
 assert.match(x.phoneStatus.at(-1),/Output changed/);
 assert.equal(x.states.at(-1).state.text,'One');
 assert.equal(await phone.command('next'),true);
 phone.disconnect();x.operator.stop();
});
test('stopping the laptop revokes the phone, cancels waiting and clears remembered pairing',async()=>{
 const x=fixture(),phone=await x.connect();x.operator.stop();await settle();assert.equal(x.states.at(-1).active,false);assert.equal(x.states.at(-1).state,null);assert.ok(x.auth.includes('forgot'));assert.equal(await phone.command('next'),false);assert.equal(x.count,0);
});
test('network interruption disables controls; a restored channel requests fresh state',async()=>{
 const x=fixture(),phone=await x.connect();x.clients[1].status('CHANNEL_ERROR');assert.equal(x.states.at(-1).active,false);assert.equal(await phone.command('next'),false);
 x.setLive({text:'Latest after reconnect'});x.clients[1].status('SUBSCRIBED');await settle();assert.equal(x.states.at(-1).active,true);assert.equal(x.states.at(-1).state.text,'Latest after reconnect');phone.disconnect();x.operator.stop();
});
test('expired guest pairing stops the laptop and phone',async()=>{
 const x=fixture(),phone=await x.connect();
 x.advance(100001);x.timers.find(t=>!t.cancelled&&t.ms===2000).fn();assert.match(x.operatorStatus.at(-1),/expired/);assert.equal(await phone.command('next'),false);
});
test('missing confirmation never retries a command automatically',async()=>{
 const x=fixture(),phone=await x.connect();x.clients[0].send=async p=>{if(p.type!=='ack')return;};const command=phone.command('next');await settle();x.timers.find(t=>!t.cancelled&&t.ms===6000).fn();assert.equal(await command,false);assert.equal(x.count,1);assert.equal(x.states.at(-1).active,false);assert.match(x.phoneStatus.at(-1),/No confirmation/);phone.disconnect();x.operator.stop();
});
test('late completion cannot send an old acknowledgement into a replacement session',async()=>{
 const x=fixture(),phone=await x.connect();let finish;x.setDelay(new Promise(r=>finish=r));const pending=phone.command('next');await settle();x.operator.stop();await settle();const before=x.packets.filter(p=>p.type==='ack').length;finish();await pending;await settle();assert.equal(x.packets.filter(p=>p.type==='ack').length,before);
});


test('repeated wake events keep one heartbeat while a send is stalled and controls still expire',async()=>{
 const x=fixture(),phone=await x.connect();let finish,sends=0;
 x.clients[1].send=()=>{sends++;return new Promise(r=>finish=r);};
 phone.wake();phone.wake();phone.wake();await settle();assert.equal(sends,1);
 assert.equal(x.timers.filter(t=>!t.cancelled&&t.ms===2000).length,2,'one laptop timer and one phone timer');
 x.advance(8000);const tick=x.timers.filter(t=>!t.cancelled&&t.ms===2000).at(-1);tick.cancelled=true;tick.fn();
 assert.equal(x.states.at(-1).active,false);assert.equal(sends,1);assert.equal(await phone.command('next'),false);
 finish();await settle();phone.disconnect();x.operator.stop();
});
test('Stop closes the old connection even when the ended packet never settles',async()=>{
 const x=fixture(),phone=await x.connect();const old=x.clients[0];old.send=()=>new Promise(()=>{});
 x.operator.stop();await settle();assert.equal(old.closed,false);
 x.timers.find(t=>!t.cancelled&&t.ms===1000).fn();assert.equal(old.closed,true);
 assert.equal(x.count,0);phone.stop();
});
test('expiry is enforced on commands even before a throttled heartbeat runs',async()=>{
 const x=fixture(),phone=await x.connect();x.advance(100001);
 await x.clients[0].receive({type:'command',id:'expired-command-123',action:'next',revision:1});
 assert.equal(x.count,0);assert.equal(await phone.command('next'),false);assert.match(x.operatorStatus.at(-1),/expired/);
 phone.stop();x.operator.stop();
});

test('an idle heartbeat confirms the current revision without resending or repainting the slide',async()=>{
 const x=fixture(),phone=await x.connect(),count=x.states.length;
 x.packets.length=0;
 phone.wake();await settle();
 assert.deepEqual(x.packets.map(p=>p.type),['hello','pulse']);
 assert.equal(x.states.length,count);
 x.setLive({text:'New slide from the laptop'});
 phone.wake();await settle();
 assert.equal(x.packets.at(-1).type,'state');
 assert.equal(x.states.at(-1).state.text,'New slide from the laptop');
 phone.disconnect();x.operator.stop();
});

test('bursts of laptop changes send the latest slide and skip intermediate snapshots',async()=>{
 const x=fixture(),phone=await x.connect();
 const original=x.clients[0].send;
 let finish;
 x.clients[0].send=async p=>{if(p.type==='state'&&p.text==='First change')await new Promise(r=>finish=r);await original(p);};
 x.packets.length=0;
 x.setLive({text:'First change'});const sending=x.operator.publish();await settle();
 x.setLive({text:'Intermediate'});x.operator.publish();
 x.setLive({text:'Latest'});x.operator.publish();
 finish();await sending;
 assert.deepEqual(x.packets.map(p=>p.text),['First change','Latest']);
 x.operator.publish();await settle();assert.equal(x.packets.length,2);
 phone.disconnect();x.operator.stop();
});

test('a stalled send cannot hold the command promise past its confirmation deadline',async()=>{
 const x=fixture(),phone=await x.connect();
 x.clients[1].send=()=>new Promise(()=>{});
 const command=phone.command('next');await settle();
 x.timers.find(t=>!t.cancelled&&t.ms===6000).fn();
 assert.equal(await command,false);
 assert.equal(x.states.at(-1).active,false);
 phone.disconnect();x.operator.stop();
});
test('stopping during startup prevents opening a superseded connection',async()=>{
 let finish,connections=0;const operator=createOperator({canStart:()=>new Promise(r=>finish=r),transport:{createPair(){connections++;return {};},connect(){throw Error('must not connect');}},snapshot:()=>({})});
 const pending=operator.start();operator.stop();finish();await pending;assert.equal(connections,0);
});

test('layout commands are validated on the paired workspace and survive blanking',async()=>{
 const x=fixture(true,true),phone=await x.connect();
 assert.equal(await phone.command('layout','lower-transparent'),true);
 assert.equal(x.packets.find(p=>p.action==='layout').value,'lower-transparent');
 assert.equal(await phone.command('layout','invalid'),false);
 assert.equal(await phone.command('definition','untrusted'),false);
 await phone.command('blank');
 assert.equal(await phone.command('layout','full-background'),true);
 assert.equal(x.live.mode,'blank');await phone.command('resume');
 assert.equal(await phone.command('layout','auto'),true);
 phone.disconnect();x.operator.stop();
});

test('paired projector controls allow fullscreen and restore, never arbitrary window operations',async()=>{
 const x=fixture(true,true), phone=await x.connect();
 for(const name of ['fullscreen','restore'])assert.equal(await phone.command('projector',name),true);
 for(const name of ['close','select','all','open',42,null])assert.equal(await phone.command('projector',name),false);
 phone.disconnect();x.operator.stop();
});
