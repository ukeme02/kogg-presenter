/* Stage only committed web runtime files; never include local work or credentials. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const TOP=new Set(['index.html','display.html','landing.html','try.html','setup.html','tour.html','community.html','tv.html','remote.html','cloud-remote.html','sw.js','manifest.webmanifest','.nojekyll']);
function runtimePath(name){return TOP.has(name)||/^(?:css|js|data|fonts|icons|images|downloads|functions|wifi-remote|mobile)\//.test(name);}
function stage(root,destination){
 root=path.resolve(root);destination=path.resolve(destination);
 const work=path.join(root,'work')+path.sep;
 if(!destination.startsWith(work)||fs.existsSync(destination))throw Error('Choose a new release folder inside work.');
 const commit=cp.execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
 const tracked=cp.execFileSync('git',['ls-tree','-r','--name-only',commit],{cwd:root,encoding:'utf8'}).trim().split('\n');
 const files=tracked.filter(runtimePath);if(!files.includes('index.html')||!files.includes('sw.js'))throw Error('Missing presenter runtime.');
 fs.mkdirSync(destination,{recursive:true});
 const archive=destination+'.tar';
 try{
  cp.execFileSync('git',['archive','--format=tar','--output='+archive,commit,'--',...files],{cwd:root});
  cp.execFileSync('tar',['-xf',archive,'-C',destination],{cwd:root});
 }finally{if(fs.existsSync(archive))fs.unlinkSync(archive);}
 const bytes=files.reduce((n,f)=>n+fs.statSync(path.join(destination,f)).size,0);
 return {commit,destination,files:files.length,bytes,excludedFiles:tracked.length-files.length};
}
if(require.main===module){
 const root=path.resolve(__dirname,'..'),dest=process.argv[2]||path.join(root,'work','web-release-'+Date.now());
 const result=stage(root,dest);
 cp.execFileSync('node',[path.join(root,'scripts/verify-release.cjs'),result.destination],{cwd:root,stdio:'inherit'});
 console.log(JSON.stringify(result,null,2));
}
module.exports={stage,runtimePath};
