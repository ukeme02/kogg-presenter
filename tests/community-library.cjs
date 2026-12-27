const test=require('node:test');
const assert=require('node:assert/strict');
const community=require('../js/community-library.js');

const metadata={title:'Community fixture',contributor:'Fixture Church',language:'English',
 description:'Example pack for the file validator.',basis:'permission',permission:'Original text may be shared.',
 source:'https://example.org/source',confirmed:true};

test('hymn submissions accept text and keep arranged KOGG JSON lyrics',()=>{
 const single=community.submission('hymns','One hymn\n\nVerse 1\nOne line\n\nChorus\nTwo lines',metadata,true);
 assert.equal(single.pack.songs[0].title,'One hymn');
 assert.match(single.pack.songs[0].lyrics,/\[Chorus\]/);
 assert.equal(single.pack.songs[0].source.url,metadata.source);
 const pack={...single.pack,songs:[{...single.pack.songs[0],order:[1,0],linesPerSlide:4}]};
 const arranged=community.submission('hymns',pack,metadata);
 assert.deepEqual(arranged.pack.songs[0].order,[1,0]);
 assert.throws(()=>community.submission('hymns',pack,{...metadata,confirmed:false}),/Confirm/);
 assert.throws(()=>community.submission('hymns',pack,{...metadata,source:'javascript:alert(1)'}),/complete HTTPS/);
});

test('Bible packs retain empty New Testament slots, canonical offsets and translation credits',()=>{
 const raw=require('../data/efik-nt.json');
 const resource=community.submission('bible',raw,metadata);
 const bible=resource.pack;
 assert.equal(bible.books.length,66);
 assert.equal(bible.books[38].chapters.length,0);
 assert.ok(bible.books[39].chapters[0].length);
 assert.equal(bible.metadata.scope,'NT');
 assert.throws(()=>community.packFile('bible',{...raw,metadata:{scope:'OT'}}),/66 book entries/);
 const downloaded=community.fileFor({...resource,source_url:metadata.source});
 assert.equal(downloaded.community.rights,metadata.permission);
 assert.equal(downloaded.community.source,metadata.source);
});

test('templates preserve edit-ready styles and omit attached image handles',()=>{
 const raw=community.templateFromDeck('Example',{uniform:false,shared:{background:'blue',bgImage:'data:image/png;base64,xyz'},items:[
  {id:'private-id',title:'Welcome',style:{background:'green',bgImageId:'private-image',textColor:'#faff00'}},
  {title:'Closing',style:{background:'custom-url',font:'unrecognised'}},
 ]});
 const saved=community.submission('template',raw,metadata).pack;
 assert.equal(saved.deck.uniform,false);
 assert.deepEqual(saved.deck.items.map(x=>x.title),['Welcome','Closing']);
 assert.equal(saved.deck.items[0].style.background,'green');
 assert.equal(saved.deck.items[0].style.textColor,'#faff00');
 assert.equal(saved.deck.items[1].style.background,'blue');
 assert.doesNotMatch(JSON.stringify(saved),/private-image|private-id|data:image/);
 assert.throws(()=>community.packFile('template',{...raw,version:2}),/KOGG Slides template/);
});

test('resource references accept a supported category and a single UUID',()=>{
 const id='5277b17e-3cbf-40b9-9361-0186262a26ea';
 assert.deepEqual(community.parseReference('bible:'+id),{kind:'bible',id});
 assert.equal(community.parseReference('bible:'+id+':more'),null);
 assert.equal(community.parseReference('media:'+id),null);
 assert.equal(community.parseReference('template:../../etc'),null);
});

test('Studio templates have stable shared references and editable offline styles',async()=>{
 const slides=require('../js/slides.js');
 const decks=community.featured('template');
 assert.equal(decks.length,6);
 assert.equal(new Set(decks.map(row=>row.id)).size,6);
 assert.equal(community.featured('bible').length,0);
 assert.equal(community.featured('all','baptism').length,1);
 for(const deck of decks){
  assert.ok(community.parseReference('template:'+deck.id));
  const copy=await community.load('template',deck.id);
  assert.equal(copy.pack.deck.items.length,deck.item_count);
  const style=copy.pack.deck.shared;
  assert.equal(style.font,slides.fonts[0]);
  assert.ok(slides.backgrounds[style.background]);
  copy.pack.deck.items[0].title='Changed';
  assert.notEqual(deck.pack.deck.items[0].title,'Changed');
 }
});

test('signed-in upload credits use a name or previous credit without exposing account email',()=>{
 const user={email:'private@example.invalid',user_metadata:{full_name:'M. Grace'}};
 assert.equal(community.uploaderName(user,'Old name'),'M. Grace');
 assert.equal(community.uploaderName({...user,user_metadata:{name:user.email}},'Grace Church'),'Grace Church');
 assert.equal(community.uploaderName({email:user.email}),'');
});
