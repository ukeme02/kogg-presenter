/* Browser-first offline preparation. No account or install prompt is required. */
(function () {
  'use strict';
  let backupVersion = 0;
  let registration = null, started = false, readyState = false;const listeners=new Set();
  const status = () => document.getElementById('offlineStatus');
  const retry = () => document.getElementById('btnRetryOffline');
  const $ = id => document.getElementById(id);
  function show(message, failed = false) {
    status().textContent = message;
    retry().hidden = !failed;
    $('btnAppUpdate').textContent = window.KOGGDesktop ? 'Updates' : registration?.waiting ? 'Update ready' : backupVersion ? 'Update available' : 'Refresh app';
  }
  function waitForInstall(worker) {
    if (!worker || worker.state !== 'installing') return Promise.resolve();
    return new Promise((resolve, reject) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant') reject(new Error('Update download failed. Try again while online.'));
        else if (worker.state !== 'installing') resolve();
      });
    });
  }
  function activate(worker) {
    const serviceWorker = navigator.serviceWorker;
    return new Promise((resolve, reject) => {
      const changed = () => { clearTimeout(timer);resolve(); };
      const timer = setTimeout(() => {
        serviceWorker.removeEventListener('controllerchange', changed);
        reject(new Error('Close all KOGG and Output windows, then reopen to finish the update.'));
      }, 4500);
      serviceWorker.addEventListener('controllerchange', changed, { once: true });
      worker.postMessage({type:'activate-update'});
    });
  }
  function wireUpdateDialog() {
    const dialog = $('appUpdateDialog'), message = $('appUpdateStatus');
    const update = $('btnApplyAppUpdate'), repair = $('btnClearAppCache');
    $('btnAppUpdate').addEventListener('click', () => {
      message.textContent = registration?.waiting ? 'An update is ready. Open Output windows may need to be reopened.' : 'Check for updates and reload KOGG. Saved work and offline downloads stay.';
      update.textContent = registration?.waiting ? 'Apply update & reload' : 'Check & reload';
      if (window.KOGGDesktop) {
        $('appUpdateTitle').textContent='Windows updates';
        update.textContent='Check for updates';
        message.textContent='Presenter checks for updates at startup. You can finish presenting before installing.';
        window.KOGGDesktop.version().then(version => {
          if (!update.disabled) message.textContent='Installed version '+version+'. You can finish presenting before installing.';
        }).catch(()=>{});
      }
      const offer=backupVersion&&!registration?.waiting;
      $('backupRelease').hidden=!offer;
      if(offer)message.textContent='Presenter v'+backupVersion+' is available. The main site could not be reached. Retry after the service or view downloads on GitHub.';
      dialog.showModal();
    });
    $('btnCloseAppUpdate').addEventListener('click', () => dialog.close());
    function reloadAfter(action) {
      return async () => {
        if (navigator.onLine === false) { message.textContent = 'Go online before refreshing KOGG.'; return; }
        update.disabled = repair.disabled = true;
        try { await action();location.reload(); }
        catch (error) { message.textContent = error.message || 'Refresh failed. Try again while online.'; }
        finally { update.disabled = repair.disabled = false; }
      };
    }
    if (window.KOGGDesktop) update.addEventListener('click', async () => {
      update.disabled = repair.disabled = true;
      message.textContent = 'Checking for updates… Watch for the Windows update prompt.';
      try {
        if (!await window.KOGGDesktop.checkUpdates()) throw Error();
        message.textContent='Check complete. Follow any open update prompt.';
      } catch { message.textContent='Unable to start the updater. Try Check for updates from the KOGG icon beside the Windows clock.'; }
      finally { update.disabled = repair.disabled = false; }
    });
    else update.addEventListener('click', reloadAfter(async () => {
      message.textContent = 'Checking for updates…';
      if (registration && !registration.waiting) {
        await registration.update();
        await waitForInstall(registration.installing);
      }
      if (registration?.waiting) await activate(registration.waiting);
    }));
    repair.addEventListener('click', reloadAfter(async () => {
      message.textContent = 'Checking the connection…';
      const response = await fetch(location.href, { method: 'HEAD', cache: 'no-store' });
      if (!response.ok) throw new Error('KOGG is unreachable. Try again while online.');
      message.textContent = 'Refreshing offline files…';
      await registration?.unregister();
      if (window.caches) {
        const names = await caches.keys();
        await Promise.all(names.filter(name => name.startsWith('kogg-presenter-')).map(name => caches.delete(name)));
      }
    }));
  }
  function requestStatus() {
    const worker = registration?.installing || registration?.waiting || registration?.active;
    worker?.postMessage({type:'offline-status-request'});
  }
  async function start() {
    if (started) return;
    started = true;
    if(window.KOGGAndroid && window.parent!==window){
      readyState=true;
      show('Ready offline · installed with Android');
      const update=$('btnAppUpdate');
      update.textContent='Updates';
      update.onclick=()=>window.parent.koggStudioUpdate?.();
      listeners.forEach(fn=>fn());
      return;
    }
    wireUpdateDialog();
    retry().addEventListener('click', async () => {
      show('Preparing offline…');
      try {
        registration = await navigator.serviceWorker.register('sw.js');
        await registration.update();
        const worker = registration.installing || registration.waiting || registration.active;
        worker?.postMessage({type:'prepare-offline'});
        requestStatus();
      } catch { show('Offline setup failed — retry while online', true); }
    });
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') { show('Offline setup needs HTTPS or localhost', true); return; }
    navigator.serviceWorker.addEventListener('message', event => {
      const data = event.data;
      if (data?.type !== 'offline-status') return;
      readyState=data.ready===true;listeners.forEach(fn=>fn());
      if (data.ready) show(registration?.waiting?'Update ready':'Ready offline');
      else if (data.error) show('Offline setup incomplete — retry while online', true);
      else show(`Preparing offline… ${data.done}/${data.total}`);
    });
    navigator.serviceWorker.addEventListener('controllerchange', requestStatus);
    try {
      show('Preparing offline…');
      registration = await navigator.serviceWorker.register('sw.js');
      window.KOGGRelease?.watchWeb(registration, version=>{
        backupVersion=version;
        $('btnAppUpdate').textContent='Update available';
      });
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'redundant') show('Offline setup incomplete — retry while online', true);
          else {if(worker.state==='installed'&&registration.active)show('Update ready');else requestStatus();}
        });
      });
      requestStatus();
    } catch { show('Offline setup failed — retry while online', true); }
  }
  window.KOGGOffline = {start,requestStatus,status:()=>({ready:readyState}),subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);}};
})();
