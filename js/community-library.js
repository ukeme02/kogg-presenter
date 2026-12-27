/* Community file formats and catalog access shared by the website and Presenter. */
(function (scope) {
 'use strict';
 const node=typeof module==='object'&&module.exports;
 const hymnTool=node?require('./content.js'):scope.KOGGContent;
 const lyricTool=node?require('./lyrics.js'):scope.KOGGLyrics;
 const bibleTool=node?require('./scripture-tools.js'):scope.KOGGScripture;
 const slideTool=node?require('./slides.js'):scope.KOGGSlides;
 const kinds={
  hymns:{label:'Hymns & lyrics',item:'song',table:'community_packs',max:1000000},
  bible:{label:'Bibles',item:'book',table:'community_resources',max:8000000},
  template:{label:'Templates',item:'slide',table:'community_resources',max:160000}
 };
 const rights={'public-domain':'Public domain',original:'Original work',permission:'Shared with permission'};
 const idPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
 const summary='id,kind,title,contributor,language,description,item_count,rights_basis,created_at';
 const hymnFields='id,title,contributor,language,description,rights_basis,pack,status';
 const resourceFields='id,kind,title,contributor,language,description,rights_basis,permission,source_url,pack,builtin_file,status';
 const pageSize=18;

 function required(value,max,label) {
  const text=typeof value==='string'?value.trim():'';
  if(!text||text.length>max)throw Error('Enter '+label+' (up to '+max+' characters).');
  return text;
 }
 function safeSource(value) {
  if(!value)return '';
  try{
   const source=new URL(value);
   if(source.protocol==='https:'&&!source.username&&!source.password&&source.href.length<=1000)return source.href;
  }catch{}
  return '';
 }
 function cleanBible(data) {
  if(!bibleTool.bibleData(data))throw Error('Use a KOGG Bible JSON with 66 book entries in canonical order. New Testament packs keep the first 39 entries empty.');
  const books=data.books.map(book=>({
   name:required(book.name,100,'a name for each book'),
   ...(typeof book.localName==='string'&&book.localName.trim()?{localName:book.localName.trim().slice(0,100)}:{}),
   chapters:book.chapters
  }));
  const bible={translation:required(data.translation,120,'the Bible translation'),books};
  if(data.metadata?.scope==='NT')bible.metadata={scope:'NT'};
  if(typeof data.verseNumbering==='string')bible.verseNumbering=data.verseNumbering.slice(0,150);
  if(typeof data.numberingNote==='string')bible.numberingNote=data.numberingNote.slice(0,800);
  return bible;
 }
 function templateFromDeck(name,deck) {
  const style=raw=>{
   const {bgImage,bgImageId,...portable}=slideTool.style(raw||{});
   return portable;
  };
  if(!Array.isArray(deck?.items)||deck.items.length>100)throw Error('Choose a template with up to 100 slides.');
  const items=deck.items.filter(item=>typeof item?.title==='string'&&item.title.trim())
   .map(item=>({title:required(item.title,240,'slide text'),style:style(item.style)}));
  if(!items.length)throw Error('Add at least one slide with text.');
  return {format:'kogg-slide-template',version:1,name:required(name,200,'a template name'),
   deck:{uniform:deck.uniform!==false,shared:style(deck.shared),items}};
 }
 function cleanTemplate(raw) {
  if(raw?.format!=='kogg-slide-template'||raw.version!==1)throw Error('Choose a KOGG Slides template JSON.');
  return templateFromDeck(raw.name,raw.deck);
 }
 function packFile(kind,value) {
  if(kind==='hymns')return hymnTool.songPack(value);
  if(kind==='bible')return cleanBible(value);
  if(kind==='template')return cleanTemplate(value);
  throw Error('Choose a supported Community category.');
 }
 function submission(kind,raw,metadata,isText=false) {
  if(!Object.hasOwn(kinds,kind)||!Object.hasOwn(rights,metadata.basis))throw Error('Choose a category and sharing rights.');
  if(metadata.confirmed!==true)throw Error('Confirm that you can distribute this material.');
  const title=required(metadata.title,200,'a pack title'), contributor=required(metadata.contributor,200,'your public credit');
  const language=required(metadata.language,80,'a language'), description=required(metadata.description,600,'a short description');
  const permission=required(metadata.permission,2000,'a source or permission statement');
  const url=safeSource(metadata.source?.trim());
  if(metadata.source?.trim()&&!url)throw Error('Enter a complete HTTPS source link.');
  if(kind==='hymns'){
   if(!isText&&(raw?.format!=='kogg-song-pack'||raw.version!==1))throw Error('Choose a KOGG song pack JSON or a plain-text song.');
   const songs=isText?[lyricTool.importText(raw)]:raw.songs;
   const sourceSongs=Array.isArray(songs)&&url?songs.map(song=>({...song,source:{...song?.source,url:song?.source?.url||url}})):songs;
   return {pack:hymnTool.songPack({format:'kogg-song-pack',version:1,name:title,contributor,permission,permissionConfirmed:true,songs:sourceSongs}),
    language,description,rights_basis:metadata.basis};
  }
  const pack=packFile(kind,raw);
  return {kind,title,contributor,language,description,permission,permission_confirmed:true,rights_basis:metadata.basis,source_url:url||null,pack};
 }
 // Offline editions have permanent public references so a share link also
 // works on a newly installed copy of Presenter. Never store external media.
 const editions=[
  ['daybreak','Sunday at Sunrise','A complete welcome, worship and sending sequence for Sunday morning.',
   ['Welcome Home','Let us worship together','Opening Prayer','Praise & Worship','Scripture Reading','The Message','Giving with Gratitude','Peace be with you']],
  ['night','Night of Worship','A reflective evening set with space for prayer, music and stillness.',
   ['Night of Worship','Come as you are','Songs of Praise','A Moment of Stillness','Prayer for Our City','A Song of Hope','Go in peace']],
  ['linen','The Communion Table','Warm ivory slides for a service of remembrance and thanksgiving.',
   ['The Lord’s Table','Invitation to Communion','A Prayer of Thanks','The Bread','The Cup','Together in Christ','Closing Blessing']],
  ['grove','Prayer Gathering','Guided intercession for families, neighbours and church leaders.',
   ['Gather in Prayer','Give Thanks','For Our Families','For Our Neighbours','For Those Who Lead','Silent Prayer','Amen']],
  ['ember','Harvest Celebration','Welcome the congregation, invite testimonies and celebrate generosity.',
   ['Harvest Sunday','A Song of Thanksgiving','Stories of Grace','Harvest Offering','Prayer of Dedication','A Joyful Sending']],
  ['tide','Baptism Sunday','A bright, flowing sequence for baptism vows and a church welcome.',
   ['Baptism Sunday','Stories of Faith','Baptismal Vows','Into the Water','New Life in Christ','Welcome to the Family','A Prayer of Blessing']]
 ];
 const starters=editions.map(([background,title,description,titles],index)=>{
  const shared={background,dim:0,fontSize:12,textColor:background==='linen'?'#322619':'#ffffff'};
  return {kind:'template',id:'6f676700-2026-4000-8000-'+String(index+1).padStart(12,'0'),
   title,description,item_count:titles.length,language:'English',contributor:'KOGG MEDIA AFRICA LABS',
   rights_basis:'permission',status:'approved',permission:'Use and adapt these slides for your services.',
   studio:true,pack:templateFromDeck(title,{uniform:true,shared,items:titles.map(title=>({title}))})};
 });
 function featured(kind,query='') {
  if(kind!=='all'&&kind!=='template')return [];
  const term=query.trim().toLowerCase();
  return starters.filter(row=>[row.title,row.contributor,row.description,row.language,...row.pack.deck.items.map(s=>s.title)]
   .some(value=>value.toLowerCase().includes(term)));
 }

 async function activity(refs,client,patch={}) {
  const {url,anonKey}=scope.KOGG_SUPABASE;
  const headers={'Content-Type':'application/json',apikey:anonKey};
  if(client){
   const result=await client.auth.getSession();
   const token=result.data?.session?.access_token;
   if(result.error||!token)throw Error('Sign in again to like this pack.');
   headers.Authorization='Bearer '+token;
  }
  const response=await scope.KOGGSync.request(new URL('/rest/v1/rpc/community_activity',url),{
    method:'POST',headers,body:JSON.stringify({refs,...patch}),signal:AbortSignal.timeout(13000),credentials:'omit',cache:'no-store',keepalive:!!patch.download_id
  });
  if(!response.ok)throw Error('Community activity is unavailable. Try again later.');
  const data=await response.json();
  if(!Array.isArray(data))throw Error('Community activity is unavailable.');
  return data;
 }
 function downloadEvent(ref){
  // Random per pack and UTC day. Retries on the same browser do not inflate totals.
  const key='kogg-community-download:'+ref,day=new Date().toISOString().slice(0,10);
  const event=crypto.randomUUID();
  try{
   const [date,id]=(localStorage.getItem(key)||'').split('/');
   if(date===day&&idPattern.test(id))return id;
   localStorage.setItem(key,day+'/'+event);
  }catch{}
  return event;
 }
 function fileBytes(value) { return new Blob([JSON.stringify(value)]).size; }
 function fileFor(entry) {
  if(entry.kind==='hymns')return entry.pack;
  return {...entry.pack,community:{title:entry.title,contributor:entry.contributor,rights:entry.permission,source:entry.source_url||''}};
 }
 function download(value,title) {
  const name=title.normalize('NFKC').replace(/[^\p{L}\p{N}-]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,85)||'community-pack';
  const url=URL.createObjectURL(new Blob([JSON.stringify(value,null,value.books?0:2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download=name+'.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 function reference(kind,id) { return Object.hasOwn(kinds,kind)&&idPattern.test(id||'')?{kind,id}:null; }
 function parseReference(value) { const [kind,id,extra]=String(value||'').split(':');return extra===undefined?reference(kind,id):null; }
 function searchFilter(value) { return 'ilike.*'+value.trim().slice(0,120).replace(/[\\%_*]/g,'\\$&')+'*'; }

 async function publicRows(table,params,signal) {
  const {url,anonKey}=scope.KOGG_SUPABASE||{};
  if(!url||!anonKey)throw Error('Community is unavailable on this installation.');
  const target=new URL('/rest/v1/'+table,url);target.search=new URLSearchParams(params);
  const timeout=AbortSignal.timeout(22000);
  const response=await scope.KOGGSync.request(target,{headers:{apikey:anonKey},signal:signal?AbortSignal.any([signal,timeout]):timeout,cache:'no-store',credentials:'omit'});
  if(!response.ok)throw Error('Could not reach Community. Try again in a moment.');
  return response.json();
 }
 function catalog({kind,query='',offset=0,signal,saved}={}) {
  const params={select:summary,order:'created_at.desc,id.desc',limit:String(pageSize+1),offset:String(offset)};
  if(Object.hasOwn(kinds,kind))params.kind='eq.'+kind;
  if(saved){
   const ids=saved.map(parseReference).filter(Boolean).map(item=>item.id);
   if(!ids.length)return Promise.resolve([]);
   params.id='in.('+ids.join(',')+')';
  }
  if(query.trim())params.search_text=searchFilter(query);
  return publicRows('community_catalog',params,signal);
 }
 async function load(kind,id,{client,signal}={}) {
  if(!reference(kind,id))throw Error('This Community link is invalid.');
  const local=kind==='template'&&starters.find(row=>row.id===id);
  if(local)return {...local,pack:packFile(kind,local.pack)};
  const entry=kinds[kind],fields=kind==='hymns'?hymnFields:resourceFields;
  let row;
  if(client){
   let query=client.from(entry.table).select(fields).eq('id',id);
   if(kind!=='hymns')query=query.eq('kind',kind);
   const {data,error}=await query.abortSignal(signal||AbortSignal.timeout(22000)).maybeSingle();
   if(error)throw Error('Could not open this pack. Try again.');
   row=data;
  }else{
   const params={select:fields,id:'eq.'+id,status:'eq.approved'};
   if(kind!=='hymns')params.kind='eq.'+kind;
   [row]=await publicRows(entry.table,params,signal);
  }
  if(!row)throw Error('This pack is unavailable. It may have been unpublished.');
  if(row.builtin_file){
   if(kind!=='bible'||row.builtin_file!=='data/web.json')throw Error('This bundled resource is unavailable.');
   const response=await fetch(row.builtin_file,{signal:signal||AbortSignal.timeout(22000)});
   if(!response.ok)throw Error('Could not load the bundled Bible.');
   row.pack=await response.json();
  }
  const pack=packFile(kind,row.pack);
  return {...row,kind,pack,permission:row.permission||pack.permission,source_url:safeSource(row.source_url)};
 }
 async function inbox(client,scopeName,offset=0,signal=AbortSignal.timeout(22000)) {
  const {data,error}=await client.from('community_inbox').select(summary+',status').eq('scope',scopeName)
   .order('created_at',{ascending:false}).order('id',{ascending:false}).range(offset,offset+pageSize).abortSignal(signal);
  if(error)throw Error('Could not load the submission list.');
  return data;
 }
 function uploaderName(user,previous=''){
  const profile=user?.user_metadata||{};
  for(const name of [profile.display_name,profile.full_name,profile.name,previous]){
   if(typeof name==='string'&&name.trim()&&!name.includes('@'))return name.trim().slice(0,200);
  }
  return '';
 }
 const receiptKey='kogg-community-guest-receipts';
 function receipts(){
  try{return JSON.parse(localStorage.getItem(receiptKey)||'[]').filter(row=>reference(row?.kind,row?.id)&&typeof row.title==='string').slice(0,40);}
  catch{return [];}
 }
 function rememberGuest(id,kind,title){
  const updated=[{id,kind,title},...receipts()].slice(0,40);
  try{localStorage.setItem(receiptKey,JSON.stringify(updated));}catch{}
  return updated;
 }
 async function submitGuest(kind,data) {
  if(kind!=='hymns'&&kind!=='bible')throw Error('Sign in to share templates.');
  const {url,anonKey}=scope.KOGG_SUPABASE;
  const response=await scope.KOGGSync.request(new URL('/rest/v1/rpc/submit_guest_pack',url),{
   method:'POST',headers:{apikey:anonKey,'Content-Type':'application/json'},
   body:JSON.stringify({category:kind,submission:data}),signal:AbortSignal.timeout(45000),credentials:'omit',cache:'no-store'
  });
  const result=await response.json().catch(()=>null);
  if(!response.ok||!reference(kind,result)){
   if(result?.message==='Guest upload limit reached')throw Error('Guest uploads are busy. Try later or use your Sync account.');
   if(result?.message==='This pack has already been submitted today')throw Error('This pack has already been sent for review today.');
   throw Error('Could not submit the pack. Check the file format and your connection, then retry.');
  }
  return result;
 }
 async function submit(client,kind,data) {
  const {error}=await client.from(kinds[kind].table).insert(data).abortSignal(AbortSignal.timeout(22000));
  if(error)throw Error(/eight packs/i.test(error.message)?error.message:'Could not submit this pack. Check your connection and try again.');
 }
 async function moderate(client,pack,status) {
  if(!reference(pack.kind,pack.id)||!['approved','declined'].includes(status))throw Error('Choose a review action.');
  const {data,error}=await client.from(kinds[pack.kind].table).update({status,reviewed_at:new Date().toISOString()})
   .eq('id',pack.id).eq('status',pack.status).select('id').abortSignal(AbortSignal.timeout(22000));
  if(error||!data?.length)throw Error('This submission could not be updated. Refresh to see its current status.');
 }

 const api={uploaderName,receipts,rememberGuest,submitGuest,featured,activity,downloadEvent,kinds,rights,pageSize,packFile,submission,templateFromDeck,download,fileBytes,fileFor,reference,parseReference,safeSource,catalog,load,inbox,submit,moderate};
 if(node)module.exports=api;else scope.KOGGCommunityLibrary=api;
})(typeof window==='object'?window:globalThis);
