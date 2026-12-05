const test=require('node:test'),assert=require('node:assert/strict'),C=require('../js/content.js');
const pack=()=>({format:'kogg-song-pack',version:1,name:'Original church songs',contributor:'Test Church',permission:'Original words; sharing permitted with writer credit.',permissionConfirmed:true,songs:[{title:'Test one',author:'Writer',lyrics:'Shared first line\nOne',source:{name:'Writer',url:'https://example.org/song',credits:'Written by Writer'}}]});
test('song pack retains credits and permission but discards account and script properties',()=>{const raw=pack();raw.secret='token';raw.songs[0].id='private-id';raw.songs[0].source.url='javascript:alert(1)';const result=C.songPack(raw);assert.equal(result.songs[0].source.url,'');assert.match(result.songs[0].source.credits,/Writer/);assert.equal(result.songs[0].source.permission,raw.permission);assert.equal(result.songs[0].id,undefined);assert.equal(result.secret,undefined);});
test('packs require a declared permission and enforce size/count bounds',()=>{for(const mutate of [p=>p.permissionConfirmed=false,p=>p.permission='',p=>p.songs=[],p=>p.songs=Array(201).fill(p.songs[0]),p=>p.songs[0].lyrics='a'.repeat(30001)]){const raw=pack();mutate(raw);assert.throws(()=>C.songPack(raw));}});
test('pack import preserves existing songs and does not confuse shared opening lines',()=>{const raw=pack();raw.songs.push({...raw.songs[0],title:'Test two',lyrics:'Shared first line\nTwo'});let id=0;const first=C.mergeSongPack([],raw,()=>String(++id));assert.equal(first.added,2);const second=C.mergeSongPack(first.songs,raw,()=>String(++id));assert.equal(second.added,0);assert.deepEqual(second.songs,first.songs);});
test('packs preserve manual breaks and differences in slide order',()=>{
 const raw=pack();
 Object.assign(raw.songs[0],{lyrics:'[Verse]\nFirst line\n\n[Chorus]\nSecond line',linesPerSlide:3,order:[1,0,1,9],displayLayout:'lower'});
 const imported=C.songPack(raw);
 assert.equal(imported.songs[0].linesPerSlide,3);
 assert.equal(imported.songs[0].displayLayout,'lower');
 assert.deepEqual(imported.songs[0].order,[1,0,1]);
 assert.equal(C.mergeSongPack([{...imported.songs[0],order:[0,1]}],imported,()=>1).added,1);
 assert.equal(C.mergeSongPack(imported.songs,imported,()=>1).added,0);
});
