const test=require('node:test'),assert=require('node:assert/strict'),L=require('../js/lyrics.js');
test('blank lines split slides while headings become labels, not projected text',()=>{
 const song={title:'Example',lyrics:'[Verse 1]\r\nOne\r\nTwo\r\n \r\n[Chorus]\r\nThree\r\nFour\r\n\r\n\r\nFive'};
 assert.deepEqual(L.slides(song),[{label:'Example — Verse 1',text:'One\nTwo'},{label:'Example — Chorus',text:'Three\nFour'},{label:'Example',text:'Five'}]);
 assert.deepEqual(L.parse('[Empty]\n\n'),[]);
});
test('song order reuses sections without copying the chorus',()=>{
 const song={title:'Example',lyrics:'[Verse]\nOne\n\n[Chorus]\nTwo',order:[0,1,0,1]};
 assert.equal(L.parse(song.lyrics).length,2);assert.equal(L.slides(song).length,4);assert.equal(L.slides(song)[3].text,'Two');
});
test('slide operations preserve text through split, merge, reorder and duplicate',()=>{
 const original=L.parse('[Verse]\nOne\nTwo\nThree\nFour');const split=L.operation(original,0,'split');
 assert.equal(split.length,2);assert.equal(L.operation(split,0,'merge')[0].text,original[0].text);
 assert.equal(L.operation(split,0,'down')[0].text,'Three\nFour');assert.equal(L.operation(split,1,'up')[0].text,'Three\nFour');
 assert.equal(L.operation(split,0,'duplicate').length,3);assert.equal(L.operation(split,0,'delete').length,1);
 assert.equal(L.splitLines(L.parse('1\n2\n3\n4\n5'),4).length,2);
});
test('duplicate detection recognises edited punctuation and identical lyrics',()=>{
 assert.ok(L.duplicate([{id:'a',title:'Amazing Grace!',author:'Newton',lyrics:'old'}],{title:'Amazing Grace',author:'Newton',lyrics:'new'}));
 assert.ok(L.duplicate([{id:'a',title:'A',lyrics:'same'}],{title:'B',lyrics:'same'}));
});
test('online records require plain lyrics and retain provenance',()=>{
 assert.equal(L.fromRecord({id:1,trackName:'No words',plainLyrics:null}),null);
 assert.equal(L.fromRecord({id:'bad',trackName:'Bad',plainLyrics:'Text'}),null);
 assert.equal(L.fromRecord({id:123,trackName:'Title',artistName:'Artist',plainLyrics:'Lines'}).source.name,'LRCLIB');
});
test('SongSelect-style text import keeps credits outside projected lyrics',()=>{
 const song=L.importText('My song\n=======\n\nVerse 1\nFirst\nSecond\n\nChorus\nThird\n\nCCLI Song #123\nWriter Name\nCopyright Example');
 assert.equal(song.title,'My song');assert.equal(L.parse(song.lyrics)[0].section,'Verse 1');assert.doesNotMatch(song.lyrics,/CCLI|Copyright/);assert.match(song.source.credits,/Writer Name/);
});

test('isolated section headings label the next block, and order metadata survives sync merging',()=>{
 assert.deepEqual(L.parse('[Chorus]\n\nSing together'),[{section:'Chorus',text:'Sing together'}]);
 const lib=require('../js/library.js'),song={id:'song',title:'Test',lyrics:'A\n\nB',order:[0,1,0],source:{name:'Import',credits:'Writer'}};
 assert.equal(lib.validate({songs:[song]}).songs[0].order.length,3);
 assert.deepEqual(lib.merge({}, {songs:[song]}, {}).songs[0].order,[0,1,0]);
 assert.throws(()=>lib.validate({songs:[{...song,order:['bad']}]}),/Invalid songs/);
});
test('preparation caps every long stanza, preserves headings, and expands repeated song order',()=>{
 const verse=Array.from({length:11},(_,i)=>'Verse line '+i).join('\n'),chorus='One\nTwo\nThree';
 const song=L.prepare({title:'Test',lyrics:'[Verse 1]\n'+verse+'\n\n[Chorus]\n'+chorus,order:[0,1,0]},4),sections=L.parse(song.lyrics);
 assert.equal(sections.length,4);assert.ok(sections.every(s=>s.text.split('\n').length<=4));assert.deepEqual(song.order,[0,1,2,3,0,1,2]);assert.equal(sections[2].section,'Verse 1');assert.equal(sections.slice(0,3).map(s=>s.text).join('\n'),verse);
});
test('splitting rejects invalid counts and wraps long paragraphs without losing words',()=>{
 for(const n of [0,-1,NaN,Infinity,1.5,13])assert.throws(()=>L.splitLines([{text:'Text'}],n));
 const original=Array.from({length:130},(_,i)=>'word'+i).join(' '),parts=L.splitLines([{section:'Verse',text:original}],3);
 assert.ok(parts.length>3);assert.ok(parts.every(s=>s.text.split('\n').length<=3));assert.equal(parts.map(s=>s.text).join(' ').replace(/\s+/g,' '),original);
});

test('smart split balances short tails and respects stanza order and repeated sections',()=>{
 const song={title:'Example',lyrics:'[Verse 1]\nFirst line\nSecond line.\nThird line\nFourth line\nFifth line\n\n[Chorus]\nRefrain',order:[0,1,0]};
 const prepared=L.prepare(song,4,{smart:true}),sections=L.parse(prepared.lyrics);
 assert.deepEqual(sections.map(s=>s.text),['First line\nSecond line.','Third line\nFourth line\nFifth line','Refrain']);
 assert.deepEqual(prepared.order,[0,1,2,0,1]);
 const paragraph=Array(46).fill('long lyric phrase').join(' ');
 const wrapped=L.splitLines([{section:'Verse',text:paragraph}],3,{smart:true});
 assert.ok(wrapped.every(s=>s.text.split('\n').length<=3));
 assert.equal(wrapped.map(s=>s.text).join(' ').replace(/\s+/g,' '),paragraph);
});
test('parsing no longer invents chorus labels or hidden slide breaks',()=>{
 const raw=Array(11).fill('Repeated line').join('\n');assert.equal(L.parse(raw).length,1);assert.equal(L.parse(raw)[0].section,'');assert.equal(L.parse('Verse 1\nA\nChorus\nB')[1].section,'Chorus');
});
test('timestamp-only records become plain lyric lines and instrumental results stay excluded',()=>{
 const song=L.fromRecord({id:7,trackName:'Fixture',syncedLyrics:'[ar:Writer]\n[00:01.00]First\n[00:02.00]Second'});assert.equal(song.lyrics,'First\nSecond');assert.equal(L.fromRecord({id:8,trackName:'Instrumental',instrumental:true,plainLyrics:'Metadata'}),null);
});


test('lyrics display choices survive preparation and library round trips; older songs default to full screen',()=>{
 const lib=require('../js/library.js');
 for(const displayLayout of ['full','lower','transparent']){
  const song={id:'layout',title:'Layout',lyrics:'First\nSecond\nThird',displayLayout};
  const prepared=L.prepare(song,2),saved=lib.validate(JSON.parse(JSON.stringify({songs:[prepared]})));
  assert.equal(saved.songs[0].displayLayout,displayLayout);assert.equal(L.layout(saved.songs[0].displayLayout),displayLayout);
 }
 assert.equal(L.layout(undefined),'full');assert.equal(L.layout('invalid'),'full');
});
