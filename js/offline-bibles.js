/* The operator and phone share offline choices on the same origin. This module never
   selects a live passage, writes the service plan or sends commands to Output. */
(() => {
  'use strict';
  const editions = window.KOGGOfflineEditions;
  const entries = new Map(editions.map(b => [b.file,b]));
  const prefKey = 'kogg-offline-bibles-v1', storeKey = 'kogg-bible-library-v1';
  const bundled = !!window.KOGGAndroid;
  const base = new URL('../',document.currentScript.src);
  const url = file => new URL(file,base).href;
  const id = file => file.slice(5,-5);
  const mb = bytes => (bytes/1000000).toFixed(1)+' MB';
  const core = new Set(['data/kjv.json','data/bsb.json','data/kjvs.json','data/ibibio.json']);
  const sharedCore=new Set();
  let quick=false, current=()=>'', changed=()=>{}, dialog, busy=false;
  function fixed(file) {
    return core.has(file) && (bundled || !quick || sharedCore.has(file) || file==='data/kjv.json' || file==='data/bsb.json');
  }
  function prefs() {
    try {
      const p=JSON.parse(localStorage.getItem(prefKey));
      if(Array.isArray(p?.files)){
        const files=[...new Set(p.files.filter(f=>entries.has(f)))];
        return {files,defaultFile:files.includes(p.defaultFile)?p.defaultFile:''};
      }
    } catch {}
    return {files:[],defaultFile:''};
  }
  function commit(files,defaultFile) {
    const value=JSON.stringify({files:[...files],defaultFile});
    try {
      localStorage.setItem(prefKey,value);
      if(localStorage.getItem(prefKey)!==value)throw Error();
    } catch { throw Error('Could not save settings. Allow storage on this device and try again.'); }
  }
  // The main worker can compress its core editions. Phone and full views may
  // have separate worker scopes but can use the same verified offline copies.
  async function cached(file,onlyWorker=false) {
    if(bundled || !entries.has(file))return null;
    try {
      const keys=(await caches.keys()).filter(key=>(key===storeKey&&!onlyWorker) || /^kogg-presenter-v\d+$/.test(key)).reverse();
      for(const key of keys) {
        const hit=await (await caches.open(key)).match(url(file));
        if(!hit?.ok)continue;
        if(key===storeKey&&hit.headers.get('X-Kogg-Edition')!==entries.get(file).sha256)continue;
        if(hit.headers.get('X-Kogg-Offline-Encoding')==='gzip'){
          if(typeof DecompressionStream==='undefined')continue;
          return new Response(hit.body.pipeThrough(new DecompressionStream('gzip')));
        }
        return hit;
      }
    } catch {}
    return null;
  }
  async function read(file) {
    if(!entries.has(file))throw Error('This edition is not available for offline use.');
    if(!bundled) {
      const hit=await cached(file);
      if(hit)return hit;
    }
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),30000);
    let response;
    try {response=await fetch(url(file),{signal:controller.signal});}
    catch(error) {
      if(error.name==='AbortError')throw Error('The download timed out. Please retry.');
      throw error;
    } finally {clearTimeout(timeout);}
    if(!response.ok)throw Error('Reconnect to download '+entries.get(file).name+'.');
    return response;
  }
  async function prepare(file) {
    if(fixed(file)||bundled||await cached(file))return;
    const b=entries.get(file), res=await read(file);
    const bytes=await res.arrayBuffer();
    if(bytes.byteLength!==b.bytes)throw Error('Incomplete download for '+b.name+'. Please retry.');
    const digest=await crypto.subtle.digest('SHA-256',bytes);
    const hex=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    if(hex!==b.sha256)throw Error(b.name+' has changed. Refresh the app before downloading.');
    if(!await cached(file)) {
      const cache=await caches.open(storeKey);
      await cache.put(url(file),new Response(bytes,{headers:{'Content-Type':'application/json','X-Kogg-Edition':b.sha256}}));
    }
    if(!await cached(file))throw Error('Storage unavailable. Check free space and try again.');
  }
  async function remove(file) {
    if(!entries.has(file)||fixed(file)||file===current())throw Error('Switch to another Bible first.');
    if(bundled)return;
    // The other view may use this as a core asset. Never touch core worker data.
    if(core.has(file)){
      await (await caches.open(storeKey)).delete(url(file));
      return;
    }
    await window.KOGGBibleDownloads.create({caches,href:base.href,files:[file]}).remove(file);
  }
  function forget(file) {
    const p=prefs();
    if(p.files.includes(file))commit(p.files.filter(f=>f!==file),p.defaultFile===file?'':p.defaultFile);
  }
  function setup() {
    dialog=document.createElement('dialog');
    dialog.id='offlineLibrary';
    dialog.setAttribute('aria-labelledby','offlineHeading');
    dialog.innerHTML='<header><div><small>ON THIS DEVICE</small><h2 id="offlineHeading">Offline Bibles</h2></div><button type="button" aria-label="Close offline Bibles" data-close>×</button></header>'+
      '<div class="ob-settings"><label for="obDefault">Open Presenter with</label><select id="obDefault" aria-label="Default Bible"></select>'+
      '<p id="obHint"></p><input id="obSearch" type="search" aria-label="Find an offline Bible" placeholder="Find a Bible or language"></div>'+
      '<div id="obList"></div><footer><div id="obStatus" role="status" aria-live="polite"></div><button id="obSave" type="button">Save choices</button></footer>';
    document.body.appendChild(dialog);
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.oncancel=e=>{if(busy)e.preventDefault();};
    dialog.addEventListener('keydown',e=>e.stopPropagation());
  }
  async function open() {
    if(busy)return;
    if(!dialog)setup();
    if(dialog.open)return;
    const get=s=>dialog.querySelector(s);
    const list=get('#obList'), search=get('#obSearch'), def=get('#obDefault'), save=get('#obSave'), status=get('#obStatus');
    const before=prefs(), selected=new Set(before.files), found=new Set(), inputs=new Map();
    const setBusy=value=>{
      busy=value;
      for(const el of [def,search,save,get('[data-close]')])el.disabled=value;
      for(const [file,input] of inputs)input.disabled=value || fixed(file) || (file===current() && found.has(file));
    };
    search.value='';list.replaceChildren();def.replaceChildren(new Option('Last Bible used',''));
    for(const b of editions)def.add(new Option(b.name+' · '+b.short,b.file));
    def.value=before.defaultFile;
    get('#obHint').textContent= (bundled?'All 19 editions are on your phone. Tick your favourites.':'Tick to download. Untick to remove a download.')+' The default takes effect next launch.';
    status.textContent='Checking this device…';setBusy(true);dialog.showModal();
    const sizes=()=>[...selected].filter(f=>!found.has(f)&&!bundled&&!fixed(f)).reduce((total,f)=>total+entries.get(f).bytes,0);
    const removals=()=>[...found].filter(f=>!selected.has(f)&&!fixed(f));
    function summary(){
      const bytes=sizes(), out=removals().length;
      status.textContent=selected.size+' selected'+(bytes?' · '+mb(bytes)+' to download':'')+(out?' · '+out+(bundled?' to hide':' to remove'):'');
      save.textContent=bytes?'Download & save':'Save choices';
    }
    function row(b) {
      const file=b.file, was=found.has(file), item=document.createElement('label'), detail=document.createElement('span');
      item.className='ob-row';
      const language=['ibibio','efik-nt','hausa','yoruba','igbo'].includes(id(file))?'':'English';
      item.dataset.search=[b.name,b.short,id(file),language].join(' ').toLowerCase();
      const input=document.createElement('input');input.type='checkbox';input.value=file;input.checked=selected.has(file);
      input.setAttribute('aria-label',b.name+' offline');
      const title=document.createElement('b'), sub=document.createElement('small'), badge=document.createElement('small');
      title.textContent=b.name;sub.textContent=b.short;
      detail.append(title,sub);item.append(input,detail,badge);
      function paint(){
        const label=fixed(file)?'Included':was&&file===current()?'In use':bundled?'In APK':was?'Saved offline':'Download';
        badge.textContent=label+' · '+mb(b.bytes);
        item.classList.toggle('ob-picked',input.checked);
      }
      input.onchange=()=>{
        if(input.checked)selected.add(file);
        else {selected.delete(file);if(def.value===file)def.value='';}
        paint();summary();
      };
      inputs.set(file,input);paint();list.append(item);
    }
    async function refresh() {
      found.clear();sharedCore.clear();
      if(quick&&!bundled){
        for(const file of core)if(!fixed(file)&&await cached(file,true))sharedCore.add(file);
      }
      for(const b of editions){
        const file=b.file;
        if(fixed(file)||(bundled?before.files.includes(file):!!(await cached(file))))found.add(file);
      }
      for(const file of found)selected.add(file);
      list.replaceChildren();inputs.clear();
      // Keep the editable choices visible even on a small phone.
      const rank=b=>fixed(b.file)?2:selected.has(b.file)?0:1;
      [...editions].sort((a,b)=>rank(a)-rank(b)).forEach(row);
      search.oninput=()=>{
        const term=search.value.toLowerCase().trim();
        let count=0;
        for(const el of list.children){el.hidden=!el.dataset.search.includes(term);if(!el.hidden)count++;}
        if(!count)status.textContent='No matching offline Bible.';else summary();
      };
      search.oninput();list.scrollTop=0;
      def.onchange=()=>{
        const input=inputs.get(def.value);
        if(input){input.checked=true;input.onchange();}
        summary();
      };
      summary();
    }
    try {await refresh();}finally{setBusy(false);}
    save.onclick=async()=>{
      if(busy)return;
      setBusy(true);
      try {
        const old=prefs();
        if(JSON.stringify(old)!==JSON.stringify(before))throw Error('Your choices changed in another window. Reopen Offline Bibles.');
        for(const file of selected){
          if(found.has(file)||fixed(file)||bundled)continue;
          status.textContent='Saving '+entries.get(file).name+'…';
          await prepare(file);
        }
        const out=removals();
        if(out.includes(current()))throw Error('Switch to another Bible before removing the active edition.');
        if(out.length&&!bundled){
          const reg=await navigator.serviceWorker?.getRegistration?.(base.href);
          if(reg?.installing||reg?.waiting)throw Error('An update is pending. Reopen Presenter before removing downloads.');
        }
        if(JSON.stringify(prefs())!==JSON.stringify(before))throw Error('Choices changed in another window. Reopen Offline Bibles.');
        // Write the new preference before deleting anything. A failed download
        // or blocked storage must never discard a previously working default.
        commit(selected,def.value);
        try {
          for(const file of out)await remove(file);
        } catch(error) {
          commit(before.files,before.defaultFile);
          throw error;
        }
        changed(out);
        dialog.close();
        const label=entries.get(def.value)?.name;
        const notice=document.createElement('div');
        notice.className='ob-notice';notice.setAttribute('role','status');
        notice.textContent=label?'Saved. '+label+' will open next time.':'Offline choices saved.';
        document.body.append(notice);setTimeout(()=>notice.remove(),3500);
      } catch(error) {
        status.textContent=error.name==='QuotaExceededError'?'Not enough space. Free storage and retry.':error instanceof TypeError?'Download failed. Check your connection and try again.':error.message;
      } finally {setBusy(false);}
    };
  }
  window.KOGGOfflineBibles={
    prefs,read,forget,entries,id,open,bundled,core,
    init(options) {
      quick=!!options.quick;current=options.current;changed=options.changed;
      document.getElementById('manageOffline').onclick=open;
      window.addEventListener('storage',event=>{
        if(event.key!==prefKey)return;
        const p=prefs();
        let previous;
        try{previous=JSON.parse(event.oldValue)?.files;}catch{}
        changed(Array.isArray(previous)?previous.filter(file=>!p.files.includes(file)):[]);
      });
    },
    dismiss(){if(!dialog?.open)return false;if(!busy)dialog.close();return true;}
  };
})();
