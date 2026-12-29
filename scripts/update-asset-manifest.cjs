/* Run before tests/deployment after changing a cached file. No dependency install. */
const fs=require('node:fs'),crypto=require('node:crypto'),path=require('node:path');
const root=path.resolve(__dirname,'..'),file=path.join(root,'sw.js');
let source=fs.readFileSync(file,'utf8');
// The small phone worker has its own scope. Refresh it when any of its files change.
const phoneFile=path.join(root,'wifi-remote','sw.js');
const phoneSource=fs.readFileSync(phoneFile,'utf8');
const files=phoneSource.match(/const FILES=\[([^\]]+)\]/)?.[1];
if(!files)throw Error('Missing Wi-Fi remote file list');
const phoneHash=crypto.createHash('sha256');
for(const [,name] of files.matchAll(/'([^']+)'/g)){
 const content=fs.readFileSync(path.resolve(path.dirname(phoneFile),name==='./'?'index.html':name));
 phoneHash.update(name).update(crypto.createHash('sha256').update(content).digest());
}
const cache='kogg-wifi-remote-'+phoneHash.digest('hex').slice(0,16);
const phoneWorker=phoneSource.replace(/const CACHE='kogg-wifi-remote-[^']+';/,"const CACHE='"+cache+"';");
if(phoneSource!==phoneWorker)fs.writeFileSync(phoneFile,phoneWorker);
// Keep mobile recognition identical to the desktop's number and accent rules.
const voice=fs.readFileSync(path.join(root,'js','app.js'),'utf8');
const mobileSpeech='// Generated from js/app.js by update-asset-manifest.cjs\n'+
 voice.slice(voice.indexOf('const NUMWORDS ='),voice.indexOf('function voiceShow('))+
 voice.slice(voice.indexOf('function spokenInput('),voice.indexOf('function voiceMatches('));
if(!mobileSpeech.includes('function voiceSuggestion('))throw Error('Missing voice parser');
fs.writeFileSync(path.join(root,'mobile','speech.js'),mobileSpeech.replace(/\r\n/g,'\n'));
const mobileFile=path.join(root,'mobile/sw.js'),mobileWorker=fs.readFileSync(mobileFile,'utf8');
const mobileHash=crypto.createHash('sha256');
for(const [,name] of mobileWorker.match(/const FILES=\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)){
 mobileHash.update(name).update(fs.readFileSync(path.resolve(root,'mobile',name==='./'?'index.html':name)));
}
fs.writeFileSync(mobileFile,mobileWorker.replace(/const CACHE='kogg-mobile-[^']+';/,"const CACHE='kogg-mobile-"+mobileHash.digest('hex').slice(0,16)+"';"));
const entries=[];
for(const variable of ['ASSETS','OPTIONAL_ASSETS']){
 const block=source.match(new RegExp('const '+variable+' = \\[([\\s\\S]*?)\\];'))?.[1];
 if(!block)throw new Error('Missing '+variable);
 for(const match of block.matchAll(/'([^']+)'/g))entries.push(match[1]);
}
const hashes=Object.fromEntries([...new Set(entries)].map(asset=>[asset,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,asset==='./'?'index.html':asset))).digest('hex')]));
const generated='// BEGIN ASSET HASHES\nconst ASSET_HASHES = '+JSON.stringify(hashes,null,2)+';\n// END ASSET HASHES';
source=source.replace(/\/\/ BEGIN ASSET HASHES[\s\S]*?\/\/ END ASSET HASHES/,generated);
fs.writeFileSync(file,source);
