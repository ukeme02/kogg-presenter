'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync('js/release-check.js','utf8');
const origin='https://kogg-presenter.pages.dev';
function client(...answers){
 const requests=[],window={addEventListener(){}};
 const fetch=async(url,opts)=>{
  requests.push(url);
  assert.equal(opts.redirect,'error');
  assert.equal(opts.credentials,'omit');
  const value=answers.shift();
  if(value instanceof Error)throw value;
  return {ok:true,text:async()=>JSON.stringify(value)};
 };
 vm.runInNewContext(script,{window,fetch,setTimeout,clearTimeout,AbortController,location:{origin},navigator:{onLine:true}});
 return {api:window.KOGGRelease,requests};
}
test('reachable Android feed skips the mirror',async()=>{
 const {api,requests}=client({code:14,version:'0.1.13-preview'});
 assert.equal((await api.android()).url,origin+'/landing#downloads');
 assert.deepEqual(requests,[origin+'/mobile/android.json']);
});
test('offline or malformed primary falls back to a constrained release link',async()=>{
 for(const first of [Error('timeout'),{code:3,version:'../../unsafe'},null]){
  const {api,requests}=client(first,{code:14,version:'0.1.13-preview',url:'https://unexpected.example/'});
  assert.equal((await api.android()).url,'https://github.com/ukeme02/kogg-presenter/releases/download/android-v0.1.13-preview/kogg-presenter-0.1.13-preview.apk');
  assert.equal(requests[1],'https://raw.githubusercontent.com/ukeme02/kogg-presenter/update-feeds/android.json');
 }
});
test('two invalid feeds cannot claim the app is up to date',async()=>{
 const {api}=client(Error('offline'),{version:'0.1.13-preview',code:-1});
 await assert.rejects(api.android(),/unavailable/);
});
test('browser fallback offers newer builds only on origin failure',async()=>{
 const current=Number(fs.readFileSync('sw.js','utf8').match(/kogg-presenter-v(\d+)'/)[1]);
 for(const [version,failed,expected] of [[current,true,0],[current+1,true,1],[current+1,false,0]]){
  const {api,requests}=client({version});
  const seen=[];
  api.watchWeb({active:true,update:async()=>{if(failed)throw Error('unreachable');}},v=>seen.push(v));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.length,Number(failed));
  assert.equal(seen.length,expected);
  if(expected)assert.equal(seen[0],version);
 }
});
