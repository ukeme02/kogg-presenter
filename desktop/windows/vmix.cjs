'use strict';
// Read-only browser input. The only writer is the checked main operator IPC.
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const allowed=new Set(['display.html','css/display.css','css/name-tags.css','fonts/NunitoSans-Variable.woff2',
 'js/idb.js','js/library.js','js/relay.js','js/stream.js','js/media.js','js/media-display.js',
 'js/licensed-scripture.js','js/display.js','js/obs-receiver.js','icons/kogg-wordmark.svg','icons/kogg-symbol.svg']);
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.woff2':'font/woff2','.svg':'image/svg+xml'};
const blank='event: clear\ndata: {}\n\n';
function createFeed(root, port=8769, webAPI=globalThis.fetch){
 let server,starting,revision=0,timer,epoch=0,readerId=0,readers=new Set(),sequence=0;
 const report=()=>({active:!!server?.listening,readers:readers.size,revision,epoch,readerId,
  url:server?.listening?'http://127.0.0.1:'+server.address().port+'/display.html?obsconnect=1&vmix=1':''});
 function stop(){
  clearInterval(timer);epoch++;sequence=0;
  for(const res of readers)res.end(blank);
  readers.clear();
  server?.close();server?.closeAllConnections?.();server=null;
 }
 function handler(req,res){
  const end=code=>{res.writeHead(code);res.end();};
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Cross-Origin-Resource-Policy','same-origin');
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src blob: data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
  const host='127.0.0.1:'+req.socket.localPort;
  if(req.headers.host!==host||req.headers.origin&&req.headers.origin!=='http://'+host||
    ['cross-site','same-site'].includes(req.headers['sec-fetch-site']))return end(403);
  if(req.method!=='GET')return end(405);
  const file=req.url.split('?')[0].slice(1);
  if(file==='events'){
   if(!req.headers.accept?.includes('text/event-stream')||readers.size>=6)return end(403);
   res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive'});
   // No cached frame. A new reader never inherits a saved session or pending send.
   res.write(blank);readers.add(res);readerId++;res.minReader=readerId;
   res.once('close',()=>readers.delete(res));return;
  }
  if(!allowed.has(file))return end(404);
  fs.readFile(path.join(root,file),(err,data)=>{
   if(err)return end(404);
   res.writeHead(200,{'Content-Type':types[path.extname(file)]});res.end(data);
  });
 }
 async function start(){
  if(starting)return starting;
  if(server?.listening)return report();
  epoch++;sequence=0;
  const srv=server=http.createServer(handler);
  starting=new Promise((resolve,reject)=>{
   srv.once('error',()=>{if(server===srv)stop();reject(Error('Could not open the local vMix input port.'));});
   srv.listen(port,'127.0.0.1',()=>{
    if(server!==srv){srv.close();reject(Error('Input closed.'));return;}
    timer=setInterval(()=>{for(const res of readers)res.write('event: pulse\ndata: {}\n\n');},1500);
    resolve(report());
   });
  }).finally(()=>{starting=null;});
  return starting;
 }
 async function api(query=''){
  const res=await webAPI('http://127.0.0.1:8088/api/'+query,{redirect:'error',signal:AbortSignal.timeout(2200)});
  if(!res.ok)throw Error('Check Web Controller in vMix.');
  const body=await res.text();
  if(body.length>4e6)throw Error('vMix response too large.');
  return body;
 }
 async function command(action,value){
  if(action==='start')return start();
  if(action==='stop')stop();
  if(action==='stop'||action==='status')return report();
  if(!server?.listening)throw Error('Start vMix output first.');
  if(action==='send'){
   if(value?.epoch!==epoch||!Number.isSafeInteger(value.n)||value.n<=sequence||!value.snapshot?.live||!Number.isSafeInteger(value.readerId))return report();
   sequence=value.n;
   const payload='data: '+JSON.stringify(value.snapshot)+'\n\n';
   if(Buffer.byteLength(payload)>24*1024*1024)throw Error('Use a smaller background or a vMix media input.');
   revision++;
   for(const res of readers){
    if(res.minReader>value.readerId)continue;
    if(res.writableLength>24*1024*1024){res.destroy();continue;}
    res.write(payload);
   }
   return report();
  }
  if(action==='inputs')return api();
  if(action==='overlay'){
   const {key,slot,show}=value||{};
   if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(key)||![1,2,3,4].includes(slot)||typeof show!=='boolean')throw Error('Select a browser input and overlay.');
   const before=epoch,xml=await api();
   const input=(xml.match(/<input\s[^>]*>/g)||[]).find(s=>s.includes('key="'+key+'"')&&/\btype="(?:WebBrowser|Browser)"/i.test(s));
   const number=input?.match(/\bnumber="(\d+)"/)?.[1];
   const active=(xml.match(/<overlay\s[^>]*?(?:\/>|>[^<]*<\/overlay>)/g)||[]).find(s=>s.includes('number="'+slot+'"'));
   const current=active?.match(/>(\d+)</)?.[1];
   if(!number||!active||epoch!==before||!readers.size)throw Error('Check the input and reconnect first.');
   if(current&&current!==number||!show&&!current)throw Error('Overlay is empty or belongs to another source.');
   if(show&&current===number)return true;
   await api('?Function=OverlayInput'+slot+(show?'In&Input='+key:'Out'));return true;
  }
  throw Error('Unknown vMix action.');
 }
 return {command,stop};
}
module.exports={createFeed};
