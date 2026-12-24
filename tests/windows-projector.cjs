'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const {createProjector} = require('../desktop/windows/projector.cjs');
const display=(id,x,label='Panel '+id)=>({id,label,internal:id===1,
  bounds:{x,y:0,width:1280,height:800},workArea:{x,y:0,width:1280,height:750}});
const laptop=display(1,0),projector=display(2,-1280,'Sanctuary'),tv=display(3,1280,'Lobby');

function setup(t,list=[laptop,projector]) {
 const home=new EventEmitter(),screen=new EventEmitter(),windows=[],states=[];
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'kogg-display-'));
 const settingsPath=path.join(dir,'projector.json');
 home.isDestroyed=()=>false;home.getBounds=()=>laptop.bounds;
 screen.list=list;screen.getAllDisplays=()=>screen.list;
 screen.getDisplayMatching=({x})=>screen.list.find(d=>x>=d.bounds.x&&x<d.bounds.x+d.bounds.width)||laptop;
 function createWindow(bounds){
  const w=Object.assign(new EventEmitter(),{bounds,webContents:new EventEmitter(),full:false,
   isVisible(){return this.visible;},showInactive(){this.visible=true;},isMinimized:()=>false,
   isDestroyed(){return this.closed;},destroy(){this.closed=true;this.emit('closed');},
   isMaximized:()=>false,isFullScreen(){return this.full;},
   setFullScreen(full){this.full=full;this.emit(full?'enter-full-screen':'leave-full-screen');},
   getBounds(){return this.bounds;},setBounds(b){this.bounds=b;}});
  windows.push(w);return w;
 }
 const launch=()=>createProjector({screen,operator:home,settingsPath,createWindow,onChange:s=>states.push(s)});
 let host=launch();
 t.after(()=>{host.dispose();fs.rmSync(dir,{force:true,recursive:true});});
 return {screen,windows,states,cmd:(...args)=>host.command(...args),restart:()=>{host.dispose();host=launch();},
  async replug(devices){screen.list=devices;screen.emit('display-metrics-changed');await new Promise(done=>setTimeout(done,230));}};
}
test('native Output goes fullscreen on a negative-coordinate monitor, restore and Esc keep one usable window',t=>{
 const {cmd,windows}=setup(t);
 assert.equal(cmd('open').mode,'fullscreen');
 const w=windows[0];w.emit('ready-to-show');assert.ok(w.visible&&w.bounds.x<0);
 const initial=w.bounds;
 assert.equal(cmd('restore').mode,'window');assert.deepEqual(w.bounds,initial);
 assert.equal(cmd('fullscreen').mode,'fullscreen');assert.equal(windows.length,1);
 w.webContents.emit('before-input-event',{preventDefault(){}},{type:'keyDown',key:'Escape'});
 assert.equal(cmd('state').mode,'window');
 w.destroy();assert.equal(cmd('state').mode,'closed');
 assert.equal(cmd('fullscreen').mode,'fullscreen');
});
test('explicit projector preference survives restart, display rearrangement and a changed port',t=>{
 const {cmd,windows,restart,screen}=setup(t,[laptop,tv,projector]);
 cmd('select',2);restart();
 screen.list=[laptop,display(3,-1280,'Lobby'),display(2,1280,'Sanctuary')];
 assert.equal(cmd('open').screens.find(s=>s.active).id,2);
 assert.ok(windows.at(-1).bounds.x>1280);
 restart();screen.list=[laptop,tv,display(4,-1280,'Sanctuary')];
 assert.equal(cmd('open').screens.find(s=>s.active).id,4);
});
test('disconnection, reconnect and a manually restored display never force the operator fullscreen',async t=>{
 const {cmd,windows,replug}=setup(t,[laptop]);
 assert.equal(cmd('open').mode,'window');
 assert.throws(()=>cmd('fullscreen'),/Extend/);
 await replug([laptop,projector]);assert.equal(cmd('state').mode,'fullscreen');
 await replug([laptop]);assert.equal(cmd('state').mode,'window');
 await replug([laptop,projector]);assert.equal(cmd('state').mode,'fullscreen');
 cmd('restore');await replug([laptop,tv]);assert.equal(cmd('state').mode,'window');
 assert.ok(windows.filter(w=>!w.closed).length===1);
 assert.equal(cmd('select',1).mode,'window');
 cmd('close');await replug([laptop,projector]);assert.equal(cmd('state').open,false);
});
test('all secondary windows restore and reopen together and retire without affecting the operator',t=>{
 const {cmd,windows}=setup(t,[laptop,tv,projector]);
 assert.equal(cmd('all').mode,'fullscreen');assert.equal(windows.length,2);
 assert.equal(cmd('restore').mode,'window');assert.ok(windows.every(w=>!w.full));
 assert.equal(cmd('fullscreen').mode,'fullscreen');
 assert.equal(cmd('select',3).screens.filter(d=>d.active).length,1);
 assert.throws(()=>cmd('select',12345),/disconnected/);
 assert.throws(()=>cmd('arbitrary'),/Unknown/);
 assert.equal(cmd('close').open,false);assert.ok(windows.every(w=>w.closed));
});
