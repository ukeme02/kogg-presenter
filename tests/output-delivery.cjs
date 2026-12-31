const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('js/display.js','utf8');
test('the two delivery channels cannot double-render a cue or undo a newer Blank',()=>{
 const shown=[],ctx={render:state=>shown.push(state.title)};
 vm.runInNewContext(source.slice(source.indexOf('const deliveries='),source.indexOf('const channel = (!EMBEDDED')),ctx);
 const send=(title,run,sequence)=>ctx.receiveCue({title,delivery:{run,sequence}});
 send('Song','first',1);send('Song','first',1);
 send('Blank','first',3);send('Late verse','first',2);send('Blank','first',3);
 send('New operator','second',1);
 ctx.receiveCue({title:'Legacy operator'});
 for(let i=0;i<1200;i++){send('Next','second',i+2);send('Duplicate','second',i+2);}
 assert.deepEqual(shown.slice(0,4),['Song','Blank','New operator','Legacy operator']);
 assert.equal(shown.length,1204);assert.ok(!shown.includes('Duplicate'));
});
