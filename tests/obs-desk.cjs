const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const code=fs.readFileSync(require.resolve('../js/obs-desk.js'),'utf8');
function setup(){
 const button={hidden:true};
 let id=0;
 const window={KOGGOBS:{publish:async()=>{}},KOGGMedia:require('../js/media.js'),KOGGStream:require('../js/stream.js'),
  KOGGRemoteOperator:{},KOGGLicensed:{edition:()=>false}};
 const live={mode:'normal',index:0,title:'Room',slides:[{text:'Welcome'},{text:'Closing'}]};
 const context={window,live,$:()=>button,uid:()=>String(++id),loadedBibleFile:'test',service:[],themes:[],LS:{get:()=>({})},K:{},
  serviceFrame:()=>({}),stripStrongs:v=>v,Blob,pushLive:patch=>{context.live={...context.live,...patch};}};
 vm.runInNewContext(code,context);
 const dock=window.KOGGOBSDock;
 const send=(action,value,route=dock.status().route)=>dock.execute({action,value,route},()=>true);
 return {button,dock,context,send};
}
test('OBS only changes live cues independently, rejects stale commands and rejoins the current room',async()=>{
 const {button,dock,context,send}=setup(),initial=dock.status().route;
 await send('route',true);
 assert.equal(button.hidden,false);
 await assert.rejects(send('blank',null,initial),/Output changed/);
 await send('layout','lower-transparent');await send('next');
 await send('blank');assert.equal(dock.output().mode,'blank');
 await send('resume');assert.equal(dock.output().index,1);
 assert.equal(dock.output().outputLayout,'lower-transparent');
 assert.equal(context.live.index,0);assert.equal(context.live.outputLayout,undefined);
 context.pushLive({title:'Next room cue'});
 assert.equal(dock.status().title,'Room');
 button.onclick();assert.equal(dock.output(),null);
 assert.equal(button.hidden,true);assert.equal(dock.status().title,'Next room cue');
 await send('blank');assert.equal(context.live.mode,'blank');
});
test('OBS deck preview stays off air and slow media cannot overtake Blank',async()=>{
 const {dock,context,send}=setup();
 const media={kind:'video',id:'media-example'};
 context.service.push({slides:[{text:'',label:'Clip',media}]});
 await send('route',true);
 const {token}=await send('deck',{index:1,name:'Service'});
 assert.equal(dock.status().title,'Room');
 let release;
 context.window.KOGGAssets={get:()=>new Promise(resolve=>{release=resolve;})};
 const pending=send('take',{index:0,token});
 await send('blank');release(new Blob(['sample']));
 await assert.rejects(pending,/Selection changed/);
 assert.equal(dock.output().mode,'blank');
 context.window.KOGGAssets.get=async()=>new Blob([new Uint8Array(10*1024*1024+1)]);
 await assert.rejects(send('take',{index:0,token}),/10 MB/);
 assert.equal(dock.output().mode,'blank');
 await assert.rejects(send('take',{index:0,token:'stale'}),/Preview/);
 await assert.rejects(send('unknown'),/select a cue/);
});
