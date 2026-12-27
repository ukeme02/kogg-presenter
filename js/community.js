/* The published catalog is public. Sync credentials are used only for the private review workflow. */
(function (scope) {
 'use strict';

 const fields='id,title,contributor,language,song_count,status,rights_basis';
 const pageSize=24;
 const rights={
  'public-domain':'Public domain',
  original:'Original lyrics',
  permission:'Shared with permission'
 };

 async function publicPacks(params, signal){
  const {url,anonKey}=scope.KOGG_SUPABASE||{};
  if(!url||!anonKey)throw Error('Community is unavailable on this installation.');
  const endpoint=new URL('/rest/v1/community_packs',url);
  endpoint.search=new URLSearchParams({status:'eq.approved',...params});
  const response=await scope.KOGGSync.request(endpoint,{headers:{apikey:anonKey},signal,cache:'no-store',credentials:'omit'});
  if(!response.ok)throw Error('Community is unavailable. Try Refresh.');
  return response.json();
 }

 function create(deps){
  const $=id=>document.getElementById(id);
  const library=scope.KOGGCommunityLibrary;
  const updateCount=row=>{
   const ref='hymns:'+row.id;
   library.activity([ref],null,{download_id:library.downloadEvent(ref)}).then(showCounts).catch(()=>{});
  };
  function showCounts(rows){
   for(const item of $('communityPacks').querySelectorAll('[data-count]')){
    const stats=rows.find(row=>row.pack_ref===item.dataset.count);
    if(stats)item.textContent=' · ↓ '+stats.downloads;
   }
  }
  const form=$('communitySubmit'), contribution=$('communityContribute'), detail=$('communityPack');
  const selection=new Set();
  let catalogRequest, detailRequest, searchTimer, accountRequest=0, account, accountId, openRow, currentSong;

  function element(tag,text){
   const node=document.createElement(tag);
   if(text)node.textContent=text;
   return node;
  }
  function button(text,action,label){
   const node=element('button',text);node.type='button';
   if(label)node.setAttribute('aria-label',label);
   node.addEventListener('click',()=>action(node));
   return node;
  }
  function displayStatus(message){$('communityStatus').textContent=message;}
  function memberStatus(message){$('communityMemberStatus').textContent=message;}
  function closeDetail(){
   detailRequest?.abort();openRow=null;detail.hidden=true;detail.replaceChildren();
  }

  async function browse(offset=0){
   clearTimeout(searchTimer);catalogRequest?.abort();
   const request=catalogRequest=new AbortController(), list=$('communityPacks');
   if(!offset)list.replaceChildren();
   const title=$('communitySearch').value.trim().slice(0,100);
   const params={select:fields,order:'created_at.desc,id.desc',limit:String(pageSize+1),offset:String(offset)};
   if(title)params.title='ilike.*'+title.replace(/[\\%_*]/g,'\\$&')+'*';
   displayStatus('Finding published packs…');
   try{
    const rows=await publicPacks(params,AbortSignal.any([request.signal,AbortSignal.timeout(12000)]));
    if(request.signal.aborted)return;
    const visible=rows.slice(0,pageSize);
    for(const row of visible)list.append(packCard(row,false));
    if(visible.length)library.activity(visible.map(row=>'hymns:'+row.id)).then(showCounts).catch(()=>{});
    if(rows.length>pageSize){
     const more=button('More packs',node=>{node.remove();browse(offset+pageSize);});
     list.append(more);
    }
    displayStatus(list.childElementCount?'':'No published packs found.');
   }catch(error){
    if(!request.signal.aborted)displayStatus(error.name==='TimeoutError'?'Community took too long. Try Refresh.':error.message);
   }
  }

  function packCard(row,isPrivate){
   const name=element('strong',row.title);
   const meta=element('span',[row.contributor,row.language,row.song_count+(row.song_count===1?' song':' songs'),isPrivate?row.status:''].filter(Boolean).join(' · '));
   const item=button('',async node=>{
    node.setAttribute('aria-busy','true');
    try{await viewPack(row,isPrivate);}finally{node.removeAttribute('aria-busy');}
   });
   item.className='community-result';item.append(name,meta);
   if(!isPrivate){
    const count=element('small');count.dataset.count='hymns:'+row.id;
    count.title='Downloads · one per browser per day';meta.append(count);
   }
   return item;
  }

  async function viewPack(row,isPrivate){
   closeDetail();
   const request=detailRequest=new AbortController(), user=account;
   const signal=AbortSignal.any([request.signal,AbortSignal.timeout(12000)]);
   openRow={row,isPrivate};detail.hidden=false;detail.append(element('p','Loading '+row.title+'…'));
   try{
    let raw;
    if(isPrivate){
     const {data,error}=await user.client.from('community_packs').select('pack').eq('id',row.id).neq('status','approved').abortSignal(signal).maybeSingle();
     if(error)throw error;
     raw=data?.pack;
    }else{
     const [entry]=await publicPacks({id:'eq.'+row.id,select:'pack'},signal);
     raw=entry?.pack;
    }
    if(request.signal.aborted)return;
    if(!raw)throw Error('This pack is unavailable. Refresh the list.');
    renderPack(row,scope.KOGGContent.songPack(raw),isPrivate,request);
   }catch{
    if(request.signal.aborted)return;
    detail.replaceChildren(element('p','Could not open this pack. Refresh and try again.'),button('Close pack',closeDetail));
   }
  }

  function renderPack(row,pack,isPrivate,request){
   const status=element('p');status.className='hint';status.setAttribute('role','status');
   const songs=element('div');songs.className='community-list';
   for(const song of pack.songs){
    const card=element('details'), title=element('summary',song.title);
    card.append(title,element('p',song.author),element('pre',song.lyrics));
    if(song.source.credits)card.append(element('p',song.source.credits));
    if(song.source.url){
     const link=element('a','Original source');link.href=song.source.url;link.target='_blank';link.rel='noopener noreferrer';card.append(link);
    }
    if(!isPrivate)card.append(button('Review song',()=>deps.reviewSong(song),'Review '+song.title));
    songs.append(card);
   }
   const actions=element('div');actions.className='community-actions';
   if(!isPrivate)actions.append(button('Add pack to library',()=>{
    try{status.textContent=deps.addPack(pack);updateCount(row);}catch{status.textContent='Could not add the pack. Check your browser storage.';}
   }),button('Download pack',()=>{deps.downloadPack(pack);updateCount(row);}));
   if(account?.canReview){
    const review=element('div');review.className='community-actions';review.dataset.communityReview='true';
    if(row.status!=='approved')review.append(button('Approve and publish',node=>moderate(node,row,'approved',status,request)));
    if(row.status!=='declined')review.append(button(row.status==='approved'?'Unpublish':'Decline',node=>moderate(node,row,'declined',status,request)));
    actions.append(review);
   }
   actions.append(button('Close pack',closeDetail));
   detail.replaceChildren(element('h3',pack.name),element('p',[pack.contributor,row.language,rights[row.rights_basis]].join(' · ')),
    element('p',pack.permission),songs,actions,status);
   detail.scrollIntoView({block:'nearest'});
  }

  async function moderate(node,row,next,status,request){
   const user=account;
   if(!user?.canReview)return;
   const question=next==='approved'?'Publish this pack for everyone?':row.status==='approved'?'Remove this pack from the public catalog?':'Decline this submission?';
   if(!confirm(question))return;
   node.disabled=true;
   try{
    const {data,error}=await user.client.from('community_packs').update({status:next,reviewed_at:new Date().toISOString()})
     .eq('id',row.id).eq('status',row.status).select('id').abortSignal(AbortSignal.timeout(12000));
    if(error||!data.length)throw Error('The pack could not be updated. Refresh to see its current status.');
    if(account!==user)return;
    if(!request.signal.aborted)closeDetail();
    await browse();
    if(account===user){loadQueue(user);displayStatus(next==='approved'?'Pack published.':row.status==='approved'?'Pack unpublished.':'Pack declined.');}
   }catch(error){status.textContent=error.message;}
   finally{node.disabled=false;}
  }

  function renderSelections(){
   const filter=$('communitySongSearch').value.trim().toLocaleLowerCase();
   const tracks=deps.savedSongs().filter(song=>song.title.toLocaleLowerCase().includes(filter)).slice(0,30);
   const tracksList=$('communitySongs');tracksList.replaceChildren();
   for(const song of tracks){
    const label=element('label'), pick=element('input');pick.type='checkbox';pick.checked=selection.has(song.id);
    pick.addEventListener('change',()=>{if(pick.checked)selection.add(song.id);else selection.delete(song.id);countSelections();});
    label.append(pick,element('span',song.title));tracksList.append(label);
   }
   if(!tracks.length)tracksList.append(element('p',filter?'No saved songs match.':'Save a song or include the current editor song.'));
   const next=deps.currentSong();
   if(JSON.stringify(next)!==JSON.stringify(currentSong))$('communityCurrent').checked=false;
   currentSong=next;
   $('communityCurrentLabel').hidden=!currentSong?.lyrics?.trim();
   $('communityCurrentTitle').textContent='Current editor song: '+currentSong.title;
   countSelections();
  }
  function countSelections(){
   const count=selection.size+Number($('communityCurrent').checked);
   $('communitySelection').textContent=count?count+' selected':'Select songs to include.';
  }

  async function loadQueue(user){
   const queue=$('communityQueue');queue.replaceChildren();queue.hidden=true;
   const {data,error}=await user.client.from('community_packs').select(fields).in('status',['pending','declined'])
    .order('status',{ascending:false}).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(30).abortSignal(AbortSignal.timeout(12000));
   if(account!==user||!contribution.open)return;
   queue.hidden=false;
   queue.append(element('h3',user.canReview?'Review queue':'My pending and declined packs'));
   if(error||!data.length)queue.append(element('p',error?'Could not load submissions. Try Refresh.':'No pending or declined packs.'));
   else for(const row of data)queue.append(packCard(row,true));
  }

  async function accountChanged(){
   const token=++accountRequest;
   const oldId=accountId;
   const submit=form.querySelector('[type=submit]');
   account=null;form.hidden=true;$('communityQueue').hidden=true;$('communityQueue').replaceChildren();
   if(openRow?.isPrivate)closeDetail();
   else if(openRow)detail.querySelectorAll('[data-community-review]').forEach(node=>node.remove());
   if(!contribution.open||$('lyricsCommunityPane').hidden)return;
   form.hidden=false;submit.hidden=true;renderSelections();
   $('communitySignIn').hidden=true;
   memberStatus('Checking contributor access…');
   try{
    const client=await deps.getClient();
    const session=client?await client.auth.getSession():null;
    if(token!==accountRequest)return;
    if(session?.error)throw session.error;
    const id=session?.data?.session?.user?.id;
    if(oldId&&oldId!==id){form.reset();selection.clear();}
    accountId=id;
    if(!id){
     submit.hidden=false;
     memberStatus('No account needed. Enter your public name and choose songs you can share. A reviewer checks every pack.');
     return;
    }
    const credit=form.elements.contributor;
    if(!credit.value)credit.value=library.uploaderName(session.data.session.user);
    if(!credit.value)library.inbox(client,'mine').then(rows=>{
     if(token===accountRequest&&!credit.value)credit.value=library.uploaderName(session.data.session.user,rows[0]?.contributor);
    }).catch(()=>{});
    const {data,error}=await client.from('community_members').select('can_review').eq('user_id',id).abortSignal(AbortSignal.timeout(12000)).maybeSingle();
    if(token!==accountRequest)return;
    if(error)throw error;
    account={id,client,canReview:data?.can_review===true};
    submit.hidden=false;memberStatus('Packs stay private until a reviewer approves them.');
    renderSelections();
    loadQueue(account);
    if(openRow&&!openRow.isPrivate&&account.canReview)viewPack(openRow.row,false);
   }catch{if(token===accountRequest)memberStatus('Could not check contributor access. Try Refresh.');}
  }

  function selectedPack(){
   const input=form.elements;
   const songs=deps.savedSongs().filter(song=>selection.has(song.id));
   if($('communityCurrent').checked&&currentSong?.lyrics?.trim())songs.push(currentSong);
   const trackSet=new Map(songs.map(song=>[JSON.stringify([song.title,song.lyrics,song.order]),song]));
   if(!trackSet.size)throw Error('Choose at least one song.');
   const pack=scope.KOGGContent.songPack({format:'kogg-song-pack',version:1,name:input.title.value,
    contributor:input.contributor.value,permission:input.permission.value,permissionConfirmed:input.confirmed.checked,songs:[...trackSet.values()]});
   if(new Blob([JSON.stringify(pack)]).size>900000)throw Error('This pack is too large. Use smaller groups.');
   return pack;
  }
  $('communityExport').addEventListener('click',()=>{
   if(!form.reportValidity())return;
   try{
    deps.downloadPack({...selectedPack(),language:form.elements.language.value.trim(),rightsBasis:form.elements.basis.value});
    memberStatus('Pack downloaded. Open the Community library to upload it.');
   }catch(error){memberStatus(error.message);}
  });
  form.addEventListener('submit',async event=>{
   event.preventDefault();
   const user=account;
   if(!user&&form.querySelector('[type=submit]').hidden)return;
   const input=form.elements, submit=form.querySelector('[type=submit]');
   submit.disabled=true;
   try{
    const pack=selectedPack();
    const language=input.language.value.trim();
    if(!language)throw Error('Enter a language for the pack.');
    const data={pack,language,rights_basis:input.basis.value,description:pack.songs.length===1?pack.songs[0].title:pack.songs.length+' songs · '+pack.name};
    memberStatus('Sending your pack for review…');
    if(user)await library.submit(user.client,'hymns',data);
    else{
     const id=await library.submitGuest('hymns',data);
     library.rememberGuest(id,'hymns',pack.name);
    }
    if(account!==user)return;
    form.reset();selection.clear();renderSelections();
    memberStatus('Submitted for review. After approval, see download counts in Community → My submissions.');
    if(user){input.contributor.value=pack.contributor;loadQueue(user);}
   }catch(error){if(account===user)memberStatus(error.message);}
   finally{submit.disabled=false;}
  });

  $('communityRefresh').addEventListener('click',()=>{closeDetail();browse();accountChanged();});
  $('communitySearch').addEventListener('input',()=>{
   closeDetail();catalogRequest?.abort();clearTimeout(searchTimer);
   searchTimer=setTimeout(()=>browse(),250);
  });
  contribution.addEventListener('toggle',()=>{if(contribution.open)accountChanged();});
  $('communitySignIn').addEventListener('click',deps.signIn);
  $('communitySongSearch').addEventListener('input',renderSelections);
  $('communityCurrent').addEventListener('change',countSelections);
  return {open(){browse();if(contribution.open)accountChanged();},accountChanged};
 }

 scope.KOGGCommunity={create};
})(window);
