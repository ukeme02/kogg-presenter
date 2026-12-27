/* Exercise the release's Community workflow with a temporary catalog and account. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const library=require('../js/community-library.js');

const template=library.templateFromDeck('Fixture service deck',{items:[{title:'Fixture welcome'},{title:'Fixture closing'}],shared:{background:'green'}});
const reviewerId='4273a44f-648b-4e1d-8da4-651013274827';
const templateId='12ac108d-572a-4ed4-b190-ea67bb86f633';
const bibleId='1ca47b5c-a717-42fa-b22c-5ed910ea7a27';
const hymnId='0e6947bd-7934-4afa-89b6-208ed29697cb';
const submittedId='b5858053-1e9b-4681-a538-e420c4cfc299';
const fixtureAuth='window.supabase={createClient:function(){const user={id:"'+reviewerId+'",email:"community-test@example.invalid",user_metadata:{display_name:"Guest Music Team"}};let signedIn=false;const reply=(data)=>Promise.resolve({data,error:null});return {auth:{signInWithPassword(){signedIn=true;return reply({user});},getSession(){return reply({session:signedIn?{user,access_token:"fixture-session"}:null});},getUser(){return reply({user});},signOut(){signedIn=false;return reply({});}},from(table){const params=new URLSearchParams();let method="GET",body;const query={select(f){params.set("select",f);return query;},eq(k,v){params.set(k,"eq."+v);return query;},order(){return query;},range(){return query;},abortSignal(){return query;},insert(value){method="POST";body=value;return query;},update(value){method="PATCH";body=value;return query;},maybeSingle(){return run().then(({data,error})=>({data:Array.isArray(data)?data[0]:data,error}));},then(resolve,reject){return run().then(resolve,reject);}};const run=()=>fetch(window.KOGG_SUPABASE.url+"/rest/v1/"+table+"?"+params,{method,headers:{"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined}).then(async res=>({data:await res.json(),error:res.ok?null:Error("Fixture request failed")}));return query;}};}};';

async function smokeCommunity(browser,origin) {
 const context=await browser.newContext({viewport:{width:390,height:844}});
 const rows=[
  {id:templateId,kind:'template',title:template.name,pack:template,item_count:2},
  {id:bibleId,kind:'bible',title:'Fixture Bible Edition',pack:{translation:'Fixture Bible',books:Array.from({length:66},(_,index)=>({name:'Book '+(index+1),chapters:[['A fixture verse']]}))},item_count:66},
  {id:hymnId,kind:'hymns',title:'Fixture hymns',pack:{format:'kogg-song-pack',version:1,name:'Fixture hymns',contributor:'Test Church',permission:'Original fixture text',permissionConfirmed:true,songs:[{title:'Fixture song',lyrics:'First fixture stanza'}]},item_count:1},
 ].map(row=>({...row,status:'approved',language:'English',contributor:'Test Church',description:'A sample for the release browser smoke.',permission:'Fixture content',rights_basis:'permission'}));
 await context.route('**/supabase.min.js',route=>route.fulfill({contentType:'application/javascript',body:fixtureAuth}));
 const likes=new Set(),counts=new Map();
 const guestId='3d7340b6-3ceb-412f-b501-f14891cd6ad7';
 await context.route('**/rest/v1/**',async route=>{
  const request=route.request(),url=new URL(request.url()), table=url.pathname.split('/').at(-1);
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type,apikey,authorization','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS'};
  if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
  const onlyKind=url.searchParams.get('kind')?.slice(3),id=url.searchParams.get('id')?.slice(3);
  let result;
  if(table==='submit_guest_pack'){
   const {category,submission}=request.postDataJSON();
   assert.equal(category,'hymns');assert.equal(submission.pack.contributor,'Test Church');
   assert.equal(request.headers().authorization,undefined);
   result=guestId;
  }else if(table==='community_activity'){
   const {refs,liked,download_id}=request.postDataJSON();
   if(liked!==undefined){
    assert.equal(request.headers().authorization,'Bearer fixture-session');
    if(liked)likes.add(refs[0]);else likes.delete(refs[0]);
   }
   if(download_id)counts.set(refs[0],download_id);
   result=refs.map(pack_ref=>({pack_ref,mine:likes.has(pack_ref),likes:Number(likes.has(pack_ref)),downloads:Number(counts.has(pack_ref))}));
  }else if(table==='community_members')result=[{can_review:true}];
  else if(table==='community_catalog')result=rows.filter(row=>row.status==='approved'&&(!onlyKind||onlyKind===row.kind));
  else if(table==='community_inbox')result=rows.filter(row=>row.id===submittedId&&(url.searchParams.get('scope')==='eq.mine'||row.status==='pending'));
  else if(request.method()==='POST'){
   const write=request.postDataJSON();assert.equal(write.kind,'template');assert.equal(write.permission_confirmed,true);
   rows.push({...write,id:submittedId,status:'pending',item_count:write.pack.deck.items.length});result=[];
  }else if(request.method()==='PATCH'){
   const row=rows.find(entry=>entry.id===id);assert.equal(row.status,'pending');
   row.status=request.postDataJSON().status;result=[{id}];
  }else result=rows.filter(row=>row.id===id&&(url.searchParams.get('status')!=='eq.approved'||row.status==='approved'));
  return route.fulfill({headers,json:result});
 });
 try{
  const hub=await context.newPage();
  await hub.goto(origin+'/community.html');
  await hub.getByRole('heading',{name:'Community library'}).waitFor();
  await hub.getByRole('button',{name:/Fixture service deck/}).waitFor();
  assert.equal(await hub.locator('.hub-card').count(),3+library.featured('all').length);
  assert.equal(await hub.locator('.hub-card:not(:has-text("KOGG Studio"))').count(),3);
  const featured=hub.locator('.hub-tile').filter({hasText:'Sunday at Sunrise'});
  await featured.locator('.hub-save').click();
  await hub.getByRole('button',{name:'Saved',exact:true}).click();
  await hub.waitForFunction(()=>document.querySelector('#hubStatus').textContent==='');
  assert.equal(await hub.locator('.hub-card').count(),1);
  await featured.locator('.hub-card').click();
  await hub.locator('#hubPreview .hub-slide-sample').waitFor();
  assert.equal(await hub.locator('#hubPreview .hub-slide-sample li').count(),8);
  const deeper=await hub.locator('#hubPreview a.hub-primary').getAttribute('href');
  await hub.locator('#hubPreview form button').click();
  // Keep the Studio import and remembered startup mode out of the account fixture.
  const workspace=await browser.newPage({viewport:{width:1366,height:768}});
  await workspace.goto(new URL(deeper,hub.url()).href);
  await workspace.locator('#startGate [data-mode=base]').click();
  await workspace.locator('#btnInstallCommunityPack').click();
  await workspace.waitForFunction(()=>document.querySelector('#communityInstallStatus').textContent.includes('slides added'));
  await workspace.locator('#communityInstallDialog button[type=submit]').click();
  assert.equal(await workspace.locator('#titleSlideList .title-slide-row').count(),12);
  for(const width of [1366,390]){
   await workspace.setViewportSize({width,height:768});
   assert.ok(await workspace.locator('.title-slide-row').evaluateAll(rows=>rows.every(row=>row.offsetHeight>=44)));
   assert.ok(await workspace.locator('#titleSlideList').evaluate(list=>list.clientHeight>90));
   await workspace.locator('[data-slide-select]').last().click();
   assert.equal(await workspace.locator('#slidesTitle').inputValue(),'Peace be with you');
  }
  await workspace.close();
  await hub.getByRole('button',{name:'Browse',exact:true}).click();
  await hub.getByRole('button',{name:/Fixture service deck/}).waitFor();
  assert.equal(await hub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await hub.locator('.site-theme-toggle').click();
  assert.equal(await hub.evaluate(()=>document.documentElement.classList.contains('dark')),true);
  await hub.getByRole('button',{name:'Templates',exact:true}).click();
  await hub.getByRole('button',{name:/Fixture service deck/}).click();
  const dialog=hub.locator('#hubPreview');
  await dialog.getByText('Fixture welcome',{exact:true}).waitFor();
  const [download]=await Promise.all([hub.waitForEvent('download'),dialog.getByRole('button',{name:'Download file'}).click()]);
  assert.equal(JSON.parse(fs.readFileSync(await download.path(),'utf8')).deck.items[0].title,'Fixture welcome');
  await dialog.locator('.hub-download-count[aria-label="1 downloads"]').waitFor();
  await dialog.getByRole('link',{name:'Use in Presenter'}).click();
  await hub.locator('#startGate [data-mode=base]').click();
  await hub.locator('#btnInstallCommunityPack').click();
  await hub.waitForFunction(()=>document.querySelector('#communityInstallStatus').textContent.includes('slides added'));
  await hub.locator('#communityInstallDialog button[type=submit]').click();
  assert.equal(await hub.locator('#titleSlideList button[data-slide-select]').count(),6);
  await hub.locator('#titleSlideList').getByText('Fixture welcome',{exact:true}).waitFor();
  await hub.goto(origin+'/index.html?community=bible:'+bibleId);
  await hub.locator('#btnInstallCommunityPack').click();
  await hub.waitForFunction(()=>document.querySelector('#communityInstallStatus').textContent.includes('Fixture Bible added'));
  assert.equal(await hub.locator('#customVersionsGroup option').count(),1);

  await hub.goto(origin+'/community.html?upload=hymns');
  await hub.locator('#hubFile').setInputFiles({name:'Guest fixture.txt',mimeType:'text/plain',buffer:Buffer.from('Guest fixture\n\nOriginal test line.')});
  for(const [name,value] of Object.entries({contributor:'Test Church',language:'English',description:'Guest fixture',permission:'Fictional test text'}))
   await hub.locator('#hubUploadForm [name='+name+']').fill(value);
  await hub.locator('#hubUploadForm [name=basis]').selectOption('original');
  await hub.locator('#hubUploadForm [name=confirmed]').check();
  await hub.getByRole('button',{name:'Submit for review'}).click();
  await hub.getByRole('heading',{name:'My submissions on this device'}).waitFor();
  await hub.locator('.hub-card:disabled').filter({hasText:'Guest fixture'}).waitFor();
  await hub.goto(origin+'/community.html?upload=bible');
  assert.equal(await hub.locator('#hubKind').inputValue(),'bible');
  assert.ok(await hub.locator('#hubFile').isEnabled());
  await hub.goto(origin+'/community.html');
  await hub.locator('#hubUpload').click();
  await hub.locator('#hubKind').selectOption('template');
  await hub.locator('#hubEnableUpload').click();
  await hub.locator('#hubEmail').fill('community-test@example.invalid');
  await hub.locator('#hubPassword').fill('fixture-password');
  await hub.locator('#hubAuthSubmit').click();
  await hub.waitForFunction(()=>document.querySelector('#hubUploadForm [name=contributor]').value==='Guest Music Team');
  console.log('PASS guest submission, Bible upload entry point and account name autofill');
  await hub.locator('#hubFile').setInputFiles({name:'New fixture template.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(template))});
  for(const [name,value] of Object.entries({contributor:'Test Church',language:'English',description:'Private pending fixture',permission:'Fictional work may be shared'}))
   await hub.locator('#hubUploadForm [name='+name+']').fill(value);
  await hub.locator('#hubUploadForm [name=basis]').selectOption('original');
  await hub.locator('#hubUploadForm [name=confirmed]').check();
  await hub.getByRole('button',{name:'Submit for review'}).click();
  await hub.getByRole('heading',{name:'My submissions'}).waitFor();
  await hub.getByRole('button',{name:/New fixture template/}).waitFor();
  await hub.getByRole('button',{name:'Browse',exact:true}).click();
  await hub.getByRole('button',{name:/Fixture service deck/}).waitFor();
  assert.equal(await hub.getByRole('button',{name:/New fixture template/}).count(),0);
  await hub.getByRole('button',{name:'Review queue',exact:true}).click();
  await hub.getByRole('button',{name:/New fixture template/}).click();
  hub.once('dialog',prompt=>prompt.accept());
  await hub.getByRole('button',{name:'Approve and publish'}).click();
  await hub.getByRole('button',{name:'Browse',exact:true}).click();
  await hub.getByRole('button',{name:/New fixture template/}).waitFor();
  await featured.locator('.hub-like').click();
  await featured.locator('.hub-like[aria-pressed=true]').waitFor();
  assert.equal(likes.size,1);
  await featured.locator('.hub-like').click();
  await featured.locator('.hub-like[aria-pressed=false]').waitFor();
  assert.equal(likes.size,0);
  console.log('PASS saved packs, full starter previews, counters and signed-in like/unlike');
  console.log('PASS standalone Community browse, mobile layout, download, import, private upload and reviewer publishing');
 }finally{await context.close();}
}
module.exports=smokeCommunity;
