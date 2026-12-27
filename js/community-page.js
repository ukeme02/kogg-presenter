/* The public catalog, submission form, and private review queue. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id), library=window.KOGGCommunityLibrary, sync=window.KOGGSync;
 const records=$('hubRecords'), status=$('hubStatus'), preview=$('hubPreview'), previewBody=$('hubPreviewBody');
 const contribute=$('hubContribution'), upload=$('hubUploadForm'), auth=$('hubAuth'), authForm=$('hubAuthForm');
 const views=[...document.querySelectorAll('[data-view]')], kinds=[...document.querySelectorAll('[data-kind]')];
 const guidance={
  hymns:'Upload a KOGG song-pack JSON or one TXT song with its title on the first line. Keep writer credits and slide breaks.',
  bible:'Upload a KOGG Bible JSON with 66 books in canonical order. For a New Testament edition, keep the first 39 book entries empty.',
  template:'In Presenter’s Slides deck, use Templates → Export current slides. Upload that JSON to share its words, order and styling.'
 };
 const authKey='sb-'+new URL(window.KOGG_SUPABASE.url).hostname.split('.')[0]+'-auth-token';
 let session=null, accountRequest=0, request, detailRequest, timer, view='browse', category='all', offset=0, signup=false, returnToUpload=false;

 function element(tag,text,className) {
  const node=document.createElement(tag);
  if(text)node.textContent=text;
  if(className)node.className=className;
  return node;
 }
 function action(text,run,className='hub-button') {
  const node=element('button',text,className);node.type='button';node.addEventListener('click',()=>run(node));return node;
 }
 function link(text,href,style='hub-button') {
  const node=element('a',text,style);node.href=href;return node;
 }
 function details(row) {
  const item=library.kinds[row.kind].item, count=row.item_count;
  const items=count?count+' '+item+(count===1?'':'s'):'';
  return [row.contributor,row.language,items].filter(Boolean).join(' · ');
 }
 const savedKey='kogg-community-saved',activityStatus=$('hubActivityStatus');
 let saved=[];
 try{saved=JSON.parse(localStorage.getItem(savedKey)||'[]').filter(library.parseReference).slice(0,80);}catch{}
 const refOf=row=>row.kind+':'+row.id;
 const totals=new Map(),busy=new Set();
 let activityGeneration=0;
 function updateActions(){
  for(const bar of document.querySelectorAll('[data-activity]')){
   const ref=bar.dataset.activity, stats=totals.get(ref), selected=saved.includes(ref);
   const [heart,downloads,save]=bar.children;
   heart.hidden=downloads.hidden=!stats;
   if(stats){
    heart.textContent=(stats.mine?'♥ ':'♡ ')+stats.likes;
    heart.setAttribute('aria-pressed',String(stats.mine));
    heart.setAttribute('aria-label',(stats.mine?'Unlike':'Like')+' pack, '+stats.likes+' likes');
    heart.title=stats.mine?'Remove like':session?'Like this pack':'Sign in to like';
    heart.disabled=busy.has(ref);
    downloads.textContent='↓ '+stats.downloads;
    downloads.title='Downloads · one per browser each day';
    downloads.setAttribute('aria-label',stats.downloads+' downloads');
   }
   save.textContent=selected?'✓ Saved':'＋ Save';
   save.setAttribute('aria-pressed',String(selected));
   save.title=selected?'Remove from this device’s saved list':'Save on this device';
  }
 }
 async function loadActivity(refs){
  const owner=session, version=activityGeneration;
  const keys=Array.from(new Set(refs));
  for(let start=0;start<keys.length;start+=32){
   try{
    const rows=await library.activity(keys.slice(start,start+32),owner?.client);
    if(owner!==session||version!==activityGeneration)return;
    for(const row of rows)if(!busy.has(row.pack_ref))totals.set(row.pack_ref,row);
    updateActions();
   }catch{return;} // A pack stays usable even if activity is offline.
  }
 }
 function resetActivity(){
  activityGeneration++;totals.clear();updateActions();
  loadActivity([...document.querySelectorAll('[data-activity]')].map(bar=>bar.dataset.activity));
 }
 async function toggleLike(ref,feedback){
  if(!session){openAuth();return;}
  if(busy.has(ref)||!totals.has(ref))return;
  const owner=session;
  busy.add(ref);updateActions();feedback.textContent='';
  try{
   const [result]=await library.activity([ref],owner.client,{liked:!totals.get(ref).mine});
   if(owner!==session)return;
   if(!result)throw Error('This pack is no longer available.');
   totals.set(ref,result);
  }catch{if(owner===session)feedback.textContent='Like could not be saved. Please try again.';}
  finally{busy.delete(ref);updateActions();}
 }
 function socialBar(row,feedback=activityStatus){
  const bar=element('div','','hub-social'),ref=refOf(row);
  bar.dataset.activity=ref;
  const heart=action('',()=>toggleLike(ref,feedback),'hub-like');
  const downloads=element('span','','hub-download-count');
  downloads.setAttribute('role','img');heart.hidden=downloads.hidden=true;
  const save=action('＋ Save',()=>{
   const chosen=saved.includes(ref);
   if(!chosen&&saved.length>=80){feedback.textContent='Remove a saved pack before adding another.';return;}
   const next=chosen?saved.filter(value=>value!==ref):[ref,...saved];
   try{localStorage.setItem(savedKey,JSON.stringify(next));}
   catch{feedback.textContent='Allow storage to save packs on this device.';return;}
   saved=next;updateActions();
   if(view==='saved')refresh();
   feedback.textContent=chosen?'Removed from Saved.':'Saved on this device.';
  },'hub-save');
  bar.append(heart,downloads,save);
  return bar;
 }
 function downloadPack(pack){
  library.download(library.fileFor(pack),pack.title);
  const ref=refOf(pack),owner=session;
  library.activity([ref],owner?.client,{download_id:library.downloadEvent(ref)}).then(([result])=>{
   if(!result||owner!==session)return;
   const current=totals.get(ref);
   totals.set(ref,current?{...current,downloads:result.downloads}:result);updateActions();
  }).catch(()=>{});
 }
 const receiptKey='kogg-community-guest-receipts';
 let receipts=[];
 try{receipts=JSON.parse(localStorage.getItem(receiptKey)||'[]').filter(row=>library.reference(row?.kind,row?.id)&&typeof row.title==='string').slice(0,40);}catch{}
 function rememberSubmission(id,kind,title){
  receipts=[{id,kind,title},...receipts].slice(0,40);
  try{localStorage.setItem(receiptKey,JSON.stringify(receipts));}catch{}
 }
 async function guestRows(start,signal){
  const local=receipts.slice(start,start+library.pageSize+1);
  const publicRows=await library.catalog({saved:local.map(refOf),signal});
  return local.map(row=>{
   const published=publicRows.find(item=>refOf(item)===refOf(row));
   return published?{...published,status:'approved'}:{...row,status:'Submitted · not published',receipt:true};
  });
 }
 function newCard(row,scope) {
  const card=action('',()=>openPreview(row,scope),'hub-card');
  card.dataset.category=row.kind;
  if(row.receipt){card.disabled=true;card.title='This device remembers your submission. Counts appear after approval.';}
  if(scope==='browse'){
   const artwork=element('span',row.studio?row.pack.deck.items[0].title:
    {template:'Aa',bible:'Genesis',hymns:'♪'}[row.kind],'pack-cover');
   artwork.setAttribute('aria-hidden','true');
   if(row.studio){
    const style=row.pack.deck.shared;
    artwork.style.background=window.KOGGSlides.backgrounds[style.background];
    artwork.style.color=style.textColor;
   }
   card.append(artwork);
  }
  card.append(element('span',row.studio?'KOGG Studio · Template':library.kinds[row.kind].label+(scope!=='browse'?' · '+row.status:''),'hub-category'),
   element('strong',row.title),element('span',row.description,'hub-copy'),element('span',details(row),'hub-meta'));
  if(scope!=='browse'&&row.status!=='approved')return card;
  const tile=element('article','','hub-tile');
  tile.append(card,socialBar(row));return tile;
 }
 function listTitle() {
  $('hubLibraryTitle').textContent={browse:'Browse packs',saved:'Saved on this device',mine:session?'My submissions':'My submissions on this device',review:'Review queue'}[view];
  $('hubFilters').hidden=view!=='browse';
  for(const button of views)button.setAttribute('aria-pressed',String(button.dataset.view===view));
 }
 async function refresh(append=false) {
  clearTimeout(timer);request?.abort();
  const current=request=new AbortController(), selected=view;
  const isSaved=selected==='saved',isPublic=selected==='browse'||isSaved;
  const query=isSaved?'':$('hubSearch').value, kind=isSaved?'all':category;
  if(!append){
   offset=0;records.replaceChildren();activityStatus.textContent='';
   if(isPublic){
    const decks=library.featured(kind,query).filter(row=>!isSaved||saved.includes(refOf(row)));
    for(const deck of decks)records.append(newCard(deck,'browse'));
    updateActions();loadActivity(decks.map(refOf));
   }
  }
  $('hubMore').hidden=true;status.textContent='Loading packs…';
  try{
   const rows=isPublic
    ?await library.catalog({kind,query,offset,signal:current.signal,saved:isSaved?saved:null})
    :selected==='mine'&&!session?await guestRows(offset,current.signal):await library.inbox(session.client,selected,offset,current.signal);
   if(current.signal.aborted)return;
   const visible=rows.slice(0,library.pageSize);
   for(const row of visible)if(!isSaved||saved.includes(refOf(row)))records.append(newCard(row,isPublic?'browse':selected));
   updateActions();loadActivity(visible.filter(row=>isPublic||row.status==='approved').map(refOf));
   offset+=visible.length;
   $('hubMore').hidden=rows.length<=library.pageSize;
   status.textContent=records.childElementCount?'':{browse:'No packs match your search.',saved:'Save a pack to find it here. Downloads are separate.',mine:'Your submitted packs will appear here.',review:'No packs are waiting for review.'}[selected];
  }catch(error){
   if(current.signal.aborted)return;
   status.replaceChildren(document.createTextNode(error.message+' '),action('Retry',()=>refresh(append)));
  }
 }
 function selectView(next,scroll=false) {
  view=next;listTitle();refresh();
  if(scroll)$('library').scrollIntoView({block:'start'});
 }
 function cardPreview(resource) {
  if(resource.kind==='hymns'){
   const list=element('ul','','hub-hymns');
   for(const song of resource.pack.songs){
    const item=element('li'), disclosure=element('details');
    disclosure.append(element('summary',song.title),element('pre',song.lyrics));
    if(song.author||song.source.credits)disclosure.append(element('p',[song.author,song.source.credits].filter(Boolean).join(' · ')));
    if(song.source.url)disclosure.append(link('Song source',song.source.url,'hub-source'));
    item.append(disclosure);list.append(item);
   }
   return list;
  }
  if(resource.kind==='bible'){
   const box=element('div');
   const book=resource.pack.books.find(item=>item.chapters.length);
   const line=book?.chapters[0]?.find(verse=>verse.trim());
   box.append(element('p',line?book.name+' 1 · '+line:'No sample passage found.'));
   if(resource.pack.numberingNote)box.append(element('p',resource.pack.numberingNote,'hub-copy'));
   return box;
  }
  const list=element('ul','','hub-slide-sample'),{deck}=resource.pack;
  for(const slide of deck.items){
   const style=window.KOGGSlides.style(deck.uniform?deck.shared:slide.style), item=element('li',slide.title);
   item.style.background=window.KOGGSlides.backgrounds[style.background];item.style.color=style.textColor;item.style.fontFamily=style.font;
   list.append(item);
  }
  return list;
 }
 async function openPreview(row,source='browse') {
  detailRequest?.abort();
  const current=detailRequest=new AbortController(), online=source==='browse'||!session;
  $('hubPreviewTitle').textContent=row.title||'Pack details';
  previewBody.replaceChildren();
  $('hubPreviewStatus').textContent='Opening pack…';
  if(!preview.open)preview.showModal();
  try{
   const owner=session;
   const pack=await library.load(row.kind,row.id,{client:online?null:owner?.client,signal:current.signal});
   if(current.signal.aborted)return;
   $('hubPreviewTitle').textContent=pack.title;
   $('hubPreviewStatus').textContent='';
   const heading=element('p',[pack.contributor,pack.language,library.rights[pack.rights_basis]].filter(Boolean).join(' · '),'hub-copy');
   const note=element('p',pack.description), permission=element('p',pack.permission,'hub-copy');
   const actions=element('div','','hub-actions');
   if(pack.status==='approved'){
    const ref=pack.kind+':'+pack.id;
    actions.append(link('Use in Presenter','index.html?community='+encodeURIComponent(ref),'hub-button hub-primary'),
     action('Download file',()=>downloadPack(pack)),
     action('Copy pack link',async()=>{
      const address=new URL('community.html',location.protocol==='https:'?location.href:'https://kogg-presenter.pages.dev/');address.searchParams.set('pack',ref);
      try{
       await navigator.clipboard.writeText(address.href);$('hubPreviewStatus').textContent='Pack link copied.';
      }catch{
       const field=element('input');field.readOnly=true;field.value=address.href;field.setAttribute('aria-label','Pack link');
       $('hubPreviewStatus').replaceChildren(field);field.select();
      }
     }));
   }
   if(!pack.studio&&owner?.canReview&&owner===session) {
    if(pack.status!=='approved')actions.append(action('Approve and publish',button=>review(pack,'approved',owner,button)));
    if(pack.status!=='declined')actions.append(action(pack.status==='approved'?'Unpublish':'Decline',button=>review(pack,'declined',owner,button)));
   }
   previewBody.append(heading,note);
   if(pack.source_url)previewBody.append(link('Edition or license source',pack.source_url,'hub-source'));
   previewBody.append(permission);
   if(pack.status==='approved'){
    previewBody.append(socialBar(pack,$('hubPreviewStatus')));updateActions();loadActivity([refOf(pack)]);
   }
   previewBody.append(actions,cardPreview(pack));
  }catch(error){
   if(!current.signal.aborted)$('hubPreviewStatus').textContent=error.message;
  }
 }
 async function review(pack,next,owner,button) {
  const verb=next==='approved'?'Publish':pack.status==='approved'?'Unpublish':'Decline';
  if(!confirm(verb+' “'+pack.title+'”?'))return;
  button.disabled=true;
  try{
   await library.moderate(owner.client,pack,next);
   if(owner!==session)return;
   preview.close();await refresh();status.textContent=verb==='Publish'?'Pack published.':verb==='Unpublish'?'Pack unpublished.':'Pack declined.';
  }catch(error){$('hubPreviewStatus').textContent=error.message;}finally{button.disabled=false;}
 }
 function showGuide() {
  const kind=$('hubKind').value;
  $('hubFileGuide').textContent=guidance[kind];
  $('hubFile').accept=kind==='hymns'?'.json,application/json,.txt,text/plain':'.json,application/json';
  $('hubBuild').hidden=kind==='bible';$('hubBuild').href='index.html?share='+kind;
  $('hubBuild').textContent=kind==='hymns'?'Build a hymn pack in Presenter ↗':'Open Templates in Presenter ↗';
 }
 function renderIdentity() {
  $('hubAccount').textContent=session?'Account':'Sign in';
  views.find(button=>button.dataset.view==='mine').hidden=!session&&!receipts.length;
  views.find(button=>button.dataset.view==='review').hidden=!session?.canReview;
  $('hubSignedIn').hidden=!session;authForm.hidden=!!session;
  $('hubIdentity').textContent=session?'Signed in as '+session.user.email:'';
  const template=$('hubKind').value==='template';
  $('hubUploadFields').hidden=$('hubUploadFields').disabled=!session&&template;
  const credit=upload.elements.contributor;
  if(session&&!credit.value)credit.value=session.credit;
  $('hubEnableUpload').hidden=!!session;
  $('hubUploadAccess').textContent=!session&&template?'Use Sync to submit a slide template.':
   (session?'Your public credit is editable. ':'No account required. ')+
   'Only approved packs become public. Find download counts in My submissions'+(session?'.':' on this device.');
  if((view==='review'&&!session?.canReview)||(view==='mine'&&!session&&!receipts.length))selectView('browse');
 }
 async function restoreSession() {
  const version=++accountRequest;
  const client=await sync.getClient(),user=await sync.currentUser();
  if(version!==accountRequest)return;
  let canReview=false;
  if(user){
   const {data}=await client.from('community_members').select('can_review').eq('user_id',user.id)
    .abortSignal(AbortSignal.timeout(12000)).maybeSingle();
   canReview=data?.can_review===true;
  }
  if(version!==accountRequest)return;
  if(session?.user.id&&session.user.id!==user?.id){
   if(preview.open)preview.close();
   upload.reset();showGuide();
  }
  const changed=session?.user.id!==user?.id;
  session=user?{client,user,canReview,credit:library.uploaderName(user)}:null;renderIdentity();resetActivity();
  if(changed&&view==='mine')selectView('mine');
  if(session&&!session.credit){
   const owner=session;
   library.inbox(client,'mine').then(rows=>{
    if(owner!==session||owner.credit)return;
    owner.credit=library.uploaderName(user,rows[0]?.contributor);
    if(!upload.elements.contributor.value)upload.elements.contributor.value=owner.credit;
   }).catch(()=>{});
  }
 }
 function mode(next) {
  signup=next;$('hubAuthTitle').textContent=signup?'Create a Sync account':'Sign in to Community';
  $('hubNewName').hidden=!signup;
  $('hubConfirmPassword').hidden=!signup;authForm.elements.confirmPassword.required=signup;
  $('hubPassword').autocomplete=signup?'new-password':'current-password';
  $('hubAuthSubmit').textContent=signup?'Create account':'Sign in';
  $('hubAuthMode').textContent=signup?'I already have an account':'Create a Sync account';
  $('hubAuthStatus').textContent='';
 }
 function openAuth(fromUpload=false) {
  returnToUpload=fromUpload;
  mode(false);
  if(session)$('hubAuthTitle').textContent='Your account';
  if(contribute.open)contribute.close();
  auth.showModal();
 }
 function openUpload(kind) {
  if(kind&&kind!==$('hubKind').value){$('hubKind').value=kind;$('hubFile').value='';}
  $('hubUploadStatus').textContent='';showGuide();renderIdentity();
  if(!contribute.open)contribute.showModal();
 }

 for(const button of views)button.addEventListener('click',()=>selectView(button.dataset.view));
 for(const button of kinds)button.addEventListener('click',()=>{
  category=button.dataset.kind;
  for(const sibling of kinds)sibling.setAttribute('aria-pressed',String(sibling===button));
  refresh();
 });
 $('hubSearch').addEventListener('input',()=>{request?.abort();clearTimeout(timer);timer=setTimeout(()=>refresh(),250);});
 $('hubMore').addEventListener('click',()=>refresh(true));
 $('hubUpload').addEventListener('click',()=>openUpload());
 for(const button of document.querySelectorAll('[data-guide]'))button.addEventListener('click',()=>openUpload(button.dataset.guide));
 $('hubAccount').addEventListener('click',()=>openAuth());
 $('hubEnableUpload').addEventListener('click',()=>openAuth(true));
 $('hubAuthMode').addEventListener('click',()=>mode(!signup));
 $('hubKind').addEventListener('change',()=>{$('hubFile').value='';showGuide();renderIdentity();});
 preview.addEventListener('close',()=>{detailRequest?.abort();previewBody.replaceChildren();});

 $('hubExample').addEventListener('click',async ()=>{
  const kind=$('hubKind').value, control=$('hubExample');control.disabled=true;
  try{
   if(kind==='bible'){
    const response=await fetch('data/web.json',{signal:AbortSignal.timeout(20000)});
    if(!response.ok)throw Error('Could not load the example Bible.');
    library.download(await response.json(),'World English Bible example');
   }else if(kind==='template'){
    library.download(library.templateFromDeck('Sample service slides',{items:[{title:'Welcome'},{title:'Announcements'}],shared:{background:'blue'}}),'Sample service slides');
   }else{
    library.download({format:'kogg-song-pack',version:1,name:'Sample hymn pack',contributor:'Example church',
     permission:'Example text may be copied and edited.',permissionConfirmed:true,
     songs:[{title:'Sample hymn',lyrics:'First stanza lines\n\nSecond stanza lines',linesPerSlide:4}]},'Sample hymn pack');
   }
  }catch(error){$('hubUploadStatus').textContent=error.message;}finally{control.disabled=false;}
 });
 $('hubFile').addEventListener('change',async ()=>{
  const file=$('hubFile').files[0];
  if(!file)return;
  const input=upload.elements,typedTitle=input.title.value;
  const fallback=file.name.replace(/\.(?:json|txt)$/i,'').replace(/[_-]+/g,' ').slice(0,200);
  if($('hubKind').value==='hymns'&&/\.json$/i.test(file.name)&&file.size<=library.kinds.hymns.max){
   try{
    const pack=JSON.parse(await file.text());if(file!==$('hubFile').files[0])return;
    if(!input.title.value&&typeof pack.name==='string')input.title.value=pack.name.slice(0,200);
    for(const [field,key,max] of [[input.language,'language',80],[input.contributor,'contributor',200],[input.permission,'permission',2000]]){
     if(!field.value&&(!session||key!=='contributor')&&typeof pack[key]==='string')field.value=pack[key].slice(0,max);
    }
    if(!input.basis.value&&Object.hasOwn(library.rights,pack.rightsBasis))input.basis.value=pack.rightsBasis;
   }catch{}
  }
  if(!typedTitle&&!input.title.value&&file===$('hubFile').files[0])input.title.value=fallback;
 });
 upload.addEventListener('submit',async event=>{
  event.preventDefault();
  const owner=session;
  const input=upload.elements,kind=input.kind.value,file=input.file.files[0],feedback=$('hubUploadStatus');
  if(!file)return;
  const max=library.kinds[kind].max;
  if(file.size>max){feedback.textContent='The file is too large for this category. Try a smaller pack.';return;}
  const button=upload.querySelector('[type=submit]');button.disabled=true;feedback.textContent='Checking your file…';
  try{
   const text=await file.text(),isText=kind==='hymns'&&/\.txt$/i.test(file.name);
   let raw;
   try{raw=isText?text:JSON.parse(text);}catch{throw Error('This is not a readable JSON file.');}
   const data=library.submission(kind,raw,{title:input.title.value,contributor:input.contributor.value,
    language:input.language.value,description:input.description.value,basis:input.basis.value,
    permission:input.permission.value,source:input.source.value,confirmed:input.confirmed.checked},isText);
   if(library.fileBytes(data.pack)>max)throw Error('The pack is too large after formatting. Try a smaller pack.');
   if(owner!==session)return;
   feedback.textContent='Sending for review…';
   const credit=input.contributor.value.trim(),title=input.title.value.trim();
   if(owner){
    await library.submit(owner.client,kind,data);
    owner.credit=library.uploaderName(owner.user,credit);
   }else{
    const id=await library.submitGuest(kind,data);
    rememberSubmission(id,kind,title);
   }
   if(owner!==session)return;
   upload.reset();showGuide();renderIdentity();contribute.close();view='mine';listTitle();$('library').scrollIntoView({block:'start'});
   await refresh();if(view==='mine')status.textContent='Pack submitted. It will appear in Browse after approval.';
  }catch(error){if(owner===session)feedback.textContent=error.message;}finally{button.disabled=false;}
 });
 authForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const input=authForm.elements,feedback=$('hubAuthStatus'),button=$('hubAuthSubmit');
  const email=input.email.value.trim(),password=input.password.value;
  if(signup&&(password.length<6||password!==input.confirmPassword.value)){
   feedback.textContent='Use at least six characters and confirm the same password.';return;
  }
  button.disabled=true;$('hubAuthMode').disabled=true;feedback.textContent=signup?'Creating your account…':'Signing in…';
  try{
   if(signup){
    const data=await sync.signUp(email,password,input.displayName.value);
    if(!data.session){feedback.textContent='Check your email to confirm the account, then sign in.';return;}
   }else await sync.signIn(email,password);
   await restoreSession();
   if(!session)throw Error('Could not check your Sync session.');
   authForm.reset();auth.close();
   if(returnToUpload)openUpload();
  }catch(error){feedback.textContent=/failed to fetch|networkerror/i.test(error.message)?'Could not reach Sync. Try signing in again.':error.message;}
  finally{button.disabled=false;$('hubAuthMode').disabled=false;}
 });
 $('hubSignOut').addEventListener('click',async ()=>{
  try{await sync.signOut();await restoreSession();auth.close();}
  catch(error){$('hubAuthStatus').textContent=error.message;}
 });
 window.addEventListener('storage',event=>{
  if(event.key!==authKey)return;
  restoreSession().catch(()=>{session=null;renderIdentity();resetActivity();});
 });

 const params=new URL(location.href).searchParams;
 if(Object.hasOwn(library.kinds,params.get('category'))){
  category=params.get('category');
  for(const button of kinds)button.setAttribute('aria-pressed',String(button.dataset.kind===category));
 }
 showGuide();renderIdentity();refresh();
 try{if(localStorage.getItem(authKey))restoreSession().catch(()=>{});}catch{}
 const deepLink=library.parseReference(params.get('pack'));
 if(deepLink)openPreview(deepLink);
 else if(Object.hasOwn(library.kinds,params.get('upload')))openUpload(params.get('upload'));
})();
