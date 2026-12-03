const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const {speechIntent} = require('../js/remote-tools.js');

test('remote speech recognises explicit controls and preserves the requested deck or passage', () => {
 assert.deepEqual(speechIntent('Next slide.'), {action:'next'});
 assert.deepEqual(speechIntent('Find deck Amazing Grace'), {action:'deck-list',value:'amazing grace'});
 assert.deepEqual(speechIntent('John three sixteen'), {action:'jump',value:'john three sixteen'});
 assert.equal(speechIntent('That was our next speaker'), null);
});

test('one mic tap accepts one result and losing connection aborts listening', () => {
 const elements = new Map(), recognizers = [], commands = [];
 const node = id => {
  if(!elements.has(id))elements.set(id,{
   events:{},dataset:{},value:'',querySelectorAll:()=>[],replaceChildren(){},setAttribute(){},
   addEventListener(name,handler){this.events[name]=handler;}
  });
  return elements.get(id);
 };
 class Recognition {
  constructor(){recognizers.push(this);}
  start(){this.onstart();}
  abort(){this.aborted=true;}
 }
 const window = {
  SpeechRecognition:Recognition,navigator:{language:'en-NG'},document:{getElementById:node,querySelectorAll:()=>[],addEventListener(){}},
  setTimeout:()=>1,clearTimeout(){},addEventListener(){}
 };
 vm.runInNewContext(fs.readFileSync('js/remote-tools.js','utf8'),{window});
 const controls=window.KOGGRemoteTools.create({badge:'CONNECTED',send:async(...args)=>{commands.push(args);return true;}});
 const state={mode:'normal',total:3,index:0,extended:true,revision:1};
 const result=Object.assign([{transcript:'Next slide'}],{isFinal:true});
 controls.render(state,{active:true,pending:false});
 node('remoteSpeak').events.click();
 const first=recognizers[0];
 assert.equal(first.continuous,false);
 first.onresult({results:[result]});
 first.onresult({results:[result]});
 assert.equal(first.aborted,true);
 assert.deepEqual(commands,[['next',undefined,undefined]]);
 node('remoteSpeak').events.click();
 const second=recognizers[1];
 controls.render(state,{active:false,pending:false});
 second.onresult({results:[result]});
 assert.equal(second.aborted,true);
 assert.equal(commands.length,1);
});
