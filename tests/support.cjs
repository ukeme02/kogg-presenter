'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const pages=['index.html','mobile/index.html','remote.html','cloud-remote.html','wifi-remote/index.html','community.html','landing.html','try.html','setup.html','plugins/obs-kogg/dock.html'];
const links=file=>read(file).match(/<a\b[^>]*\bdata-whatsapp\b[^>]*>/g)||[];
test('Support links open a fixed, editable WhatsApp greeting without leaking a referrer or pairing information',()=>{
 const android=read('android/MainActivity.java');
 for(const page of pages){
  const tags=links(page);
  assert.ok(tags.length,page);
  for(const tag of tags){
   const url=new URL(tag.match(/href="([^"]+)"/)[1]);
   assert.equal(url.origin+url.pathname,'https://wa.me/2348140458787',page);
   assert.deepEqual([...url.searchParams.keys()],['text']);
   assert.equal(url.hash+url.username+url.password,'');
   assert.match(tag,/target="_blank"/);
   assert.match(tag,/rel="noopener noreferrer"/);
   const greeting=url.searchParams.get('text');
   assert.match(greeting,/^Hi Ukeme, I need help with (?:the )?KOGG Presenter[ a-zA-Z]*\.$/);
   if(['mobile/index.html','index.html','cloud-remote.html','wifi-remote/index.html','community.html'].includes(page))
    assert.ok(android.includes('"'+greeting+'"'),page+' should open on Android');
  }
 }
 const dockURL=links('plugins/obs-kogg/dock.html')[0].match(/href="([^"]+)"/)[1];
 assert.ok(read('plugins/obs-kogg/src/plugin.c').includes('"'+dockURL+'"'));
});
test('Audience displays have no support controls',()=>{
 for(const page of ['display.html','tv.html'])assert.doesNotMatch(read(page),/wa\.me\/|data-whatsapp/);
});
