const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process'),{stage}=require('../scripts/stage-web.cjs');
test('web staging uses the committed runtime and excludes development files, secrets and untracked assets',()=>{
 const work=path.resolve('work');fs.mkdirSync(work,{recursive:true});const repo=fs.mkdtempSync(path.join(work,'staging-test-'));
 const put=(name,text)=>{fs.mkdirSync(path.dirname(path.join(repo,name)),{recursive:true});fs.writeFileSync(path.join(repo,name),text);};
 const git=(...args)=>cp.execFileSync('git',args,{cwd:repo,stdio:'pipe'});
 put('index.html','<h1>Committed</h1>');put('sw.js','// worker');put('js/app.js','committed');put('functions/api/test.js','server');put('docs/audit.md','development');put('.env','TEST_ONLY=dummy');
 git('init');git('add','.');git('-c','user.name=Test','-c','user.email=test@example.invalid','commit','-m','Fixture');
 put('js/app.js','dirty working copy');put('js/untracked.js','not approved for release');
 const output=path.join(repo,'work','release'),result=stage(repo,output);
 assert.equal(fs.readFileSync(path.join(output,'js/app.js'),'utf8'),'committed');assert.ok(fs.existsSync(path.join(output,'functions/api/test.js')));
 for(const name of ['docs','.env','js/untracked.js','.git'])assert.equal(fs.existsSync(path.join(output,name)),false,name);
 assert.equal(result.files,4);assert.equal(result.excludedFiles,2);assert.throws(()=>stage(repo,output),/new release folder/);assert.throws(()=>stage(repo,path.join(repo,'outside')),/inside work/);
});
