/* KOGG Presenter — operator logic */
'use strict';

/* ---------- storage helpers ---------- */
const LS = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(key, value) {
    if(key===K.service||key===K.plans)value=window.KOGGLicensed?.portable(value)||value;
    if(key===K.service && Array.isArray(value)){
      if(window.__lyricsReady){lyricSession.service=value.filter(item=>item.sessionOnly);saveLyricSession();}
      value=value.filter(item=>!item.sessionOnly);
    }
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (err) {
      const notice = document.getElementById('storageNotice') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'storageNotice', role: 'alert' }));
      notice.textContent = 'Storage is unavailable or full. Your latest change could not be saved. Export a backup and free space before continuing.';
      notice.style.cssText = 'position:fixed;bottom:0;left:0;right:0;padding:16px;background:#9b2020;color:white;z-index:99999';
      throw err;
    }
    if(window.__koggBoot&&key===K.themes&&channel)channel.postMessage({type:'themes-update',themes:value});
    if(window.__koggBoot&&(key===K.themes||key===K.settings))window.KOGGOBS?.publish();
    // library changes mark the cloud copy out of date (auto-sync — see CLOUD section)
    if (window.__koggBoot &&
        (key === K.songs || key === K.themes || key === K.service || key === K.plans)) markDirty();
  },
};
const K = { songs: 'cp_songs', themes: 'cp_themes', service: 'cp_service',
            settings: 'cp_settings', live: 'cp_live', plans: 'cp_plans' };

/* ---------- shared slide helpers (kept in sync with display.js) ---------- */
function stripStrongs(s) {
  return String(s).replace(/\[(?:G|H)\d{1,5}]/g, '').replace(/ {2,}/g, ' ');
}
function withStrongsHtml(s) {
  // escape first, then turn [G12]/[H1234] markers into clickable <sup> numbers (preview only)
  return esc(String(s)).replace(/\[(G|H)(\d{1,5})]/g, '<sup class="sn" data-sn="$1$2" title="Tap — meaning on screen">$2</sup>').replace(/ {2,}/g, ' ');
}
function songToSlides(song) {
  return window.KOGGLyrics.slides(!isHymnSong(song)&&!song.linesPerSlide?window.KOGGLyrics.prepare(song,4,{smart:true}):song);
}
function scriptureToSlides(books, bookIdx, chFrom, vFrom, vTo) {
  const book = books[bookIdx];
  const slides = [];
  if (!book?.chapters[chFrom - 1]) return slides;
  for (let v = vFrom; v <= vTo; v++) {
    const text = book.chapters[chFrom - 1][v - 1];
    if (text == null) continue;  // skip missing verses instead of breaking
    if (!text.trim()) continue;
    const licensed = typeof bible!=='undefined' && typeof window!=='undefined' && window.KOGGBibles?.managedEdition(bible) && books===bible.books;
    slides.push({ text, label: `${book.name} ${chFrom}:${v}`, ...(licensed?{
      scriptureRef:{translation:bible.provider==='nlt'?'nlt:NLT':'api:'+bible.translation,bookIdx,ch:chFrom,vFrom:v,vTo:v},
      license:window.KOGGBibles.chapterLicense(bible,bookIdx,chFrom)
    }:{}) });
  }
  return slides;
}

/* ---------- state ---------- */
let bible = null;            // {translation, books:[{name, chapters:[[...]]}]}
let searchIndex = null;      // built when full-text search is first used
let songs = LS.get(K.songs, []);
let themes = LS.get(K.themes, null);
let service = LS.get(K.service, []);   // [{id,type,title,slides:[{text,label}]}]
let live = LS.get(K.live, { mode: 'blank', slides: [], index: 0, lowerThird: { on: false, l1: '', l2: '' } });   // plain black screen until you pick something
if(window.KOGGLicensed.edition(live.slides?.[live.index]?.scriptureRef?.translation||live.scripture?.translation)&&!window.KOGGLicensed.current(live.slides?.[live.index])){live={...live,mode:'blank',slides:[]};LS.set(K.live,live);}
let outputIsConnected = false;
let editingSongId = null;

const DEFAULT_THEMES = [
  { id: 't1', name: 'Black',       bg: '#000000',                                          bgImage: '', textColor: '#ffffff', font: "'Nunito Sans Expanded', Georgia, serif", fontSize: 15, fillScreen:true, fontScale:1, margin:4, lineHeight:1.18, align: 'center', weight: '700' },
  { id: 't2', name: 'Sunset',      bg: 'linear-gradient(135deg,#1a2a6c,#b21f1f,#fdbb2d)', bgImage: '', textColor: '#ffffff', font: "'Nunito Sans Expanded', Georgia, serif", fontSize: 15, fillScreen:true, fontScale:1, margin:4, lineHeight:1.18, align: 'center', weight: '700' },
  { id: 't3', name: 'Deep Blue',   bg: 'linear-gradient(135deg,#0f2027,#203a43,#2c5364)', bgImage: '', textColor: '#ffffff', font: "'Nunito Sans Expanded', Georgia, serif", fontSize: 15, fillScreen:true, fontScale:1, margin:4, lineHeight:1.18, align: 'center', weight: '700' },
  { id: 't4', name: 'Emerald',     bg: 'linear-gradient(135deg,#134e5e,#71b280)',          bgImage: '', textColor: '#ffffff', font: "'Nunito Sans Expanded', Georgia, serif", fontSize: 15, fillScreen:true, fontScale:1, margin:4, lineHeight:1.18, align: 'center', weight: '700' },
];
window.KOGG_DEFAULT_THEMES=JSON.parse(JSON.stringify(DEFAULT_THEMES));
if (!themes || !themes.length) { themes = DEFAULT_THEMES; LS.set(K.themes, themes); }
// migrate older saved themes to the new default scripture font (only untouched defaults)
const DEFAULT_FONT = "'Nunito Sans Expanded', Georgia, serif";
themes = themes.map(t => {
  t = Object.assign({ align: 'center', weight: '400' }, t);
  if(t.fillScreen===undefined){t.fillScreen=true;t.fontScale=1;if(t.fontSize===7)t.fontSize=15;if(t.margin===undefined||t.margin===8)t.margin=4;if(t.lineHeight===undefined||t.lineHeight===1.35)t.lineHeight=1.18;}
  if (t.font === 'Georgia, serif') t.font = DEFAULT_FONT;
  if (t.weight === undefined) t.weight = '700';
  // the default theme (t1) was Sunset until Oct 2026 — switch untouched copies to Black
  if (t.id === 't1' && t.name === 'Sunset' &&
      t.bg === 'linear-gradient(135deg,#1a2a6c,#b21f1f,#fdbb2d)' && !t.bgImage && !t.bgImageId) {
    t.name = 'Black'; t.bg = '#000000';
  }
  return t;
});
LS.set(K.themes, themes);
let currentThemeId = LS.get(K.settings, {}).currentThemeId || themes[0].id;
/* The emphasis colour is central: the live theme's picked colour feeds every deck's
   word highlights through the --kogg-hl variable (KOGG yellow by default). */
function applyEmphasisColor() {
  const t = themes.find(x => x.id === currentThemeId) || themes[0];
  document.documentElement?.style?.setProperty?.('--kogg-hl', /^#[0-9a-fA-F]{6}$/.test(t?.hlColor || '') ? t.hlColor : '#ffd83d');
}
applyEmphasisColor();

const $ = id => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const operatorRun=uid();
let cueSequence=0;

/* ---------- image assets (IndexedDB, inline fallback) ---------- */
/* Anything bigger than ~160KB is stored in IndexedDB (js/idb.js) so it never
   blows the localStorage quota. Keys inside themes/settings only carry the id. */
const ASSET_INLINE_LIMIT = 160 * 1024;
async function storeImage(dataURL, prefix) {
  if (dataURL.length <= ASSET_INLINE_LIMIT) return dataURL;
  const id = `${prefix}-${uid()}`;
  const ok = window.KOGGAssets ? await window.KOGGAssets.put(id, dataURL) : false;
  return ok ? { id } : dataURL;
}
function themeSave() { LS.set(K.themes, themes); }

/* one-time migration: existing big inline images move into IndexedDB */
(async function migrateImagesToIdb() {
  if (!window.KOGGAssets) return;
  let changed = false;
  for (const t of themes) {
    if (t.bgImage && t.bgImage.length > ASSET_INLINE_LIMIT) {
      const id = 'bg-' + uid();
      if (await window.KOGGAssets.put(id, t.bgImage)) { t.bgImageId = id; t.bgImage = ''; changed = true; }
    }
  }
  const s = LS.get(K.settings, {});
  if (s.logoImage && s.logoImage.length > ASSET_INLINE_LIMIT) {
    const id = 'logo-' + uid();
    if (await window.KOGGAssets.put(id, s.logoImage)) { s.logoId = id; s.logoImage = ''; changed = true; }
  }
  if (changed) { themeSave(); LS.set(K.settings, s); }
})();

/* ---------- sync to display ---------- */
const channel = ('BroadcastChannel' in window) ? new BroadcastChannel('kogg-presenter') : null;
let presentationRequest=0;
const licensedReporter=window.KOGGLicensed?.create({storage:localStorage,fetch:window.fetch.bind(window),url:window.KOGGLicensed.endpoint(location),crypto:window.crypto,locks:navigator.locks,onError:message=>{if($('modeHint'))$('modeHint').textContent=message;}});
const licensedSearchReporter=window.KOGGLicensed?.create({storage:localStorage,fetch:window.fetch.bind(window),url:window.KOGGLicensed.endpoint(location),crypto:window.crypto,locks:navigator.locks});
licensedReporter?.flush();
window.addEventListener('online',()=>licensedReporter?.flush());
function pushLive(patch = {}, checkedMedia = null) {
  if(patch.slides!==undefined||patch.mode!==undefined||patch.index!==undefined)clearVoiceChoices();
  const ticket=(patch.slides!==undefined||patch.index!==undefined||patch.mode!==undefined)?++presentationRequest:presentationRequest;
  const next={...live,...patch},pendingSlide=next.slides?.[next.index];
  // Keep the current picture until the scheduled file is available here.
  const scheduled=patch.slides!==undefined?patch.serviceFrames:next.serviceFrames;
  const media=pendingSlide?.media;
  if(next.mode==='normal'&&scheduled?.[next.index]&&media&&checkedMedia!==media.id&&
     (patch.slides!==undefined||patch.index!==undefined||live.mode!=='normal')&&window.KOGGServiceMedia?.verify){
    return window.KOGGServiceMedia.verify(media).then(ready=>{
      if(ticket!==presentationRequest)return false;
      if(!ready){
        const message='File unavailable. Relink it in Service or choose another item. Current output kept.';
        $('modeHint').textContent=message;
        window.KOGGServiceMedia.warn(message);
        return false;
      }
      return pushLive(patch,media.id);
    });
  }
  if(next.mode==='normal'&&window.KOGGLicensed.edition(pendingSlide?.scriptureRef?.translation)&&!window.KOGGLicensed.current(pendingSlide)){
    const r=pendingSlide.scriptureRef,target=window.KOGGBibles.skeleton(r.translation);
    $('modeHint').textContent='Loading '+target.translation+' for this service item…';
    return window.KOGGBibles.ensureChapter(target,r.bookIdx,r.ch).then(()=>{
      if(ticket!==presentationRequest)return false;
      const text=target.books[r.bookIdx].chapters[r.ch-1][r.vFrom-1];
      if(!text)throw new Error('This verse is not included in '+target.translation+'.');
      const slides=next.slides.slice();slides[next.index]={...pendingSlide,text,license:window.KOGGBibles.chapterLicense(target,r.bookIdx,r.ch)};
      pushLive({...patch,slides,index:next.index,scripture:next.scripture,serviceFrames:next.serviceFrames});return true;
    }).catch(error=>{if(ticket===presentationRequest)$('modeHint').textContent=error.message+' Current output kept.';return false;});
  }
  if(patch.slides!==undefined && window.__lyricsReady)lyricsLoadToken++;
  Object.assign(patch,window.KOGGMedia.transition(live,patch,Date.now(),uid()));
  if(patch.slides){const item=service.find(s=>s.sessionOnly && s.slides===patch.slides);patch.lyricsSession=patch.lyricsSession||item?.lyricsSession||null;patch.lyricsKey=patch.lyricsKey||null;}
  if(patch.slides!==undefined&&!patch.serviceFrames&&live.serviceFrames)window.KOGGServiceMedia?.remember?.(live);
  live = Object.assign({}, live, patch);
  live.strongsOn = LS.get(K.settings, {}).strongsOn !== false;
  if (patch.slides !== undefined && patch.scripture === undefined) live.scripture = null;
  if (patch.slides !== undefined) {live.notesKey=patch.notesKey||null;live.serviceFrames=patch.serviceFrames||null;}
  if(patch.slides!==undefined||patch.index!==undefined)live.textHighlight=null;
  if (patch.slides !== undefined) { live.strongsShowing = false; live.strongsCard = null; live.highlight = null; }   // new content → word card and highlight close
  live.delivery={run:operatorRun,sequence:++cueSequence};
  LS.set(K.live, live);
  if (channel) channel.postMessage(live);
  window.KOGGRelay?.publish(live, themes, LS.get(K.settings, {}));
  window.KOGGCloudRemote?.publish();
  window.KOGGWiFiRemote?.publish();
  window.KOGGOBS?.publish(patch,live);
  window.KOGGVMix?.follow(patch,live);
  window.KOGGStreamDeck?.refreshLayout?.();
  if(patch.slides!==undefined||patch.index!==undefined||patch.mode!==undefined)window.KOGGServiceMedia?.warn?.('');
  renderPreview();
  renderFloatPreview();
  licensedReporter?.view(live);
  return true;
}

/* ---------- live indicator ---------- */
let activeDeck = 'scripture';
function renderActiveDeck() {
  switch (activeDeck) {
    case 'scripture': renderLiveText(); break;
    case 'songs': if (window.__lyricsReady) renderLyricsLive(); break;
    case 'notes': if (window.__notesReady) renderNotesLive(); break;
    case 'slides':
      if ($('mediaWorkspace').hidden) window.KOGGSlideDeck?.renderLive();
      else window.KOGGMediaDeck?.refresh();
      break;
    case 'service': window.KOGGServiceMedia?.renderLive(); break;
    case 'stream': window.KOGGStreamDeck?.renderLive(); break;
  }
}
function renderPreview() {
  $('btnBlank').setAttribute('aria-pressed', String(live.mode === 'blank'));
  if (isPhoneConsole()) refreshPhoneBar();
  $('btnLogo').setAttribute('aria-pressed', String(live.mode === 'logo'));
  renderActiveDeck();
  refreshBookmarkButton();
  if (outputIsConnected) setOutputStatus(live.mode === 'blank' ? 'Output connected • screen blank' : 'Output connected');
  // live indicator in the Scripture tab ("🔴 John 3:16")
  const lr = $('liveRef');
  const showing = live.mode === 'normal' && live.slides?.[live.index];
  lr.textContent = showing ? '🔴 ' + (live.slides[live.index].label || live.title || '') + (live.scripture ? ' • ' + translationName(live.scripture.translation) : '') : '';
  lr.hidden = !showing;
}

/* ---------- tabs ---------- */
document.querySelectorAll('.tab').forEach(t => t.addEventListener('click', () => {
  if (activeDeck !== t.dataset.tab) {
    const main = document.querySelector('main');
    if (main) main.scrollTop = 0;
  }
  activeDeck = t.dataset.tab;
  document.querySelectorAll('.tab').forEach(x => { x.classList.toggle('active', x === t); x.setAttribute('aria-pressed', String(x === t)); });
  document.querySelectorAll('.tab-panel').forEach(p =>
    p.classList.toggle('active', p.id === 'tab-' + activeDeck));
  if (activeDeck !== 'slides') $('mediaPrivatePreview')?.querySelector('video')?.pause();
  switch (activeDeck) {
    case 'songs': renderSongList(); break;
    case 'notes': if (window.__notesReady) renderNotes(); break;
    case 'service': renderService(); break;
    case 'themes': renderThemesTab(); break;
    default: renderActiveDeck();
  }
}));

/* ---------- "⋯" overflow menu ---------- */
document.addEventListener('click', e => {
  if (!e.target.closest('#dockMenu') && !e.target.closest('#feDocks') && !e.target.closest('#btnDocks')) {
    const dm = $('dockMenu');
    if (dm && !dm.hidden) closeDockMenu();
  }
});

/* =========================================================
   SCRIPTURE
========================================================= */
let bibleLoadToken = 0;
let loadedBibleFile = '';
function previouslyOpenedBibles() {
  const list = LS.get(K.settings, {}).downloadedBibles;
  return Array.isArray(list) ? list.filter(v => v && /^data\/[a-z0-9-]+\.json$/.test(v.file) && typeof v.name === 'string').slice(0, 100) : [];
}
function downloadedBibles() {
  const list=previouslyOpenedBibles(), library=window.KOGGOfflineBibles;
  if(!library)return list;
  for(const file of library.prefs().files){
    if(library.core.has(file)||list.some(v=>v.file===file))continue;
    const b=library.entries.get(file);
    list.push({file,name:b.name+' — '+b.short});
  }
  return list;
}
function rebuildDownloadedOptions() {
  const select = $('translationSelect'), selected = select.value, list = downloadedBibles();
  const group = $('downloadedVersionsGroup');
  group.hidden = !list.length;
  group.innerHTML = list.map(v => `<option value="${esc(v.file)}">${esc(v.name)}</option>`).join('');
  renderFreeEditions();
  select.value = selected;
}
function rememberDownloadedBible(file, data) {
  if(window.KOGGOfflineBibles?.bundled)return;
  if (!/^data\/[a-z0-9-]+\.json$/.test(file) || [...$('translationSelect').options].some(o => o.value === file && o.parentElement !== $('freeVersionsGroup'))) return;
  const list = previouslyOpenedBibles().filter(v => v.file !== file);
  list.push({file, name: data.metadata?.language ? `${data.translation} — ${data.metadata.language}${data.metadata.scope==='NT'?' · New Testament':''}` : String(data.translation || file.split('/').pop().replace('.json', ''))});
  LS.set(K.settings, Object.assign(LS.get(K.settings, {}), {downloadedBibles: list}));
  rebuildDownloadedOptions();
}
async function loadBible(file, startup=false) {
  const token = ++bibleLoadToken;
  try {
  let data = null;
  if (window.KOGGBibles?.providerOf(file)) {
    // connected licensed version — skeleton with empty chapters; text streams per chapter
    bible = window.KOGGBibles.skeleton(file);
    loadedBibleFile = file;
    $('translationSelect').value = file;
    LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { currentTranslation: file }));
    searchIndex = [];
    resetEditionSearch();
    const bookSel = $('bookSelect');
    bookSel.innerHTML = bible.books.map((b, i) => `<option value="${i}">${esc(b.name)}</option>`).join('');
    fillChapters();
    renderVersionChips();
    return true;
  }
  if (file.startsWith('idb:')) {
    // custom version added in Tools — text lives in IndexedDB
    const raw = window.KOGGAssets ? await window.KOGGAssets.get(file.slice(4)) : null;
    if (!raw) throw new Error('Version missing from this device');
    data = JSON.parse(raw);
  } else {
    const library=window.KOGGOfflineBibles;
    const res = library?.entries.has(file) ? await library.read(file) : await fetch(file);
    if (!res.ok) throw new Error('Bible download failed (' + res.status + ')');
    data = await res.json();
  }
  if (token !== bibleLoadToken) return false;
  if (!window.KOGGScripture.bibleData(data)) throw new Error('Bible file has an invalid format');
  rememberDownloadedBible(file, data);
  bible = data;
  loadedBibleFile = file;
  $('translationSelect').value = file;
  LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { currentTranslation: file }));
  searchIndex = null;
  resetEditionSearch();
  const bookSel = $('bookSelect');
  bookSel.innerHTML = bible.books.map((b, i) => b.chapters.length ? `<option value="${i}">${esc(b.name)}</option>` : '').join('');
  fillChapters();
  renderVersionChips();
  renderBookGhost();
  return true;
  } catch (err) {
    if (token !== bibleLoadToken) return false;
    if (startup && !loadedBibleFile && file!=='data/kjv.json') {
      $('modeHint').textContent='Could not open your Bible. Using KJV for this session. Check Offline Bibles to retry.';
      return loadBible('data/kjv.json');
    }
    if (loadedBibleFile) $('translationSelect').value = loadedBibleFile;
    renderVersionChips();
    $('modeHint').textContent = err.message + ' — select a translation to retry.';
    return false;
  }
}
function fillChapters(preferred=1) {
  const book = bible.books[+$('bookSelect').value];
  $('chapterSelect').innerHTML = book.chapters.map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
  $('chapterSelect').value=Number.isInteger(preferred)&&preferred>=1&&preferred<=book.chapters.length?preferred:1;
  fillVerses();
  renderBookChips($('bookSearch').value);
  renderChapterChips();
}
function fillVerses() {
  rangeStart = 0;
  const bookIdx = +$('bookSelect').value;
  const book = bible.books[bookIdx];
  const ch = +$('chapterSelect').value;
  let count = book.chapters[ch - 1].length;
  if (bible.provider && window.KOGGBibles && !window.KOGGBibles.chapterReady(bible,bookIdx,ch)) {
    // connected version — the chapter streams in, then the dock rerenders with real text
    const requestedBible=bible;
    window.KOGGBibles.ensureChapter(requestedBible, bookIdx, ch)
      .then(() => { if(bible!==requestedBible||+$('bookSelect').value!==bookIdx||+$('chapterSelect').value!==ch)return;fillVerses(); renderVerseDots(); indexConnectedChapter(bookIdx, ch - 1); })
      .catch(err => { if(bible===requestedBible&&+$('bookSelect').value===bookIdx&&+$('chapterSelect').value===ch)$('modeHint').textContent = err.message + ' — select the chapter again to retry.'; });
    count = 1;   // placeholder bounds while the chapter streams in
  }
  $('verseFrom').innerHTML = opts(count);
  $('verseTo').innerHTML = opts(count);
  $('verseFrom').value = 1;
  $('verseTo').value = count;          // default range = whole chapter
  renderVerseDots();
}
/* whole-Bible search on connected versions covers the chapters streamed this session */
function indexConnectedChapter(bookIdx, ci) {
  const book = bible.books[bookIdx];
  searchIndex=searchIndex.filter(row=>row.bi!==bookIdx||row.ci!==ci);
  book.chapters[ci].forEach((t, vi) => {
    searchIndex.push({ bi: bookIdx, ci, vi, s: stripStrongs(t).toLowerCase() });
  });
  searchIndex.sort((a, b) => a.bi - b.bi || a.ci - b.ci);
}
function opts(n) { return Array.from({ length: n }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join(''); }

/* ---------- tap-to-live verse dots (number circles) ----------
   Verse mode (default):  tap a number → that verse is live, instantly.
   Range mode:            tap the first number, tap the last → range goes live.
   Chapter mode:          tap a chapter number in the Chapters dock — whole chapter live. */
let rangeStart = 0;
let verseMode = 'verse';
let liveRef = null;    // {bookIdx, ch, vFrom, vTo} currently on the projector

function renderVerseDots() {
  if (!bible) return;
  const book = bible.books[+$('bookSelect').value];
  const ch = +$('chapterSelect').value;
  const dots = $('verseDots');
  if (verseMode === 'chapter') { dots.innerHTML = ''; return; }
  dots.innerHTML = book.chapters[ch - 1].map((text, i) => {
    const v = i + 1;
    const liveHere = liveRef && liveRef.bookIdx === +$('bookSelect').value &&
                     liveRef.ch === ch && v >= liveRef.vFrom && v <= liveRef.vTo;
    return `<button class="dot-dot${liveHere ? ' live' : ''}" data-v="${v}" ${text.trim() ? '' : 'disabled'} title="${text.trim() ? 'Go live — verse ' + v : 'Verse ' + v + ' is not included in this edition'}">${v}</button>`;
  }).join('');
  renderLiveText();
}
function editionLink(edition,notice){
  const url=window.KOGGLicensed.creditUrl(edition,location);
  return '<a class="edition-credit" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer" title="'+esc(notice)+'">'+esc(edition)+'</a>';
}
function renderLiveText() {
  const box = $('liveText');
  const slide = live.slides?.[live.index];
  if (live.mode !== 'normal' || !slide) { box.textContent = live.mode === 'blank' ? 'Screen blank' : live.mode === 'logo' ? 'Logo on screen' : 'No slide on screen'; return; }
  const edition=slide.license&&window.KOGGLicensed.edition(slide.scriptureRef?.translation);
  const citation=edition?' • '+editionLink(edition,slide.license.copyright):'';
  const currentBook = live.scripture?.translation===loadedBibleFile && liveRef && bible?.books[liveRef.bookIdx];
  const prefix = currentBook ? `${currentBook.name} ${liveRef.ch}:` : '';
  const projectedVerse = prefix && slide.label?.startsWith(prefix) ? Number(slide.label.slice(prefix.length)) : 0;
  if (!projectedVerse || !liveRef || projectedVerse < liveRef.vFrom || projectedVerse > liveRef.vTo) {
    box.innerHTML = `<div class="live-ref">${esc(slide.label || '')}${citation}</div><div style="white-space:pre-wrap">${esc(stripStrongs(slide.text))}</div>${slide.license&&!edition?'<small>'+esc(slide.license.copyright)+'</small>':''}`;
    return;
  }
  const previewRef = {...liveRef, vFrom:projectedVerse, vTo:projectedVerse};
  const book = bible.books[previewRef.bookIdx];
  const hasStrongs = /\[(?:G|H)\d{1,5}]/.test(slide.text || '');
  const nums = hasStrongs && strongsOn();   // numbers stay while the card shows — second tap flips back
  const parts = [];
  for (let v = previewRef.vFrom; v <= Math.min(previewRef.vTo, previewRef.vFrom + 40); v++) {
    const raw = slide.text || '';
    const hl = live.highlight && live.highlight.v === v ? live.highlight : null;
    const toks = raw.trim().split(/\s+/).filter(Boolean);
    let pi = 0;
    const hh = toks.map(tok => {
      const m = [...tok.matchAll(/\[(G|H)(\d{1,5})]/g)];
      const plainTok = tok.replace(/\[(?:G|H)\d{1,5}]/g, '');
      let out = '';
      if (plainTok) {
        pi++;
        const marked = hl && pi >= hl.wFrom && pi <= hl.wTo ? ' marked' : '';
        out = `<span class="lk${marked}" data-v="${v}" data-w="${pi}">${esc(plainTok)}</span>`;
      }
      if (nums && m.length) {
        out += m.map(x => `<sup class="sn" data-sn="${x[1]}${x[2]}" title="Tap — meaning on screen">${x[2]}</sup>`).join('');
      }
      return out;
    }).join(' ');
    parts.push(`<b>${v}</b> ${hh}`);
  }
  const ref = book.name + ' ' + previewRef.ch + (previewRef.vTo > previewRef.vFrom ? ':' + previewRef.vFrom + '-' + previewRef.vTo : ':' + previewRef.vFrom);
  let liveOnProjector='';
  if(live.strongsShowing&&live.strongsCard){
    const card=live.strongsCard,pages=window.KOGGStream.strongsPages(card),page=card.page||0;
    const button=(n,label)=>'<button type="button" data-definition="'+n+'">'+label+'</button>';
    const extra=[card.pron,card.kjv?'KJV · '+card.kjv:'',card.deriv].filter(Boolean).join('  ·  ');
    liveOnProjector='<section class="definition-preview"><strong>'+esc([card.sn,card.word,card.translit].filter(Boolean).join(' · '))+'</strong>'+
      '<p>'+esc(pages[page])+'</p><div>'+(page>0?button(page-1,'Previous part'):'')+
      (pages.length>1?'<span>'+(page+1)+' / '+pages.length+'</span>':'')+
      (page+1<pages.length?button(page+1,'Next part'):'')+button(-1,'Back to verse')+'</div>'+
      (extra?'<details><summary>Study notes</summary>'+esc(extra)+'</details>':'')+'</section>';
  }
  box.innerHTML = `<div class="live-ref">${esc(ref)}${citation}${nums ? '<span class="lt-tip">tap a word number → its meaning takes the screen</span>' : ''}${liveOnProjector}</div>${parts.join(' ')}${slide.license&&!edition?'<small>'+esc(slide.license.copyright)+'</small>':''}`;
  refreshBookmarkButton();
}

/* ---------- Strong's tap-to-define — numbers live in the preview only;
   tapping one shows the Hebrew/Greek word card on the projector, tapping
   again flips back to the verse. Service never has to stop. ---------- */
let strongsLexicon = null, strongsLoading = null, strongsLookupToken = 0;
function ensureLexicon() {
  if (strongsLexicon) return Promise.resolve(strongsLexicon);
  if (strongsLoading) return strongsLoading;
  strongsLoading = fetch('data/strongs.json').then(r => { if (!r.ok) throw new Error('Lexicon download failed'); return r.json(); })
    .then(d => { strongsLexicon = d; return d; })
    .catch(() => null)
    .finally(() => { strongsLoading = null; });
  return strongsLoading;
}
$('liveText').addEventListener('click', async e => {
  const part=e.target.closest('[data-definition]');
  if(part&&live.strongsShowing&&live.strongsCard){
    const page=Number(part.dataset.definition);
    if(page===-1)pushLive({strongsShowing:false,strongsCard:null});
    else if(window.KOGGStream.strongsPages(live.strongsCard)[page])pushLive({strongsCard:{...live.strongsCard,page}});
    return;
  }
  if(e.target.closest('.definition-preview'))return;
  /* click on empty text (not a word, not a number) = clear the highlight */
  if (!e.target.closest('.lk') && !e.target.closest('sup.sn') && live.highlight) {
    pushLive({ highlight: null });
    renderLiveText();
  }
  const sup = e.target.closest('sup[data-sn]');
  if (!sup) return;
  const sn = sup.dataset.sn;
  const lookupToken = ++strongsLookupToken, expectedLive = live;
  if (live.strongsShowing && live.strongsCard && live.strongsCard.sn === sn) {
    pushLive({ strongsShowing: false, strongsCard: null });   // flip back to the verse
    renderLiveText();
    return;
  }
  const lex = await ensureLexicon();
  if (lookupToken !== strongsLookupToken || live !== expectedLive) return;
  const entry = lex && lex[sn];
  if (!entry) { sup.classList.add('missing'); sup.title = 'Word not in the lexicon'; return; }
  const card = { sn, lang: sn[0] === 'G' ? 'Greek' : 'Hebrew', word: entry.w || '',
                 translit: entry.t || '', pron: entry.p || '', def: entry.d || '',
                 kjv: entry.k || '', deriv: entry.x || '' };
  const book = liveRef ? bible.books[liveRef.bookIdx] : null;
  if (book && liveRef) {
    const slide = live.slides[live.index];
    card.ref = slide?.label || '';
    card.verse = stripStrongs(slide?.text || '');
  }
  pushLive({ strongsShowing: true, strongsCard: card });
  renderLiveText();
});

/* word highlight — press on a word (or drag across words) in the preview
   and the projector highlights it in real time; tap empty space to clear.
   Word indices are per verse, so any slide of the range can be on screen. */
let hlDrag = null;
(function initWordHighlight() {
  const box = $('liveText');
  box.addEventListener('pointerdown', e => {
    const word = e.target.closest('.lk');
    if (!word) return;   // empty-space press → the click handler clears
    const v = +word.dataset.v, w = +word.dataset.w;
    hlDrag = { v, wFrom: w, wTo: w, moved: false };
    try { box.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
  });
  box.addEventListener('pointermove', e => {
    if (!hlDrag) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const word = el && el.closest('.lk');
    if (!word || +word.dataset.v !== hlDrag.v) return;
    const w = +word.dataset.w;
    const wFrom = Math.min(hlDrag.wFrom, w), wTo = Math.max(hlDrag.wFrom, w);
    if (wFrom !== hlDrag.wFrom || wTo !== hlDrag.wTo) {
      hlDrag.moved = true;
      hlDrag.wFrom = wFrom; hlDrag.wTo = wTo;
      pushLive({ highlight: { v: hlDrag.v, wFrom, wTo } });   // live while you drag
      renderLiveText();
    }
  });
  box.addEventListener('pointerup', () => {
    if (!hlDrag) return;
    const d = hlDrag; hlDrag = null;
    if (d.moved) return;                                     // the drag already pushed its range
    const cur = live.highlight;                              // single-word tap: toggles off if already marked
    if (cur && cur.v === d.v && cur.wFrom === d.wFrom && cur.wTo === d.wTo && cur.wFrom === cur.wTo) {
      pushLive({ highlight: null });
    } else {
      pushLive({ highlight: { v: d.v, wFrom: d.wFrom, wTo: d.wTo } });
    }
    renderLiveText();
  });
  box.addEventListener('pointercancel', () => { hlDrag = null; });
})();

/* ---------- floating projector preview — a mini mirror of the screen that
   stays open while you switch tabs; toggle from the 🧩 Docks menu ---------- */
function renderFloatPreview() {
  const body = $('fpBody');
  const el = $('floatPreview');
  if (!body || !el || el.hidden) return;
  if (live.strongsShowing && live.strongsCard) {
    body.innerHTML = `<div class="fp-note">word meaning on screen</div><div class="fp-text">${esc(live.strongsCard.sn + ' — ' + (live.strongsCard.word || live.strongsCard.def || ''))}</div>`;
    return;
  }
  if (live.mode !== 'normal') {
    body.innerHTML = `<div class="fp-note">${live.mode === 'logo' ? 'logo screen' : live.mode === 'blank' ? 'blank screen' : 'countdown on screen'}</div>`;
    return;
  }
  const s = live.slides[live.index] || { text: '', label: '' };
  let hl = null;
  if (live.highlight) {
    const m = /:(\d+)$/.exec(s.label || '');
    if (m && +m[1] === live.highlight.v) hl = live.highlight;
  }
  const words = stripStrongs(s.text).trim().split(/\s+/).filter(Boolean);
  body.innerHTML = `${s.label ? `<div class="fp-ref">${esc(s.label)}</div>` : ''}<div class="fp-text">${words.map((w, i) =>
    hl && i + 1 >= hl.wFrom && i + 1 <= hl.wTo ? `<mark class="whl">${esc(w)}</mark>` : esc(w)).join(' ')}</div>`;
}
function applyFloatPreview() {
  const el = $('floatPreview');
  el.hidden = !lsShowFloatPreview();
  const pos = LS.get(K.settings, {}).fpPos;
  if (pos) {
    el.style.left = Math.max(4, Math.min(window.innerWidth - 100, pos.x)) + 'px';
    el.style.top = Math.max(4, Math.min(window.innerHeight - 60, pos.y)) + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
  }
  if (!el.hidden) {
    $('fpBody').hidden = !!LS.get(K.settings, {}).fpFold;
    renderFloatPreview();
  }
}
(function initFloatPreview() {
  const el = $('floatPreview');
  const grip = el.querySelector('.fp-head .grip');
  grip.addEventListener('pointerdown', e => {
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const dx = e.clientX - r.left, dy = e.clientY - r.top;
    let moved = false;
    el.classList.add('dragging');
    const move = ev => {
      moved = true;
      const x = Math.max(4, Math.min(window.innerWidth - 90, ev.clientX - dx));
      const y = Math.max(4, Math.min(window.innerHeight - 50, ev.clientY - dy));
      el.style.left = x + 'px'; el.style.top = y + 'px';
      el.style.right = 'auto'; el.style.bottom = 'auto';
    };
    const up = ev => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', up);
      el.classList.remove('dragging');
      if (moved) {
        const s = LS.get(K.settings, {});
        s.fpPos = { x: Math.round(parseFloat(el.style.left) || 0), y: Math.round(parseFloat(el.style.top) || 0) };
        LS.set(K.settings, s);
      }
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  });
  $('fpCollapse').addEventListener('click', () => {
    const s = LS.get(K.settings, {});
    s.fpFold = !s.fpFold;
    LS.set(K.settings, s);
    $('fpBody').hidden = !!s.fpFold;
    $('fpCollapse').textContent = s.fpFold ? '▸' : '▾';
    if (!s.fpFold) renderFloatPreview();
  });
  $('fpClose').addEventListener('click', () => {
    const s = LS.get(K.settings, {});
    s.showFloatPreview = false;
    LS.set(K.settings, s);
    applyFloatPreview();
  });

})();
function scrollLiveIntoView() {
  setTimeout(() => {
    const el = $('verseDots').querySelector('.dot-dot.live');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, 60);
}
function setVerseMode(m) {
  rangeStart = 0;
  verseMode = m;
  document.querySelectorAll('#pickMode button').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === m));
  $('modeHint').textContent = m === 'verse' ? 'Tap a number — live instantly.'
    : m === 'range' ? 'Tap the first number, then the last — that range goes live.'
    : 'Tap a chapter number — the whole chapter goes live.';
  LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { verseMode: m }));
  renderVerseDots();
}
document.querySelectorAll('#pickMode button').forEach(b =>
  b.addEventListener('click', () => setVerseMode(b.dataset.mode)));

$('verseDots').addEventListener('click', e => {
  const dot = e.target.closest('button[data-v]');
  if (!dot || verseMode === 'chapter') return;
  const v = +dot.dataset.v;
  const bi = +$('bookSelect').value, ch = +$('chapterSelect').value;
  if (verseMode === 'verse') {
    goLiveScripture({ bookIdx: bi, ch, vFrom: v, vTo: v });
    return;
  }
  // range mode: first tap stores the start, second tap completes the range — live
  if (!rangeStart) {
    rangeStart = v;
    dot.classList.add('live');
    $('modeHint').textContent = `Start: verse ${v} — now tap the last number.`;
  } else {
    goLiveScripture({ bookIdx: bi, ch, vFrom: Math.min(rangeStart, v), vTo: Math.max(rangeStart, v) });
    rangeStart = 0;
  }
});

/* what's currently selected (used by "+ Add to Service") */
function currentScriptureRange() {
  return {
    bookIdx: +$('bookSelect').value,
    ch: +$('chapterSelect').value,
    vFrom: Math.min(+$('verseFrom').value, +$('verseTo').value),
    vTo: Math.max(+$('verseFrom').value, +$('verseTo').value),
  };
}
$('bookSelect').addEventListener('change', fillChapters);
$('chapterSelect').addEventListener('change', fillVerses);
$('translationSelect').addEventListener('change', () => {
  const file = $('translationSelect').value;
  const ref = live.mode === 'normal' ? currentLiveReference() : null;
  const expectedLive = live;
  loadBible(file).then(loaded => { if (loaded && live === expectedLive && ref) goLiveScripture({...ref}); else if (loaded) renderPreview(); });
});

/* ---------- version chips — switch translation mid-show from the projector dock ---------- */
const shortcutKey='cp_bible_shortcuts';
function readShortcuts(storage){
  try{
    const value=JSON.parse(storage.getItem(shortcutKey));
    if(value==='auto')return value;
    if(Array.isArray(value)&&value.every(v=>typeof v==='string'))return value;
  }catch{}
  return null;
}
function shortcutPrefs(){
  // A one-service override never overwrites the computer's usual shortcuts.
  try{const session=readShortcuts(sessionStorage);if(session!==null)return {value:session,scope:'session'};}catch{}
  const saved=LS.get(shortcutKey,null);
  return Array.isArray(saved)?{value:saved,scope:'device'}:{value:'auto',scope:'session'};
}
function shortcutEditions(){
  const seen=new Set();
  return [...$('translationSelect').options].filter(o=>{
    if(!o.value||seen.has(o.value)||o.disabled)return false;
    seen.add(o.value);return true;
  });
}
function shortcutCode(o){
  return o.text.split(' — ')[0].replace("KJV with Strong's",'KJV+Str');
}
function visibleShortcuts(choices,prefs){
  if(prefs==='auto')return choices.filter(o=>o.parentElement!==$('freeVersionsGroup'));
  const available=new Map(choices.map(o=>[o.value,o]));
  return [...new Set(prefs)].map(id=>available.get(id)).filter(Boolean);
}
function renderVersionChips() {
  const box=$('versionChips');if(!box)return;
  const visible=visibleShortcuts(shortcutEditions(),shortcutPrefs().value);
  box.innerHTML=visible.map(o=>{
    const active=o.value===$('translationSelect').value;
    return `<button class="vchip${active?' active':''}" data-val="${esc(o.value)}" title="${esc(o.text)}${active?' — loaded':''}"${active?' disabled':''}>${esc(shortcutCode(o))}</button>`;
  }).join('');
  box.hidden=!visible.length;
}
let shortcutDraft=null;
function paintShortcuts(){
  const choices=shortcutEditions(),query=$('shortcutFilter').value.trim().toLowerCase();
  const selected=visibleShortcuts(choices,shortcutDraft),ids=new Set(selected.map(o=>o.value));
  $('shortcutChoices').innerHTML=choices.filter(o=>!query||(o.text+' '+shortcutCode(o)).toLowerCase().includes(query)).map(o=>{
    const online=o.parentElement===$('freeVersionsGroup');
    return '<label class="shortcut-option"><input type="checkbox" value="'+esc(o.value)+'" '+(ids.has(o.value)?'checked':'')+'><span>'+esc(o.text)+'</span>'+(online?'<small>Online</small>':'')+'</label>';
  }).join('')||'<p class="hint">No matching Bibles.</p>';
  updateShortcutSummary(selected);
}
function updateShortcutSummary(selected){
  const automatic=shortcutDraft==='auto';
  $('shortcutCount').textContent=selected.length+' selected';
  $('defaultShortcuts').setAttribute('aria-pressed',String(automatic));
  $('shortcutHelp').textContent=(automatic?'Installed and connected Bibles appear automatically. ':selected.length?'Buttons appear in the order you select them. ':'Only Edit shortcuts will remain. ')+
   ($('shortcutScope').value==='session'?'Closing this tab restores the device settings.':'Applies to future sessions on this device.');
}
$('editShortcuts').addEventListener('click',()=>{
  const prefs=shortcutPrefs();
  shortcutDraft=prefs.value;
  $('shortcutScope').value=prefs.scope;
  $('shortcutFilter').value='';
  paintShortcuts();$('versionShortcutDialog').showModal();$('shortcutChoices').scrollTop=0;
});
$('shortcutChoices').addEventListener('change',event=>{
  const input=event.target;
  if(input.type!=='checkbox')return;
  const choices=shortcutEditions();
  if(shortcutDraft==='auto')shortcutDraft=visibleShortcuts(choices,shortcutDraft).map(o=>o.value);
  shortcutDraft=shortcutDraft.filter(id=>id!==input.value);
  if(input.checked)shortcutDraft.push(input.value);
  updateShortcutSummary(visibleShortcuts(choices,shortcutDraft));
});
$('shortcutFilter').addEventListener('input',()=>{paintShortcuts();$('shortcutChoices').scrollTop=0;});
$('shortcutScope').addEventListener('change',()=>updateShortcutSummary(visibleShortcuts(shortcutEditions(),shortcutDraft)));
$('defaultShortcuts').addEventListener('click',()=>{shortcutDraft='auto';$('shortcutFilter').value='';paintShortcuts();});
$('clearShortcuts').addEventListener('click',()=>{shortcutDraft=[];paintShortcuts();});
$('cancelShortcuts').addEventListener('click',()=>$('versionShortcutDialog').close());
$('applyShortcuts').addEventListener('click',()=>{
  try{
    if($('shortcutScope').value==='device'){
      if(shortcutDraft==='auto')localStorage.removeItem(shortcutKey);
      else localStorage.setItem(shortcutKey,JSON.stringify(shortcutDraft));
      sessionStorage.removeItem(shortcutKey);
    }else sessionStorage.setItem(shortcutKey,JSON.stringify(shortcutDraft));
  }catch{$('shortcutHelp').textContent='Could not save shortcuts. Check your browser storage and try again.';return;}
  renderVersionChips();$('versionShortcutDialog').close();
});
$('versionChips').addEventListener('click', e => {
  const b = e.target.closest('button[data-val]');
  if (!b) return;
  const val = b.dataset.val;
  $('translationSelect').value = val;
  b.classList.add('loaded');   // immediate feedback while the fetch lands
  b.textContent = b.textContent + ' …';
  $('translationSelect').dispatchEvent(new Event('change'));
});

/* Scripture docks — Books / Chapters / Verses / Memory on one page */

/* book classification — color groups within the two testaments */
const BOOK_ABBS = ['GEN','EXO','LEV','NUM','DEU','JOS','JDG','RUT','1SA','2SA','1KI','2KI','1CH','2CH','EZR','NEH','EST','JOB','PSA','PRO','ECC','SNG','ISA','JER','LAM','EZK','DAN','HOS','JOL','AMO','OBA','JON','MIC','NAH','HAB','ZEP','HAG','ZEC','MAL','MAT','MRK','LUK','JHN','ACT','ROM','1CO','2CO','GAL','EPH','PHP','COL','1TH','2TH','1TI','2TI','TIT','PHM','HEB','JAS','1PE','2PE','1JN','2JN','3JN','JUD','REV'];
const BOOK_GROUPS_OT = [
  { key: 'torah',  label: 'Moses / Torah',    from: 0,  to: 4 },
  { key: 'othist', label: 'History',          from: 5,  to: 16 },
  { key: 'poetry', label: 'Wisdom & Poetry',  from: 17, to: 21 },
  { key: 'major',  label: 'Major Prophets',   from: 22, to: 26 },
  { key: 'minor',  label: 'Minor Prophets',   from: 27, to: 38 },
];
const BOOK_GROUPS_NT = [
  { key: 'gospels', label: 'Gospels',         from: 39, to: 42 },
  { key: 'acts',    label: 'History',         from: 43, to: 43 },
  { key: 'epist',   label: "Paul's Letters",  from: 44, to: 56 },
  { key: 'general', label: 'General Letters', from: 57, to: 64 },
  { key: 'rev',     label: 'Prophecy',        from: 65, to: 65 },
];
function renderBookChips(filter) {
  if (!bible) return;
  // only the letter part filters — "jn 3:16" filters books, not "jn 3:16" itself
  const f = (filter || '').replace(/^[\d.\s\-]+/, '').replace(/[^a-z ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const fk = normKey(f);
  const matches = i => !f || bible.books[i].name.toLowerCase().includes(f) ||
                       normKey(bible.books[i].name).includes(fk);
  const box = $('bookChips');
  let html = '', total = 0;
  const sect = (title, groups) => {
    const chips = [];
    for (const g of groups) {
      for (let i = g.from; i <= g.to && i < bible.books.length; i++) {
        if (!bible.books[i].chapters.length) continue;
        if (!matches(i)) continue;
        total++;
        chips.push(`<button data-i="${i}" class="book-chip g-${g.key}${i === +$('bookSelect').value ? ' selected' : ''}" title="${esc(bible.books[i].name)}">${BOOK_ABBS[i] || esc(bible.books[i].name)}</button>`);
      }
    }
    if (chips.length) html += `<div class="book-sec">${title}</div><div class="book-grid">${chips.join('')}</div>`;
  };
  sect('Old Testament', BOOK_GROUPS_OT);
  sect('New Testament', BOOK_GROUPS_NT);
  box.innerHTML = html;
  $('bookCount').textContent = f ? `${total} match${total === 1 ? '' : 'es'}` : bible.metadata?.scope==='NT' ? 'New Testament only — tap a book' : 'OT · NT — tap a book';
}
function renderChapterChips() {
  if (!bible) return;
  const book = bible.books[+$('bookSelect').value];
  const cur = +$('chapterSelect').value;
  $('chapterChips').innerHTML = book.chapters
    .map((_, i) => `<button data-c="${i + 1}" class="dot-dot${i + 1 === cur ? ' selected' : ''}">${i + 1}</button>`)
    .join('');
}
function chapterLive(bi, ch, expectedLive=null) {
  const book = bible.books[bi];
  if (!book?.chapters[ch - 1]) return false;
  return goLiveScripture({ bookIdx: bi, ch, vFrom: 1, vTo: book.chapters[ch - 1].length },expectedLive);
}
$('bookChips').addEventListener('click', e => {
  const chip = e.target.closest('button[data-i]');
  if (!chip) return;
  $('bookSelect').value = chip.dataset.i;
  fillChapters();
  renderBookChips($('bookSearch').value);
  scrollLiveIntoView();
});
$('chapterChips').addEventListener('click', e => {
  const chip = e.target.closest('button[data-c]');
  if (!chip) return;
  const bi = +$('bookSelect').value, ch = +chip.dataset.c;
  if (verseMode === 'chapter') { chapterLive(bi, ch); return; }   // tap = whole chapter live
  $('chapterSelect').value = ch;
  fillVerses();
  renderChapterChips();
});
$('btnPrevChapter').addEventListener('click', () => {
  if (!bible) return;
  const previous = window.KOGGScripture.nextBook(bible.books,+$('bookSelect').value,-1);
  const cur = +$('chapterSelect').value;
  if (cur > 1) {
    $('chapterSelect').value = cur - 1;
    fillVerses(); renderChapterChips();
  } else if (previous >= 0) {
    $('bookSelect').value = previous;
    fillChapters();
    $('chapterSelect').value = bible.books[+$('bookSelect').value].chapters.length;
    fillVerses(); renderChapterChips();
  }
  if (verseMode === 'chapter') chapterLive(+$('bookSelect').value, +$('chapterSelect').value);
});
$('btnNextChapter').addEventListener('click', () => {
  if (!bible) return;
  const next = window.KOGGScripture.nextBook(bible.books,+$('bookSelect').value,1);
  const cur = +$('chapterSelect').value;
  const total = bible.books[+$('bookSelect').value].chapters.length;
  if (cur < total) {
    $('chapterSelect').value = cur + 1;
    fillVerses(); renderChapterChips();
  } else if (next >= 0) {
    $('bookSelect').value = next;
    fillChapters();
  }
  if (verseMode === 'chapter') chapterLive(+$('bookSelect').value, +$('chapterSelect').value);
});

/* ---------- Verses dock nav — step verse by verse, live, reading across
   chapters and books (verse/range shift the window; chapter mode steps
   whole chapters, just like the Chapters dock) ---------- */
function stepVerse(dir, expectedLive=null) {
  if (!bible) return;
  const bi = +$('bookSelect').value;
  const book = bible.books[bi];
  const ch = +$('chapterSelect').value;
  const count = book.chapters[ch - 1].length;
  const sameRef = liveRef && liveRef.bookIdx === bi && liveRef.ch === ch;
  if (verseMode === 'chapter') {
    const target = ch + dir;
    if (target >= 1 && target <= book.chapters.length) { return chapterLive(bi, target,expectedLive); return; }
    const nb = window.KOGGScripture.nextBook(bible.books,bi,dir);
    if (nb < 0 || nb >= bible.books.length) return;
    return chapterLive(nb, dir > 0 ? 1 : bible.books[nb].chapters.length,expectedLive);
    return;
  }
  let v = (sameRef ? (dir > 0 ? liveRef.vTo : liveRef.vFrom) : 1) + dir;
  if (v < 1) {   // back into the previous chapter / book
    if (ch > 1) {
      const pc = book.chapters[ch - 2].length;
      return goLiveScripture({ bookIdx: bi, ch: ch - 1, vFrom: pc, vTo: pc },expectedLive);
    } else {
      const previous=window.KOGGScripture.nextBook(bible.books,bi,-1);if(previous<0)return;
      const pb = bible.books[previous], pc2 = pb.chapters.length, pl = pb.chapters[pc2 - 1].length;
      return goLiveScripture({ bookIdx: previous, ch: pc2, vFrom: pl, vTo: pl },expectedLive);
    }
    return;
  }
  if (v > count) {   // forward into the next chapter / book
    if (ch < book.chapters.length) return goLiveScripture({ bookIdx: bi, ch: ch + 1, vFrom: 1, vTo: 1 },expectedLive);
    else { const next=window.KOGGScripture.nextBook(bible.books,bi,1);if(next>=0)return goLiveScripture({ bookIdx: next, ch: 1, vFrom: 1, vTo: 1 },expectedLive); }
    return;
  }
  if (verseMode === 'range' && sameRef) {
    const size = liveRef.vTo - liveRef.vFrom;
    if (dir > 0) {
      const s = Math.max(1, Math.min(v, count - size));
      return goLiveScripture({ bookIdx: bi, ch, vFrom: s, vTo: s + size },expectedLive);
    } else {
      const e = v, s = Math.max(1, e - size);
      return goLiveScripture({ bookIdx: bi, ch, vFrom: s, vTo: Math.max(e, s) },expectedLive);
    }
    return;
  }
  return goLiveScripture({ bookIdx: bi, ch, vFrom: v, vTo: v },expectedLive);
}
$('btnPrevVerse').addEventListener('click', () => navigateScripture(-1));
$('btnNextVerse').addEventListener('click', () => navigateScripture(1));
$('btnAddVerseService').addEventListener('click', () => {
  if (!bible) return;
  const r = liveRef && liveRef.bookIdx === +$('bookSelect').value && liveRef.ch === +$('chapterSelect').value
    ? { bookIdx: liveRef.bookIdx, ch: liveRef.ch, vFrom: liveRef.vFrom, vTo: liveRef.vTo }
    : currentScriptureRange();
  service.push({
    id: uid(), type: 'scripture', sessionOnly:baseLyrics(),lyricsSession:baseLyrics()?lyricSession.id:null, title: refOf(r),
    slides: scriptureToSlides(bible.books, r.bookIdx, r.ch, r.vFrom, r.vTo),
  });
  LS.set(K.service, service);
  flash($('btnAddVerseService'), 'Added ✓');
});

/* ---------- Memory dock — this session's live scriptures ---------- */
function scriptureHistoryRead(){try{const rows=JSON.parse((workMode()==='base'?sessionStorage:localStorage).getItem(workMode()==='base'?'cp_scripture_history_session':'cp_scripture_history'));return Array.isArray(rows)?rows:[];}catch{return [];}}
const historyData = scriptureHistoryRead();
let memory = Array.isArray(historyData) ? historyData.filter(m => window.KOGGScripture.valid(m?.r) && typeof m.translation === 'string').slice(0,100) : [];
let bookmarks = LS.get('cp_scripture_bookmarks', []);
bookmarks = Array.isArray(bookmarks) ? bookmarks.filter(m=>window.KOGGScripture.valid(m?.r) && typeof m.translation==='string') : [];
function refOf(r) {
  const book = bible.books[r.bookIdx];
  return `${book.name} ${r.ch}:${r.vFrom}${r.vTo > r.vFrom ? '-' + r.vTo : ''}`;
}
function shortRef(r) {
  const name = bible.books[r.bookIdx].name;
  const ab = name.split(' ').map(w =>
    w.length <= 3 ? w : w.slice(0, /^\d/.test(name) ? 2 : 3).replace(/\.+$/, '')).join('');
  return `${ab} ${r.ch}:${r.vFrom}${r.vTo > r.vFrom ? '-' + r.vTo : ''}`;
}
function pushMemory(r) {
  const entry = { ref: refOf(r), short: shortRef(r), r: Object.assign({}, r), translation: $('translationSelect').value };
  memory = window.KOGGScripture.remember(memory, entry);
  if(workMode()==='base')sessionStorage.setItem('cp_scripture_history_session',JSON.stringify(memory));else LS.set('cp_scripture_history', memory);
  LS.set('cp_last_scripture', entry);
  renderMemory();
}
function renderMemory() {
  const box = $('memoryChips');
  const n = memory.length;
  $('bookmarkChips').innerHTML = bookmarks.map((m,i) => `<span class="pinned-ref"><button type="button" data-unpin="${i}" title="Unpin ${esc(m.ref)}" aria-label="Unpin ${esc(m.ref)}">★</button><button type="button" data-bookmark="${i}" title="Present ${esc(m.ref)}">${esc(m.short || m.ref)}</button></span>`).join('');
  box.classList.remove('m-md', 'm-sm', 'm-xs');
  if (n > 60) box.classList.add('m-xs');
  else if (n > 24) box.classList.add('m-sm');
  else if (n > 8) box.classList.add('m-md');
  box.innerHTML = n ? memory.map((m, i) =>
    `<button data-m="${i}" class="mem-chip${liveRef && m.r.bookIdx === liveRef.bookIdx && m.r.ch === liveRef.ch &&
      m.r.vFrom === liveRef.vFrom && m.r.vTo === liveRef.vTo ? ' live' : ''}" title="${esc(m.ref)}">${esc(m.short)}</button>`
  ).join('') : '<span class="dim">Nothing live yet this session.</span>';
}
async function prepareSaved(entry) {
  if (!entry || !window.KOGGScripture.valid(entry.r)) return false;
  if ($('translationSelect').value !== entry.translation) {
    if (![...$('translationSelect').options].some(o => o.value === entry.translation)) { flash($('liveRef'), 'Version unavailable on this device'); return false; }
    if (!await loadBible(entry.translation)) return false;
  }
  return goLiveScripture({...entry.r});
}
$('memoryChips').addEventListener('click', e => { const b=e.target.closest('button[data-m]'); if(b) prepareSaved(memory[+b.dataset.m]); });
$('bookmarkChips').addEventListener('click', event=>{
  const remove=event.target.closest('button[data-unpin]');
  if(remove){
    const index=Number(remove.dataset.unpin), entry=bookmarks[index];
    if(!entry)return;
    bookmarks=window.KOGGScripture.forget(bookmarks,entry);
    LS.set('cp_scripture_bookmarks',bookmarks);
    renderMemory();refreshBookmarkButton();
    if(event.detail===0)($('bookmarkChips').querySelector('[data-unpin="'+Math.min(index,bookmarks.length-1)+'"]')||$('btnBookmarkScripture')).focus();
    return;
  }
  const button=event.target.closest('button[data-bookmark]');
  if(button)prepareSaved(bookmarks[+button.dataset.bookmark]);
});
$('btnMemoryClear').addEventListener('click', () => { if(!confirm('Clear saved reading history? Bookmarks stay saved.'))return; memory=[];if(workMode()==='base')sessionStorage.setItem('cp_scripture_history_session','[]');else LS.set('cp_scripture_history',memory);renderMemory(); });
/* ---------- Quick jump — type "jn 3:16": book completes on 1-2 letters,
   chapter and verse jump in automatically as you type ---------- */

function suggestBook(q) {
  if (!bible) return [];
  const books=bible.books.flatMap((book,index)=>book.chapters.length?[{name:book.localName||book.name,standard:book.name,index}]:[]);
  return window.KOGGScripture.bookMatches(books,q,BOOK_ABBR).map(book=>book.index);
}
function commitJump(q) {
  const s = (q || '').trim().toLowerCase();
  if (!s) return;
  const lm = s.match(/^[1-3]?\s*[a-z.\- ]+/);
  const letters = lm ? lm[0] : '';
  const cands = suggestBook(letters.trim() || s);
  if (!cands.length) { if(bible?.metadata?.scope==='NT')$('jumpHint').textContent='This edition includes the New Testament only. Choose another Bible for the Old Testament.'; return; }
  if (cands.length > 1) { renderBookGhost(); return; }
  const bi = cands[0];
  // "3", "3:16", "3 16", "3.16", "3:16-18"
  const dm = s.slice(letters.length).trim().match(/^(\d+)\s*[:.]?\s*(?:(\d+)\s*(?:-\s*(\d+))?)?$/);
  if (!dm) {   // book name only → move the docks, don't go live
    if (bi !== +$('bookSelect').value) {
      $('bookSelect').value = bi; fillChapters(); renderBookChips($('bookSearch').value);
      $('quickBookSug').hidden = true;
    }
    return;
  }
  const book = bible.books[bi];
  const ch = +dm[1];
  if (ch < 1 || ch > book.chapters.length) { $('jumpHint').textContent=book.name+' has '+book.chapters.length+' chapters.'; return; }
  const pending = bible.provider && !window.KOGGBibles.chapterReady(bible,bi,ch);
  const vCount = pending ? 500 : book.chapters[ch - 1].length;
  if (!dm[2]) {  // chapter typed → land the docks on the chapter
    if (bi !== +$('bookSelect').value || ch !== +$('chapterSelect').value) {
      $('bookSelect').value = bi;
      fillChapters();
      $('chapterSelect').value = ch;
      fillVerses();
      renderChapterChips();
      renderBookChips($('bookSearch').value);
    }
    $('quickBookSug').hidden = true;
    return;
  }
  // verse typed → live, instantly
  const vTo = dm[3] ? +dm[3] : +dm[2];
  if (+dm[2] < 1 || +dm[2] > vCount || vTo < 1 || vTo > vCount) { $('jumpHint').textContent=book.name+' '+ch+' requires a verse from 1 to '+vCount+'.'; return; }
  goLiveScripture({ bookIdx: bi, ch, vFrom: Math.min(+dm[2], vTo), vTo: Math.max(+dm[2], vTo) });
  $('quickBookSug').hidden = true;
  renderBookGhost();
}
let bookSearchTimer = null;
function jumpParts(value) {
  const m=value.trim().match(/^([1-3]?\s*[a-zA-Z.\- ]+?)(?:\s*(\d+)(?:\s*[:.]\s*(\d*)(?:\s*-\s*(\d*))?)?)?$/);
  return m ? {book:m[1].trim(),chapter:m[2] || '',verse:m[3],end:m[4]} : null;
}
function renderBookGhost() {
  const input=$('bookSearch'),p=jumpParts(input.value),sug=$('quickBookSug');
  $('bookGhost').textContent='';
  const cands=p ? suggestBook(p.book) : [];
  const choosing=!!p && !p.chapter;
  sug.hidden=cands.length<2;
  if(!sug.hidden)sug.innerHTML=cands.map(i=>`<button data-s="${i}">📖 ${esc(bible.books[i].name)}</button>`).join('');
  let hint='Start typing a book anywhere in Scripture. Chapter → verse, then Enter.';
  if(bible?.metadata?.scope==='NT')hint=bible.translation+' · New Testament only. Type Matthew to Revelation; use another Bible for the Old Testament.';
  if(cands.length===1){
    const book=bible.books[cands[0]];
    if(choosing)hint=`${book.name} • chapters 1–${book.chapters.length}. Type a chapter; → moves to verse.`;
    else if(+p.chapter<1 || +p.chapter>book.chapters.length)hint=`${book.name} has chapters 1–${book.chapters.length}.`;
    else if(bible.provider&&!window.KOGGBibles.chapterReady(bible,cands[0],+p.chapter))hint='Enter a verse. The chapter will load when you present.';
    else hint=`${book.name} ${p.chapter} • verses 1–${book.chapters[+p.chapter-1].length}. ${p.verse ? 'Enter displays.' : 'Type a verse or range; Enter displays.'}`;
  }else if(cands.length>1)hint='Choose a book below, or keep typing its name.';
  $('jumpHint').textContent=hint;
}
function completeJumpBook() {
  const input=$('bookSearch'),p=jumpParts(input.value);
  if(!p || p.chapter)return false;
  const cands=suggestBook(p.book);
  if(cands.length!==1)return false;
  input.value=bible.books[cands[0]].name+' ';
  commitJump(input.value);renderBookGhost();return true;
}
function advanceJumpChapter() {
  const input=$('bookSearch'),p=jumpParts(input.value);
  if(!p || !p.chapter || p.verse!==undefined)return false;
  const cands=suggestBook(p.book);if(cands.length!==1)return false;
  const book=bible.books[cands[0]];
  if(+p.chapter<1 || +p.chapter>book.chapters.length){renderBookGhost();return false;}
  input.value=book.name+' '+p.chapter+':';
  commitJump(book.name+' '+p.chapter);renderBookGhost();return true;
}
$('bookSearch').addEventListener('input',e=>{
  clearVoiceChoices();
  clearTimeout(bookSearchTimer);
  if(e.isComposing)return;
  const input=$('bookSearch'),p=jumpParts(input.value);
  const atEnd=input.selectionStart==null || input.selectionStart===input.value.length;
  const deleting=(e.inputType || '').startsWith('delete');
  if(atEnd && !deleting && p && !p.chapter && p.book.replace(/[^a-z]/gi,'').length>=3)completeJumpBook();
  renderBookChips(input.value);renderBookGhost();
  // A brief pause allows multi-digit chapters (12, 119…) before adding the colon.
  if(atEnd && !deleting && p?.chapter && p.verse===undefined){
    const pending=input.value;
    bookSearchTimer=setTimeout(()=>{if(input.value===pending && document.activeElement===input)advanceJumpChapter();},650);
  }
});
$('bookSearch').addEventListener('keydown',e=>{
  if(e.isComposing)return;
  const input=$('bookSearch');
  if(e.key==='Enter'){
    e.preventDefault();clearTimeout(bookSearchTimer);
    const p=jumpParts(input.value);
    if(p?.verse)commitJump(input.value);
    else if(!completeJumpBook())advanceJumpChapter();
  }else if(e.key==='ArrowRight' || e.key==='Tab'){
    if(input.selectionStart!=null && (input.selectionStart!==input.value.length || input.selectionEnd!==input.value.length))return;
    if(completeJumpBook() || advanceJumpChapter()){e.preventDefault();clearTimeout(bookSearchTimer);}
  }else if(e.key==='Escape'){
    clearTimeout(bookSearchTimer);input.value='';renderBookChips('');renderBookGhost();$('quickBookSug').hidden=true;
  }
});
$('quickBookSug').addEventListener('click',e=>{
  const b=e.target.closest('button[data-s]');if(!b)return;
  clearTimeout(bookSearchTimer);
  const input=$('bookSearch'), parts=jumpParts(input.value);
  const name=bible.books[+b.dataset.s].name;
  const chapter=parts?.chapter||'';
  const verse=parts?.verse===undefined?'':':'+parts.verse+(parts.end?'-'+parts.end:'');
  input.value=name+' '+chapter+verse;
  // Picking a book clarifies the query. Only Enter takes the verse live.
  commitJump(name+' '+chapter);renderBookChips(input.value);renderBookGhost();input.focus();
});

document.addEventListener('click', e => {
  if (!e.target.closest('.quickjump')) $('quickBookSug').hidden = true;
});

/* ---------- adjustable panes: drag the gaps, lock when it fits ---------- */
const PANES = {
  books:    { el: () => $('bookChips'),    def: 260 },
  chapters: { el: () => $('chapterChips'), def: 220 },
  verses:   { el: () => $('verseDots'),    def: 320 },
  text:     { el: () => $('liveText'),     def: 260 },
};
function applyPanes() {
  const h = LS.get(K.settings, {}).paneHeights || {};
  for (const [key, p] of Object.entries(PANES)) {
    const el = p.el(); if (!el) continue;
    if (h[key]) { el.style.maxHeight = h[key] + 'px'; el.style.height = h[key] + 'px'; }
  }
}
function initSplitters() {
  for (const [key, p] of Object.entries(PANES)) {
    const el = p.el(); if (!el) continue;
    const sp = document.createElement('div');
    sp.className = 'splitter';
    sp.dataset.key = key;
    sp.title = 'Drag to resize this section';
    el.parentNode.insertBefore(sp, el);
    sp.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      const startH = el.getBoundingClientRect().height;
      const startY = ev.clientY;
      const move = e => {
        const h = Math.max(56, Math.min(window.innerHeight * 0.72, startH + (e.clientY - startY)));
        el.style.maxHeight = h + 'px'; el.style.height = h + 'px';
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        const s = LS.get(K.settings, {});
        s.paneHeights = Object.assign({}, s.paneHeights, { [key]: Math.round(el.getBoundingClientRect().height) });
        LS.set(K.settings, s);
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
  }
}
function refreshLock() {
  const locked = LS.get(K.settings, {}).panesLocked === true;   // movable by default; lock during a service
  document.body.classList.toggle('panes-locked', locked);
  $('feLock').textContent = locked ? '🔒' : '🔓';
  $('feLock').title = locked ? 'Layout locked ✓ — tap to unlock and rearrange the sections'
    : 'Layout unlocked — drag a dock grip to move it, drag the corner to resize, then tap to lock';
}
$('feLock').addEventListener('click', () => {
  const s = LS.get(K.settings, {});
  const cur = s.panesLocked === true;   // effective state (movable by default)
  s.panesLocked = !cur;
  LS.set(K.settings, s);
  refreshLock();
});

/* ---------- docks: free size & position over a 12×12 grid, lock to freeze ---------- */
let dockSizes = LS.get(K.settings, {}).dockSizes || {};
const DOCK_DEFAULTS = {
  /* balanced two-band layout: Books/Chapters/Verses/Memory fill the top band
     (3 cols each), then an equally-scaled band of three 4-col rectangles —
     Quick jump / Whole-Bible search / On-the-projector */
  books: [3, 4], chapters: [3, 4], verses: [3, 4], memory: [3, 4],
  text: [4, 3], quickgo: [4, 3], search: [4, 3],
};
const GRID_ROWS = 10;
const DOCK_LABELS = {
  books: '📚 Books', chapters: '📑 Chapters', verses: '🔖 Verses', text: '🖥️ On the projector',
  memory: '🧠 Memory', quickgo: '⚡ Quick jump', search: '🔎 Whole-Bible search',
};
function hiddenDocks() { return LS.get(K.settings, {}).hiddenDocks || []; }
/* fit-to-view: every dock gets its own content-sized track; when the whole
   skyline is taller than the deck, everything scales down proportionally —
   all docks fully visible on one view, no page and no internal scrolling */
const DOCK_GAP = 12;
function packPx(items) {   // items {d,w,h}; returns placed {it,y,h} + skyline height
  /* deterministic row-band flow in DOM order: docks accumulate into a band
     until the next one no longer fits the 12-col width — every dock in a
     band shares the band top and the band's height (tallest member), so
     same-band docks always come out equally scaled */
  const placed = [];
  let cur = [], width = 0, top = 0;
  for (const it of items) {
    if (cur.length && width + it.w > 12) {
      const h = Math.max(...cur.map(i => i.h));
      cur.forEach(i => placed.push({ it: i, y: top, h }));
      top += h;
      cur = [];
      width = 0;
    }
    cur.push(it);
    width += it.w;
  }
  if (cur.length) {
    const h = Math.max(...cur.map(i => i.h));
    cur.forEach(i => placed.push({ it: i, y: top, h }));
    top += h;
  }
  return { placed, need: top };
}
function naturalDockHeight(d) {
  const head = d.querySelector('.dock-head');
  const cs = getComputedStyle(d);
  const w = d.querySelector(':scope > .dock-fit');
  const bodyH = w ? w.scrollHeight : 0;
  const headH = head ? head.getBoundingClientRect().height + (parseFloat(getComputedStyle(head).marginBottom) || 0) : 0;
  const cap = window.innerHeight - 128;   // no single dock may demand more than roughly the deck
  return Math.min(cap, Math.max(96, headH + bodyH + (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + DOCK_GAP));
}function applyDocksToGridTemplate(grid, deckH, isNarrow) {
  const docks=[...grid.children].filter(d=>d.classList.contains('dock') && d.style.display!=='none');
  grid.style.rowGap='10px';grid.style.columnGap='10px';
  const viewport=typeof window==='undefined' ? {innerWidth:1280,innerHeight:720} : window;
  const compact=viewport.innerWidth<=1100 || viewport.innerHeight<=600;
  if(compact){
    const columns=viewport.innerWidth<=640 ? 1 : 2;
    grid.style.gridTemplateRows='';grid.style.gridTemplateColumns=`repeat(${columns},minmax(0,1fr))`;
    docks.forEach(d=>{d.style.gridColumn=columns===2 && d.dataset.dock==='text' ? '1 / -1' : 'auto';d.style.gridRow='auto';});
    return;
  }
  grid.style.gridTemplateColumns='repeat(12,minmax(0,1fr))';
  const bands=[];let band=[],used=0;
  for(const d of docks){
    const width=Math.min(12,Math.max(2,(dockSizes[d.dataset.dock] || DOCK_DEFAULTS[d.dataset.dock] || [4,3])[0]));
    if(band.length && used+width>12){bands.push(band);band=[];used=0;}
    band.push({d,width,start:used+1});used+=width;
  }
  if(band.length)bands.push(band);
  const weights=bands.map(items=>{
    const resized=items.filter(({d})=>dockSizes[d.dataset.dock]).map(({d})=>dockSizes[d.dataset.dock][1]);
    return resized.length ? Math.max(...resized) : 5;
  });
  const total=weights.reduce((sum,n)=>sum+n,0)||1;
  const available=Math.max(0,deckH-10*Math.max(0,bands.length-1));
  grid.style.gridTemplateRows=weights.map(n=>`${available*n/total}px`).join(' ');
  bands.forEach((items,row)=>items.forEach(({d,width,start})=>{
    d.style.gridColumn=`${start} / span ${width}`;d.style.gridRow=`${row+1} / ${row+2}`;
  }));
}

function applyDocks() {
  const grid = document.querySelector('.docks');
  if (!grid) return;
  (LS.get(K.settings, {}).dockOrder || []).forEach(key => {
    const el = grid.querySelector(`.dock[data-dock="${key}"]`);
    if (el) grid.appendChild(el);
  });
  const hidden = hiddenDocks().filter(k => k !== 'text');   // the projector dock is always visible
  document.querySelectorAll('.docks .dock').forEach(d => {
    const key = d.dataset.dock;
    if (hidden.includes(key)) { d.style.display = 'none'; return; }
    d.style.display = '';
    const s = dockSizes[key] || DOCK_DEFAULTS[key] || [4, 5];
    d.style.gridColumn = `span ${Math.min(12, Math.max(2, s[0]))}`;   // rows come from the track engine
  });
  scheduleDockFit();
}
/* one scheduled pass = px row tracks per dock + interior scale fit */
let dockFitTimer = null;
let dockLayoutLive = false;   // during drags/resizes the engine holds still (stability)
function scheduleDockFit() {
  if (dockLayoutLive) return;
  if (dockFitTimer) return;
  dockFitTimer = setTimeout(() => {
    dockFitTimer = null;
    const grid = document.querySelector('.docks');
    if (!grid) return;
    applyDocksToGridTemplate(grid, grid.clientHeight, window.innerWidth <= 1100);
    fitDockContents();
  }, 40);
}
/* scale each dock's INTERIOR so the whole content stays visible inside its
   slice — no internal scrolling (the dock head keeps its normal size) */
function fitDockContents() {
  document.querySelectorAll('.docks .dock').forEach(d => {
    const w = d.querySelector(':scope > .dock-fit');
    if (!w || d.style.display === 'none') return;
    const head = d.querySelector('.dock-head');
    if (!head) return;
    w.style.transform = '';
    w.style.width = '';
    if(['text','search'].includes(d.dataset.dock) || window.innerWidth<=1100 || window.innerHeight<=600)return;
    const cs = getComputedStyle(d);
    const dR = d.getBoundingClientRect();
    const wR = w.getBoundingClientRect();
    const avail = dR.bottom - wR.top - (parseFloat(cs.paddingBottom) || 0);
    if (avail <= 4) return;
    const setScale = scale => {w.style.width=(100/scale)+'%';w.style.transform=`scale(${scale})`;};
    if(w.getBoundingClientRect().height<=avail+1)return;
    let lo=0.2,hi=1;
    for(let i=0;i<9;i++){
      const mid=(lo+hi)/2;setScale(mid);
      if(w.getBoundingClientRect().height<=avail)lo=mid;else hi=mid;
    }
    setScale(lo);

  });
}
function initDockFit() {
  document.querySelectorAll('.docks .dock').forEach(d => {
    if (d.querySelector(':scope > .dock-fit')) return;
    const wrap = document.createElement('div');
    const footer=['chapters','verses'].includes(d.dataset.dock) ? d.querySelector(':scope > .dock-foot') : null;
    wrap.className = 'dock-fit';
    [...d.children].forEach(ch => {
      if (ch!==footer && !ch.classList.contains('dock-head') && !ch.classList.contains('rs-corner')) wrap.appendChild(ch);
    });
    d.appendChild(wrap);
    if(footer)d.appendChild(footer);
  });
  if (window.ResizeObserver) {
    const grid = document.querySelector('.docks');
    if (grid) {
      const ro = new ResizeObserver(() => scheduleDockFit());
      ro.observe(grid);
      grid.querySelectorAll('.dock').forEach(d => {
        ro.observe(d);
        const w = d.querySelector(':scope > .dock-fit');
        if (w) ro.observe(w);   // content-growth or A+/A− resizes the wrap itself
      });
    }
  }
  if (window.MutationObserver) {
    const grid = document.querySelector('.docks');
    if (grid) new MutationObserver(() => scheduleDockFit()).observe(grid, { childList: true, subtree: true });   // content swaps (book/chapter loads); our own style writes don't re-fire (attrs not observed)
  }
}
/* 🧩 Docks menu — pick which docks you want visible right now
   ("On the projector" is a functional dock and is always visible) */
function renderDockMenu() {
  const menu = $('dockMenu');
  const hidden = hiddenDocks();
  const fp = lsShowFloatPreview();
  const fn = lsShowFloatNav();
  const items = Object.keys(DOCK_LABELS).filter(k => k !== 'text').map(key =>
    `<button data-dockkey="${key}" class="dockmenu-item${hidden.includes(key) ? '' : ' on'}" title="${hidden.includes(key) ? 'Hidden — tap to show' : 'Visible — tap to hide'}">${hidden.includes(key) ? '◻' : '✓'} ${DOCK_LABELS[key]}</button>`).join('');
  menu.innerHTML = '<button data-dockkey="__close" class="dockmenu-item">Close dock settings ×</button><button data-dockkey="__arrange" class="dockmenu-item"><b>↔ Rearrange docks</b></button><div class="more-group">Docks on screen</div>' + items +
    '<div class="dockmenu-item static">🔒 On the projector — always visible</div>' +
    `<button data-dockkey="__fnav" class="dockmenu-item${fn ? ' on' : ''}">${fn ? '✓' : '◻'} 🧭 Slide switcher (floating)</button>` +
    `<button data-dockkey="__float" class="dockmenu-item${fp ? ' on' : ''}">${fp ? '✓' : '◻'} 🖥️ Floating display mirror</button>` +
   '<button data-dockkey="__all" class="dockmenu-item"><b>Show all</b></button>' +
   '<button data-dockkey="__reset" class="dockmenu-item"><b>Reset layout</b></button>';
}
function lsShowFloatNav() { return LS.get(K.settings, {}).showFloatNav !== false; }
function applyFloatNav() {
  const nav = document.querySelector('.float-nav');
  if (nav) nav.hidden = !lsShowFloatNav();
}
function lsShowFloatPreview() { return LS.get(K.settings, {}).showFloatPreview === true; }
function toggleDockMenu(e) {
  e.stopPropagation();
  if(!$('dockMenu').hidden){closeDockMenu();return;}
  renderDockMenu();
  const menu = $('dockMenu');
  // Explorer can open this from Lyrics/Notes while the Scripture tab is hidden.
  if(menu.parentElement!==document.body)document.body.appendChild(menu);
  menu.hidden = false;
  menu.showModal?.();
  $('btnDocks').setAttribute('aria-expanded','true');
}
function closeDockMenu(){const menu=$('dockMenu');menu.close?.();menu.hidden=true;$('btnDocks').setAttribute('aria-expanded','false');}
$('dockMenu').addEventListener('cancel',e=>{e.preventDefault();closeDockMenu();});
$('feDocks').addEventListener('click', toggleDockMenu);
$('btnDocks').addEventListener('click', toggleDockMenu);
$('dockMenu').addEventListener('click', e => {
  if(e.target===$('dockMenu')){closeDockMenu();return;}
  const b = e.target.closest('button[data-dockkey]');
  if (!b) return;
  const key = b.dataset.dockkey;
  closeDockMenu();
  if(key==='__close')return;
  const s = LS.get(K.settings, {});
  if (key === '__arrange') {
    s.panesLocked=false;LS.set(K.settings,s);refreshLock();
    flash($('feDocks'),'Drag dock titles to move');return;
  }
  if (key === '__fnav') {
    s.showFloatNav = !lsShowFloatNav();
    LS.set(K.settings, s);
    applyFloatNav();
    flash($('feDocks'), s.showFloatNav ? 'Switcher ON ✓' : 'Switcher off ✓');
    return;
  }
  if (key === '__float') {
    s.showFloatPreview = !lsShowFloatPreview();
    LS.set(K.settings, s);
    applyFloatPreview();
    flash($('feDocks'), s.showFloatPreview ? 'Mirror ON ✓' : 'Mirror off ✓');
    return;
  }
  if (key === '__reset') {
    delete s.dockOrder; delete s.dockSizes; delete s.hiddenDocks;
    LS.set(K.settings, s);
    dockSizes = {};
    applyDocks();
    refreshLock();
    flash($('feDocks'), 'Default layout ✓');
    return;
  }
  if (key === '__all') s.hiddenDocks = [];
  else {
    const h = new Set(hiddenDocks());
    if (h.has(key)) { h.delete(key); flash(b, 'Now on screen'); }
    else if (document.querySelectorAll('.docks .dock').length - h.size > 1) h.add(key); else { flash(b, 'Keep at least one'); }
    s.hiddenDocks = [...h];
  }
  LS.set(K.settings, s);
  applyDocks();
  renderDockMenu();
});
function saveDocks() {
  const s = LS.get(K.settings, {});
  s.dockOrder = [...document.querySelectorAll('.docks .dock')].map(d => d.dataset.dock);
  s.dockSizes = dockSizes;
  LS.set(K.settings, s);
}
function initDockDrag() {
  const grid = document.querySelector('.docks');
  document.querySelectorAll('.docks .dock').forEach(dock => {
    const head = dock.querySelector('.dock-head');
    /* drag by the grip to reposition */
    head.addEventListener('pointerdown', e => {
      // drags only from the grip text area; buttons and pick-mode stay clickable
      if (e.target.closest('button, .seg') || !e.target.closest('.grip')) return;
      if (LS.get(K.settings, {}).panesLocked) {flash($('feLock'),'Unlock to move docks');return;}
      e.preventDefault();
      dock.classList.add('dragging');
      dockLayoutLive = true;   // engine holds still while repositioning (no shake)
      const move = ev => {
        const target = [...grid.querySelectorAll('.dock:not(.dragging)')].find(other => {
          const r = other.getBoundingClientRect();
          return ev.clientX >= r.left - 16 && ev.clientX <= r.right + 16 &&
                 ev.clientY >= r.top - 18 && ev.clientY <= r.bottom + 18;
        });
        if (!target) return;
        const r = target.getBoundingClientRect();
        grid.insertBefore(dock, ev.clientX < r.left + r.width / 2 ? target : target.nextSibling);
        applyDocksToGridTemplate(grid, grid.clientHeight, window.innerWidth <= 1100);
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        document.removeEventListener('pointercancel', up);
        dock.classList.remove('dragging');
        dockLayoutLive = false;
        saveDocks();
        scheduleDockFit();   // one clean recompute at the end
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
      document.addEventListener('pointercancel', up);
    });
    /* drag the corner to resize freely (grid-unit snapping) */
    const rs = document.createElement('div');
    rs.className = 'rs-corner';
    rs.title = 'Drag to resize this dock freely';
    dock.appendChild(rs);
    rs.addEventListener('pointerdown', e => {
      if (LS.get(K.settings, {}).panesLocked) return;
      e.preventDefault();
      e.stopPropagation();
      const g = grid.getBoundingClientRect();
      const gap = parseFloat(getComputedStyle(grid).columnGap) || 12;
      const unitW = (g.width + gap) / 12;
      const unitH = (g.height + gap) / GRID_ROWS;
      const startX = e.clientX, startY = e.clientY;
      const key = dock.dataset.dock;
      const s0 = dockSizes[key] || DOCK_DEFAULTS[key] || [4, 5];
      dock.classList.add('resizing');
      dockLayoutLive = true;   // rows recompute once at the end — no shake mid-drag
      const move = ev => {
        const cols = Math.min(12, Math.max(2, Math.round(s0[0] + (ev.clientX - startX) / unitW)));
        const rows = Math.min(10,Math.max(2,Math.round(s0[1]+(ev.clientY-startY)/unitH)));
        dockSizes[key] = [cols, rows];
        applyDocksToGridTemplate(grid,grid.clientHeight,false);
        fitDockContents();
      };
      const up = () => {
        document.removeEventListener('pointermove', move);
        document.removeEventListener('pointerup', up);
        dock.classList.remove('resizing');
        dockLayoutLive = false;
        saveDocks();
        scheduleDockFit();   // one clean recompute at the end
      };
      document.addEventListener('pointermove', move);
      document.addEventListener('pointerup', up);
    });
  });
}

/* ---------- full-text Bible search (find verses by remembered words/phrase) ---------- */
let searchTimer = null;
function hideBibleResults() {
  clearTimeout(searchTimer);
  $('bibleResults').hidden = true;
  $('bibleResults').replaceChildren();
}
function resetEditionSearch() {
  hideBibleResults();
  hideQuickResults();
  // The words and verse positions belong to the previous translation.
  if ($('bibleSearch').value.trim()) renderBibleSearch();
  if (document.activeElement === $('quickGo')) renderQuickResults();
  window.KOGGCloudRemote?.publish();
  window.KOGGWiFiRemote?.publish();
}
function indexBibleText(source) {
  const rows = [];
  source.books.forEach((book, bi) => book.chapters.forEach((chapter, ci) => chapter.forEach((text, vi) => {
    if (text.trim()) rows.push({bi,ci,vi,s:stripStrongs(text).toLowerCase()});
  })));
  return rows;
}
function searchBible(q, limit = 60, offset = 0, source = bible, rows = null) {
  const raw = q.trim();
  if (!raw || !source) return [];
  if(!rows)rows=source===bible?(searchIndex??=indexBibleText(source)):indexBibleText(source);
  // quoted text = strict phrase; otherwise every word must appear (order-free)
  const phrase = /^".*"$/s.test(raw);
  const searchable = phrase ? raw.slice(1, -1).toLowerCase() : raw.toLowerCase();
  const words = phrase ? [searchable] : searchable.split(/\s+/).filter(Boolean);
  if(!words.some(Boolean))return [];
  const out = [];
  let skipped = 0;
  const managed=window.KOGGBibles.managedEdition(source);
  for (const it of rows) {
    if (words.every(w => it.s.includes(w))) {
      if(managed&&!window.KOGGBibles.chapterReady(source,it.bi,it.ci+1))continue;
      if(skipped++ < offset)continue;
      out.push(it);
      if (out.length >= limit) break;
    }
  }
  return out;
}
function searchSelect(bi, ci, vi) {
  // sync the main picker with a search hit, then show the verse in context
  $('bookSelect').value = bi;
  fillChapters(ci+1);
  $('chapterSelect').value = ci + 1;
  fillVerses();
  $('verseFrom').value = vi + 1;
  $('verseTo').value = vi + 1;
  renderVerseDots();
}
function reportLicensedResults(refs,box){
  if(!window.KOGGBibles.managedEdition(bible))return;
  const groups=new Map(),credits=new Set();
  for(const r of refs){const license=window.KOGGBibles.chapterLicense(bible,r.bookIdx,r.ch);if(!license||license.expiresAt<=Date.now())continue;const key=r.bookIdx+':'+r.ch;const group=groups.get(key)||{license,verses:[]};group.verses.push(r.vFrom);groups.set(key,group);credits.add(license.copyright);}
  for(const [label,g] of groups)licensedSearchReporter?.view({mode:'normal',index:0,slides:[{label,text:g.verses.join(','),license:g.license}]});
  if(credits.size)box.innerHTML+='<small class="hint">'+editionLink(window.KOGGBibles.managedEdition(bible),[...credits].join(' '))+' · <a href="https://api.bible" target="_blank" rel="noopener">API.Bible</a></small>';
}
function renderBibleSearch() {
  const q = $('bibleSearch').value;
  const box = $('bibleResults');
  if (!q.trim()) { box.hidden = true; box.innerHTML = ''; return; }
  const hits = searchBible(q, 60);
  box.innerHTML = hits.length
    ? hits.map(h => {
        const book = bible.books[h.bi];
        const verse = stripStrongs(book.chapters[h.ci][h.vi]);
        return `<div class="search-item" data-bi="${h.bi}" data-ci="${h.ci}" data-vi="${h.vi}">
          <span class="search-ref">${esc(book.name)} ${h.ci + 1}:${h.vi + 1}</span>
          <span class="search-text">${esc(verse)}</span>
          <button class="primary" data-go="1">▶ Go</button>
        </div>`;
      }).join('') + (hits.length === 60 ? '<div class="search-none">Showing the first 60 matches — add a word to narrow it.</div>' : '')
    : `<div class="search-none">No verses match “${esc(q)}” in ${esc(bible.translation)}. ${bible.provider ? 'Connected versions search only the chapters streamed this session — present the passages you need, or type the reference above.' : 'Try fewer or different words.'}</div>`;
  box.hidden = false;
  reportLicensedResults(hits.map(h=>({bookIdx:h.bi,ch:h.ci+1,vFrom:h.vi+1})),box);
}
$('bibleSearchForm').addEventListener('submit',e=>{e.preventDefault();});
$('bibleSearch').addEventListener('input', () => {
  hideBibleResults();
  if ($('bibleSearch').value.trim()) searchTimer = setTimeout(renderBibleSearch, 250);
});
$('bibleSearch').addEventListener('keydown', e => {
  if (e.isComposing) return;
  if (e.key === 'Enter') {
    const hits = searchBible($('bibleSearch').value, 1);
    if (hits.length) {
      searchSelect(hits[0].bi, hits[0].ci, hits[0].vi);
      goLiveScripture({ bookIdx: hits[0].bi, ch: hits[0].ci + 1, vFrom: hits[0].vi + 1, vTo: hits[0].vi + 1 });
      hideBibleResults();
    } else renderBibleSearch();
  } else if (e.key === 'Escape') {
    hideBibleResults();
  }
});

$('btnVoiceSearch').addEventListener('click',()=>toggleMicrophone('search'));
$('btnVoiceJump').addEventListener('click',()=>toggleMicrophone('jump'));
$('bibleResults').addEventListener('click', e => {
  const row = e.target.closest('.search-item');
  if (!row || $('bibleResults').hidden) return;
  const bi = +row.dataset.bi, ci = +row.dataset.ci, vi = +row.dataset.vi;
  // tap = live now (the chapter list opens underneath for context tweaks)
  searchSelect(bi, ci, vi);
  goLiveScripture({ bookIdx: bi, ch: ci + 1, vFrom: vi + 1, vTo: vi + 1 });
  hideBibleResults();
});
$('btnAddScripture').addEventListener('click', () => {
  if (!bible) return;
  const r = currentScriptureRange();
  const book = bible.books[r.bookIdx];
  service.push({
    id: uid(), type: 'scripture', sessionOnly:baseLyrics(),lyricsSession:baseLyrics()?lyricSession.id:null,
    title: `${book.name} ${r.ch}:${r.vFrom}${r.vTo > r.vFrom ? '-' + r.vTo : ''}`,
    slides: scriptureToSlides(bible.books, r.bookIdx, r.ch, r.vFrom, r.vTo),
    themeId: currentThemeId,   // the look travels with the schedule to any device
  });
  LS.set(K.service, service);
  flash($('btnAddScripture'), 'Added ✓');
});

/* =========================================================
   LYRICS — saved library, session workspace and direct slide display
========================================================= */
const LY=window.KOGGLyrics;
function lyricSessionRead(){try{return JSON.parse(sessionStorage.getItem('cp_lyrics_session'))||{};}catch{return {};}}
let lyricSession=lyricSessionRead();
lyricSession={id:typeof lyricSession.id==='string'?lyricSession.id:uid(),songs:Array.isArray(lyricSession.songs)?lyricSession.songs.filter(s=>s&&typeof s.id==='string'&&typeof s.title==='string'&&typeof s.lyrics==='string'):[],draft:lyricSession.draft||null,service:Array.isArray(lyricSession.service)?lyricSession.service:[]};
try{window.KOGGLibrary.validate({service:lyricSession.service});}catch{lyricSession.service=[];}
service.push(...lyricSession.service.filter(item=>item.sessionOnly && item.lyricsSession===lyricSession.id));
let lyricsLoadToken=0,lyricsBusyRun=0,lyricsFetchAbort=null;
function stopLyricsProgress(){lyricsBusyRun++;lyricsFetchAbort?.abort();lyricsFetchAbort=null;$('lyricsProgress').hidden=true;}
function startLyricsProgress(controller,label){stopLyricsProgress();lyricsFetchAbort=controller;$('lyricsProgressLabel').textContent=label;$('lyricsProgress').hidden=false;return lyricsBusyRun;}
function finishLyricsProgress(run){if(run===lyricsBusyRun){lyricsFetchAbort=null;$('lyricsProgress').hidden=true;}}
$('lyricsCancelLoad').addEventListener('click',()=>{lyricsSearchToken++;lyricsLoadToken++;stopLyricsProgress();$('lyricsSearchStatus').textContent='Cancelled. Your current slide is unchanged.';});
let lyricsDraft={title:'',author:'',lyrics:''};
let lyricsOrder=[],lyricsSource=null,lyricsUndo=[],lyricsOnline=[],lyricsSearchToken=0,lyricsSearchAbort=null,lyricsListLimit=60,lyricsAutoTimer=null;
const baseLyrics=()=>!['local','sync'].includes(workMode());
function saveLyricSession(){try{sessionStorage.setItem('cp_lyrics_session',JSON.stringify(lyricSession));}catch{$('lyricsStatus').textContent='Session storage unavailable: keep this tab open until your service ends.';}}
saveLyricSession();
// Expired Base lyrics must never reappear when a new browser session starts.
if(live.lyricsSession && live.lyricsSession!==lyricSession.id)pushLive({mode:'blank',slides:[],index:0,lyricsSession:null});
function allLyricsSongs(){
 const phone=window.KOGGAndroid&&workMode()==='local'?LS.get('mobile-songs',[]):[];
 const saved=Array.isArray(phone)?phone.filter(h=>h?.title&&h.lyrics).map((h,i)=>({...h,id:'phone-'+i,phoneCopy:true})):[];
 return [...songs,...lyricSession.songs,...saved];
}
function editorSong(){return {id:editingSongId,...lyricsDraft,title:lyricsDraft.title||'Untitled',order:[...lyricsOrder],source:lyricsSource,displayLayout:LY.layout($('lyricsDisplayLayout').value),linesPerSlide:Number($('lyricsLineCount').value)||4};}
function lyricsSignature(song=editorSong()){const value=JSON.stringify([song.title,song.lyrics,song.order]);let n=2166136261;for(let i=0;i<value.length;i++)n=Math.imul(n^value.charCodeAt(i),16777619);return String(n>>>0);}
function refreshLyricsMode(){
 $('lyricsModeStatus').textContent=baseLyrics()?'Base • temporary songs for this session':workMode()==='sync'?'Sync • saved on this device, syncs when connected':'Local • saved on this device';
 $('btnSaveSong').textContent=baseLyrics()?'Keep for this session':'Save song';
 $('btnEndLyricsSession').hidden=!baseLyrics();
}
function rememberLyricsDraft(){const d=editorSong();if(baseLyrics()){lyricSession.draft=d;saveLyricSession();}else LS.set('cp_lyrics_draft',d);}
function lyricsHistory(){const d=JSON.stringify(editorSong());if(lyricsUndo.at(-1)!==d)lyricsUndo.push(d);if(lyricsUndo.length>30)lyricsUndo.shift();}
function restoreLyricsDraft(d){
 if(d && !isHymnSong(d) && !d.linesPerSlide)d=LY.prepare(d,4,{smart:true});
 $('lyricsLineCount').value=String(d?.linesPerSlide||4);
 $('lyricsDisplayLayout').value=LY.layout(d?.displayLayout);
 editingSongId=d?.id||null;
 lyricsDraft={title:d?.title==='Untitled'?'':String(d?.title||'').trim(),author:String(d?.author||'').trim(),lyrics:String(d?.lyrics||'')};
 const sections=LY.parse(lyricsDraft.lyrics);lyricsOrder=Array.isArray(d?.order)&&d.order.length?d.order.filter(i=>Number.isInteger(i)&&sections[i]):sections.map((_,i)=>i);
 lyricsSource=d?.source||null;
 updateSongSlidesPreview();
}
function loadLyricsDraft(){restoreLyricsDraft(baseLyrics()?lyricSession.draft:LS.get('cp_lyrics_draft',null));refreshLyricsMode();}
function isHymnSong(song){return /^(traditional-|hymn-)/.test(song.id||'')||!!song.hymnPack;}
$('lyricsLocalFilter').addEventListener('change',renderSongList);
function renderSongList(){
 refreshLyricsMode();const q=$('songSearch').value.trim().toLowerCase();
 if(!q){$('songList').innerHTML='<li class="search-wait">Type a title or remembered words to find saved songs and offline hymns.</li>';return;}
 const scope=$('lyricsLocalFilter').value||'all';
 const matches=allLyricsSongs().filter(s=>(scope==='all'||(scope==='hymns')===isHymnSong(s))&&[s.title,s.author||'',s.lyrics].join(' ').toLowerCase().includes(q));
 $('songList').innerHTML=matches.slice(0,lyricsListLimit).map(s=>{const temporary=lyricSession.songs.some(t=>t.id===s.id);return `<li data-id="${esc(s.id)}"><button class="song-result-main" data-act="live" title="Display the first slide"><b>${esc(s.title)}</b><span class="item-meta">${esc(s.author||'')} • ${isHymnSong(s)?'Offline hymn':temporary?'Session song':s.phoneCopy?'Phone song':'Saved song'}</span><small class="song-display-hint">▶ Display first slide</small></button><button data-act="edit" title="Review and edit this song without displaying">Review</button><button data-act="add">+ Service</button>${(!baseLyrics()||temporary)&&!s.phoneCopy?'<button data-act="del" class="danger" title="Delete song">×</button>':''}</li>`;}).join('')||'<li>No library match. Check Online, or paste lyrics.</li>';
 if(matches.length>lyricsListLimit)$('songList').innerHTML+=`<li><button data-more="1">Show more (${matches.length-lyricsListLimit} remaining)</button></li>`;
}
function openSongEditor(song){
 lyricsLoadToken++;
 lyricsHistory();restoreLyricsDraft(song);rememberLyricsDraft();$('lyricsStatus').textContent=song?'Song opened. Tap a slide to display.':'';return true;
}
$('lyricsDisplayLayout').addEventListener('change',()=>{
 rememberLyricsDraft();
 if(live.lyricsKey===lyricsSignature()){
  const lyricsLayout=LY.layout($('lyricsDisplayLayout').value);
  const serviceFrames=live.serviceFrames?.map(frame=>frame.lyricsKey===live.lyricsKey?{...frame,lyricsLayout}:frame);
  pushLive({lyricsLayout,...(serviceFrames?{serviceFrames}:{})});
 }
});
function presentLyricsSong(song,index=0){
 const slides=songToSlides(song);if(!slides.length||!slides[index]){$('lyricsStatus').textContent='Paste some lyrics first.';return;}
 const temporary=baseLyrics()||lyricSession.songs.some(s=>s.id===song.id);
 pushLive({mode:'normal',slides,index,title:song.title,themeId:currentThemeId,lyricsKey:lyricsSignature(song),lyricsSongId:song.id||null,lyricsLayout:LY.layout(song.displayLayout),lyricsSession:temporary?lyricSession.id:null});
 return true;
}
function displayLyrics(index=0){
 if(!presentLyricsSong(editorSong(),index))return;
 rememberLyricsDraft();renderLyricsLive();
}
function addLyricsService(song=editorSong()){
 const slides=songToSlides(song);if(!slides.length){$('lyricsStatus').textContent='Add lyrics before adding to Service.';return;}
 const temporary=baseLyrics()||lyricSession.songs.some(s=>s.id===song.id);
 service.push({id:uid(),type:'song',title:song.title,slides,themeId:currentThemeId,lyricsKey:lyricsSignature(song),lyricsLayout:LY.layout(song.displayLayout),sessionOnly:temporary,lyricsSession:temporary?lyricSession.id:null});
 LS.set(K.service,service);renderService();$('lyricsStatus').textContent=temporary?'Added to this session’s Service queue.':'Added to Service.';
}
$('songList').addEventListener('click',e=>{
 if(e.target.closest('button[data-more]')){lyricsListLimit+=60;renderSongList();return;}
 const button=e.target.closest('button[data-act]');if(!button)return;
 const song=allLyricsSongs().find(s=>s.id===button.closest('li').dataset.id);if(!song)return;
 if(button.dataset.act==='edit')openSongEditor(song);
 if(button.dataset.act==='live' && openSongEditor(song))displayLyrics(0);
 if(button.dataset.act==='add')addLyricsService(song);
 if(button.dataset.act==='del' && confirm(`Delete “${song.title}”?`)){
  if(lyricSession.songs.some(s=>s.id===song.id)){lyricSession.songs=lyricSession.songs.filter(s=>s.id!==song.id);saveLyricSession();}
  else if(!baseLyrics()){songs=songs.filter(s=>s.id!==song.id);LS.set(K.songs,songs);}
  renderSongList();
 }
});
function updateSongSlidesPreview(){
 const song=editorSong(),sections=LY.parse(song.lyrics);
 lyricsOrder=lyricsOrder.filter(i=>sections[i]);if(!lyricsOrder.length)lyricsOrder=sections.map((_,i)=>i);
 const ordered=LY.ordered({...song,order:lyricsOrder});
 const sig=lyricsSignature(),liveSlide=live.lyricsKey===sig?live.index:-1;   // one hash per render, not two per slide
 $('songEditorTitle').textContent=lyricsDraft.title||'Song slides';
 $('lyricsSlideCount').hidden=!ordered.length;
 $('lyricsSlideCount').textContent=`${ordered.length} slide${ordered.length===1?'':'s'}`;
 $('songSlidesPreview').innerHTML=ordered.map((s,i)=>`<article class="lyric-slide${liveSlide===i?' is-live':''}"><button class="lyric-take" data-take="${i}"><b>${i+1}. ${esc(s.section||'Slide '+(s.sourceIndex+1))}</b><span>${esc(s.text)}</span><em>${liveSlide===i?'LIVE':'Display'}</em></button>${s.text.split('\n').length>6||s.text.length>400?'<p class="lyric-warning">Crowded slide — consider splitting.</p>':''}<div class="lyric-actions"><button data-section="${s.sourceIndex}" data-slide-action="edit" title="Quick edit this slide">Edit</button><details><summary>More</summary><div>${[['split','Split'],['merge','Merge'],['up','↑'],['down','↓'],['duplicate','Copy'],['delete','Del']].map(([action,label])=>`<button data-section="${s.sourceIndex}" data-slide-action="${action}" title="${label==='↑'?'Move up':label==='↓'?'Move down':label==='Copy'?'Duplicate slide':label==='Del'?'Delete slide':label}">${label}</button>`).join('')}</div></details></div></article>`).join('')||'<p class="hint">Choose a song or use Full edit to start.</p>';
 $('lyricsSectionButtons').innerHTML=sections.map((s,i)=>`<button data-add-order="${i}">+ ${esc(s.section||'Slide '+(i+1))}</button>`).join('');
 $('lyricsOrder').innerHTML=lyricsOrder.map((n,i)=>`<button data-remove-order="${i}" title="Remove this occurrence">${esc(sections[n]?.section||'Slide '+(n+1))} ×</button>`).join('');
 $('lyricsSource').hidden=!lyricsSource;
 $('lyricsSource').textContent=lyricsSource?`Source: ${lyricsSource.name||'Imported'}${lyricsSource.credits?' • '+lyricsSource.credits:''}`:'';
 $('btnLyricsUndo').disabled=!lyricsUndo.length;
 renderLyricsLive();
}
/* WYSIWYG projector previews — the "On the projector" boxes mirror the live
   theme (background, colours, font) so what you see is what the room sees. */
function outputPreviewTheme(){ return themes.find(t=>t.id===live.themeId) || themes[0]; }
const previewBgCache = new Map();   // assetId -> dataURL (mirrors the output's bg cache)
function previewBackground(t){
  let src = '';
  if (t.bgImageId) {
    if (previewBgCache.has(t.bgImageId)) src = previewBgCache.get(t.bgImageId) || '';
    else if (window.KOGGAssets) window.KOGGAssets.get(t.bgImageId)
      .then(v => { previewBgCache.set(t.bgImageId, v || ''); renderActiveDeck(); })
      .catch(() => previewBgCache.set(t.bgImageId, ''));
  } else src = t.bgImage || '';
  const n = Number(t.dim), dim = Number.isFinite(n) ? Math.max(0, Math.min(100, n)) / 100 : 0;
  const shade = `linear-gradient(rgba(0,0,0,${dim}),rgba(0,0,0,${dim}))`;
  return src ? `${shade},url("${src}") center/${t.imageFit==='contain'?'contain':'cover'} no-repeat ${t.bg?.startsWith('#')?t.bg:'#000'}`
             : `${shade},${t.bg?.startsWith('#')?`linear-gradient(${t.bg},${t.bg})`:t.bg||'#000'}`;
}
function applyOutputLook(box,t=outputPreviewTheme()){
  box.style.background = previewBackground(t);
  box.style.color = t.textColor;
  box.style.fontFamily = t.font;
  box.style.fontWeight = t.weight || '700';
  box.style.textAlign = t.align || 'center';
  const n = Number(t.fontSize);
  box.style.fontSize = Math.round(Math.max(12, Math.min(36, (Number.isFinite(n) ? n : 7) * 2.2))) + 'px';
  const lh = Number(t.lineHeight);
  box.style.lineHeight = String(Number.isFinite(lh) ? Math.max(1, Math.min(2, lh)) : 1.35);
  const sp = Number(t.spacing);
  box.style.letterSpacing = (Number.isFinite(sp) ? Math.max(0, Math.min(.15, sp)) : 0) + 'em';
  box.style.textShadow = t.shadow === false ? 'none' : '0 2px 8px rgba(0,0,0,.55)';
  box.style.setProperty?.('--kogg-hl', /^#[0-9a-fA-F]{6}$/.test(t.hlColor || '') ? t.hlColor : '#ffd83d');
  return t;
}
function fitProjectorPreview(box,theme=box._previewTheme||outputPreviewTheme()){
 const content=box.querySelector('.preview-content');if(!content||!box.clientWidth||!box.clientHeight)return;
 const lower=box.classList.contains('preview-output-lower')||box.classList.contains('preview-broadcast-lower');
 const tag=box.querySelector('.preview-tag'),alertHeight=box.querySelector('.preview-alert')?.offsetHeight||0;
 const placed=tag&&box._tagLook&&window.KOGGStream.placeTag(tag,box._tagLook,box._tagSettings,box.clientWidth,box.clientHeight,alertHeight);
 const label=box.querySelector('.preview-caption');
 if(label&&box._referenceSize){
  label.style.fontSize=box.clientHeight*box._referenceSize/100+'px';
  if(label.offsetHeight>box.clientHeight*.08)label.style.fontSize=Math.max(1,parseFloat(label.style.fontSize)*box.clientHeight*.08/label.offsetHeight)+'px';
 }
 if(lower){
  const side=placed&&window.KOGGStream.fitPanel(box._tagSettings,placed,box.clientWidth);
  const left=side??window.KOGGStream.panel(box._tagSettings,'lower-background').left;
  box.style.setProperty('--monitor-x',left+'%');
  box.style.setProperty('--preview-lower-clearance',((side==null&&placed&&!placed.atTop)?placed.clearance:alertHeight)+'px');
  box.style.setProperty('--preview-label-clearance',label?`calc(${label.offsetHeight}px + .5%)`:'0px');
 }
 const words=box.querySelector('.preview-words')||content;
 const scale=lower?(box._lowerSlideScale||1):1;
 const maxH=box.clientHeight*(lower ? .22*scale : box.classList.contains('preview-has-tag') ? .50 : box.classList.contains('preview-has-alert') ? .68 : .82),maxW=Math.ceil(box.clientWidth*(lower?(box._panelWidth||.86):.92));let low=1,high=theme.fillScreen===false?Math.max(1,box.clientHeight*(Number(theme.fontSize)||15)*scale/100):box.clientHeight*.8;
 for(let i=0;i<11;i++){const mid=(low+high)/2;content.style.fontSize=mid+'px';if(words.scrollHeight<=maxH&&words.scrollWidth<=maxW)low=mid;else high=mid;}
 content.style.fontSize=(low*Math.max(.2,Math.min(1,Number(theme.fontScale)||1)))+'px';
}
function projectorPreview(box,html,slide,state=window.KOGGStream?.route(live,false)||live,theme=outputPreviewTheme(),feed){
 box._previewTheme=theme;
 const layout=window.KOGGStream?.displayLayout(state,feed)||'full-background';
 const clear=layout!=='full-background';
 const lower=layout.startsWith('lower-')||layout==='broadcast-lower';
 const placement=window.KOGGStream?.lowerThirdSettings(state.lowerThirdSettings);
 const caption=window.KOGGStream.caption(state,slide,theme,placement,lower);
 const edition=slide?.license&&window.KOGGLicensed.edition(slide.scriptureRef?.translation);
 const label=caption.visible?caption.text:edition;
 box.classList.toggle('preview-reference-above',!!label&&caption.above);
 box._referenceSize=caption.scripture?(caption.visible?caption.size:2):0;
 if(placement){
  const panel=window.KOGGStream.panel(placement,layout);
  box._panelWidth=(panel.width-6)/100;
  for(const [name,value] of Object.entries({
   x:panel.left+'%',w:panel.width+'%',ink:panel.ink,fill:panel.background,
   wrap:placement.wrap==='balance'?'balance':'wrap',white:placement.wrap==='flow'?'normal':'pre-wrap',
   align:placement.align==='theme'?(theme.align||'center'):placement.align
  }))box.style.setProperty?.('--monitor-'+name,value);
  box.classList.toggle('preview-top',placement.edge==='top');
  box._lowerSlideScale=placement.slideScale/100;
  box.style.setProperty?.('--preview-lower-inset',placement.slideInset+'%');
  box.style.setProperty?.('--preview-lower-height',26*box._lowerSlideScale+'%');
  box.style.setProperty?.('--preview-lower-opacity',String(placement.slideOpacity/100));
  box.style.setProperty?.('--preview-tag-opacity',String(placement.tagOpacity/100));
 }
 box.classList.toggle('preview-broadcast-lower',layout==='broadcast-lower');
 box.classList.toggle('preview-output-lower',layout.startsWith('lower-'));
 box.classList.toggle('preview-output-solid',layout==='lower-background'&&state.mode==='normal'&&!!slide);
 box.classList.toggle('preview-output-transparent',layout.endsWith('-transparent'));
 if(clear)box.style.background='repeating-conic-gradient(#253047 0% 25%,#182235 0% 50%) 0/16px 16px';
 if(slide?.media){
  if(window.KOGGMediaDeck)html=window.KOGGMediaDeck.markup(slide);
  else{
   html=esc(slide.label||'Media');
   loadMediaTools().then(renderActiveDeck).catch(()=>{});
  }
 }
 const visible=state.mode!=='blank',tagLook=window.KOGGStream?.look(state.lowerThird||{});
 box._tagLook=tagLook;
 box._tagSettings=placement;
 const tagAttrs=tagLook?` data-style="${tagLook.style}" data-position="${tagLook.position}" data-size="${tagLook.size}" data-edge="${placement.tagEdge}" data-inset="${placement.tagInset}" style="--lt-accent:${tagLook.accent};--preview-tag-inset:${placement.tagInset}%"`:'';
 if(!clear&&(!visible||slide?.media))box.style.background='#000';
 if(state.mode==='logo')html='<img class="preview-logo" src="icons/kogg-symbol-white.svg" alt="KOGG logo">';
 const version=caption.visible?caption.version:edition;
 const captionMarkup=caption.scripture&&caption.versionColor&&version
   ?(caption.visible&&slide?.label?esc(slide.label)+' • ':'')+'<span style="color:'+caption.versionColor+'">'+esc(version)+'</span>'
   :esc(label||'');
 const markup='<div class="preview-content"><div class="preview-words">'+(visible?html:'')+'</div></div>'+(visible&&slide&&!slide.media&&label?'<small class="preview-caption'+(caption.scripture?' scripture-reference':'')+'">'+captionMarkup+'</small>':'')+
 (visible&&state.lowerThird?.on?'<div class="preview-tag air-tag"'+tagAttrs+'><b>'+esc(state.lowerThird.l1)+'</b><small>'+esc(state.lowerThird.l2||'')+'</small></div>':'')+
 (visible&&state.alert?.on?'<div class="preview-alert"><div class="preview-alert-track'+(state.alert.motion==='static'?'':' moving')+'" style="--alert-duration:'+Math.max(15,Math.min(90,Number(state.alert.duration)||30))+'s"><span>'+esc(state.alert.text)+'</span>'+(state.alert.motion==='static'?'':'<span aria-hidden="true">'+esc(state.alert.text)+'</span>')+'</div></div>':'');
 if(box._koggPreviewMarkup!==markup){box.innerHTML=markup;box._koggPreviewMarkup=markup;}
 const captionEl=box.querySelector('.preview-caption');
 if(captionEl){
   captionEl.style.color=caption.color;
   captionEl.style.fontWeight=caption.weight?String(caption.weight):'';
   captionEl.style.textAlign=caption.align||(placement?.align==='theme'?'':placement?.align||'');
 }
 box.classList.toggle('preview-has-tag',!!(visible&&state.lowerThird?.on));box.classList.toggle('preview-bullets',!!slide?.bullets);box.classList.toggle('preview-has-alert',!!(visible&&state.alert?.on));fitProjectorPreview(box);
}
if(typeof ResizeObserver!=='undefined'){const observer=new ResizeObserver(entries=>entries.forEach(entry=>fitProjectorPreview(entry.target)));['lyricsLiveText','notesLiveText','streamPreview'].forEach(id=>observer.observe($(id)));}
document.fonts?.ready?.then(()=>{fitProjectorPreview($('lyricsLiveText'));fitProjectorPreview($('notesLiveText'));}).catch(()=>{});
function renderLyricsLive(){
 const box=$('lyricsLiveText');
 const slide=live.mode==='normal'?live.slides[live.index]:null;
 $('lyricsLiveLabel').textContent=slide?(live.scripture?'Scripture is live • ':'LIVE • ')+(slide.label||live.title||''):'Output '+(live.mode==='blank'?'blank':live.mode);
 applyOutputLook(box);
 const hl=live.textHighlight,active=slide&&hl&&hl.key===live.lyricsKey&&hl.index===live.index&&hl.text===slide.text;
 let word=0;
 const html=slide?stripStrongs(slide.text).split(/(\s+)/).map(token=>{
  if(!token.trim())return esc(token);
  word++;
  return `<span class="lyw${active&&word>=hl.from&&word<=hl.to?' marked':''}" data-lyric-word="${word}">${esc(token)}</span>`;
 }).join(''):'';
 projectorPreview(box,html,slide);
 document.querySelectorAll('#songSlidesPreview [data-take]').forEach(b=>{const active=live.mode==='normal' && live.lyricsKey===lyricsSignature()&&+b.dataset.take===live.index;b.closest('.lyric-slide').classList.toggle('is-live',active);b.querySelector('em').textContent=active?'LIVE':'Display';});
 $('btnLyricsPrev').disabled=!slide||live.index<=0;$('btnLyricsNext').disabled=!slide||live.index>=live.slides.length-1;
}
/* Lyrics word emphasis — drag across words in the preview (or tap one) and the
   projector marks them live, exactly like Scripture and Notes emphasis. */
function markLyricsWords(from,to){
 const slide=live.mode==='normal'?live.slides[live.index]:null;
 if(!slide||!live.lyricsKey)return;
 pushLive({textHighlight:{key:live.lyricsKey,index:live.index,text:slide.text,from:Math.min(from,to),to:Math.max(from,to)}});
}
let lyricWordDrag=null;
$('lyricsLiveText').addEventListener('pointerdown',event=>{
 if(live.mode!=='normal'||!live.slides?.length||!live.lyricsKey)return;
 event.preventDefault();
 const word=event.target.closest('[data-lyric-word]');
 if(!word){ if(live.textHighlight)pushLive({textHighlight:null}); return; }   // tap the background to clear
 const selected=+word.dataset.lyricWord,old=live.textHighlight;lyricWordDrag={from:selected,to:selected,moved:false,key:live.lyricsKey,index:live.index,text:live.slides[live.index].text,wasMarked:!!(old&&old.key===live.lyricsKey&&old.index===live.index&&old.from===selected&&old.to===selected)};
 try{$('lyricsLiveText').setPointerCapture(event.pointerId);}catch{}
 markLyricsWords(lyricWordDrag.from,lyricWordDrag.to);
});
$('lyricsLiveText').addEventListener('pointermove',event=>{
 if(!lyricWordDrag)return;
 if(lyricWordDrag.key!==live.lyricsKey||lyricWordDrag.index!==live.index||lyricWordDrag.text!==live.slides[live.index]?.text){lyricWordDrag=null;return;}
 const word=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-lyric-word]');
 if(!word||!$('lyricsLiveText').contains(word))return;
 const to=+word.dataset.lyricWord;
 if(to!==lyricWordDrag.to){lyricWordDrag.to=to;lyricWordDrag.moved=true;markLyricsWords(lyricWordDrag.from,to);}
});
$('lyricsLiveText').addEventListener('pointerup',()=>{
 if(!lyricWordDrag)return;
 const d=lyricWordDrag;lyricWordDrag=null;
 if(d.moved||d.key!==live.lyricsKey||d.index!==live.index||d.text!==live.slides[live.index]?.text)return;
 const cur=live.textHighlight;   // single-word tap toggles off when that word alone is marked
 if(d.wasMarked&&cur&&cur.key===live.lyricsKey&&cur.index===live.index&&cur.from===cur.to&&cur.from===d.from)pushLive({textHighlight:null});
});
$('lyricsLiveText').addEventListener('pointercancel',()=>{lyricWordDrag=null;});
let quickEditSection=-1,quickEditSnapshot='';
function openLyricsQuickEdit(index){const sections=LY.parse(lyricsDraft.lyrics);if(!sections[index])return;quickEditSection=index;quickEditSnapshot=JSON.stringify(editorSong());$('lyricsQuickText').value=sections[index].text;$('lyricsQuickEdit').showModal?.();$('lyricsQuickText').focus();}
$('btnLyricsQuickCancel').addEventListener('click',()=>$('lyricsQuickEdit').close?.());
$('btnLyricsQuickSave').addEventListener('click',()=>{
 if(quickEditSnapshot!==JSON.stringify(editorSong())){$('lyricsQuickEdit').close?.();$('lyricsStatus').textContent='The song changed. Reopen its slide to edit.';return;}
 const text=$('lyricsQuickText').value.trim();if(!text){$('lyricsQuickText').focus();return;}
 if(LY.parse(text).length!==1||/^\s*\[[^\]\n]+\]\s*$/m.test(text)){$('lyricsQuickText').setCustomValidity?.('Use Full edit to add slides or headings.');$('lyricsQuickText').reportValidity?.();return;}
 $('lyricsQuickText').setCustomValidity?.('');
 const sections=LY.parse(lyricsDraft.lyrics);if(!sections[quickEditSection])return;
 lyricsHistory();sections[quickEditSection].text=text;lyricsDraft.lyrics=LY.serialize(sections);updateSongSlidesPreview();rememberLyricsDraft();$('lyricsQuickEdit').close?.();$('lyricsStatus').textContent='Slide edited. Tap its card when ready to put the change live.';
});
function applyLyricsSections(sections){lyricsHistory();lyricsDraft.lyrics=LY.serialize(sections);lyricsOrder=sections.map((_,i)=>i);updateSongSlidesPreview();rememberLyricsDraft();$('lyricsStatus').textContent='Slides updated. Use Undo in Song settings to restore the previous order.';}
$('songSlidesPreview').addEventListener('click',e=>{
 const take=e.target.closest('button[data-take]');if(take){displayLyrics(+take.dataset.take);return;}
 const action=e.target.closest('button[data-slide-action]');if(action?.dataset.slideAction==='edit'){openLyricsQuickEdit(+action.dataset.section);return;}if(action)applyLyricsSections(LY.operation(LY.parse(lyricsDraft.lyrics),+action.dataset.section,action.dataset.slideAction));
});
$('lyricsSectionButtons').addEventListener('click',e=>{const b=e.target.closest('button[data-add-order]');if(!b)return;lyricsHistory();lyricsOrder.push(+b.dataset.addOrder);updateSongSlidesPreview();rememberLyricsDraft();});
$('lyricsOrder').addEventListener('click',e=>{const b=e.target.closest('button[data-remove-order]');if(!b||lyricsOrder.length<2)return;lyricsHistory();lyricsOrder.splice(+b.dataset.removeOrder,1);updateSongSlidesPreview();rememberLyricsDraft();});

const lyricsSheet=$('lyricsFullEdit'), lyricsSheetText=$('songLyrics');
let lyricsSheetStart=null;
function updateLyricsSheetCount(){
 const count=LY.parse(lyricsSheetText.value).length, label=`${count} slide${count===1?'':'s'}`;
 if($('lyricsSheetCount').textContent!==label)$('lyricsSheetCount').textContent=label;
 $('btnApplyLyricsSheet').disabled=!count;
}
function openLyricsSheet(newSong=false){
 if(lyricsSheet.open)return;
 lyricsLoadToken++;
 lyricsSheetStart={newSong,mode:workMode(),previous:JSON.stringify(editorSong())};
 $('lyricsFullEditTitle').textContent=newSong?'New song':'Full lyrics editor';
 $('songTitle').value=newSong?'':lyricsDraft.title;
 $('songAuthor').value=newSong?'':lyricsDraft.author;
 lyricsSheetText.value=newSong?'':lyricsDraft.lyrics;
 $('lyricsSheetStatus').hidden=true;
 updateLyricsSheetCount();
 lyricsSheet.showModal();
 (newSong||!lyricsDraft.title?$('songTitle'):lyricsSheetText).focus();
}
function insertLyricsBreak(lineBreak){
 lyricsSheetText.focus();
 // Keep keyboard undo available when the browser supports inserting into a textarea this way.
 if(!document.execCommand?.('insertText',false,lineBreak)){
  lyricsSheetText.setRangeText(lineBreak,lyricsSheetText.selectionStart,lyricsSheetText.selectionEnd,'end');
 }
 updateLyricsSheetCount();
}
lyricsSheetText.addEventListener('keydown',event=>{
 if(event.key!=='Enter'||event.isComposing||event.keyCode===229||event.ctrlKey||event.metaKey||event.altKey)return;
 event.preventDefault();
 insertLyricsBreak(event.shiftKey?'\n':'\n\n');
});
lyricsSheetText.addEventListener('beforeinput',event=>{
 if(event.isComposing||!event.cancelable||!['insertLineBreak','insertParagraph'].includes(event.inputType))return;
 event.preventDefault();
 insertLyricsBreak('\n\n');
});
lyricsSheetText.addEventListener('input',updateLyricsSheetCount);
$('btnLyricsSheetSlide').addEventListener('click',()=>insertLyricsBreak('\n\n'));
$('btnLyricsSheetLine').addEventListener('click',()=>insertLyricsBreak('\n'));
$('btnCloseLyricsSheet').addEventListener('click',()=>lyricsSheet.close());
$('btnNewSong').addEventListener('click',()=>openLyricsSheet(true));
$('btnFullLyricsEdit').addEventListener('click',()=>openLyricsSheet());
$('btnApplyLyricsSheet').addEventListener('click',()=>{
 const start=lyricsSheetStart, current=editorSong();
 if(!start||start.mode!==workMode()||start.previous!==JSON.stringify(current)){
  const status=$('lyricsSheetStatus');status.textContent='The open song changed. Close and reopen the editor before applying edits.';status.hidden=false;
  return;
 }
 const lyrics=lyricsSheetText.value, sections=LY.parse(lyrics);
 if(!sections.length)return;
 const next={title:$('songTitle').value.trim(),author:$('songAuthor').value.trim(),lyrics};
 if(!start.newSong&&JSON.stringify(next)===JSON.stringify(lyricsDraft)){lyricsSheet.close();return;}
 const previousCount=LY.parse(current.lyrics).length;
 const changedCount=sections.length!==previousCount;
 const customOrder=current.order.length!==previousCount||current.order.some((index,position)=>index!==position);
 lyricsHistory();
 restoreLyricsDraft({...(!start.newSong?current:{}),...next,linesPerSlide:start.newSong?4:current.linesPerSlide,order:!start.newSong&&!changedCount?current.order:[]});
 rememberLyricsDraft();
 lyricsSheet.close();
 $('lyricsStatus').textContent=!start.newSong&&changedCount&&customOrder?'Edits applied. Slide order now follows the sheet. Undo restores the earlier order.':'Edits applied. Tap a slide to display.';
});
$('btnCancelSong').addEventListener('click',()=>openSongEditor(null));
$('btnLiveSong').addEventListener('click',()=>displayLyrics(0));
$('btnAddLyricsService').addEventListener('click',()=>addLyricsService());
function splitLyricsDraft(smart){
 const song=editorSong();
 if(!song.lyrics.trim()){$('lyricsStatus').textContent='Paste lyrics to make slides.';return;}
 const prepared=LY.prepare(song,song.linesPerSlide,{smart});
 lyricsHistory();lyricsLoadToken++;restoreLyricsDraft(prepared);rememberLyricsDraft();
 $('lyricsStatus').textContent=`${prepared.order.length} slides ready. Undo restores the previous breaks.`;
}
$('btnLyricsSmartSplit').addEventListener('click',()=>splitLyricsDraft(true));
$('btnLyricsSplitLines').addEventListener('click',()=>splitLyricsDraft(false));
$('btnLyricsDefaultOrder').addEventListener('click',()=>{lyricsHistory();lyricsOrder=LY.parse(lyricsDraft.lyrics).map((_,i)=>i);updateSongSlidesPreview();rememberLyricsDraft();});
$('btnLyricsUndo').addEventListener('click',()=>{const previous=lyricsUndo.pop();if(previous){restoreLyricsDraft(JSON.parse(previous));rememberLyricsDraft();}});
$('btnLyricsPrev').addEventListener('click',prev);$('btnLyricsNext').addEventListener('click',next);
$('btnSaveSong').addEventListener('click',()=>{
 if(!lyricsDraft.title||!LY.parse(lyricsDraft.lyrics).length){$('lyricsStatus').textContent='Add a title and lyrics in Full edit before saving.';return;}
 const song=editorSong(),temporary=baseLyrics();
 if(temporary&&!lyricSession.songs.some(s=>s.id===song.id))song.id=null;
 if(!temporary&&!songs.some(s=>s.id===song.id))song.id=null;
 const library=temporary?lyricSession.songs:songs,existing=LY.duplicate(library,song);
 if(existing){if(!confirm(`“${existing.title}” is already saved. Replace that copy?`))return;song.id=existing.id;}
 song.id=song.id||uid();
 if(temporary){lyricSession.songs=library.filter(s=>s.id!==song.id).concat(song);saveLyricSession();}
 else {songs=library.filter(s=>s.id!==song.id).concat(song);LS.set(K.songs,songs);}
 editingSongId=song.id;rememberLyricsDraft();renderSongList();$('lyricsStatus').textContent=temporary?'Kept for this session only.':workMode()==='sync'?'Saved on this device. Sync will send it when connected.':'Saved on this device for offline use.';
});
$('btnEndLyricsSession').addEventListener('click',()=>{
 if(!confirm('End this Base session and clear its temporary songs, draft and Service items? Saved libraries and hymn packs stay.'))return;
 clearTimeout(lyricsAutoTimer);lyricsSearchToken++;lyricsSearchAbort?.abort();stopLyricsProgress();lyricsOnline=[];$('lyricsOnlineResults').innerHTML='';
 if(live.lyricsSession===lyricSession.id||live.serviceFrames?.some(frame=>frame.lyricsSession===lyricSession.id))pushLive({mode:'blank',slides:[],index:0,lyricsSession:null,lyricsKey:null});
 service=service.filter(s=>!s.sessionOnly);LS.set(K.service,service);renderService();
 lyricSession={id:uid(),songs:[],draft:null};lyricsUndo=[];saveLyricSession();restoreLyricsDraft(null);renderSongList();$('lyricsStatus').textContent='Session cleared. Saved libraries and bundled hymns are unchanged.';
 sessionStorage.removeItem('cp_lyrics_sources');window.KOGGLyricsSources.clearSessionCache();
});
function showLyricsSource(source){
 const selected=source==='Community'?'Community':source?'Online':'Local';
 for(const name of ['Local','Online','Community']){
  $('lyrics'+name+'Pane').hidden=name!==selected;
  $('lyrics'+name+'Tab').setAttribute('aria-pressed',String(name===selected));
 }
}
$('lyricsLocalTab').addEventListener('click',()=>showLyricsSource(false));$('lyricsOnlineTab').addEventListener('click',()=>showLyricsSource(true));
$('lyricsCommunityTab').addEventListener('click',async()=>{
 clearTimeout(lyricsAutoTimer);showLyricsSource('Community');
 const status=$('communityStatus');status.textContent='Loading community packs…';
 try{
  await Promise.all([loadOperatorScript('community'),loadCommunityLibrary()]);
  if($('lyricsCommunityPane').hidden)return;
  if(!window.KOGGCommunity.operator)window.KOGGCommunity.operator=window.KOGGCommunity.create({
   getClient:()=>cloudEnabled()?window.KOGGSync.getClient():null,
   signIn:()=>document.querySelector('.gate-mode[data-mode="sync"]').click(),
   currentSong:editorSong, savedSongs:()=>allLyricsSongs().filter(song=>!isHymnSong(song)),
   reviewSong:song=>{openSongEditor(song);openLyricsSheet();}, addPack:addLyricsPack, downloadPack:downloadLyricsPack
  });
  window.KOGGCommunity.operator.open();
 }catch{status.textContent='Could not open Community. Select the tab again to retry.';}
});
function refreshLyricsWebLink(){const q=$('songSearch').value.trim(),link=$('lyricsWebSearch');link.hidden=q.length<3;link.href=window.KOGGLyricsSources.google(q,$('lyricsSearchScope').value);}
$('lyricsSearchScope').addEventListener('change',()=>{clearTimeout(lyricsAutoTimer);lyricsSearchToken++;lyricsSearchAbort?.abort();stopLyricsProgress();lyricsOnline=[];$('lyricsOnlineResults').innerHTML='';refreshLyricsWebLink();if($('songSearch').value.trim().length>=3)searchLyricsOnline();});
$('songSearch').addEventListener('input',()=>{clearTimeout(lyricsAutoTimer);lyricsListLimit=60;lyricsSearchToken++;lyricsSearchAbort?.abort();stopLyricsProgress();lyricsOnline=[];$('lyricsOnlineResults').innerHTML='';$('lyricsSearchStatus').textContent='';refreshLyricsWebLink();renderSongList();const q=$('songSearch').value.trim().toLowerCase();showLyricsSource(false);if(q.length>=3&&!allLyricsSongs().some(song=>[song.title,song.author||'',song.lyrics].join(' ').toLowerCase().includes(q))){if(navigator.onLine){$('lyricsSearchStatus').textContent='No saved match — searching online shortly…';lyricsAutoTimer=setTimeout(()=>{if($('songSearch').value.trim().toLowerCase()===q)searchLyricsOnline();},650);}else {showLyricsSource(true);$('lyricsSearchStatus').textContent='No saved match. Reconnect to search online, or paste lyrics.';}}});
window.addEventListener('online',()=>{if(!$('lyricsCommunityPane').hidden){window.KOGGCommunity?.operator?.open();return;}const q=$('songSearch').value.trim().toLowerCase();showLyricsSource(false);if(q.length>=3&&!allLyricsSongs().some(song=>[song.title,song.author||'',song.lyrics].join(' ').toLowerCase().includes(q)))searchLyricsOnline();});
$('songSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('btnSearchLyricsOnline').click();}});
async function searchLyricsOnline(){
 showLyricsSource(true);
 clearTimeout(lyricsAutoTimer);
 const q=$('songSearch').value.trim();if(q.length<3){$('lyricsSearchStatus').textContent='Type at least 3 letters of a title or artist.';return;}
 if(!navigator.onLine){$('lyricsSearchStatus').textContent='Offline — saved songs and hymns are still available. Reconnect to search online.';return;}
 refreshLyricsWebLink();lyricsSearchAbort?.abort();lyricsSearchAbort=new AbortController();const controller=lyricsSearchAbort,token=++lyricsSearchToken;
 $('lyricsSearchStatus').textContent='Searching connected lyrics sources…';lyricsOnline=[];
 const busyRun=startLyricsProgress(controller,'Searching lyrics sources…'),timeout=setTimeout(()=>controller.abort(),18000);
 const scope=$('lyricsSearchScope').value||'worship',readyBox=document.createElement('div'),more=document.createElement('details'),summary=document.createElement('summary'),moreBox=document.createElement('div'),rows=new Map();
 readyBox.className='lyrics-ready';
 summary.textContent='More matches · check for words';more.appendChild(summary);more.appendChild(moreBox);$('lyricsOnlineResults').replaceChildren(readyBox,more);more.hidden=true;
 const update=result=>{
  if(token!==lyricsSearchToken||busyRun!==lyricsBusyRun||controller.signal.aborted)return;
  for(const song of result.items||[]){const key=LY.key(song);let row=rows.get(key);
   if(row){if(!lyricsOnline[row.index].pending||(song.pending&&!song.unavailable))continue;lyricsOnline[row.index]=song;if(!song.pending)readyBox.appendChild(row.element);}
   else {
    const element=document.createElement('div'),button=document.createElement('button'),review=document.createElement('button'),index=lyricsOnline.length;
    element.className='lyrics-online-row';button.className='lyrics-online-main';button.type=review.type='button';
    button.dataset.importLyric=review.dataset.importLyric=String(index);review.dataset.lyricReview='true';review.textContent='Review';review.setAttribute('aria-label','Review '+song.title);
    element.appendChild(button);element.appendChild(review);lyricsOnline.push(song);row={element,button,index};rows.set(key,row);(song.pending?moreBox:readyBox).appendChild(element);
   }
   if(song.unavailable){
    row.button.innerHTML='<b>'+esc(song.title)+'</b><span>'+esc(song.author||'')+' · No words found</span><em>Retry →</em>';
    continue;
   }
   row.button.innerHTML=`<b>${esc(song.title)}</b><span>${esc(song.author||'')} • ${esc(song.source?.name||'Source')}${song.pending?' • words not checked':' • lyrics ready'}</span><em>${song.pending?'Check for words →':'Display first slide →'}</em>`;
  }
  const ready=lyricsOnline.filter(s=>!s.pending).length,misses=lyricsOnline.filter(s=>s.unavailable).length,pending=lyricsOnline.length-ready-misses;
  summary.textContent=misses&&!pending?'Unavailable versions · retry':pending?'More matches · check for words':'More matches · lyrics ready';
  more.hidden=moreBox.children.length===0;
  if(result.completed===result.total&&!ready&&(pending||misses))more.open=true;
  const searching=result.completed<result.total;
  $('lyricsSearchStatus').textContent=lyricsOnline.length?`${ready} ready · ${pending} titles to check.`+(misses?' '+misses+' unavailable.':'')+(searching?' Searching remaining source…':result.partial?' A source is unavailable.':''):(searching?'Searching lyrics sources…':result.available?'No match found. Try title + artist, Google below, or a supported link.':'Lyrics sources are unavailable. Use a saved song, paste lyrics or try Google below.');
  if(scope==='worship'&&lyricsOnline.length)$('lyricsSearchStatus').textContent+=' Worship artists first; other music may appear.';
 };
 update({items:window.KOGGLyricsSources.knownSongs(q,baseLyrics()?sessionStorage:localStorage,scope),completed:0,total:2});
 try{
  const result=await window.KOGGLyricsSources.search(q,{signal:controller.signal,scope,onUpdate:update,verify:true});update(result);
 }catch(err){if(token===lyricsSearchToken&&busyRun===lyricsBusyRun)$('lyricsSearchStatus').textContent=lyricsOnline.length?'Some sources timed out. Available matches remain below.':err.name==='AbortError'?'Search timed out. Try Google below or paste lyrics.':scope==='christian'?'Christian sources are unavailable. General music results remain excluded.':'Could not reach the sources. Saved songs and the editor still work.';}
 finally{clearTimeout(timeout);finishLyricsProgress(busyRun);}
}
$('btnSearchLyricsOnline').addEventListener('click',searchLyricsOnline);
$('lyricsOnlineResults').addEventListener('click',async e=>{
 const button=e.target.closest('button[data-import-lyric]');if(!button||button.disabled||!lyricsOnline[+button.dataset.importLyric])return;
 const candidate=lyricsOnline[+button.dataset.importLyric],token=lyricsSearchToken,loadToken=++lyricsLoadToken;button.disabled=true;$('lyricsSearchStatus').textContent='Loading lyrics for '+candidate.title+'…';
 const controller=new AbortController(),busyRun=startLyricsProgress(controller,'Finding words for '+candidate.title+'…'),timeout=setTimeout(()=>controller.abort(),18000);
 try{
  const song=await window.KOGGLyricsSources.lookup(candidate,{signal:controller.signal});
  if(token!==lyricsSearchToken||loadToken!==lyricsLoadToken)return;
  if(!song?.lyrics?.trim())throw new Error('This result has no lyric text');
  Object.assign(candidate,song,{pending:false,unavailable:false});window.KOGGLyricsSources.rememberSong(song,baseLyrics()?sessionStorage:localStorage);
  const main=button.parentElement?.querySelector('.lyrics-online-main');
  if(main)main.innerHTML='<b>'+esc(song.title)+'</b><span>'+esc(song.author||'')+' · '+esc(song.source?.name||'Source')+' · lyrics ready</span><em>Display first slide →</em>';
  openSongEditor(song);
  if(button.dataset.lyricReview){openLyricsSheet();$('lyricsSearchStatus').textContent='Lyrics opened for review.';}
  else {displayLyrics(0);$('lyricsSearchStatus').textContent='Lyrics loaded — first slide is live.';$('lyricsStatus').textContent='First slide is live. Tap another slide, or Save to keep it in your library.';}
 }
 catch(err){
  if(token!==lyricsSearchToken||loadToken!==lyricsLoadToken)return;
  const unavailable=err.code==='LYRICS_UNAVAILABLE';
  const retry=button.parentElement?.querySelector('.lyrics-online-main em');
  if(retry)retry.textContent=unavailable?'No words found · Retry →':'Try again →';
  const reason=err.name==='AbortError'?'Source timed out.':err.code==='SOURCE_BUSY'?'Source busy. Try again shortly.':'Couldn’t load words for “'+candidate.title+'”.';
  $('lyricsSearchStatus').textContent=reason+' Choose a lyrics-ready version or paste the words. Current slide unchanged.';
 }
 finally{clearTimeout(timeout);button.disabled=false;finishLyricsProgress(busyRun);}
});
$('btnImportLyricsLink').addEventListener('click',async()=>{
 const button=$('btnImportLyricsLink'),raw=$('lyricsSourceUrl').value.trim(),loadToken=++lyricsLoadToken;button.disabled=true;const controller=new AbortController(),busyRun=startLyricsProgress(controller,'Importing lyrics…'),timeout=setTimeout(()=>controller.abort(),15000);
 try{window.KOGGLyricsSources.importTarget(raw);$('lyricsLinkStatus').textContent='Importing source text…';const song=await window.KOGGLyricsSources.importLink(raw,{signal:controller.signal});if(loadToken!==lyricsLoadToken)return;openSongEditor(song);$('lyricsLinkStatus').textContent='Imported. Review the words and slides before displaying.';}
 catch(err){if(loadToken===lyricsLoadToken)$('lyricsLinkStatus').textContent=err.name==='AbortError'?'Import timed out. Copy and paste the lyrics instead.':err.message;}
 finally{clearTimeout(timeout);button.disabled=false;finishLyricsProgress(busyRun);}
});
$('lyricsTextFile').addEventListener('change',async()=>{
 const file=$('lyricsTextFile').files?.[0];if(!file)return;const loadToken=++lyricsLoadToken;
 try{if(file.size>200000)throw new Error('Choose a song text file under 200 KB.');const song=LY.importText(await file.text());if(loadToken!==lyricsLoadToken)return;if(!song.lyrics)throw new Error('No lyrics found. Paste the song text instead.');openSongEditor(song);}
 catch(err){if(loadToken===lyricsLoadToken)$('lyricsStatus').textContent=err.message;}finally{$('lyricsTextFile').value='';}
});
window.__lyricsReady=true;
loadLyricsDraft();renderSongList();

/* Optional text-only community packs: private import/export, never automatic publication. */
function addLyricsPack(pack){
 const temporary=baseLyrics(),merged=window.KOGGContent.mergeSongPack(temporary?lyricSession.songs:songs,pack,uid);
 if(temporary){lyricSession.songs=merged.songs;saveLyricSession();}else {songs=merged.songs;LS.set(K.songs,songs);}
 renderSongList();return `${merged.added} song${merged.added===1?'':'s'} added to ${temporary?'this Base session':'your saved library'}. Duplicates were skipped.`;
}
function downloadLyricsPack(pack){
 const url=URL.createObjectURL(new Blob([JSON.stringify(pack,null,2)],{type:'application/json'})),link=document.createElement('a');
 link.href=url;link.download='kogg-song-pack.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
$('lyricsPackFile').addEventListener('change',async()=>{
 const file=$('lyricsPackFile').files?.[0];if(!file)return;const token=++lyricsLoadToken,mode=workMode();
 try{
  if(file.size>1000000)throw Error('Choose a song pack under 1 MB.');
  const pack=window.KOGGContent.songPack(JSON.parse(await file.text()));if(token!==lyricsLoadToken||mode!==workMode())return;
  const where=baseLyrics()?'this Base session':'your saved library';
  if(!confirm(`Import ${pack.songs.length} songs from “${pack.name}” into ${where}?\n\nContributor: ${pack.contributor}\nDeclared permission (not independently verified): ${pack.permission}\n\n${pack.songs.slice(0,6).map(s=>s.title).join('\n')}${pack.songs.length>6?'\n…':''}\n\nExisting songs and the live slide stay unchanged.`))return;
  $('lyricsPackStatus').textContent=addLyricsPack(pack);
 }catch(error){$('lyricsPackStatus').textContent=error instanceof SyntaxError?'This file is not a readable song pack.':error.message;}
 finally{$('lyricsPackFile').value='';}
});
$('btnExportLyricsPack').addEventListener('click',()=>{
 try{
  const current=editorSong(),pack=window.KOGGContent.songPack({format:'kogg-song-pack',version:1,name:current.title,contributor:$('lyricsPackContributor').value,permission:$('lyricsPackPermission').value,permissionConfirmed:$('lyricsPackConfirmed').checked,songs:[current]});
  downloadLyricsPack(pack);$('lyricsPackStatus').textContent='Song pack downloaded with credits and your permission statement. Nothing was published.';
 }catch(error){$('lyricsPackStatus').textContent=error.message;}
});

/* NOTES — device/session drafts, point cards and explicit live-follow. */
const NT=window.KOGGNotes;
let notesState=null,notesSaved=[],notesHistory=[],notesFollowTimer=null,notesAnnotateOn=false;
const notesStoreKey=()=>baseLyrics()?'cp_notes_session':'cp_notes_device';
function readNotesStore(){try{return JSON.parse((baseLyrics()?sessionStorage:localStorage).getItem(notesStoreKey()))||{};}catch{return {};}}
function saveNotesWorkspace(){if(!NT||!notesState)return;const value={draft:NT.normalise(notesState),saved:notesSaved.slice(-60)};try{(baseLyrics()?sessionStorage:localStorage).setItem(notesStoreKey(),JSON.stringify(value));}catch{$('notesStatus').textContent='Notes storage is full or unavailable; keep this tab open.';}}
function loadNotesWorkspace(){if(!NT)return;notesHistory=[];clearTimeout(notesFollowTimer);const store=readNotesStore();notesState=NT.normalise(store.draft);if(!notesState.id)notesState.id=uid();notesSaved=Array.isArray(store.saved)?store.saved.slice(0,60).map(NT.normalise).filter(n=>n.id&&n.body.trim()):[];$('notesFollow').checked=false;writeNotesFields();renderNotes();}
function writeNotesFields(){$('notesTitle').value=notesState.title;$('notesBody').value=notesState.mode==='points'?NT.pointEditor(notesState.body):notesState.body;$('notesSubtitle').value=notesState.subtitle;$('notesMode').value=notesState.mode;$('notesSplit').value=notesState.pointsPerSlide;$('notesAlertSpeed').value=notesState.alertDuration;$('notesAlertMotion').value=notesState.alertMotion;}
function readNotesFields(){notesState=NT.normalise({...notesState,title:$('notesTitle').value,body:$('notesBody').value,subtitle:$('notesSubtitle').value,mode:$('notesMode').value,pointsPerSlide:Number($('notesSplit').value),alertDuration:Number($('notesAlertSpeed').value),alertMotion:$('notesAlertMotion').value});}
function renderNotes(){
 if(!NT||!notesState)return;$('btnUndoNotesTemplate').hidden=!notesHistory.length;const list=NT.slides(notesState),mode=notesState.mode,overlay=['tag','alert'].includes(mode);
 notesState.index=Math.min(notesState.index,Math.max(0,list.length-1));
 $('notesSubtitleLabel').hidden=mode!=='tag';$('notesSplitControls').hidden=mode!=='points';$('notesAlertControls').hidden=mode!=='alert';$('notesAlertSpeed').disabled=notesState.alertMotion==='static';
 const hints={points:'Enter adds a bullet. Enter on an empty bullet starts a new slide. Choose a split limit if needed.',tag:'A name and role over the current screen. Display shows the tag; Hide name tag removes it.',alert:'Display starts the notice over your current screen. Stop alert removes it.',fullscreen:'Your text fills one slide. Display sends it to the room.'};
 $('notesModeHint').textContent=hints[mode];$('notesBody').placeholder=mode==='points'?'• First point\n• Next point':mode==='tag'?'Minister name':mode==='alert'?'Type the notice to scroll across the bottom…':'Type the announcement or welcome message…';
 $('btnNotesDisplay').textContent=mode==='alert'?(notesState.alertMotion==='static'?'▶ Show notice':'▶ Start scrolling'):mode==='tag'?'▶ Show name tag':'▶ Display';
 $('btnNotesDisplay').disabled=!list.length;$('btnSaveNotes').disabled=!list.length;
 $('notesCards').innerHTML=list.map((slide,i)=>`<button data-note-point="${i}" class="${i===notesState.index?'selected':''}"><b>${overlay?esc(mode==='tag'?'Name tag preview':notesState.alertMotion==='static'?'Notice preview':'Scrolling alert preview'):'Slide '+(i+1)}</b>${slide.bullets?'<ul>'+slide.text.split('\n').map(line=>'<li>'+esc(line.replace(/^•\s*/,''))+'</li>').join('')+'</ul>':'<span>'+esc(slide.text)+'</span>'}<small>${overlay?'Tap to show over current output':'Tap to display'}</small></button>`).join('')||'<p class="hint">Your slide preview appears as you type.</p>';
 $('notesStorageStatus').textContent=baseLyrics()?'Base · notes kept for this tab session':'Saved on this device · not cloud-synced';
 $('notesSaved').innerHTML=notesSaved.map(n=>`<button data-note-load="${esc(n.id)}"><b>${esc(n.title)}</b><small>${esc(({points:'Bullet points',fullscreen:'Full-screen text',tag:'Name tag',alert:'Alert'})[n.mode])}</small></button>`).join('')||'<p class="hint">Saved notes will appear here.</p>';
 document.querySelectorAll('[data-note-template]').forEach(button=>button.setAttribute('aria-pressed',String(NT.templates[button.dataset.noteTemplate]?.mode===mode&&NT.templates[button.dataset.noteTemplate]?.title===notesState.title)));
 renderNotesLive();
}
function renderNotesLive(){if(!notesState||!NT)return;$('btnStopNotesAlert').hidden=!live.alert?.on;$('btnHideNotesTag').hidden=!live.lowerThird?.on;$('btnHideNotes').disabled=!live.notesKey;const content=[],labels=[];if(live.mode!=='blank'){if(live.notesKey){content.push(live.slides[live.index]?.text||'');labels.push(live.slides[live.index]?.label||'Notes');if(live.notesKey===notesState.id)notesState.index=live.index;}if(live.lowerThird?.on&&live.lowerThird.notesKey){content.push([live.lowerThird.l1,live.lowerThird.l2].filter(Boolean).join('\n'));labels.push('tag');}if(live.alert?.on&&live.alert.notesKey){content.push(live.alert.text);labels.push('scrolling alert');}}$('notesLiveLabel').textContent=labels.length?'LIVE · '+labels.join(' + '):live.mode==='blank'?'Output is blank':live.mode==='normal'&&live.slides?.length?'LIVE · '+(live.slides[live.index]?.label||live.title||'Current content'):'No Notes content live';renderNotesAnnotation(content);document.querySelectorAll('#notesCards [data-note-point]').forEach(button=>{const active=live.mode==='normal'&&live.notesKey===notesState.id&&+button.dataset.notePoint===live.index;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));});$('btnNotesPrev').disabled=notesState.mode!=='points'||notesState.index<=0;$('btnNotesNext').disabled=notesState.mode!=='points'||notesState.index>=NT.slides(notesState).length-1;}

function currentNotesSlide(){return live.mode==='normal'&&live.notesKey?live.slides[live.index]:null;}
function renderNotesAnnotation(content){const slide=currentNotesSlide(),box=$('notesLiveText'),allowed=!!slide;const hl=live.textHighlight;const matches=slide&&hl&&hl.key===live.notesKey&&hl.index===live.index&&hl.text===slide.text;applyOutputLook(box);
 $('btnNotesAnnotate').disabled=!allowed;$('btnNotesClearHighlight').disabled=!matches;$('btnNotesAnnotate').setAttribute('aria-pressed',String(notesAnnotateOn&&allowed));box.classList.toggle('annotating',notesAnnotateOn&&allowed);
 if(!slide){const current=live.mode==='normal'?live.slides[live.index]:null;projectorPreview(box,current?esc(stripStrongs(current.text)):'',current);return;}
 let word=0;const annotate=line=>stripStrongs(line).split(/(\s+)/).map(token=>{if(!token.trim())return esc(token);word++;return `<span class="note-word${matches&&word>=hl.from&&word<=hl.to?' marked':''}" data-note-word="${word}">${esc(token)}</span>`;}).join('');
 const html=slide.bullets?'<ul class="preview-note-list">'+slide.text.split('\n').filter(line=>line.trim()).map(line=>'<li>'+annotate(line.replace(/^•\s*/,''))+'</li>').join('')+'</ul>':annotate(slide.text);
 projectorPreview(box,html,slide);
}
function markNotesWords(from,to){const slide=currentNotesSlide();if(!notesAnnotateOn||!slide)return;pushLive({textHighlight:{key:live.notesKey,index:live.index,text:slide.text,from:Math.min(from,to),to:Math.max(from,to)}});}
let noteWordDrag=null;
$('btnNotesAnnotate').addEventListener('click',()=>{notesAnnotateOn=!notesAnnotateOn;renderNotesLive();});
$('btnNotesClearHighlight').addEventListener('click',()=>pushLive({textHighlight:null}));
$('notesLiveText').addEventListener('pointerdown',event=>{if(!notesAnnotateOn)return;const word=event.target.closest('[data-note-word]');if(!word)return;noteWordDrag={from:+word.dataset.noteWord,to:+word.dataset.noteWord,key:live.notesKey,index:live.index,text:currentNotesSlide()?.text};event.preventDefault();try{$('notesLiveText').setPointerCapture(event.pointerId);}catch{}markNotesWords(noteWordDrag.from,noteWordDrag.to);});
$('notesLiveText').addEventListener('pointermove',event=>{if(!noteWordDrag)return;if(noteWordDrag.key!==live.notesKey||noteWordDrag.index!==live.index||noteWordDrag.text!==currentNotesSlide()?.text){noteWordDrag=null;return;}const word=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-note-word]');if(!word||!$('notesLiveText').contains(word))return;const to=+word.dataset.noteWord;if(to!==noteWordDrag.to){noteWordDrag.to=to;markNotesWords(noteWordDrag.from,to);}});
['pointerup','pointercancel'].forEach(type=>$('notesLiveText').addEventListener(type,()=>{noteWordDrag=null;}));

function insertNotesPoint(){const input=$('notesBody'),result=NT.enterPoint(input.value,input.selectionStart??input.value.length,input.selectionEnd??input.value.length);if(result.body.length>30000)return;input.value=result.body;input.focus();input.setSelectionRange?.(result.cursor,result.cursor);input.dispatchEvent(new Event('input',{bubbles:true}));}
function rememberNotesTemplate(){readNotesFields();notesHistory.push(NT.normalise(notesState));if(notesHistory.length>10)notesHistory.shift();}
function applyNotesTemplate(name){const template=NT.templates[name];if(!template)return;rememberNotesTemplate();clearTimeout(notesFollowTimer);$('notesFollow').checked=false;notesState=NT.normalise({...template,id:uid()});writeNotesFields();readNotesFields();saveNotesWorkspace();renderNotes();$('notesStatus').textContent='Template ready. Edit the example, then '+(notesState.mode==='alert'?'Start scrolling.':notesState.mode==='tag'?'Show name tag.':'Display.');}
function displayNotes(){readNotesFields();try{pushLive(NT.patch(notesState,currentThemeId,live));saveNotesWorkspace();$('notesStatus').textContent=$('notesFollow').checked?'LIVE typing is on for this Notes item.':'Notes displayed. Typing stays in preview unless Live typing is enabled.';renderNotes();}catch(error){$('notesStatus').textContent=error.message;}}
if(NT){loadNotesWorkspace();window.__notesReady=true;
 $('notesBody').addEventListener('keydown',event=>{if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();displayNotes();return;}if(event.key==='Enter'&&notesState.mode==='points'&&!event.isComposing){event.preventDefault();insertNotesPoint();}});
 $('btnNotesPoint').addEventListener('click',insertNotesPoint);
 $('btnExportNotes').addEventListener('click',()=>{readNotesFields();const text=notesState.title+'\n\n'+notesState.body+(notesState.subtitle?'\n\n'+notesState.subtitle:'');const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=(notesState.title.replace(/[^a-z0-9 -]/gi,'').slice(0,70)||'KOGG-notes')+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 $('notesImportFile').addEventListener('change',async()=>{const input=$('notesImportFile'),file=input.files?.[0];if(!file)return;try{if(file.size>120000)throw new Error('Choose a text file under 120 KB.');const body=(await file.text()).replace(/^\uFEFF/,'');if(!body.trim())throw new Error('This file is empty.');if(body.length>30000)throw new Error('Choose a note under 30,000 characters.');if(notesState.body.trim()&&!confirm('Replace the current draft with this text? Saved notes and output stay.'))return;$('notesFollow').checked=false;notesState=NT.normalise({id:uid(),title:file.name.replace(/\.txt$/i,''),body});writeNotesFields();saveNotesWorkspace();renderNotes();$('notesStatus').textContent='Text imported. Review its slides, then Display.';}catch(error){$('notesStatus').textContent=error.message;}finally{input.value='';}});

 ['notesTitle','notesBody','notesSubtitle','notesMode','notesSplit','notesAlertSpeed','notesAlertMotion'].forEach(id=>$(id).addEventListener(['notesMode','notesSplit','notesAlertSpeed','notesAlertMotion'].includes(id)?'change':'input',()=>{if(id==='notesMode'){$('notesFollow').checked=false;notesState.index=0;$('notesStatus').textContent='Format changed. Review the preview, then Display.';}readNotesFields();if(id==='notesMode')writeNotesFields();saveNotesWorkspace();renderNotes();if(!$('notesFollow').checked)$('notesStatus').textContent='Draft updated. Press Display to send these changes.';clearTimeout(notesFollowTimer);if($('notesFollow').checked&&NT.owns(notesState,live))notesFollowTimer=setTimeout(()=>{if($('notesFollow').checked&&NT.owns(notesState,live))displayNotes();},180);}));
 $('btnNotesBreak').addEventListener('click',()=>{const input=$('notesBody'),at=input.selectionStart??input.value.length,end=input.selectionEnd??at,before=input.value.slice(0,at).replace(/\n*$/,''),after=input.value.slice(end).replace(/^\n*/,'');input.value=before+'\n\n'+after;input.focus();input.setSelectionRange?.(before.length+2,before.length+2);input.dispatchEvent(new Event('input',{bubbles:true}));});
 $('notesFollow').addEventListener('change',()=>{$('notesStatus').textContent=$('notesFollow').checked?'Live typing armed. Click Display to put this item live first.':'Live typing off. Editing stays in preview.';});
 $('btnNotesDisplay').addEventListener('click',displayNotes);
 $('notesCards').addEventListener('click',event=>{const button=event.target.closest('[data-note-point]');if(!button)return;notesState.index=+button.dataset.notePoint;displayNotes();});
 ['btnNotesPrev','btnNotesNext'].forEach((id,i)=>$(id).addEventListener('click',()=>{notesState.index=Math.max(0,Math.min(NT.slides(notesState).length-1,notesState.index+(i?1:-1)));displayNotes();}));
 $('notesTemplates').addEventListener('click',event=>{const button=event.target.closest('[data-note-template]');if(button)applyNotesTemplate(button.dataset.noteTemplate);});
 $('btnUndoNotesTemplate').addEventListener('click',()=>{if(!notesHistory.length)return;clearTimeout(notesFollowTimer);$('notesFollow').checked=false;notesState=notesHistory.pop();writeNotesFields();saveNotesWorkspace();renderNotes();$('notesStatus').textContent='Previous draft restored. Live output was not changed.';});
 $('btnSaveNotes').addEventListener('click',()=>{readNotesFields();if(!notesState.body.trim()){$('notesStatus').textContent='Type some notes before saving.';return;}notesSaved=notesSaved.filter(n=>n.id!==notesState.id).concat(NT.normalise(notesState)).slice(-60);saveNotesWorkspace();renderNotes();$('notesStatus').textContent=baseLyrics()?'Saved for this tab session.':'Saved on this device.';});
 $('notesSaved').addEventListener('click',event=>{const button=event.target.closest('[data-note-load]'),note=button&&notesSaved.find(n=>n.id===button.dataset.noteLoad);if(!note)return;$('notesFollow').checked=false;notesState=NT.normalise({...note,index:0});writeNotesFields();saveNotesWorkspace();renderNotes();});
 $('btnNewNotes').addEventListener('click',()=>{rememberNotesTemplate();$('notesFollow').checked=false;notesState=NT.normalise({id:uid()});writeNotesFields();saveNotesWorkspace();renderNotes();});
 $('btnHideNotes').addEventListener('click',()=>{if(live.notesKey)pushLive({mode:'normal',slides:[],index:0,notesKey:null});$('notesFollow').checked=false;$('notesStatus').textContent='Note slides hidden. Tags and alerts are controlled separately.';renderNotesLive();});
 $('btnStopNotesAlert').addEventListener('click',()=>{pushLive({alert:{on:false}});$('notesStatus').textContent='Alert stopped.';});
 $('btnHideNotesTag').addEventListener('click',()=>{pushLive({lowerThird:{on:false}});$('notesStatus').textContent='Name tag hidden.';});
}



/* =========================================================
   SERVICE PLAN
========================================================= */
let serviceEditMode=false,serviceUndoPoint=null;
function filterService(){
  const term=$('serviceSearch').value.trim().toLowerCase();
  let shown=0;
  for(const [i,row] of Array.from($('serviceList').children||[]).entries()){
    const item=service[i];
    if(!item)continue;
    row.hidden=!!term&&![item.title,item.type].some(t=>String(t||'').toLowerCase().includes(term))&&
      !item.slides.some(s=>[s.label,s.text].some(t=>String(t||'').toLowerCase().includes(term)));
    if(!row.hidden)shown++;
  }
  $('serviceNoMatch').hidden=!term||!service.length||!!shown;
  const total=service.reduce((n,item)=>n+item.slides.length,0);
  $('serviceCount').textContent=term?shown+' of '+service.length:
    service.length+' item'+(service.length===1?'':'s')+' · '+total+' slide'+(total===1?'':'s');
}
function canUndoService(){
  return serviceUndoPoint&&service===serviceUndoPoint.queue&&service.length===serviceUndoPoint.after.length&&service.every((item,i)=>item===serviceUndoPoint.after[i]);
}
function changeService(items,message){
  const previous=service;
  service=items;
  try{LS.set(K.service,items);}catch(error){service=previous;throw error;}
  serviceUndoPoint=message?{previous,queue:items,after:items.slice()}:null;
  $('serviceChange').textContent=message||'';
  renderService();
}
function renderService() {
  if(!canUndoService())serviceUndoPoint=null;
  $('serviceUndoBar').hidden=!serviceUndoPoint;
  if(!service.length)serviceEditMode=false;
  $('serviceEdit').disabled=$('btnLiveService').disabled=$('btnClearService').disabled=!service.length;
  $('serviceEdit').textContent=serviceEditMode?'Done':'Edit order';
  $('serviceEdit').setAttribute('aria-pressed',String(serviceEditMode));
  $('serviceSearch').disabled=serviceEditMode||!service.length;
  if(!service.length)$('serviceSearch').value='';
  $('serviceSearch').placeholder=service.length?'Search service…':'Service is empty';
  $('serviceList').innerHTML=service.map((item,i)=>{
    const title=esc(item.title||'Untitled'),count=item.slides.length;
    const type=item.type==='media'?(item.slides[0]?.media?.kind==='video'?'Video':'Image'):
      item.type==='scripture'?'Scripture':item.type==='song'?'Lyrics':'Slides';
    return `<li data-id="${esc(item.id)}" data-kind="${type}">
      <span class="service-number">${i+1}</span>
      <button type="button" class="service-title" data-act="preview" aria-label="Rehearse ${title}" title="Private preview · ${title}">
        <strong>${title}</strong><span>${type==='Slides'?'':type+' · '}${count} slide${count===1?'':'s'}</span>
      </button>
      ${item.type==='media'?'<span class="service-media-check" data-media-status></span><button data-act="relink" hidden>Relink file</button>':''}
      ${serviceEditMode?`<div class="service-row-actions">
        <button data-act="up" aria-label="Move ${title} up" ${i?'':'disabled'}>↑</button>
        <button data-act="down" aria-label="Move ${title} down" ${i<service.length-1?'':'disabled'}>↓</button>
        <button data-act="del" aria-label="Remove ${title}" class="danger">Remove</button></div>`:
        `<button data-act="live" aria-label="Start from ${title}" ${count?'':'disabled'}>Go live</button>`}
      </li>`;
  }).join('')||'<li class="service-empty">Add Scripture, lyrics, slides or media to build your service.</li>';
  filterService();
  window.KOGGServiceMedia?.checkFiles();
  window.KOGGServiceMedia?.queuePrepare();
  if(activeDeck==='service')window.KOGGServiceMedia?.renderLive();
}
$('serviceSearch').addEventListener('input',filterService);
$('serviceEdit').addEventListener('click',()=>{
  serviceEditMode=!serviceEditMode;
  $('serviceSearch').value='';
  renderService();
});
$('serviceUndo').addEventListener('click',()=>{
  if(canUndoService())changeService(serviceUndoPoint.previous);
  else renderService();
});
$('serviceList').addEventListener('click',e=>{
  const btn=e.target.closest('button[data-act]');
  if(!btn)return;
  const id=btn.closest('li').dataset.id,i=service.findIndex(item=>item.id===id);
  if(i<0)return;
  const act=btn.dataset.act;
  if(act==='preview'){window.KOGGRehearsalDeck?.open(i);return;}
  if(act==='relink'){window.KOGGServiceMedia?.relink(service[i]);return;}
  if(act==='live'){presentServiceItems(service,i);return;}
  const items=service.slice();
  if(act==='del'){
    items.splice(i,1);changeService(items,'Removed '+service[i].title);
  }else{
    const to=act==='up'?i-1:act==='down'?i+1:-1;
    if(!items[to])return;
    [items[i],items[to]]=[items[to],items[i]];
    changeService(items,'Order changed');
    const row=$('serviceList').children[to];
    (row.querySelector('[data-act="'+act+'"]:enabled')||row.querySelector('[data-act="preview"]')).focus();
  }
});
function serviceFrame(item){return {themeId:themes.some(t=>t.id===item.themeId)?item.themeId:currentThemeId,lyricsSession:item.lyricsSession||null,lyricsKey:item.type==='song'?(item.lyricsKey||'service:'+item.id):null,lyricsLayout:item.type==='song'?LY.layout(item.lyricsLayout):'full',itemId:item.id};}
function presentServiceItems(items,startItem=0,offset=0){
 if(!Number.isInteger(offset)||!items[startItem]?.slides?.[offset])return false;
 const slides=[],frames=[];
 let startIndex=0;
 for(const [i,item] of items.entries()){
  if(i===startItem)startIndex=slides.length+offset;
  const frame=serviceFrame(item);
  for(const slide of item.slides){
   slides.push(item.type==='scripture'?{...slide,isScripture:true}:slide);
   frames.push(frame);
  }
 }
 if(!slides.length||startIndex>=slides.length)return false;
 return pushLive({mode:'normal',slides,index:startIndex,title:items.length===1?items[0].title:'Service',...frames[startIndex],serviceFrames:frames});
}
function showLiveSlide(index){if(live.mode!=='normal'||!Number.isInteger(index)||index<0||index>=live.slides.length)return false;const frame=live.serviceFrames?.[index];return pushLive({index,...(frame?{...frame,themeId:themes.some(t=>t.id===frame.themeId)?frame.themeId:currentThemeId}:{}),strongsShowing:false,strongsCard:null,highlight:null});}
function advanceLiveSlide(dir){return showLiveSlide(live.index+dir);}
$('btnLiveService').addEventListener('click',()=>{if(!service.length){alert('Service is empty.');return;}presentServiceItems(service);});
$('btnClearService').addEventListener('click', () => {
  if (confirm('Clear the whole service plan?')) changeService([],'Service cleared');
});

/* Named plans */
function renderPlans() {
  const plans = LS.get(K.plans, {});
  $('planSelect').innerHTML = Object.keys(plans).map(n => `<option>${esc(n)}</option>`).join('');
}
$('btnSavePlan').addEventListener('click', () => {
  if(service.some(item=>item.sessionOnly)){alert('This queue contains session-only content. Add saved copies in Local or Sync mode before saving a permanent plan.');return;}
  const name = $('planName').value.trim();
  if (!name) { alert('Enter a plan name first.'); return; }
  const plans = LS.get(K.plans, {});
  if(Object.hasOwn(plans,name)&&!confirm('Replace the saved plan “'+name+'”?'))return;
  Object.defineProperty(plans,name,{value:JSON.parse(JSON.stringify(service)),enumerable:true,configurable:true,writable:true});
  LS.set(K.plans, plans);
  renderPlans();
  $('planSelect').value = name;
  flash($('btnSavePlan'), 'Saved ✓');
});
$('btnLoadPlan').addEventListener('click', () => {
  const name = $('planSelect').value;
  if (!name) return;
  const plans = LS.get(K.plans, {});
  if(!Object.hasOwn(plans,name)||!Array.isArray(plans[name]))return;
  $('serviceSearch').value='';
  serviceEditMode=false;
  changeService(JSON.parse(JSON.stringify(plans[name])),'Loaded '+name);
});
$('btnDeletePlan').addEventListener('click', () => {
  const name = $('planSelect').value;
  if (!name) return;
  if (!confirm(`Delete plan “${name}”?`)) return;
  const plans = LS.get(K.plans, {});
  delete plans[name];
  LS.set(K.plans, plans);
  renderPlans();
});

/* =========================================================
   THEMES
========================================================= */
function themeById(id) { return themes.find(t => t.id === id) || themes[0]; }
function renderThemesTab() {
  $('themeSelect').innerHTML = themes.map(t => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('');
  $('themeSelect').value = currentThemeId;
  loadThemeForm();
}
const themeControlDefaults={themeVertical:['vertical','center'],themeLineHeight:['lineHeight',1.18],themeMargin:['margin',4],themeSpacing:['spacing',0],themeImageFit:['imageFit','cover'],themeDim:['dim',0],themeLabelSize:['labelSize',3],themeShowLabel:['showLabel',true],themeShadow:['shadow',true],themeFillScreen:['fillScreen',true],themeHlColor:['hlColor','#ffd83d']};
let themePreviewToken=0;
function themeNumber(value,fallback,min,max){const n=Number(value);return value!==''&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
function loadReferenceControls(t){
  $('themeReferenceSize').value=t.referenceSize??t.labelSize??3;
  $('themeReferenceEdge').value=t.referenceEdge||'bottom';
  $('themeReferenceAlign').value=t.referenceAlign||'auto';
  $('themeReferenceWeight').value=String(t.referenceWeight||850);
  $('themeAutoReference').checked=!t.referenceColor;
  $('themeAutoVersion').checked=!t.versionColor;
  $('themeReferenceColor').value=t.referenceColor||$('themeTextColor').value;
  $('themeVersionColor').value=t.versionColor||$('themeReferenceColor').value;
}
function readReferenceControls(t){
  t.fontScale=themeNumber($('themeScale').value,100,20,100)/100;
  t.referenceSize=themeNumber($('themeReferenceSize').value,t.labelSize,1.5,5);
  t.referenceEdge=$('themeReferenceEdge').value||'bottom';
  t.referenceAlign=$('themeReferenceAlign').value||'auto';
  t.referenceWeight=themeNumber($('themeReferenceWeight').value,850,500,900);
  t.referenceColor=$('themeAutoReference').checked?'':$('themeReferenceColor').value;
  t.versionColor=$('themeAutoVersion').checked?'':$('themeVersionColor').value;
}
function showReferenceControls(t){
  if(!t.referenceColor)$('themeReferenceColor').value=t.textColor;
  if(!t.versionColor)$('themeVersionColor').value=t.referenceColor||t.textColor;
  $('themeScaleValue').textContent=Math.round(t.fontScale*100)+'%';
  const settings=window.KOGGStream.lowerThirdSettings(live.lowerThirdSettings);
  $('themeReferenceValue').textContent=t.referenceSize+'% of screen height';
  $('themeReferenceHint').textContent=(settings.showLabel??t.showLabel)
    ?'Display layout scales all references to '+settings.referenceScale+'%. Long references fit automatically.'
    :settings.showLabel===false?'References are hidden in Display layout. Enable them there to see changes.':'Enable slide labels in Layout to see this reference.';
}
function loadThemeForm() {
 const t=themeById($('themeSelect').value);
 $('themeScale').value=Math.round((Number(t.fontScale)||1)*100);
 $('themeName').value=t.name;$('themeTextColor').value=t.textColor;$('themeFontSize').value=t.fontSize;$('themeFont').value=t.font;$('themeAlign').value=t.align||'center';$('themeWeight').value=t.weight||'700';
 $('themeBg').value=(t.bgImage||t.bgImageId)?'image':([...$('themeBg').options].some(o=>o.value===t.bg)?t.bg:$('themeBg').options[0].value);
 Object.entries(themeControlDefaults).forEach(([id,[key,fallback]])=>{if(typeof fallback==='boolean')$(id).checked=t[key]!==false;else $(id).value=t[key]??fallback;});
 loadReferenceControls(t);
 updateThemePreview();
}
function readThemeForm(){const t={...themeById($('themeSelect').value)};t.name=$('themeName').value.trim()||t.name;t.textColor=$('themeTextColor').value;t.fontSize=themeNumber($('themeFontSize').value,15,3,60);t.font=$('themeFont').value||DEFAULT_FONT;t.align=$('themeAlign').value||'center';t.weight=$('themeWeight').value||'700';
 Object.entries(themeControlDefaults).forEach(([id,[key,fallback]])=>{t[key]=typeof fallback==='boolean'?$(id).checked:$(id).value;});
 t.lineHeight=themeNumber(t.lineHeight,1.18,1,2);t.margin=themeNumber(t.margin,4,2,18);t.spacing=themeNumber(t.spacing,0,0,.15);t.dim=themeNumber(t.dim,0,0,100);t.labelSize=themeNumber(t.labelSize,3,1.5,5);
 readReferenceControls(t);
 if($('themeBg').value!=='image'){t.bg=$('themeBg').value;t.bgImage='';delete t.bgImageId;}return t;
}
async function updateThemePreview(){const token=++themePreviewToken,t=readThemeForm();showReferenceControls(t);$('themeDimValue').textContent=t.dim+'%';let src=t.bgImage||'';if(t.bgImageId&&window.KOGGAssets){try{src=await window.KOGGAssets.get(t.bgImageId)||'';}catch{src='';}}if(token!==themePreviewToken)return;
 const box=$('themePreview'),text=$('themePreviewText'),label=$('themePreviewLabel'),shade=`linear-gradient(rgba(0,0,0,${t.dim/100}),rgba(0,0,0,${t.dim/100}))`;
 box.style.background=src?`${shade},url("${src}") center/${t.imageFit==='contain'?'contain':'cover'} no-repeat ${t.bg?.startsWith('#')?t.bg:'#000'}`:`${shade},${t.bg.startsWith('#')?`linear-gradient(${t.bg},${t.bg})`:t.bg}`;
 box.style.color=t.textColor;text.style.fontFamily=t.font;text.style.fontSize=t.fontSize*3+'px';text.style.fontWeight=t.weight;text.style.lineHeight=t.lineHeight;text.style.letterSpacing=t.spacing+'em';text.style.textAlign=t.align;text.style.padding=`24px ${t.margin}%`;text.style.justifyContent=t.vertical==='top'?'flex-start':t.vertical==='bottom'?'flex-end':'center';text.style.textShadow=t.shadow?'0 2px 8px #0009':'none';label.hidden=!t.showLabel;label.style.fontFamily=t.font;label.style.fontSize=t.labelSize*3+'px';window.KOGGThemeStudio?.fit(t);
}
function saveThemeForm(){const t=readThemeForm();if($('themeBg').value==='image'&&!t.bgImage&&!t.bgImageId){$('themeStatus').textContent='Upload a background image first.';return false;}Object.assign(themeById(t.id),t);themeSave();markDirty();applyEmphasisColor();
 const option=[...$('themeSelect').options].find(o=>o.value===t.id);
 if(option)option.textContent=t.name;
 return true;}
// Decode and resize uploads before storing, preserving transparent logo pixels.
function readPresentationImage(file,logo=false){return new Promise((resolve,reject)=>{if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>12*1024*1024){reject(new Error('Choose a PNG, JPEG, WebP or GIF image under 12 MB.'));return;}const reader=new FileReader();reader.onerror=()=>reject(new Error('Could not read the image.'));reader.onload=()=>{const image=new Image();image.onerror=()=>reject(new Error('This image could not be opened. Try another file.'));image.onload=()=>{try{const scale=Math.min(1,(logo?1600:2560)/Math.max(image.naturalWidth,image.naturalHeight));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL(logo?'image/png':'image/jpeg',.88));}catch{reject(new Error('Could not prepare this image.'));}};image.src=reader.result;};reader.readAsDataURL(file);});}
$('themeSelect').addEventListener('change',loadThemeForm);
$('themeFontSize').addEventListener('input',()=>{$('themeFillScreen').checked=false;});
['themeName','themeTextColor','themeFontSize','themeFont','themeAlign','themeWeight','themeBg',...Object.keys(themeControlDefaults)].forEach(id=>$(id).addEventListener('input',updateThemePreview));
for(const id of ['themeScale','themeReferenceSize','themeReferenceEdge','themeReferenceAlign','themeReferenceWeight','themeReferenceColor','themeVersionColor','themeAutoReference','themeAutoVersion']){
  $(id).addEventListener('input',()=>{
    if(id==='themeReferenceColor')$('themeAutoReference').checked=false;
    if(id==='themeVersionColor')$('themeAutoVersion').checked=false;
    updateThemePreview();
  });
}
$('themeReferenceReset').addEventListener('click',()=>{loadReferenceControls({labelSize:$('themeLabelSize').value});updateThemePreview();});
$('btnRevertTheme').addEventListener('click',()=>{loadThemeForm();$('themeStatus').textContent='Restored the saved settings.';});
$('btnDuplicateTheme').addEventListener('click',()=>{
  const copy={...readThemeForm(),id:uid()};
  const stem=copy.name+' copy';copy.name=stem;
  for(let n=2;themes.some(t=>t.name===copy.name);n++)copy.name=stem+' '+n;
  themes.push(copy);themeSave();markDirty();
  renderThemesTab();$('themeSelect').value=copy.id;loadThemeForm();
  $('themeStatus').textContent='Copy saved. Apply to Live when ready.';
});
let themeUploadToken=0;
$('themeBg').addEventListener('input',()=>{themeUploadToken++;});
$('themeBgImage').addEventListener('change',async()=>{const file=$('themeBgImage').files[0];if(!file)return;const t=themeById($('themeSelect').value),token=++themeUploadToken;$('themeStatus').textContent='Preparing background…';
 try{const data=await readPresentationImage(file);if(token!==themeUploadToken||!themes.includes(t))return;const stored=await storeImage(data,'bg');if(token!==themeUploadToken||!themes.includes(t))return;if(typeof stored==='string'){t.bgImage=stored;delete t.bgImageId;}else{t.bgImageId=stored.id;t.bgImage='';}themeSave();markDirty();if($('themeSelect').value===t.id){$('themeBg').value='image';updateThemePreview();}$('themeStatus').textContent='Background saved. Click Apply to Live to use it.';}
 catch(error){$('themeStatus').textContent=error.message;}finally{$('themeBgImage').value='';}
});
$('btnClearThemeImage').addEventListener('click',()=>{themeUploadToken++;const t=themeById($('themeSelect').value);t.bgImage='';delete t.bgImageId;$('themeBg').value='#000000';themeSave();markDirty();updateThemePreview();$('themeStatus').textContent='Image removed. Click Apply to Live to use the selected background.';});
$('btnNewTheme').addEventListener('click', () => {
  const t = { id: uid(), name: 'New Theme', bg: 'linear-gradient(135deg,#0f2027,#203a43,#2c5364)',
              bgImage: '', textColor: '#ffffff', font: DEFAULT_FONT, fontSize: 15, fillScreen:true, fontScale:1, margin:4, lineHeight:1.18, align: 'center', weight: '700' };
  themes.push(t);
  LS.set(K.themes, themes);
  currentThemeId = t.id;
  renderThemesTab();
});
$('btnDeleteTheme').addEventListener('click', () => {
  if (themes.length <= 1) { alert('Keep at least one theme.'); return; }
  themes = themes.filter(t => t.id !== $('themeSelect').value);
  currentThemeId = themes[0].id;
  LS.set(K.themes, themes);
  LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { currentThemeId }));
  renderThemesTab();
});
$('btnSaveTheme').addEventListener('click',()=>{if(!saveThemeForm())return;$('themeStatus').textContent='Theme saved.';updateThemePreview();flash($('btnSaveTheme'),'Saved ✓');});
$('btnApplyTheme').addEventListener('click',()=>{if(!saveThemeForm())return;currentThemeId=$('themeSelect').value;LS.set(K.settings,Object.assign(LS.get(K.settings,{}),{currentThemeId}));applyEmphasisColor();pushLive({themeId:currentThemeId});$('themeStatus').textContent='Theme applied to live output.';flash($('btnApplyTheme'),'Applied ✓');});
$('btnResetThemes').addEventListener('click', () => {
  if (!confirm('Restore the four default themes (Black, Sunset, Deep Blue, Emerald)? Custom themes will be replaced.')) return;
  themes = DEFAULT_THEMES.map(t => Object.assign({}, t));
  currentThemeId = 't1';
  LS.set(K.themes, themes);
  LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { currentThemeId }));
  renderThemesTab();
  pushLive({ themeId: currentThemeId });
  flash($('btnResetThemes'), 'Reset ✓');
});

/* =========================================================
   QUICK GO — fastest path from thought to projector
========================================================= */
const BOOK_ABBR = {
  gen:'genesis', ex:'exodus', exod:'exodus', lev:'leviticus', lv:'leviticus', num:'numbers', nm:'numbers',
  deut:'deuteronomy', dt:'deuteronomy', josh:'joshua', judg:'judges', jg:'judges',
  ru:'ruth', rut:'ruth', '1sa':'1 samuel','2sa':'2 samuel','1sam':'1 samuel','2sam':'2 samuel',
  '1k':'1 kings','2k':'2 kings','1ki':'1 kings','2ki':'2 kings','1ch':'1 chronicles','2ch':'2 chronicles',
  ezr:'ezra', neh:'nehemiah', est:'esther', job:'job',
  ps:'psalms', psa:'psalms', psalm:'psalms', psalms:'psalms', pr:'proverbs', prov:'proverbs',
  ecc:'ecclesiastes', eccl:'ecclesiastes', sos:'song of solomon', song:'song of solomon',
  isa:'isaiah', is:'isaiah', jer:'jeremiah', lam:'lamentations', ezek:'ezekiel', eze:'ezekiel',
  dan:'daniel', hos:'hosea', joel:'joel', amos:'amos', am:'amos', oba:'obadiah', jon:'jonah',
  mic:'micah', nah:'nahum', hab:'habakkuk', zep:'zephaniah', hag:'haggai', zec:'zechariah', mal:'malachi',
  matt:'matthew', mt:'matthew', mk:'mark', mrk:'mark', lk:'luke', luk:'luke', jn:'john', john:'john',
  act:'acts', acts:'acts', rom:'romans', ro:'romans',
  '1co':'1 corinthians','2co':'2 corinthians','1cor':'1 corinthians','2cor':'2 corinthians',
  gal:'galatians', eph:'ephesians', php:'philippians', phil:'philippians', col:'colossians',
  '1th':'1 thessalonians','2th':'2 thessalonians','1ti':'1 timothy','2ti':'2 timothy',
  tit:'titus', phm:'philemon', heb:'hebrews', jas:'james', james:'james',
  '1pe':'1 peter','2pe':'2 peter','1pt':'1 peter','2pt':'2 peter',
  '1jn':'1 john','2jn':'2 john','3jn':'3 john', jud:'jude', jude:'jude', rev:'revelation', rv:'revelation',
};
function normKey(s) { return window.KOGGScripture.bookKey(s); }

function parseQuickRef(q) {
  const parts = window.KOGGScripture.referenceParts(q);
  if (!parts) return null;
  const keys=book=>[normKey(book.name),normKey(book.localName)];
  const key = normKey(parts.name);
  if(!key)return null;
  let bookIdx = bible ? bible.books.findIndex(b => keys(b).includes(key)) : -1;
  if (bookIdx < 0 && Object.hasOwn(BOOK_ABBR,key)) bookIdx = bible ? bible.books.findIndex(b => keys(b).includes(normKey(BOOK_ABBR[key]))) : -1;
  if (bookIdx < 0 && bible) {
    const candidates = bible.books.map((b, i) => ({i,n:keys(b)}))
      .filter(b => key.length >= 2 && b.n.some(name=>name.startsWith(key)));
    if (candidates.length === 1) bookIdx = candidates[0].i;
  }
  if (bookIdx < 0) return null;
  const ch = parts.chapter ?? 1;
  const vFrom = parts.verse ?? 1;
  const vTo = parts.end ?? vFrom;
  const ref = { bookIdx, ch, vFrom: Math.min(vFrom, vTo), vTo: Math.max(vFrom, vTo) };
  return validScriptureRef(ref) ? ref : null;
}
function validScriptureRef(r) {
  if (!bible) return false;
  const chapter = bible.books[r.bookIdx]?.chapters[r.ch - 1];
  if (!chapter) return false;
  const verses = r.vFrom >= 1 && r.vTo >= r.vFrom && r.vTo <= chapter.length;
  if (verses || !(bible.provider && window.KOGGBibles)) return verses;
  // connected version, chapter not streamed yet — verse count is unknown until it arrives
  return r.vTo <= 500;
}
function translationName(file) {
  const option=[...$('translationSelect').options].find(o=>o.value===file);
  return option?.text?.split(' — ')[0] || file;
}
function currentLiveReference() {
  if(!live.scripture || !live.slides[live.index])return null;
  const match=/ (\d+):(\d+)$/.exec(live.slides[live.index].label || '');
  return match ? {bookIdx:live.scripture.r.bookIdx,ch:+match[1],vFrom:+match[2],vTo:+match[2]} : {...live.scripture.r};
}
async function navigateScripture(dir) {
  if(!bible || live.mode!=='normal') {
    const target=window.KOGGScripture.adjacent(bible?.books || [],currentScriptureRange(),dir);
    if(target)return goLiveScripture(target);
    return;
  }
  if(!live.scripture) {
    const target=window.KOGGScripture.adjacent(bible.books,currentScriptureRange(),dir);
    if(target)return goLiveScripture(target);return;
  }
  const state=live;
  if(live.scripture.translation!==loadedBibleFile) {
    if(!await loadBible(live.scripture.translation) || live!==state)return false;
  }
  const index=live.index+dir;
  if(index>=0 && index<live.slides.length) {
    pushLive({index,strongsShowing:false,strongsCard:null,highlight:null});
    pushMemory(currentLiveReference());return;
  }
  // past the edge of the passage: the old mode-aware walker keeps verse/range/chapter
  // semantics intact (window size and whole-chapter steps) and goes live as it walks
  return stepVerse(dir,state);
}
/* ☆ Save / ★ Saved — a full toggle: the same button removes the bookmark. */
function bookmarkedNow() {
  if (!liveRef || live.scripture?.translation !== loadedBibleFile) return null;
  const entry = { r: { ...liveRef }, translation: loadedBibleFile };
  return bookmarks.find(b => window.KOGGScripture.same(b, entry)) || null;
}
function refreshBookmarkButton() {
  const btn = $('btnBookmarkScripture');
  if (!btn) return;
  btn.disabled = !liveRef || live.scripture?.translation !== loadedBibleFile;
  const on = bookmarkedNow();
  btn.textContent = on ? '★ Saved' : '☆ Save';
  btn.title = on ? 'Remove this bookmark' : 'Save this passage';
}
$('btnBookmarkScripture').addEventListener('click',()=>{
  if(!liveRef || live.scripture?.translation !== loadedBibleFile)return;
  const entry={r:{...liveRef},translation:loadedBibleFile,title:refOf(liveRef),ref:refOf(liveRef),short:shortRef(liveRef)};
  const exists=!!bookmarkedNow();
  bookmarks=exists?window.KOGGScripture.forget(bookmarks,entry):window.KOGGScripture.remember(bookmarks,entry,50);
  LS.set('cp_scripture_bookmarks',bookmarks);renderMemory();refreshBookmarkButton();
  // The toggle itself shows the current saved state, including immediate unpins.
});
function goLiveScripture(r, expectedLive=null, requestTicket=null) {
  const ticket=requestTicket??++presentationRequest;
  if(ticket!==presentationRequest)return false;
  if(expectedLive && live!==expectedLive)return false;
  if (!bible) return false;
  if (bible.metadata?.scope==='NT' && r?.bookIdx < 39) {
    $('modeHint').textContent=bible.translation+' · New Testament only. Choose another Bible for the Old Testament. Current output kept.';
    return false;
  }
  if(!r||!Number.isInteger(r.bookIdx)||!Number.isInteger(r.ch)||!Array.isArray(bible.books[r.bookIdx]?.chapters[r.ch-1]))return false;
  if (bible.provider && window.KOGGBibles && !window.KOGGBibles.chapterReady(bible,r.bookIdx,r.ch)) {
    // connected version — stream the chapter in, then stage as usual
    const requestedBible=bible;
    return window.KOGGBibles.ensureChapter(requestedBible, r.bookIdx, r.ch)
      .then(() => { if(bible!==requestedBible||ticket!==presentationRequest)return false;indexConnectedChapter(r.bookIdx, r.ch - 1); return goLiveScripture(r,expectedLive,ticket); })
      .catch(err => { if(ticket===presentationRequest)flash($('quickGo'), err.message); return false; });
  }
  if (!validScriptureRef(r)) { flash($('quickGo'), 'Invalid scripture reference'); return false; }
  const slides=scriptureToSlides(bible.books, r.bookIdx, r.ch, r.vFrom, r.vTo);
  if (!slides.length) {
    flash($('quickGo'), 'Verse absent in this translation'); return false;
  }
  const book = bible.books[r.bookIdx];
  const ref = `${book.name} ${r.ch}:${r.vFrom}${r.vTo > r.vFrom ? '-' + r.vTo : ''}`;
  liveRef = r;
  pushLive({ mode: 'normal', slides, index: 0, title: ref, themeId: currentThemeId, scripture:{r:{...r},translation:loadedBibleFile,versionName:translationName(loadedBibleFile)} });
  // keep the scripture tab in sync so the operator sees what's live
  $('bookSelect').value = r.bookIdx;
  fillChapters(r.ch);
  $('chapterSelect').value = r.ch;
  fillVerses();
  $('verseFrom').value = r.vFrom;
  $('verseTo').value = r.vTo;
  renderVerseDots();
  scrollLiveIntoView();
  pushMemory(r);
  return true;
}
function quickGoLive(item) {
  clearTimeout(quickGoTimer);
  if (item.type === 'scripture') {
    document.querySelector('.tab[data-tab="scripture"]')?.click();
    goLiveScripture(item.ref);
  }
  else if (item.type === 'service') {
    const i = service.findIndex(s => s.id === item.id);
    if (i >= 0) presentServiceItems(service,i);
  }
  else if (item.type === 'plan') {
    const plans = LS.get(K.plans, {});
    service = plans[item.label] || [];
    LS.set(K.service, service);
    renderService();
  }
  else presentLyricsSong(item.song);
  hideQuickResults();
  $('quickGo').value = '';
}
function quickSearch(q) {
  const out = [];
  if (!q.trim()) return out;
  const ref = parseQuickRef(q);
  if (ref && bible) {
    const book = bible.books[ref.bookIdx];
    const r = ref;
    out.push({
      type: 'scripture', icon: '📖',
      label: `${book.name} ${r.ch}:${r.vFrom}${r.vTo > r.vFrom ? '-' + r.vTo : ''}`,
      snippet: window.KOGGBibles.managedEdition(bible)&&!window.KOGGBibles.chapterReady(bible,r.bookIdx,r.ch)?'':stripStrongs(book.chapters[r.ch - 1][r.vFrom - 1] || '').slice(0, 80),
      ref,
    });
  }
  if (!ref && bible && q.trim().length >= 3 && typeof searchBible === 'function') {
    searchBible(q,6).forEach(h => out.push({type:'scripture',icon:'📖',label:`${bible.books[h.bi].name} ${h.ci+1}:${h.vi+1}`,snippet:stripStrongs(bible.books[h.bi].chapters[h.ci][h.vi]).slice(0,110),ref:{bookIdx:h.bi,ch:h.ci+1,vFrom:h.vi+1,vTo:h.vi+1}}));
  }
  const ql = q.trim().toLowerCase();
  songs.filter(s => s.title.toLowerCase().includes(ql))
    .slice(0, 5)
    .forEach(s => out.push({ type: 'song', icon: '🎵', label: s.title, snippet: (s.author || 'song'), song: s }));
  // every deck feeds Quick Go: service plan items …
  service.filter(it => it.title.toLowerCase().includes(ql))
    .slice(0, 4)
    .forEach(it => out.push({ type: 'service', icon: '🧩', label: it.title,
      snippet: `${it.type === 'song' ? 'Song' : it.type === 'scripture' ? 'Scripture' : 'Item'} in the plan · ${it.slides.length} slides`, id: it.id }));
  // … and saved plans
  const plans = LS.get(K.plans, {});
  Object.keys(plans).filter(n => n.toLowerCase().includes(ql))
    .slice(0, 3)
    .forEach(name => out.push({ type: 'plan', icon: '📋', label: name,
      snippet: `Plan — ${(plans[name] || []).length} items, loads to the Service deck`, plan: name }));
  return out.slice(0, 9);
}
function hideQuickResults() {
  clearTimeout(quickGoTimer);
  const box = $('quickGoResults'), input = $('quickGo');
  if(box.hidden && !box._items?.length)return;
  box.hidden = true;
  box._items = [];
  box._query = '';
  box.replaceChildren();
  input.setAttribute('aria-expanded', 'false');
  input.removeAttribute?.('aria-activedescendant');
}
function renderQuickResults() {
  const q = $('quickGo').value;
  const items = quickSearch(q);
  const box = $('quickGoResults');
  if (!items.length) { hideQuickResults(); return; }
  box.innerHTML = items.map((it, i) => `
    <div class="quickgo-item" role="option" id="quickResult-${i}" aria-selected="${i === 0}" data-i="${i}">
      <span class="quickgo-icon">${it.icon}</span>
      <span><b>${esc(it.label)}</b><br><span class="item-meta">${esc(it.snippet || '')}</span></span>
    </div>`).join('');
  box.hidden = false;
  box.scrollTop = 0;
  $('quickGo').setAttribute('aria-expanded', 'true');
  $('quickGo').setAttribute('aria-activedescendant', 'quickResult-0');
  box.dataset.count = items.length;
  box._items = items;
  box._query = q;
  box._selected = 0;
  box.querySelector('.quickgo-item')?.classList.add('selected');
  reportLicensedResults(items.filter(it=>it.type==='scripture'&&it.snippet).map(it=>it.ref),box);
}
let quickGoTimer = null;
function submitQuickGo(event) {
  event.preventDefault();
  const box = $('quickGoResults');
  const query = $('quickGo').value;
  const current = !box.hidden && box._query === query;
  const item = current ? box._items[box._selected || 0] : quickSearch(query)[0];
  if (item) quickGoLive(item);
  else if (query.trim()) flash($('quickGo'),'No match. Check the reference or try fewer words.');
}
$('quickGoForm').addEventListener('submit', submitQuickGo);
$('quickGo').addEventListener('input', () => {   // debounce: full-Bible search must not run on every keystroke
  hideQuickResults();
  $('quickGoStatus').textContent='';
  if ($('quickGo').value.trim()) quickGoTimer = setTimeout(renderQuickResults, 200);
});
$('quickGo').addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    if (!e.isComposing) submitQuickGo(e);
  } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    const box=$('quickGoResults'), items=box._items || [];
    if(box.hidden || box._query !== $('quickGo').value || !items.length)return;
    box._selected=((box._selected || 0)+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
    box.querySelectorAll('.quickgo-item').forEach((item,i)=>{
      const selected = i === box._selected;
      item.classList.toggle('selected',selected);
      item.setAttribute('aria-selected',String(selected));
      if (selected) {
        $('quickGo').setAttribute('aria-activedescendant', item.id);
        item.scrollIntoView({block:'nearest'});
      }
    });
  } else if (e.key === 'Escape') {
    hideQuickResults();
  }
});
$('quickGoResults').addEventListener('click', e => {
  const item = e.target.closest('.quickgo-item');
  if (!item) return;
  const box = $('quickGoResults');
  if (box.hidden || box._query !== $('quickGo').value) return;
  const items = box._items || [];
  const chosen = items[+item.dataset.i];
  if(chosen)quickGoLive(chosen);
});
document.addEventListener('click', e => {
  if (!e.target.closest('.quickgo')) { hideQuickResults(); $('quickGoStatus').textContent=''; }
});

/* =========================================================
   ACCOUNT / CLOUD SYNC
========================================================= */
/* Auto-sync: library changes schedule a push ~15s later (when signed in online).
   Manual Push/Pull remain available in the Account tab. */
let syncTimer = null;
function syncDirty() { return !!LS.get(K.settings, {}).dirtyLibrary; }
function markDirty() {
  const s = LS.get(K.settings, {});
  s.dirtyLibrary = true;
  s.libraryRevision = (s.libraryRevision || 0) + 1;
  LS.set(K.settings, s);
  scheduleSync();
}
function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(autoSync, 15000);
  refreshSyncBadge();
}
let syncInFlight = false, cloudGeneration=0, authRequestGeneration=0, activeCloudTask=null;
function invalidateCloudWork(){activeCloudTask?.controller?.abort();window.KOGGServiceMedia?.cancelTransfer();cloudGeneration++;authRequestGeneration++;activeCloudTask=null;syncInFlight=false;clearTimeout(syncTimer);stopLibraryRealtime();}
function cloudTicket(){const generation=cloudGeneration,id=window._koggUser?.id;return ()=>cloudEnabled()&&generation===cloudGeneration&&window._koggUser?.id===id;}
let syncError = '';
async function autoSync(){if(!cloudEnabled()||!window._koggUser||!navigator.onLine||!syncDirty()||syncInFlight){refreshSyncBadge();return;}return runCloud('push',true);}
function clearDirty(expectedRevision) {
  const s = LS.get(K.settings, {});
  if (expectedRevision !== undefined && (s.libraryRevision || 0) !== expectedRevision) return;
  if (s.dirtyLibrary) { s.dirtyLibrary = false; LS.set(K.settings, s); }
  refreshSyncBadge();
}
function refreshSyncBadge() {
  const badge = $('syncBadge');
  if (!badge) return;
  if (!window._koggUser) { badge.textContent = ''; return; }
  if (syncError) { badge.textContent = 'Sync needs attention: ' + syncError; return; }
  badge.textContent = !syncDirty() ? '✓ Cloud copy is up to date'
    : navigator.onLine ? '• Changes not yet synced — auto-push in a moment (or tap Push)'
    : '• Not synced yet — you are offline; sync resumes when back online (Push works too)';
}

function syncUI() {
  const cfgOk = window.KOGGSync && window.KOGGSync.configured;
  $('authNotConfigured').hidden = !!cfgOk;
  $('authForm').hidden = !cfgOk || !!window._koggUser;
  $('authSignedIn').hidden = !cfgOk || !window._koggUser;
  if (window._koggUser) $('authWho').textContent = `Signed in as ${window._koggUser.email}`;
  refreshSyncBadge();
  window.KOGGCommunity?.operator?.accountChanged();
}
function cloudEnabled() {
  // Cloud work happens in Sync mode only. Base and Local are cloud-free by contract,
  // no matter whether a signed-in session still exists in the browser.
  return workMode()==='sync' && !!window.KOGGSync?.configured;
}
async function refreshUser(){
 const generation=cloudGeneration,request=++authRequestGeneration;
 const current=()=>cloudEnabled()&&generation===cloudGeneration&&request===authRequestGeneration;
 if(!cloudEnabled()){window._koggUser=null;stopLibraryRealtime();syncUI();refreshModeChip();return;}
 if(!navigator.onLine){window._koggUser=LS.get('cp_account_profile',null);syncUI();refreshModeChip();return;}
 try{const user=await window.KOGGSync.currentUser();if(!current())return;window._koggUser=user;
  if(user){LS.set('cp_cloud_enabled',true);LS.set('cp_account_profile',{id:user.id,email:user.email});startAuthObserver();syncError='';}
  else{LS.set('cp_cloud_enabled',false);LS.set('cp_account_profile',null);}
 }catch(error){if(!current())return;window._koggUser=LS.get('cp_account_profile',null);syncError='Using local copy — '+error.message;}
 if(!current())return;syncUI();refreshModeChip();
 if(window._koggUser&&navigator.onLine&&!syncError){await pullCloud(true);if(!current())return;if(syncDirty())scheduleSync();}
 if(current()&&window._koggUser)startLibraryRealtime();else if(current())stopLibraryRealtime();
}
/* While signed in, a change pushed by another device pulls itself in live
   (Supabase Realtime; degrades silently when the table isn't enabled). */
let libraryRealtimeTimer = null;
function startLibraryRealtime() {
  if (!cloudEnabled()||!window._koggUser || !window.KOGGSync?.subscribe) return;
  const current=cloudTicket();
  window.KOGGSync.subscribe(payload => {
    if (!current() || syncInFlight) return;
    const stamp = payload?.new?.updated_at || payload?.old?.updated_at;
    if (stamp && window.KOGGSync.isOwnWrite?.(window._koggUser.id, stamp)) return;   // our own push echoed back
    clearTimeout(libraryRealtimeTimer);
    libraryRealtimeTimer = setTimeout(() => { if (current() && !syncInFlight && navigator.onLine) pullCloud(true); }, 1200);
  },{isCurrent:current}).catch(() => {});
}
function stopLibraryRealtime() { clearTimeout(libraryRealtimeTimer); try { window.KOGGSync?.unsubscribe?.(); } catch {} }
$('btnShowPass').addEventListener('click', () => {
  const p = $('authPassword');
  p.type = p.type === 'password' ? 'text' : 'password';
  $('btnShowPass').textContent = p.type === 'password' ? 'Show' : 'Hide';
  $('btnShowPass').setAttribute('aria-pressed',String(p.type === 'text'));
});
$('btnForgot').addEventListener('click', async () => {
  const status = $('authStatus');
  const email = $('authEmail').value.trim();
  if (!email) { status.textContent = 'Type your account email first, then tap Forgot password.'; return; }
  status.textContent = 'Sending a reset link…';
  try {
    await window.KOGGSync.resetPassword(email);
    status.textContent = '✓ Reset link sent to ' + email + '. Follow it in your mail app, then sign in with the new password.';
  } catch (err) { status.textContent = 'Password reset failed: ' + err.message; }
});
$('btnSignUp').addEventListener('click', async () => {
  const status = $('authStatus');
  const pass = $('authPassword').value;
  if ($('authPass2') && $('authPass2').value !== pass) { status.textContent = 'The two passwords don\'t match — re-type it to confirm.'; return; }
  status.textContent = 'Creating account…';
  try {
    const result = await window.KOGGSync.signUp($('authEmail').value.trim(), $('authPassword').value);
    if (result?.session) { clearSignInPasswords(); await setWorkMode('sync'); return; }
    status.textContent = 'Account created. If email confirmation is on, check your inbox, then sign in.';
  } catch (err) { status.textContent = 'Sign up failed: ' + friendlyAuthError(err && err.message); }
});
$('btnSignIn').addEventListener('click', async () => {
  const status = $('authStatus');
  status.textContent = 'Signing in…';
  try {
    await window.KOGGSync.signIn($('authEmail').value.trim(), $('authPassword').value);
    clearSignInPasswords();
    await setWorkMode('sync');
    if (window._koggUser) {
      status.textContent = 'Signed in ✓ — your songs, themes and plans are syncing…';
      status.textContent = syncError ? 'Signed in. Sync needs attention: ' + syncError : 'Signed in ✓ — library loaded; pending changes will upload.';
    } else {
      status.textContent = 'Signed in.';
    }
  } catch (err) { status.textContent = 'Sign in failed: ' + friendlyAuthError(err && err.message); }
});
function clearSignInPasswords() {
  for (const id of ['authPassword','authPass2','gatePass','gatePass2']) {
    $(id).value = '';
    $(id).type = 'password';
  }
  for (const id of ['btnShowPass','btnGateShow']) {
    $(id).textContent = 'Show';
    $(id).setAttribute('aria-pressed','false');
  }
}
$('btnSignOut').addEventListener('click', async () => {
  clearSignInPasswords();
  invalidateCloudWork();
  try { await window.KOGGSync.signOut(); } catch (err) { alert('Sign out failed: ' + err.message); return; }
  clearTimeout(syncTimer); syncError = '';
  stopLibraryRealtime();
  window._koggUser = null;
  LS.set('cp_cloud_enabled',false); LS.set('cp_account_profile',null);
  syncUI(); refreshModeChip();
});
async function applyCloudLibrary(raw, revision, isCurrent=()=>true) {
  const current=()=>isCurrent()&&(LS.get(K.settings,{}).libraryRevision||0)===revision;
  if (!raw||!current()) return false;
  const data = window.KOGGLibrary.validate(raw);
  for (const [id, value] of Object.entries(data.assets || {})) {
    if(!current())return false;
    if (!await window.KOGGAssets?.put(id, value)) throw new Error('Could not store synced image ' + id);
    if(!current())return false;
  }
  if (!current()) return false;
  // Apply the library only after every write succeeds; preserve pending local status.
  const settings = Object.assign({}, LS.get(K.settings, {}), window.KOGGLibrary.portableSettings(data.settings || {}));
  const temporaryQueue=service.filter(item=>item.sessionOnly);
  const writes = {[K.songs]:data.songs || songs, [K.service]:(data.service || service).filter(item=>!item.sessionOnly), [K.themes]:data.themes?.length ? data.themes : themes,
    [K.plans]:data.plans || LS.get(K.plans, {}), cp_media_cloud:data.mediaAssets||{}, [K.settings]:settings};
  const before = Object.fromEntries(Object.keys(writes).map(k => [k, localStorage.getItem(k)]));
  try { for (const [key,value] of Object.entries(writes)) localStorage.setItem(key, JSON.stringify(value)); }
  catch (err) {
    for (const [key,value] of Object.entries(before)) { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key,value); }
    throw err;
  }
  if(channel)channel.postMessage({type:'themes-update',themes:writes[K.themes]});
  songs = writes[K.songs]; themes = writes[K.themes]; service = [...writes[K.service],...temporaryQueue];
  if (!themes.some(t => t.id === currentThemeId)) currentThemeId = themes[0].id;
  applyEmphasisColor();
  refreshLogoStatus(); renderSongList(); renderPlans(); renderService(); renderThemesTab();
  return true;
}
async function runCloud(direction,silent=false){
 if(!cloudEnabled()||!window._koggUser||syncInFlight||!navigator.onLine)return false;
 const ticket=cloudTicket(),job={controller:new AbortController()};activeCloudTask=job;syncInFlight=true;
 const current=()=>activeCloudTask===job&&ticket();const revision=LS.get(K.settings,{}).libraryRevision||0;
 try{const data=await window.KOGGSync[direction]({isCurrent:current,signal:job.controller.signal,onProgress:event=>{if(current())window.KOGGServiceMedia?.progress(event);}});if(!current())return false;
  if(!await applyCloudLibrary(data,revision,current)){if(current()&&syncDirty())scheduleSync();return false;}
  if(!current())return false;window.KOGGSync.accept?.(data);
  if(direction==='push')clearDirty(revision);else if(syncDirty())scheduleSync();syncError='';window.KOGGServiceMedia?.prepare();
  if(!silent)flash($(direction==='push'?'btnPushCloud':'btnPullCloud'),direction==='push'?'Pushed ✓':'Pulled ✓');return true;
 }catch(error){if(!current()||error.name==='AbortError')return false;syncError=error.message;if($('serviceCloudStatus'))$('serviceCloudStatus').textContent='Sync needs attention: '+error.message;if(!silent)alert((direction==='push'?'Push':'Pull')+' failed: '+error.message);return false;}
 finally{if(activeCloudTask===job){activeCloudTask=null;syncInFlight=false;refreshSyncBadge();}}
}
async function pushCloud(){return runCloud('push');}
async function pullCloud(silent){return runCloud('pull',silent);}
window.addEventListener('online', () => { syncError = ''; scheduleSync(); refreshUser(); });
window.addEventListener('offline', () => { refreshSyncBadge(); refreshModeChip(); });
$('btnPushCloud').addEventListener('click', pushCloud);
$('btnPullCloud').addEventListener('click', () => pullCloud(false));

/* =========================================================
   WORK MODE — Base / Sync / Local start gate
========================================================= */
/*  Base  → basics once, offline after that, no cloud.
    Sync  → sign in at start; library follows the account on every device.
    Local → hybrid: everything saves on this device (Windows/Android/macOS/iOS/Linux). */
function workMode() { return LS.get(K.settings, {}).mode || ''; }
const MODE_LABEL = { base: 'Base', sync: 'Sync', local: 'Local' };
function refreshModeChip() {
  const m = workMode();
  $('modeChip').textContent = m==='local' ? MODE_LABEL.local
    : m==='sync' ? (window._koggUser ? (navigator.onLine ? (syncError ? 'Sync • attention' : 'Sync') : 'Sync • offline') : 'Sync • sign in')
    : m ? (navigator.onLine ? 'Base • online' : 'Base • offline') : 'Choose mode';
  $('modeChip').classList.toggle('unset', !m);
  $('btnRestartBase').hidden=m!=='base';
  if (typeof updateAddVersionsGate === 'function') updateAddVersionsGate();
}
function setWorkMode(m) {
  invalidateCloudWork();
  const s = LS.get(K.settings, {});
  s.mode = m;
  LS.set(K.settings, s);
  refreshModeChip();
  memory=scriptureHistoryRead().filter(m=>window.KOGGScripture.valid(m?.r)&&typeof m.translation==='string').slice(0,100);renderMemory();
  if(window.__lyricsReady){lyricsSearchToken++;lyricsLoadToken++;lyricsSearchAbort?.abort();stopLyricsProgress();clearTimeout(lyricsAutoTimer);lyricsOnline=[];$('lyricsOnlineResults').replaceChildren();loadLyricsDraft();renderSongList();}
  if(window.__notesReady)loadNotesWorkspace();
  window.KOGGSlideDeck?.load();
  window.KOGGMediaDeck?.load();
  window.KOGGStreamDeck?.load();
  if (m === 'sync') { if(cloudEnabled())startAuthObserver();return refreshUser(); }
  else { clearTimeout(syncTimer); stopLibraryRealtime(); window._koggUser = null; syncUI(); }
}
function restartBaseSession(){
 if(workMode()!=='base')return;
 if(!confirm('Restart Base? This clears temporary songs, notes, slides, media lists and session Service items, disconnects online/direct Wi-Fi remotes, and blanks Output. Saved libraries, plans, themes and offline Bibles/hymns stay.'))return;
 lyricsSearchToken++;lyricsLoadToken++;clearTimeout(lyricsAutoTimer);clearTimeout(notesFollowTimer);lyricsSearchAbort?.abort();stopLyricsProgress();
 window.KOGGCloudRemote?.stop();window.KOGGWiFiRemote?.stop();
 pushLive({mode:'blank',slides:[],index:0,title:'',lowerThird:{on:false},alert:{on:false},countdown:null,mediaControl:null,lyricsSession:null,lyricsKey:null});
 service=service.filter(item=>!item.sessionOnly);LS.set(K.service,service);
 for(const key of ['cp_lyrics_session','cp_lyrics_sources','cp_notes_session','cp_title_slides_session','cp_stream_session','cp_media_session','cp_scripture_history_session',shortcutKey])sessionStorage.removeItem(key);
 window.KOGGLyricsSources.clearSessionCache();
 location.reload();
}
$('btnRestartBase').addEventListener('click',restartBaseSession);
function showGate() {
  $('startGate').hidden = false;
  $('gateModes').hidden = false;
  $('gateSignin').hidden = true;
  $('gateLocal').hidden = true;
  const m = workMode();
  document.querySelectorAll('.gate-mode').forEach(b =>
    b.classList.toggle('chosen', b.dataset.mode === m));
}
function closeGate() {
  $('startGate').hidden = true;
  clearSignInPasswords();
  openCommunityLink();
}
/* ---------- device detection + install guidance for Local Mode ---------- */
let installEvent = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvent = e;
});
function detectPlatform() {
  const ua = navigator.userAgent;
  const isIOS = /iPad|iPhone|iPod/.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const isMac = /Macintosh/.test(ua) && !isIOS;
  const isWin = /Windows/.test(ua);
  if (isWin) return { name: 'Windows', kind: 'desktop' };
  if (isAndroid) return { name: 'Android', kind: 'mobile' };
  if (isIOS) return { name: /iPad/.test(ua) ? 'iPad' : 'iPhone', kind: 'ios' };
  if (isMac) return { name: 'Mac', kind: 'desktop' };
  if (/CrOS/.test(ua)) return { name: 'Chromebook', kind: 'desktop' };
  return { name: navigator.platform || 'your device', kind: 'desktop' };
}
function showLocalPanel() {
  $('startGate').hidden = false;
  $('gateModes').hidden = true;
  $('gateSignin').hidden = true;
  $('gateLocal').hidden = false;
  const pl = detectPlatform();
  $('localDeviceName').textContent = pl.name;
  const installed = window.matchMedia('(display-mode: standalone)').matches ||
    (location.hostname === '127.0.0.1' && location.port === '8768');
  $('localDetect').innerHTML = installed
    ? `✓ Already running as an installed app on <b>${pl.name}</b>. Everything you do here saves on this device — Bibles, songs, schedules, lyrics, themes. No account needed, ever.`
    : `Running on <b>${pl.name}</b>. Local Mode works right away right here in the browser — the step below just makes it feel like a real app with a home-screen icon and full-screen launch.`;
  if (installEvent && !installed) {
    $('installNative').hidden = false;
    $('installManual').hidden = true;
  } else if (!installed) {
    $('installNative').hidden = true;
    $('installManual').hidden = false;
    const manual = pl.kind === 'ios'
      ? ['Open <b>Share</b> (the box with an arrow) at the bottom of Safari.',
         'Choose <b>Add to Home Screen</b>.',
         'Name it <b>KOGG</b> and tap Add — it launches full-screen and works offline.']
      : pl.kind === 'mobile'
      ? ['Open the ⋮ menu in Chrome.',
         'Choose <b>Add to Home screen</b> → <b>Install</b>.',
         'KOGG appears next to your other apps and opens full-screen.']
      : ['Click the <b>install icon</b> (a monitor with a ↓) on the right side of the address bar in Chrome/Edge.',
         'Or open the browser menu → <b>Apps → Install</b> / <b>Install page as app</b>.',
         'KOGG gets its own window &amp; Start-menu icon — and works offline.'];
    $('installSteps').innerHTML = manual.map(s => `<li>${s}</li>`).join('');
  } else {
    $('installNative').hidden = true;
    $('installManual').hidden = true;
  }
}
$('btnInstallApp').addEventListener('click', async () => {
  if (!installEvent) return;
  const platform=detectPlatform();
  installEvent.prompt();
  try {
    const choice = await installEvent.userChoice;
    if (choice && choice.outcome === 'accepted') {
      $('localDetect').innerHTML = '✓ Installed. From now on KOGG opens like any app on <b>' + platform.name + '</b> — full-screen, offline, no tab needed.';
      $('installNative').hidden = true;
    }
  } catch {}
  installEvent = null;
});
$('btnGateLocalBack').addEventListener('click', () => {
  $('gateLocal').hidden = true;
  $('gateModes').hidden = false;
});
$('btnGateLocalGo').addEventListener('click', () => closeGate());
document.querySelectorAll('.gate-mode').forEach(b => b.addEventListener('click', () => {
  if (b.dataset.mode === 'sync') {
    if (!(window.KOGGSync && window.KOGGSync.configured)) {
      $('gateStatus').textContent = 'Cloud sync is not configured on this deployment yet — see README → "Enable cloud sync".';
      $('gateStatus').style.color = 'var(--warn)';
    } else {
      $('gateStatus').textContent = '';
    }
    $('startGate').hidden = false;
    $('gateModes').hidden = true;
    $('gateSignin').hidden = false;
    $('gateLocal').hidden = true;
    $('gateEmail').focus();
    return;
  }
  if (b.dataset.mode === 'local') {
    setWorkMode('local');
    showLocalPanel();
    return;
  }
  // Base Mode — the plain console, nothing extra to learn
  setWorkMode('base');
  closeGate();
  flash($('modeChip'), 'Base ✓');
}));
$('btnGateSkip').addEventListener('click', () => {
  setWorkMode('local');
  showLocalPanel();
});
$('btnGateLater').addEventListener('click', closeGate);
$('modeChip').addEventListener('click', showGate);
/* Human wording for the auth errors real users actually hit. */
function friendlyAuthError(raw) {
  const msg = String(raw || '');
  if (/failed to fetch|networkerror|load failed|could not reach sync/i.test(msg)) return 'Could not reach Sync. Check your connection and try again.';
  if (/rate limit/i.test(msg)) return 'The email service is busy right now (free-tier limit). Wait a few minutes and try again.';
  if (/invalid login credentials/i.test(msg)) return 'Wrong email or password. Try again, or create the account first.';
  if (/email not confirmed/i.test(msg)) return 'Check your inbox and click the confirmation link first, then sign in here.';
  if (/valid email/i.test(msg)) return 'Type a valid email address (like you@church.org) and a password of at least 6 characters.';
  if (/Password should be at least/i.test(msg)) return 'Choose a password of at least 6 characters.';
  return msg || 'Sign-in failed — check your connection.';
}
async function gateAuth(up) {
  const st = $('gateStatus');
  const buttons = [$('btnGateIn'), $('btnGateUp')];
  const busy = up ? 1 : 0;
  buttons.forEach((b, i) => { b.disabled = true; if (i === busy) { b.dataset.label = b.textContent; b.textContent = up ? 'Creating…' : 'Signing in…'; } });
  st.textContent = up ? 'Creating your account…' : 'Signing you in…';
  st.classList.add('active');
  st.style.color = '';
  try {
    if (up) {
      // No confirmation email — the double-typed password is the confirmation.
      const pass = $('gatePass').value;
      if (!$('gateEmail').value.trim()) { st.textContent = 'Type your email first.'; st.style.color = 'var(--danger)'; return; }
      if (pass.length < 6) { st.textContent = 'Choose a password of at least 6 characters.'; st.style.color = 'var(--danger)'; return; }
      if ($('gatePass2').value !== pass) { st.textContent = 'The two passwords don\'t match — re-type it to confirm.'; st.style.color = 'var(--danger)'; return; }
      const result = await window.KOGGSync.signUp($('gateEmail').value.trim(), $('gatePass').value);
      if (!result.session) { st.textContent = '✓ Almost there — check your email and click the confirmation link, then sign in here.'; return; }
    }
    else await window.KOGGSync.signIn($('gateEmail').value.trim(), $('gatePass').value);
    const refreshed = setWorkMode('sync');
    closeGate();
    await refreshed;
    st.textContent = 'Signed in ✓ — pulling your library…';
  } catch (err) {
    st.textContent = err && err.message === 'not-configured'
      ? 'Cloud sync is not configured on this deployment yet — pick a different mode, or see README → "Enable cloud sync".'
      : friendlyAuthError(err && err.message);
    st.style.color = 'var(--danger)';
  }
  finally {
    buttons.forEach(b => { b.disabled = false; if (b.dataset.label) { b.textContent = b.dataset.label; delete b.dataset.label; } });
  }
}
$('btnGateShow').addEventListener('click', () => {
  const show = $('gatePass').type === 'password';
  $('gatePass').type = show ? 'text' : 'password';
  $('gatePass2').type = show ? 'text' : 'password';
  const btn = $('btnGateShow');
  btn.textContent = show ? 'Hide' : 'Show';
  btn.setAttribute('aria-pressed', String(show));
});
$('btnGateIn').addEventListener('click', () => gateAuth(false));
$('btnGateUp').addEventListener('click', () => gateAuth(true));
refreshModeChip();
if (!workMode()) showGate();

/* =========================================================
   GLOBAL CONTROLS
========================================================= */
function next(){return live.scripture?navigateScripture(1):advanceLiveSlide(1);}
function prev(){return live.scripture?navigateScripture(-1):advanceLiveSlide(-1);}
$('btnBlank').addEventListener('click', () => pushLive({ mode: live.mode === 'blank' ? 'normal' : 'blank' }));
$('btnLogo').addEventListener('click', () => pushLive({ mode: live.mode === 'logo' ? 'normal' : 'logo' }));
$('btnOpenDisplay').addEventListener('click', openPresentationOutput);

/* These scripts are part of offline preparation and load when their controls are used. */
const operatorScripts = new Map();
function loadOperatorScript(name) {
  if (!operatorScripts.has(name)) {
    const ready = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'js/' + name + '.js';
      script.onload = resolve;
      script.onerror = () => { script.remove(); reject(Error('Could not load ' + name)); };
      document.head.appendChild(script);
    }).catch(error => { operatorScripts.delete(name); throw error; });
    operatorScripts.set(name, ready);
  }
  return operatorScripts.get(name);
}
async function loadCommunityLibrary() {
  if(!window.KOGGCommunityLibrary)await loadOperatorScript('community-library');
  return window.KOGGCommunityLibrary;
}
let communityInstallPack=null, communityLinkHandled=false;
async function openCommunityLink() {
  const address=new URL(location.href);
  const ref=address.searchParams.get('community'), share=address.searchParams.get('share');
  if((!ref&&!share)||communityLinkHandled||!$('startGate').hidden)return;
  communityLinkHandled=true;
  if(!ref){
    if(share==='hymns'){
      document.querySelector('.tab[data-tab="songs"]')?.click();
      $('lyricsCommunityTab').click();$('communityContribute').open=true;
    }
    if(share==='template'){
      document.querySelector('.tab[data-tab="slides"]')?.click();$('slidesTemplateTools').open=true;
    }
    address.searchParams.delete('share');history.replaceState(null,'',address);
    return;
  }
  const dialog=$('communityInstallDialog'), status=$('communityInstallStatus');
  $('btnInstallCommunityPack').hidden=true;status.textContent='Opening Community pack…';dialog.showModal();
  try{
    const library=await loadCommunityLibrary(), selected=library.parseReference(ref);
    if(!selected)throw Error('This Community link is invalid.');
    const item=await library.load(selected.kind,selected.id);
    if(!dialog.open)return;
    communityInstallPack=item;
    $('communityInstallTitle').textContent=item.title;
    status.textContent=item.kind==='template'?'Add these slides to the end of your Slides draft.':item.kind==='bible'?'Add this Bible to My versions on this device.':'Add these songs to your Lyrics library.';
    $('btnInstallCommunityPack').hidden=false;
  }catch(error){status.textContent=error.message;}
}
$('communityInstallDialog').addEventListener('close',()=>{
  communityInstallPack=null;const address=new URL(location.href);
  address.searchParams.delete('community');history.replaceState(null,'',address);
});
$('btnInstallCommunityPack').addEventListener('click',async()=>{
  const item=communityInstallPack;if(!item)return;
  const button=$('btnInstallCommunityPack'),status=$('communityInstallStatus');
  button.disabled=true;
  try{
    if(item.kind==='hymns'){
      status.textContent=addLyricsPack(item.pack);
      document.querySelector('.tab[data-tab="songs"]')?.click();
      $('songSearch').value=item.pack.songs[0].title;showLyricsSource(false);renderSongList();
    }else if(item.kind==='template'){
      const total=window.KOGGSlideDeck.addTemplate(item.pack);
      document.querySelector('.tab[data-tab="slides"]')?.click();
      status.textContent=total+' slides added. Open Slides to edit or display them.';
    }else{
      const name=await addCustomBible(window.KOGGCommunityLibrary.fileFor(item),item.title);
      document.querySelector('.tab[data-tab="scripture"]')?.click();
      status.textContent=name+' added to My versions.';
    }
    button.hidden=true;
    const library=window.KOGGCommunityLibrary,ref=item.kind+':'+item.id;
    library.activity([ref],null,{download_id:library.downloadEvent(ref)}).catch(()=>{});
  }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
});
async function loadMediaTools() {
  if (!window.KOGGMediaDeck) await loadOperatorScript('media-deck');
  return window.KOGGMediaDeck;
}
async function loadObsTools() {
  if (!window.KOGGOBS) await loadOperatorScript('obs-connect');
  return window.KOGGOBS;
}
async function openMediaTools() {
  const button = $('slidesShowMedia');
  button.disabled = true;
  $('slidesStorageStatus').textContent = 'Loading media tools…';
  try {
    const media = await loadMediaTools();
    if (activeDeck === 'slides' && button.disabled) media.show();
    if ($('slidesStorageStatus').textContent === 'Loading media tools…') $('slidesStorageStatus').textContent = '';
  } catch { $('slidesStorageStatus').textContent = 'Media tools could not load. Select Images & video to retry.'; }
  finally { button.disabled = false; }
}
$('slidesShowMedia').addEventListener('click', openMediaTools);
$('slidesShowTitles').addEventListener('click', () => {
  $('slidesShowMedia').disabled = false;
  window.KOGGMediaDeck?.show(false);
});

function controlLiveVideo(action) {
  const file = live.slides?.[live.index]?.media;
  if (live.mode !== 'normal' || file?.kind !== 'video') return false;
  const position = action === 'restart' ? 0 : window.KOGGMedia.position(live.mediaControl);
  pushLive({mediaControl:{...live.mediaControl,position,at:Date.now(),playing:action!=='pause'}});
  return true;
}

const obsCode = $('obsPairCode');
obsCode.addEventListener('input', () => {
  obsCode.value = obsCode.value.replace(/\s/g,'');
  $('obsPair').disabled = obsCode.value.length !== 8;
});
obsCode.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !$('obsPair').disabled) {
    event.preventDefault();
    $('obsPair').click();
  }
});
for (const id of ['obsConnect', 'obsPair', 'obsDisconnect']) {
  $(id).addEventListener('click', async () => {
    const code = id === 'obsPair' ? obsCode.value : '';
    $('obsConnect').disabled = $('obsPair').disabled = $('obsDisconnect').disabled = true;
    try {
      const obs = await loadObsTools();
      if (id === 'obsDisconnect') await obs.disconnect();
      else await obs.connect(code);
    } catch { $('obsConnectStatus').textContent = 'OBS controls could not load. Try again.'; }
    finally {
      $('obsConnect').disabled = $('obsDisconnect').disabled = false;
      $('obsPair').disabled = obsCode.value.length !== 8;
    }
  });
}
const rememberedObs = LS.get('cp_obs_connection', null);
if (rememberedObs?.enabled && /^[a-f0-9]{64}$/.test(rememberedObs.token || '')) {
  loadObsTools().catch(() => setObsOutputStatus('OBS controls could not load. Click Output to retry.'));
}

const phoneDialog = $('phoneRemoteDialog');
function openPhoneDialog() { if (!phoneDialog.open) phoneDialog.showModal(); }
async function startOnlinePhone() {
  const button = $('cloudRemoteStart');
  if (button.hidden || button.disabled || !$('wifiStop').hidden) return;
  button.disabled = true;
  try {
    if (!window.KOGGCloudRemote) {
      $('cloudRemoteStatus').textContent = 'Loading phone remote…';
      await Promise.all(['cloud-transport','cloud-remote-session'].map(loadOperatorScript));
      await loadOperatorScript('cloud-remote-operator');
    }
    if (phoneDialog.open && !$('onlineRemoteOptions').hidden && $('wifiStop').hidden) await window.KOGGCloudRemote.start();
  } catch { $('cloudRemoteStatus').textContent = 'Phone controls could not load. Select Connect phone to retry.'; }
  finally { button.disabled = false; }
}
function selectPhoneMethod(local) {
  $('onlineRemoteOptions').hidden = local;
  $('wifiRemoteOptions').hidden = !local;
  $('phoneOnline').setAttribute('aria-pressed', String(!local));
  $('phoneLocal').setAttribute('aria-pressed', String(local));
  if (!local) return startOnlinePhone();
}
$('btnConnectPhone').addEventListener('click', () => {
  openPhoneDialog();
  return selectPhoneMethod(!$('wifiStop').hidden || navigator.onLine === false || !$('wifiRemoteOptions').hidden);
});
$('phoneLocal').addEventListener('click', () => selectPhoneMethod(true));
$('phoneOnline').addEventListener('click', () => selectPhoneMethod(false));
$('btnClosePhoneRemote').addEventListener('click', () => phoneDialog.close());
$('cloudRemoteStart').addEventListener('click', startOnlinePhone);

function wifiPhonePage() {
  return new URL('wifi-remote/', location.protocol === 'https:' ? location.href : 'https://kogg-presenter.pages.dev/');
}
$('wifiPrepareLink').href = wifiPhonePage().href;
for (const [id, action] of [['wifiStart', 'start'], ['wifiPrepare', 'prepare']]) {
  $(id).addEventListener('click', async () => {
    $(id).disabled = true;
    try {
      if (!window.KOGGWiFiRemote) {
        $('wifiStatus').textContent = 'Loading Wi-Fi remote…';
        await Promise.all(['wifi-transport','wifi-pairing','cloud-remote-session'].map(loadOperatorScript));
        await loadOperatorScript('wifi-remote-operator');
        $('wifiStatus').textContent = '';
      }
      if (phoneDialog.open && !$('wifiRemoteOptions').hidden) {
        if (action === 'start') window.KOGGCloudRemote?.stop();
        await window.KOGGWiFiRemote[action]();
      }
    } catch { $('wifiStatus').textContent = 'Wi-Fi controls could not load. Try again.'; }
    finally { $(id).disabled = false; }
  });
}

function openPresentationOutput() {
  if(window.KOGGAndroid && window.parent!==window && window.parent.koggStudioOutput)return window.parent.koggStudioOutput();
  if(window.KOGGOBS) void window.KOGGOBS.output();
  else if(/^win/i.test(navigator.userAgentData?.platform||navigator.platform||'')) {
    loadObsTools().then(obs=>obs.output()).catch(()=>setObsOutputStatus('OBS controls could not load. Click Output to retry.'));
  }
  return openDisplayWindow();
}

/* Open the output window directly on the chosen extended screen when one exists.
   Uses the Window Management API (Chrome/Edge) — asks permission once. */
let displayWindow = null;             // primary output popup
let displayWindows = [];              // extra output popups ("send to all screens")
function outputUrl() {
  // Cloudflare Pages canonicalises HTML routes; avoid its redirect on a new output window.
  const path = location.hostname?.endsWith('.pages.dev') ? 'display' : 'display.html';
  return new URL(path, location.href).href;
}
/* Output status line: transient message plus a persistent warning whenever a
   connected output window has dropped out of fullscreen (e.g. after Esc). */
let outputStatusBase = '', obsOutputStatus = '', outputFullscreen = null;
const outputPlacedScreens = new Map();   // popup -> screen key, for picker badges
// The Windows host owns these windows. Never run DOM fullscreen or popup
// placement against a native projector. Only the mode goes to a paired phone.
const nativeProjector = typeof window.KOGGDesktop?.projector === 'function';
function refreshPhoneBar(){
 const current=live.slides?.[live.index];
 $('apkLiveBar').hidden=!current;
 $('btnBlank').textContent=current&&live.mode==='blank'?'Resume':'Blank';
 if(!current)return;
 const status=live.mode==='blank'?'Blank':live.mode==='logo'?'Logo':'Live';
 $('apkCue').textContent=status+' · '+(current.label||('Slide '+(live.index+1)+' of '+live.slides.length));
 $('apkPrev').disabled=live.mode!=='normal'||(!live.scripture&&live.index<=0);
 $('apkNext').disabled=live.mode!=='normal'||(!live.scripture&&live.index>=live.slides.length-1);
}
function isPhoneConsole(){
 return !!window.KOGGAndroid && window.parent!==window && typeof window.parent.koggStudioOutput==='function';
}
if(isPhoneConsole()){
 document.documentElement.classList.add('apk-console');
 const top=document.querySelector('.topbar'), tray=top.querySelector('.quick-actions');
 const more=document.createElement('button');
 more.type='button';more.id='apkMore';more.className='ctrl';more.textContent='More';
 tray.id='apkActions';more.setAttribute('aria-controls',tray.id);
 top.insertBefore($('btnBlank'),tray);top.insertBefore(more,tray);
 tray.append($('btnRestartBase'),$('btnAbout'),$('btnSupport'),document.querySelector('.community-nav-link'),$('studioTheme'));
 $('quickGo').placeholder='Verse or song…';
 const toggle=open=>{
  tray.hidden=!open;
  more.textContent=open?'Close':'More';
  more.setAttribute('aria-expanded',String(open));
 };
 toggle(false);
 more.addEventListener('click',()=>toggle(tray.hidden));
 document.addEventListener('click',event=>{
  if(!tray.hidden&&!more.contains(event.target)&&!event.target.closest('#studioTheme'))toggle(false);
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!tray.hidden){toggle(false);more.focus();}});
 window.koggDismissMenu=()=>{if(tray.hidden)return false;toggle(false);more.focus();return true;};
 $('apkPrev').addEventListener('click',prev);
 $('apkNext').addEventListener('click',next);
 refreshPhoneBar();
 window.koggPhoneStep=direction=>direction===1?next():prev();
}
// Move the original controls so shortcuts, update prompts and device
// pairing still share one set of listeners across rotations.
function compactOperator(){
 if(!window.matchMedia||!document.querySelector('header.topbar'))return;
 const phone=isPhoneConsole(),header=document.querySelector('header.topbar'),nav=document.querySelector('nav.tabs');
 const size=window.matchMedia('(max-width:760px), (max-height:470px) and (max-width:950px)');
 const menu=document.createElement('div'),more=document.createElement('button');
 menu.id='compactMenu';menu.hidden=true;menu.setAttribute('role','group');menu.setAttribute('aria-label','Presentation controls');
 more.type='button';more.id='compactMore';more.className='ctrl';more.textContent='More';
 more.setAttribute('aria-controls',menu.id);more.setAttribute('aria-expanded','false');
 const setMenu=open=>{
  menu.hidden=!open;more.setAttribute('aria-expanded',String(open));more.textContent=open?'Close':'More';
  if(!open&&!$('screenPicker').hidden&&menu.contains($('btnScreens')))closeScreenPicker();
 };
 const grid=document.createElement('button');
 grid.id='deckGrid';grid.type='button';grid.setAttribute('aria-label','Show all decks');
 grid.title='All decks';grid.setAttribute('aria-expanded','false');
 grid.innerHTML='<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6">'+
  [2,11].flatMap(x=>[2,11].map(y=>'<rect x="'+x+'" y="'+y+'" width="6.5" height="6.5" rx="1.5"/>')).join('')+'</svg>';
 const placeTab=()=>{
  const t=nav.querySelector('.tab.active');
  if(!t||!grid.isConnected||nav.classList.contains('deck-expanded'))return;
  const right=grid.getBoundingClientRect().left,left=nav.getBoundingClientRect().left;
  const r=t.getBoundingClientRect();
  if(r.right>right-4)nav.scrollLeft+=r.right-right+8;
  else if(r.left<left+4)nav.scrollLeft+=r.left-left-8;
 };
 const expand=open=>{
  nav.classList.toggle('deck-expanded',open);
  grid.setAttribute('aria-expanded',String(open));grid.setAttribute('aria-label',open?'Collapse decks':'Show all decks');
  if(!open)requestAnimationFrame(placeTab);
 };
 grid.onclick=()=>expand(!nav.classList.contains('deck-expanded'));
 nav.addEventListener('click',e=>{if(grid.isConnected&&e.target.closest('.tab'))expand(false);});
 const moved=new Map(),search=$('quickGo'),placeholder=search.placeholder;
 function move(el,container){
  if(!el||moved.has(el))return;
  const marker=document.createComment('toolbar');
  el.before(marker);moved.set(el,marker);container.append(el);
 }
 const sync=()=>{
  const compact=phone||size.matches;
  if(compact===grid.isConnected)return;
  expand(false);
  if(!compact){
   setMenu(false);
   for(const [el,marker] of moved)marker.replaceWith(el);
   moved.clear();grid.remove();menu.remove();more.remove();
   search.placeholder=placeholder;header.classList.remove('compact-bar');
   nav.classList.remove('deck-strip');nav.scrollLeft=0;return;
  }
  nav.classList.add('deck-strip');nav.append(grid);
  if(phone)return;
  header.classList.add('compact-bar');
  search.placeholder='Find…';
  move($('btnBlank'),header);move($('btnOpenDisplay'),header);
  header.append(more,menu);
  for(const id of ['btnConnectPhone','btnDisplayLayout','btnAppUpdate','btnScreens','projectorControls','screenPicker','btnFloatEditToggle','btnLogo','modeChip','btnRestartBase','btnSupport','btnAbout','studioTheme'])move($(id),menu);
  move(document.querySelector('.community-nav-link'),menu);
  move($('outputStatus'),header);
 };
 more.onclick=()=>setMenu(menu.hidden);
 document.addEventListener('click',e=>{
  if(menu.hidden||more.contains(e.target))return;
  if(!e.target.closest('#btnScreens,#screenPicker,#studioTheme,#projectorControls'))setMenu(false);
 });
 document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;
  if(!menu.hidden&&$('screenPicker').hidden){e.preventDefault();setMenu(false);more.focus();}
  else if(nav.classList.contains('deck-expanded')){e.preventDefault();expand(false);grid.focus();}
 },true);
 size.addEventListener?.('change',sync);sync();
 window.addEventListener('resize',()=>{if(grid.isConnected)requestAnimationFrame(placeTab);});
}
compactOperator();
let projectorState = null;
function projectorMode() {
  if (!nativeProjector || !projectorState) return '';
  return projectorState.extended ? projectorState.mode : 'disconnected';
}
function syncProjector(state) {
  const previous = projectorMode();
  projectorState = state;
  const full = state.mode === 'fullscreen', mixed = state.mode === 'mixed';
  $('btnProjectFullscreen').disabled = !state.extended || full;
  $('btnRestoreOutput').disabled = !full && !mixed;
  $('btnProjectFullscreen').title = state.extended ? 'Fullscreen on the projector' : 'Connect a display and select Extend in Windows';
  $('btnAllScreens').disabled = !state.extended;
  $('btnCloseOutput').disabled = !state.open;
  outputIsConnected = state.open;
  if (state.saveFailed) setOutputStatus('Projector selected for now. Could not save this preference.');
  else if (!state.extended) setOutputStatus('For fullscreen, connect a display and choose Extend in Windows.');
  else if (state.open) {
    const names = state.screens.filter(d => d.active).map(d => d.name).join(', ');
    setOutputStatus(names + (full ? ' · Fullscreen' : mixed ? ' · Multiple windows' : ' · Window'));
  } else setOutputStatus('');
  if (!$('screenPicker').hidden) renderScreenPicker();
  if (previous !== projectorMode()) {
    window.KOGGCloudRemote?.publish();
    window.KOGGWiFiRemote?.publish();
  }
}
async function runProjector(action, id) {
  try {
    const state = await window.KOGGDesktop.projector(action, id);
    syncProjector(state);
    return true;
  } catch (error) {
    setOutputStatus('Could not control the projector. Check your display and choose Send to screen.');
    return false;
  }
}
function renderNativeScreens(list) {
  for (const screen of projectorState?.screens || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'screen-option' + (screen.active ? ' live' : '');
    const name = document.createElement('span');
    name.textContent = screen.name;
    const tags = document.createElement('span');
    tags.className = 'screen-tags';
    tags.textContent = [screen.here ? 'this screen' : '', screen.saved ? 'remembered' : '', screen.active ? 'output' : ''].filter(Boolean).join(' · ');
    btn.append(name, tags);
    btn.addEventListener('click', () => {
      closeScreenPicker();
      void runProjector('select', screen.id);
    });
    list.appendChild(btn);
  }
}
if (nativeProjector) {
  $('projectorControls').hidden = false;
  $('projectorHint').textContent = 'Select a projector to remember it. This screen always stays windowed.';
  $('btnProjectFullscreen').addEventListener('click', () => runProjector('fullscreen'));
  $('btnRestoreOutput').addEventListener('click', () => runProjector('restore'));
  window.KOGGDesktop.onProjectorChange(syncProjector);
  void runProjector('state');
  window.KOGGProjector = {
    mode: projectorMode,
    async control(action) {
      if (!['fullscreen','restore'].includes(action) || !projectorState?.extended) throw Error('Choose Extend on the Windows laptop first.');
      if (!await runProjector(action)) throw Error('Check the projector on the laptop.');
    },
  };
}
function outputWindowOpen() { return !!projectorState?.open || [displayWindow, ...displayWindows].some(w => w && !w.closed); }
function outputIsWindowed() {
  const {outputAllScreens,outputScreen}=LS.get(K.settings,{});
  const home=outputScreensDetails?.currentScreen;
  return !outputAllScreens&&!!home&&outputScreen?.left===home.left&&outputScreen?.top===home.top;
}
function outputFullscreenWarning() {
  return outputWindowOpen() && !outputIsWindowed() && outputFullscreen === false ? ' — click the output once for fullscreen' : '';
}
function setOutputStatus(message) {
  outputStatusBase = message;
  refreshOutputStatus();
}
function setObsOutputStatus(message) {
  obsOutputStatus = message;
  refreshOutputStatus();
}
function refreshOutputStatus() {
  $('outputStatus').textContent = [outputStatusBase + outputFullscreenWarning(), obsOutputStatus].filter(Boolean).join(' · ');
}
function outputConnected() {
  outputIsConnected = true;
  setOutputStatus(live.mode === 'blank' ? 'Output connected • screen blank' : 'Output connected');
  if (channel) channel.postMessage(live);
}
if (channel) channel.onmessage = event => {
  if (event.data?.type === 'display-ready') outputConnected();
};
window.addEventListener('message', event => {
  if (event.origin !== location.origin) return;
  const ours = [displayWindow, ...displayWindows].filter(Boolean);
  if (!ours.includes(event.source)) return;
  if (event.data?.type === 'output-duplicate') { displayWindow=null;setOutputStatus('Output is already open in another presenter tab — reuse that output');return; }
  if (event.data?.type === 'output-fullscreen-state') { outputFullscreen = event.data.fullscreen === true; refreshOutputStatus(); return; }
  if (event.data?.type !== 'display-ready') return;
  outputConnected();
  event.source.postMessage({type:'output-state', live}, location.origin);
  void placeOutputOnScreens(true).then(()=>{
    if(window.screen?.isExtended&&!outputScreensDetails)return;
    if(event.source!==displayWindow||!outputIsWindowed())requestOutputFullscreen(event.source);
  });
});
function requestOutputFullscreen(popup) {
  try { if(!popup.closed)popup.postMessage({type:'output-fullscreen'},location.origin); } catch {}
}
async function openDisplayWindow() {
  if (nativeProjector) return runProjector('open');
  if (displayWindow && !displayWindow.closed) {
    try { displayWindow.focus(); } catch {}
    await placeOutputOnScreens(true);
    if (!outputIsWindowed()) requestOutputFullscreen(displayWindow);
    return;
  }
  // Navigate during the click itself: never leave a blank page waiting on permission.
  const w = window.open(outputUrl()+'?managed=1', 'kogg_display', 'popup=yes');
  if (!w) { setOutputStatus('Output blocked — allow popups for this site'); flash($('btnOpenDisplay'), 'Allow popups to open output'); return; }
  displayWindow = w;
  outputFullscreen = null;
  for (const popup of outputPlacedScreens.keys()) if (popup.closed) outputPlacedScreens.delete(popup);
  outputLastPlacement = '';
  setOutputStatus('Opening output…');
  try { w.focus(); } catch {}
  try {
    if ('getScreenDetails' in window) {
      hookOutputScreens(await window.getScreenDetails());
      await placeOutputOnScreens(true);
    } else setOutputStatus('Output open. Move it to the projector and click once for fullscreen.');
  } catch {
    setOutputStatus('Output open — screen permission unavailable; move it manually');
  }
}

/* Only the operator places its popups. The output must not compete with it. */
let outputScreensDetails = null;
let outputLastPlacement = '';

/* ---- pure screen-choice helpers (unit-tested in tests/output-screens.cjs) ---- */
function screenKey(s) { return [s.left, s.top, s.width, s.height].join(':'); }
function outputOtherScreens(details) {
  const cur = details.currentScreen;
  return details.screens.filter(s => s.left !== cur.left || s.top !== cur.top);
}
function pickPreferredScreen(others) {
  // The operator's remembered screen wins while it still exists, then any external
  // (non-internal) display, then the first screen the browser lists.
  const remembered = LS.get(K.settings, {}).outputScreen;
  if (remembered) {
    const match = others.find(s => s.left === remembered.left && s.top === remembered.top);
    if (match) return match;
  }
  return others.find(s => s.isInternal === false) || others[0];
}
/* ----------------------------------------------------------------------------- */

function hookOutputScreens(details) {
  if (!details || outputScreensDetails === details) return;
  outputScreensDetails = details;
  details.addEventListener?.('screenschange', onOutputScreensChanged);
  details.addEventListener?.('currentscreenchange', onOutputScreensChanged);
  details.screens.forEach(screen => screen.addEventListener?.('change', onOutputScreensChanged));
}
function outputPopups() { return [displayWindow, ...displayWindows].filter(w => w && !w.closed); }
async function placePopupOnScreen(popup, screen, sendFullscreen = true) {
  try {
    const key=screenKey(screen);
    const doc = popup.document;
    if(outputPlacedScreens.get(popup)===key){
      if(!sendFullscreen&&doc?.fullscreenElement)await doc.exitFullscreen();
      else if(sendFullscreen&&!doc?.fullscreenElement)requestOutputFullscreen(popup);
      return;
    }
    if (doc?.fullscreenElement) await doc.exitFullscreen();
    if (popup.closed) return;
    popup.moveTo(screen.left, screen.top);
    popup.resizeTo(screen.width, screen.height);
    if (doc?.URL !== 'about:blank') outputPlacedScreens.set(popup,key);
    // The operator's own screen keeps the output windowed so it never covers the console.
    if (sendFullscreen) requestOutputFullscreen(popup);
  } catch {}
}
async function placeOutputOnScreens(showNote) {
  const popups = outputPopups();
  if (!popups.length || !outputScreensDetails) return;
  // Coordinates work even when screen objects are recreated by the browser.
  const others = outputOtherScreens(outputScreensDetails);
  if (!others.length) {
    for(const popup of popups.slice(1)){try{popup.close?.();}catch{}outputPlacedScreens.delete(popup);}displayWindows=[];
    if(outputPlacedScreens.has(popups[0])&&outputPlacedScreens.get(popups[0])!==screenKey(outputScreensDetails.currentScreen))await placePopupOnScreen(popups[0],outputScreensDetails.currentScreen,false);
    outputLastPlacement = '';
    if (showNote) setOutputStatus('Output open — waiting for an extended screen; choose Extend in your computer display settings');
    return;
  }
  const settings=LS.get(K.settings,{}),remembered=settings.outputScreen;
  const chosen=remembered&&outputScreensDetails.screens.find(s=>s.left===remembered.left&&s.top===remembered.top);
  const primary=(!settings.outputAllScreens&&chosen)||pickPreferredScreen(others);
  const targets=settings.outputAllScreens?[primary,...others.filter(s=>s!==primary)]:[primary];
  // Retire surplus outputs instead of stacking several windows on one screen.
  for(const popup of popups.slice(targets.length)){try{popup.close?.();}catch{}outputPlacedScreens.delete(popup);}
  displayWindows=displayWindows.filter(w=>w&&!w.closed&&popups.indexOf(w)<targets.length);
  for(let i=0;i<Math.min(popups.length,targets.length);i++){const popup=popups[i],screen=targets[i],key=screenKey(screen);if(outputPlacedScreens.get(popup)===key)continue;const here=screen.left===outputScreensDetails.currentScreen.left&&screen.top===outputScreensDetails.currentScreen.top;await placePopupOnScreen(popup,screen,!here);}
  const here=primary.left===outputScreensDetails.currentScreen.left&&primary.top===outputScreensDetails.currentScreen.top;
  outputLastPlacement=here?'':screenKey(primary);
  if (showNote) setOutputStatus(here?'Output open on this screen':'Output on '+(primary.label||'the extended screen'));
}
async function onOutputScreensChanged() {
  if (!outputScreensDetails) return;
  // Hotplug: if the screen the output was placed on disappeared (projector cable
  // pulled, display switched off), tell the operator and re-place on what remains.
  if (outputLastPlacement && !outputScreensDetails.screens.some(s => screenKey(s) === outputLastPlacement)) {
    outputLastPlacement = '';
    const others = outputOtherScreens(outputScreensDetails);
    setOutputStatus(others.length
      ? 'Projector screen disconnected — output moved to the remaining screen'
      : 'Projector screen disconnected — reconnect it or move the output window');
  }
  await placeOutputOnScreens(false);
}

/* Screen picker — choose which monitor carries the output; the choice is
   remembered on this device (never synced: screens are per-machine). */
function closeScreenPicker() {
  $('screenPicker').hidden = true;
  $('btnScreens').setAttribute('aria-expanded','false');
}
document.addEventListener('click', e => {
  if (!$('screenPicker').hidden && !e.target.closest('#btnScreens, #screenPicker')) closeScreenPicker();
});
$('btnScreens').addEventListener('click', async () => {
  const picker = $('screenPicker');
  picker.hidden = !picker.hidden;
  $('btnScreens').setAttribute('aria-expanded',String(!picker.hidden));
  if(picker.hidden)return;
  positionScreenPicker();
  if (nativeProjector) { await runProjector('state'); return; }
  renderScreenPicker();   // fallback hint shows while the screen permission prompt is pending
  try { if ('getScreenDetails' in window) hookOutputScreens(await window.getScreenDetails()); } catch {}
  renderScreenPicker();
});
function positionScreenPicker() {
  const panel = $('screenPicker'), anchor = $('btnScreens');
  if (panel.hidden || !panel.offsetParent) return;
  const width = panel.offsetParent.clientWidth;
  const left = anchor.offsetLeft + (anchor.offsetWidth - panel.offsetWidth) / 2;
  panel.style.left = Math.max(0, Math.min(width - panel.offsetWidth, left)) + 'px';
}
window.addEventListener('resize', positionScreenPicker);
function renderScreenPicker() {
  const list = $('screenPickerList');
  list.textContent = '';
  if (nativeProjector) return renderNativeScreens(list);
  if (!outputScreensDetails) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.textContent = 'Allow screen access if asked. Otherwise, click Output and drag the new window to the projector.';
    list.appendChild(p);
    return;
  }
  const cur = outputScreensDetails.currentScreen;
  outputScreensDetails.screens.forEach((s, i) => {
    const here = s.left === cur.left && s.top === cur.top;
    const live = [...outputPlacedScreens.entries()].some(([w, key]) => w && !w.closed && key === screenKey(s));
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'screen-option' + (live ? ' live' : '');
    const name = document.createElement('span');
    name.textContent = s.label || 'Display ' + (i + 1);
    const tags = document.createElement('span');
    tags.className = 'screen-tags';
    tags.textContent = [live ? 'output' : '', here ? 'this screen' : '', s.isPrimary ? 'main' : ''].filter(Boolean).join(' · ') || (s.width + '×' + s.height);
    btn.append(name, tags);
    btn.addEventListener('click', async () => {
      const here = s.left === cur.left && s.top === cur.top;
      LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { outputScreen: { left: s.left, top: s.top },outputAllScreens:false }));
      if (!displayWindow || displayWindow.closed) await openDisplayWindow();
      else {
        // Sending the output back to this screen keeps it as a normal window beside the console.
        await placePopupOnScreen(displayWindow, s, !here);
        outputLastPlacement = here ? '' : screenKey(s);
        setOutputStatus(here
          ? 'Output moved back to this screen — it stays a normal window next to the console'
          : 'Output on ' + (s.label || 'Display ' + (i + 1)));
      }
      displayWindows.forEach(popup=>{try{popup.close?.();}catch{}outputPlacedScreens.delete(popup);});displayWindows=[];
      renderScreenPicker();
    });
    list.appendChild(btn);
  });
}
$('btnAllScreens').addEventListener('click', async () => {
  closeScreenPicker();
  if (nativeProjector) return runProjector('all');
  try { if ('getScreenDetails' in window) hookOutputScreens(await window.getScreenDetails()); } catch {}
  if (!outputScreensDetails) { setOutputStatus('Allow screen access or open Output and drag it to the projector.'); return; }
  if (!outputOtherScreens(outputScreensDetails).length) { setOutputStatus('No secondary screens found. Connect a display and select Extend.'); return; }
  LS.set(K.settings,{...LS.get(K.settings,{}),outputAllScreens:true});
  if (!displayWindow || displayWindow.closed) await openDisplayWindow();
  if (!displayWindow || displayWindow.closed) return;
  const others = outputOtherScreens(outputScreensDetails);
  displayWindows = displayWindows.filter(w => w && !w.closed);
  for (let i = displayWindows.length + 1; i < others.length; i++) {
    const w = window.open(outputUrl() + '?managed=1&out=' + (i + 1), 'kogg_display_' + (i + 1), 'popup=yes');
    if (w) displayWindows.push(w);
  }
  outputLastPlacement = '';
  await placeOutputOnScreens(false);
  const n = Math.min(outputPopups().length, others.length);
  setOutputStatus('Output sent to ' + n + ' screen' + (n === 1 ? '' : 's') + ' — if not fullscreen, click each once');
});
$('btnCloseOutput').addEventListener('click', () => {
  closeScreenPicker();
  if (nativeProjector) return runProjector('close');
  let closed = 0;
  [displayWindow, ...displayWindows].forEach(w => { if (w && !w.closed) { try { w.close(); closed++; } catch {} } });
  displayWindow = null; displayWindows = [];
  outputPlacedScreens.clear(); outputLastPlacement = ''; outputFullscreen = null; outputIsConnected = false;
  setOutputStatus(closed ? 'Output closed' : 'Output was not open');
});

/* Keep the operator console awake during a service (Screen Wake Lock API —
   silently skipped where unsupported). */
let consoleWakeLock = null;
async function requestConsoleWakeLock() {
  if (consoleWakeLock || !navigator.wakeLock) return;
  try {
    consoleWakeLock = await navigator.wakeLock.request('screen');
    consoleWakeLock.addEventListener?.('release', () => { consoleWakeLock = null; });
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !consoleWakeLock) void requestConsoleWakeLock();
});
document.addEventListener('pointerdown', () => void requestConsoleWakeLock(), { once: true });
void requestConsoleWakeLock();

function handleOperatorKeydown(e) {
  if(e.defaultPrevented||e.isComposing)return;
  const target=e.target;
  if(['INPUT','TEXTAREA','SELECT'].includes(target?.tagName)||target?.isContentEditable||target?.closest?.('[contenteditable="true"],dialog[open],[role="dialog"]'))return;
  if(!$('startGate').hidden||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey)return;
  const key=e.key.toLowerCase();
  // Dismissing an operator menu must leave a blank or logo screen alone.
  if (e.key === 'Escape') {
    if (!$('screenPicker').hidden) { e.preventDefault(); closeScreenPicker(); $('btnScreens').focus(); return; }
    if (!$('extraBiblePanel').hidden) { e.preventDefault(); $('extraBiblePanel').hidden=true; $('btnMoreBibles').focus(); return; }
    if (lsShowFloatEdit()) return;
  }
  if(e.altKey){if(key==='b'||key==='l'){e.preventDefault();$(key==='b'?'btnBlank':'btnLogo').click();}return;}
  if($('tab-scripture').classList.contains('active')&&/^[a-z1-3]$/i.test(e.key)){
    e.preventDefault();const settings=LS.get(K.settings,{});
    if(hiddenDocks().includes('quickgo')){settings.hiddenDocks=hiddenDocks().filter(k=>k!=='quickgo');LS.set(K.settings,settings);applyDocks();}
    const input=$('bookSearch');input.value=e.key;input.focus();input.dispatchEvent(new Event('input',{bubbles:true}));return;
  }
  if(e.key==='/'){e.preventDefault();$('quickGo').focus();return;}
  if(e.key===' '&&target?.tagName==='BUTTON')return;
  if(e.key==='ArrowRight'||e.key===' '){e.preventDefault();next();}
  else if(e.key==='ArrowLeft'){e.preventDefault();prev();}
  else if(key==='b')$('btnBlank').click();
  else if(key==='l')$('btnLogo').click();
  else if(e.key==='Escape')pushLive({mode:'normal'});
}
document.addEventListener('keydown',handleOperatorKeydown);

/* Countdown */
$('btnCountdown').addEventListener('click', () => {
  const mins = Math.max(1,Math.min(120,+$('countdownMinutes').value || 5));
  $('countdownMinutes').value=mins;
  pushLive({ mode: 'countdown', until: Date.now() + mins * 60000 });
});
$('btnEndCountdown').addEventListener('click', () => pushLive({ mode: 'normal' }));

/* Voice control — navigate the service by speaking (Web Speech API) */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
let voiceOn = false;
const NUMWORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15,
  sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100, first: 1, second: 2, third: 3,
};
const NAV_WORDS = ['next', 'forward', 'advance', 'back', 'previous', 'blank', 'black',
  'logo', 'stop', 'listening', 'amen', 'go', 'live', 'clear'];

function numberize(words) {
  // turn spoken number words into digits: "twenty three" -> "23"
  const out = [];
  let acc = 0;
  const flush = () => { if (acc) { out.push(String(acc)); acc = 0; } };
  for (const w of words) {
    let n = null;
    if (NUMWORDS[w] != null && !NAV_WORDS.includes(w)) n = NUMWORDS[w];
    else if (/^\d+$/.test(w)) { flush(); out.push(w); continue; }
    if (n == null) { flush(); out.push(w); continue; }
    if (n === 100) { acc = (acc || 1) * 100; continue; }
    if (n >= 10 && n % 10 === 0) {
      if(acc>=100 && acc%100===0)acc+=n;else {flush();acc=n;}
      continue;
    }
    const joinsTens=acc>=20 && acc%10===0 && n<10;
    const joinsHundreds=acc>=100 && acc%100===0 && n<100;
    if(acc && !joinsTens && !joinsHundreds)flush();
    acc += n;
  }
  flush();
  return out;
}

function voiceShow(text) { flash($('feVoice'), '→ ' + text); }

// Use the same complete reference on the phone, Quick jump and live microphone.
// Keep verse delimiters: "chapter twenty verse three" must never become chapter 23.
function spokenInput(query){
  const clean=query.trim().toLowerCase().replace(/[,.!?]+$/,'')
    .replace(/^please\s+|\s+please$/g,'')
    .replace(/^(?:go live|go(?:\s+to)?|show(?: me)?|open|find|present|turn to|read|scripture)\s+/,'')
    .replace(/^(?:the )?book of\s+/,'')
    .replace(/^([1-3])(?:st|nd|rd)\s+/,'$1 ')
    .replace(/\bhundred and\b/g,'hundred')
    .replace(/(?<=[a-z])[-–—](?=[a-z])/g,' ').replace(/[-–—]|\b(?:through|thru|to)\b/g,' - ')
    .replace(/\bchapters?\b/g,' ').replace(/\b(?:and\s+)?verses?\b/g,' : ')
    .replace(/:/g,' : ').replace(/[,!?]+/g,' ').replace(/\s+/g,' ').trim();
  return numberize(clean.split(' ')).join(' ').replace(/\s*:\s*/g,':').replace(/\s*-\s*/g,'-');
}
// These substitutions are suggestions only. Never use a near match to
// trigger a command, start a song, or put an unconfirmed verse on air.
function voiceSuggestion(raw){
  // Normalise only reference-shaped phrases. The original transcript stays
  // available for review and commands never run on the corrected words.
  const words=String(raw).normalize('NFKC').toLowerCase().replace(/[’]/g,"'").replace(/[,!?;]+/g,' ').replace(/\s+/g,' ').trim()
    .replace(/^(?:please |now )?(?:let(?:'s| us) |can (?:we|you) |could you )?(?:open|turn|go|take us|read|look|show)(?: (?:our|your|the) bibles?)?(?: to| at| from| up)?\s+/,'')
    .replace(/^(?:the )?(?:book|gospel|epistle) (?:of|according to)\s+/,'')
    .replace(/\b(?:versus|verses|verse is|vase|ver is|verse)\b/g,'verse')
    .replace(/\b(?:chapter|verse)\s+(?:number|no\.)\s+/g,m=>m.split(' ')[0]+' ')
    .replace(/\b(?:beginning (?:at|from)|starting (?:at|from)|from|and)\s+(?=verse\b)/g,'')
    .replace(/\b(?:through|to|thru|up to)\s+verse\b/g,'through')
    .replace(/\b(?:chapter chapter|verse verse)\b/g,m=>m.split(' ')[0])
    .replace(/\b(?:chapta|chaptah|charter)\b/g,'chapter')
    .replace(/^(fast|fest|fist|first|second|third)\s+(?=(?:john|peter|timothy|samuel|kings|chronicles|corinthians|thessalonians)\b)/,(_,n)=>({fast:1,fest:1,fist:1,first:1,second:2,third:3})[n]+' ')
    .replace(/^(?:some|sum|sarm|salm|psams)\s+(?=chapter\b|\d)/,'psalms ')
    .replace(/^(?:johns|jon|joan|jawn)\s+(?=chapter\b|\d)/,'john ')
    .replace(/^(?:roman|romance|romans')\s+(?=chapter\b|\d)/,'romans ')
    .replace(/^(?:matthews|mathew|matthew's)\s+(?=chapter\b|\d)/,'matthew ')
    .replace(/\b(?:sam|sams|salms|psalm's)\b(?=\s+(?:chapter|\d|[a-z]+))/,'psalms')
    .replace(/\b(?:axe|ax|acts of the apostles)\b/,'acts')
    .replace(/\b(?:revelations)\b/,'revelation')
    .replace(/\b(chapter|verse|through)\s+(tree|free|won|for|fore|too|to|ate|sex|sicks|tin|fife|six teen|four teen)\b/g,
      (_,part,n)=>part+' '+({tree:3,free:3,won:1,for:4,fore:4,too:2,to:2,ate:8,sex:6,sicks:6,tin:10,fife:5,'six teen':16,'four teen':14})[n]);
  return spokenInput(words);
}
function exactSpokenBook(name,book){
  const key=normKey(name);
  return !!key&&[book.name,book.localName,book.standard].some(n=>n&&(normKey(n)===key||key==='psalm'&&normKey(n)==='psalms'));
}
function voiceMatches(raw,others=[]){
  const matches=new Map();
  if(!bible)return [];
  for(const [index,phrase] of [raw,...others].slice(0,4).entries()){
    const text=spokenInput(phrase);
    for(const candidate of new Set([text,voiceSuggestion(phrase)])){
      const parts=window.KOGGScripture.referenceParts(candidate);
      if(!parts?.chapter||!parts.verse)continue;
      const ref=parseQuickRef(candidate);
      if(!ref)continue;
      const label=refOf(ref);
      if(!matches.has(label))matches.set(label,{ref,label,primary:index===0&&candidate===text&&exactSpokenBook(parts.name,bible.books[ref.bookIdx])&&(!parts.end||parts.end>=parts.verse)});
      break;
    }
  }
  return [...matches.values()];
}
function clearVoiceChoices(){
  const box=$('voiceChoices');
  if(box&&!box.hidden){box.hidden=true;box.replaceChildren();}
}
function reviewVoice(matches){
  const box=$('voiceChoices'),edition=bible;
  clearVoiceChoices();
  const heading=document.createElement('strong');
  heading.textContent='Which passage should go live?';
  box.appendChild(heading);
  for(const {ref,label} of matches){
    const choice=document.createElement('button');
    choice.type='button';choice.textContent='Go live · '+label;
    choice.addEventListener('click',()=>{
      if(box.hidden||!Array.from(box.children).includes(choice)||bible!==edition||!validScriptureRef(ref))return;
      clearVoiceChoices();goLiveScripture(ref);
    });
    box.appendChild(choice);
  }
  const dismiss=document.createElement('button');
  dismiss.type='button';dismiss.textContent='Cancel';dismiss.addEventListener('click',clearVoiceChoices);
  box.appendChild(dismiss);box.hidden=false;
}
function handleSpeech(kind,raw,others=[],uncertain=false){
  if(kind==='search'){$('bibleSearch').value=raw.trim();renderBibleSearch();return;}
  clearVoiceChoices();
  const text=spokenInput(raw),matches=voiceMatches(raw,others);
  if(kind==='control'&&!matches.length&&!/\b(?:chapter|verse|versus)\b/i.test(raw)){
    processVoice(raw);return;
  }
  if(kind==='jump'||matches.length){
    $('bookSearch').value=text;
    renderBookChips(text);renderBookGhost();
  }
  if(matches.length){
    if(uncertain||matches.length>1||!matches[0].primary||$('speechReview').checked)return reviewVoice(matches);
    goLiveScripture(matches[0].ref);
    if(kind==='control')voiceShow(matches[0].label);
    return;
  }
  if(kind==='control')return processVoice(raw);
  if(window.KOGGScripture.referenceParts(text)&&parseQuickRef(text))commitJump(text);
  else $('jumpHint').textContent='No exact match. Check the reference and try again.';
}
function processVoice(raw) {
  const said=raw.trim().toLowerCase().replace(/[,.!?]+$/,'').replace(/\s+/g,' ').replace(/^please,? | please$/g,'');
  if(!said)return;
  if(/^(?:stop listening|stop voice|voice off)$/.test(said)){stopVoice();voiceShow('Off');return;}
  if(/^(?:go )?(?:next|forward|advance)(?: slide| verse)?$/.test(said)){next();voiceShow('Next ▶');return;}
  if(/^(?:go )?(?:previous|back)(?: slide| verse)?$/.test(said)){prev();voiceShow('◀ Previous');return;}
  const mode=/^(?:blank|blank screen|black screen|hide slides)$/.test(said)?'blank':
    /^(?:logo|show (?:the )?logo)$/.test(said)?'logo':/^(?:resume|resume slides|go live)$/.test(said)?'normal':null;
  if(mode){
    if(live.mode!==mode)pushLive({mode});
    voiceShow(mode==='normal'?'Resumed':mode==='blank'?'Blank':'Logo');return;
  }
  const input=spokenInput(said), parts=window.KOGGScripture.referenceParts(input);
  if(bible&&parts?.chapter&&parts.verse){
    const ref=parseQuickRef(input);
    if(ref){
      if(!exactSpokenBook(parts.name,bible.books[ref.bookIdx])||$('speechReview').checked||parts.end&&parts.end<parts.verse)
        return reviewVoice([{ref,label:refOf(ref)}]);
      goLiveScripture(ref);voiceShow(refOf(ref));return;
    }
  }
  // Conversation and fragments of titles must not launch a song.
  const title=said.replace(/^(?:show|present|play) (?:song )?/,'');
  const matches=songs.filter(s=>s.title.trim().toLowerCase()===title);
  if(matches.length===1){presentLyricsSong(matches[0]);voiceShow('♪ '+matches[0].title);return;}
  voiceShow('No exact match');
}

function microphoneError(error) {
  return ({'not-allowed':'Allow microphone access','service-not-allowed':'Voice service blocked','audio-capture':'Microphone unavailable','network':'Voice needs a connection','no-speech':'No speech heard — retry','aborted':'Listening stopped'})[error] || 'Microphone error — retry';
}
function createMicrophoneController(Recognition,handlers){
 let session=null;
 function stop(){const old=session;session=null;if(old){clearTimeout(old.timer);try{old.rec.abort();}catch{}}handlers.state(null,false);}
 function toggle(kind){if(session?.kind===kind){stop();return;}stop();if(!Recognition){handlers.error(kind,'unsupported');return;}const current={kind,rec:null,timer:null};session=current;
 try{const r=current.rec=new Recognition();r.continuous=true;r.interimResults=false;r.maxAlternatives=kind==='search'?1:4;r.lang=handlers.language||'en-US';
 r.onstart=()=>{if(session===current)handlers.state(kind,true);};
 r.onresult=e=>{
   for(let i=e.resultIndex||0;session===current&&i<e.results.length;i++){
     const result=e.results[i];
     if(result.isFinal===false||!result[0]?.transcript?.trim())continue;
     const [first,...others]=Array.from(result).slice(0,4).map(x=>x.transcript?.trim()).filter(Boolean);
     const confidence=result[0].confidence;
     // Some engines report 0 when no confidence score is available.
     if(kind!=='search'&&confidence>0&&confidence<0.75)handlers.result(kind,first,others,true);
     else if(others.length)handlers.result(kind,first,others);
     else handlers.result(kind,first);
   }
 };
 r.onerror=e=>{if(session!==current)return;stop();handlers.error(kind,e.error);};
 r.onend=()=>{if(session!==current)return;handlers.state(kind,false);current.timer=setTimeout(()=>{if(session!==current)return;try{r.start();}catch{stop();handlers.error(kind,'audio-capture');}},250);};handlers.state(kind,false);r.start();
 }catch{stop();handlers.error(kind,'audio-capture');}}
 return {toggle,stop};
}
const micButtons={search:['btnVoiceSearch'],jump:['btnVoiceJump'],control:['feVoice','btnVoice2']};
function microphoneState(kind,listening){voiceOn=kind==='control';$('quickExplorer').classList.toggle('mic-active',!!kind&&listening);Object.entries(micButtons).forEach(([key,ids])=>ids.forEach(id=>{const btn=$(id),on=key===kind&&listening;btn.classList.add('mic-toggle');btn.classList.toggle('mic-listening',on);btn.classList.toggle('active',on);btn.setAttribute('aria-pressed',String(key===kind));btn.setAttribute('aria-label',key===kind?'Stop microphone':key==='jump'?'Speak a scripture reference':key==='search'?'Speak Bible search words':'Start voice commands');btn.title=key===kind?(listening?'Listening — click to close microphone':'Opening microphone — click to cancel'):'Click to open microphone';}));}
const speechPrefs=LS.get('cp_speech',{}),speechLocale=$('speechLocale'),speechReview=$('speechReview');
speechLocale.value=speechPrefs.locale||'';
speechReview.checked=speechPrefs.review===true;
const microphones=createMicrophoneController(SR,{
 get language(){return speechLocale.value||navigator.language;},
 state:microphoneState,result:handleSpeech,
 error:(kind,error)=>flash($(micButtons[kind][0]),error==='unsupported'?'Voice unavailable in this browser':error==='language-not-supported'?'Choose another language in Voice control':microphoneError(error))
});
for(const field of [speechLocale,speechReview])field.addEventListener('change',()=>{
 microphones.stop();clearVoiceChoices();
 LS.set('cp_speech',{locale:speechLocale.value,review:speechReview.checked});
});
function toggleMicrophone(kind){microphones.toggle(kind);}
function startVoice(){toggleMicrophone('control');}
function stopVoice(){microphones.stop();}
$('feVoice').addEventListener('click',startVoice);$('btnVoice2').addEventListener('click',startVoice);window.addEventListener('pagehide',stopVoice);microphoneState(null,false);

/* Quick font size / alignment on the current theme — the floating quick-edit
   widget and the ⋯ menu share these */
function activeThemeId(){return live.mode==='normal'&&themes.some(t=>t.id===live.themeId)?live.themeId:currentThemeId;}
function patchTheme(patch) {
  const id=activeThemeId(),t = themeById(id);
  Object.assign(t, patch);
  LS.set(K.themes, themes);
  applyEmphasisColor();pushLive({ themeId:id });
}
function quickFontSize(dir,flashBtn){const t=themeById(activeThemeId());
 if(t.fillScreen!==false){const current=themeNumber(t.fontScale,1,.2,1),scale=Math.max(.2,Math.min(1,Math.round((current+dir*.05)*100)/100));if(scale!==current)patchTheme({fontScale:scale,fillScreen:true});if(flashBtn){flashBtn.title=scale===1?'Maximum fit — fills the available screen':'Live text: '+Math.round(scale*100)+'% of maximum fit';flash(flashBtn,scale===1?'Max fit':Math.round(scale*100)+'%');}return;}
 const size=Math.max(3,Math.min(60,(+t.fontSize||15)+dir*.5));patchTheme({fontSize:size});if(flashBtn)flash(flashBtn,(dir>0?'A+ ':'A− ')+size);
}
function quickCycleAlign(flashBtn) {
  const t = themeById(activeThemeId());
  const nextAlign = t.align === 'left' ? 'center' : 'left';
  patchTheme({ align: nextAlign });
  if (flashBtn) flash(flashBtn, nextAlign === 'left' ? '⬅ Left' : '⬌ Center');
}
$('feSizeUp').addEventListener('click', () => quickFontSize(1, $('feSizeUp')));
$('feSizeDown').addEventListener('click', () => quickFontSize(-1, $('feSizeDown')));
$('feAlign').addEventListener('click', () => quickCycleAlign($('feAlign')));

/* floating quick edit — draggable, closable, toggle from ⋯ menu */
function lsShowFloatEdit(){return LS.get(K.settings,{}).showFloatEdit===true;}
function positionExplorerPanel(){const shell=$('quickExplorer'),panel=$('floatEdit'),r=shell.getBoundingClientRect();panel.style.left=r.left<245?'0':'auto';panel.style.right=r.left<245?'auto':'0';panel.style.top=r.top<310?'76px':'auto';panel.style.bottom=r.top<310?'auto':'76px';}
function applyFloatEdit(){const panel=$('floatEdit'),shell=$('quickExplorer'),on=lsShowFloatEdit();panel.hidden=!on;shell.classList.toggle('is-open',on);$('appExplorer').setAttribute('aria-expanded',String(on));$('btnFloatEditToggle').setAttribute('aria-expanded',String(on));const pos=LS.get(K.settings,{}).explorerPos;if(pos){shell.style.left=Math.max(8,Math.min(window.innerWidth-68,pos.x))+'px';shell.style.top=Math.max(8,Math.min(window.innerHeight-68,pos.y))+'px';shell.style.right='auto';shell.style.bottom='auto';}positionExplorerPanel();}
function toggleExplorer(force){const settings=LS.get(K.settings,{});settings.showFloatEdit=typeof force==='boolean'?force:!lsShowFloatEdit();LS.set(K.settings,settings);applyFloatEdit();}
(function initAppExplorer(){const shell=$('quickExplorer'),button=$('appExplorer');let drag=null,dragged=false;
 button.addEventListener('pointerdown',event=>{if(event.button!==0)return;const r=shell.getBoundingClientRect();drag={x:event.clientX,y:event.clientY,left:r.left,top:r.top};dragged=false;try{button.setPointerCapture(event.pointerId);}catch{}});
 button.addEventListener('pointermove',event=>{if(!drag)return;const dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(Math.abs(dx)+Math.abs(dy)>6)dragged=true;if(!dragged)return;event.preventDefault();shell.style.left=Math.max(8,Math.min(window.innerWidth-68,drag.left+dx))+'px';shell.style.top=Math.max(8,Math.min(window.innerHeight-68,drag.top+dy))+'px';shell.style.right='auto';shell.style.bottom='auto';positionExplorerPanel();});
 function finish(){if(drag&&dragged){const r=shell.getBoundingClientRect();LS.set(K.settings,{...LS.get(K.settings,{}),explorerPos:{x:r.left,y:r.top}});}drag=null;}
 button.addEventListener('pointerup',finish);button.addEventListener('pointercancel',()=>{finish();dragged=false;});
 button.addEventListener('click',()=>{if(dragged){dragged=false;return;}toggleExplorer();});
 $('feClose').addEventListener('click',()=>toggleExplorer(false));$('btnFloatEditToggle').addEventListener('click',()=>toggleExplorer());
 document.addEventListener('pointerdown',event=>{if(lsShowFloatEdit()&&!shell.contains(event.target)&&!event.target.closest?.('#btnFloatEditToggle'))toggleExplorer(false);});
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&lsShowFloatEdit()){toggleExplorer(false);(button.offsetWidth?button:$('btnFloatEditToggle')).focus();}});window.addEventListener('resize',applyFloatEdit);applyFloatEdit();
})();
/* Light / dark operator mode */
function applyOperatorTheme(light) {
  document.body.classList.toggle('light', light);
  const themeButton = $('studioTheme');
  if (themeButton) {
    themeButton.title = light ? 'Switch to dark mode' : 'Switch to light mode';
    themeButton.setAttribute('aria-label', themeButton.title);
    const label = themeButton.querySelector('span');
    if (label) label.textContent = light ? 'Dark' : 'Light';
  }
}
applyOperatorTheme(LS.get(K.settings, {})?.light !== false);
// Operator chrome is local to this device and independent of projection transparency.
const studioSurface = $('studioSurface');
function setStudioSurface(value) {
  const mode = ['solid','glass'].includes(value) ? value : 'system';
  studioSurface.value = mode;
  document.body.classList.toggle('studio-solid', mode === 'solid');
  document.body.classList.toggle('studio-glass', mode === 'glass');
}
if (studioSurface) {
  setStudioSurface(LS.get('cp_operator_surface', 'system'));
  studioSurface.addEventListener('change', () => {
    setStudioSurface(studioSurface.value);
    LS.set('cp_operator_surface', studioSurface.value);
  });
}
$('studioTheme').addEventListener('click', () => {
  const light = !document.body.classList.contains('light');
  applyOperatorTheme(light);
  LS.set(K.settings, { ...LS.get(K.settings, {}), light });
});

/* Strong's numbers — the toggle controls the tap-to-define word numbers
   in the "On the projector" preview (the projector itself always shows
   clean text). */
function strongsOn() { return LS.get(K.settings, {}).strongsOn !== false; }
function refreshStrongsBtn() { $('btnStrongs').textContent = strongsOn() ? 'Numbers ON' : 'Numbers OFF'; }
$('btnStrongs').addEventListener('click', () => {
  const settings = LS.get(K.settings, {});
  settings.strongsOn = !strongsOn();
  LS.set(K.settings, settings);
  refreshStrongsBtn();
  renderVerseDots();   // re-renders the preview with/without numbers
  flash($('btnStrongs'), strongsOn() ? 'Numbers ON ✓' : 'Numbers OFF ✓');
});
refreshStrongsBtn();

/* ---------- licensed versions connected live (Providers) ---------- */
let enaOnline=false,enaCheck=null;
function enaLocal(){return customVersions().find(v=>/^ENA(?:$|[ —])/i.test(v.name)&&v.scope==='Bible');}
function showEnaStatus(message){
  const local=enaLocal();
  $('enaStatus').textContent=local?'Both Testaments · In My versions':enaOnline?'Both Testaments · In Connected versions':message;
  $('checkEna').hidden=!!local||enaOnline;
}
async function checkEnaAccess(){
  if(enaLocal()||enaOnline){showEnaStatus();return;}
  if(navigator.onLine===false){showEnaStatus('Go online to check access or add an authorised file.');return;}
  if(enaCheck)return enaCheck;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  $('checkEna').disabled=true;
  showEnaStatus('Checking access to both Testaments…');
  enaCheck=(async()=>{
    try{
      const response=await fetch(window.KOGGLicensed.endpoint(location)+'?edition=ENA&availability=1',{cache:'no-store',credentials:'omit',signal:controller.signal});
      if(!response.ok)throw Error();
      const result=await response.json();
      if(typeof result.available!=='boolean')throw Error();
      if(result.available){
        enaOnline=true;
        rebuildConnectedOptions();
      }
      showEnaStatus('Awaiting publisher access. ELNT below is the New Testament only.');
    }catch{showEnaStatus('Could not check access. Retry online or add an authorised file.');}
    finally{clearTimeout(timer);$('checkEna').disabled=false;}
  })();
  try{await enaCheck;}finally{enaCheck=null;}
}
$('checkEna').addEventListener('click',checkEnaAccess);
const API_BIBLE_LABELS = { NKJV: 'New King James Version', NASB: 'New American Standard Bible', CSB: 'Christian Standard Bible', AMP: 'Amplified Bible', MSG: 'The Message' };
function apiBibleConfig() { const s = LS.get(K.settings, {}); return { key: s.apiBibleKey || '', versions: (s.apiBibleVersions || []).filter(a=>API_BIBLE_LABELS[a]) }; }
function rebuildConnectedOptions() {
  const group = $('connectedVersionsGroup'),selected=$('translationSelect').value;
  const cfg = apiBibleConfig();
  const rows = [];
  rows.push({ value: 'nlt:NLT', text: 'NLT — New Living Translation (connected, online)' });
  rows.push({ value: 'api:NIV', text: 'NIV — New International Version (connected, online)' });
  if(enaOnline||selected==='api:ENA'||loadedBibleFile==='api:ENA'||(!loadedBibleFile&&savedSettings.currentTranslation==='api:ENA'))rows.push({value:'api:ENA',text:'ENA — Efik Bible (online)'});
  cfg.versions.forEach(abbr => { if (API_BIBLE_LABELS[abbr]) rows.push({ value: 'api:' + abbr, text: `${abbr} — ${API_BIBLE_LABELS[abbr]} (connected, your key)` }); });
  group.hidden = !rows.length;
  group.innerHTML = rows.map(o => `<option value="${o.value}">${esc(o.text)}</option>`).join('');
  if(selected&&[...$('translationSelect').options].some(o=>o.value===selected))$('translationSelect').value=selected;
  renderVersionChips();
}
function saveApiBibleKey(value) {
  const s = LS.get(K.settings, {});
  s.apiBibleKey = String(value || '').trim();
  LS.set(K.settings, s);
}
function saveApiBibleVersions(list) {
  const s = LS.get(K.settings, {});
  s.apiBibleVersions = list.filter(a => API_BIBLE_LABELS[a]);
  LS.set(K.settings, s);
}
function renderLicensedControls() {
  const cfg = apiBibleConfig();
  if ($('apiBibleKey')) $('apiBibleKey').value = cfg.key;
  const box = $('apiBibleChoices');
  if (!box) return;
  box.innerHTML = Object.entries(API_BIBLE_LABELS).map(([abbr, name]) => {
    const on = cfg.versions.includes(abbr);
    return `<label class="hint" style="flex:1"><input type="checkbox" data-licensed="${abbr}" ${on ? 'checked' : ''}> ${abbr} — ${name}</label>`;
  }).join('');
  const status = $('licensedStatus');
  if (status) status.textContent = cfg.versions.length
    ? `${cfg.versions.length} API.Bible version(s) connected: ${cfg.versions.join(', ')}. ${cfg.versions.length >= 3 ? 'That is the Starter-plan maximum.' : 'You can add up to three.'}`
    : 'NLT and NIV connect through KOGG while online—no personal API key needed. Other API.Bible editions use your own approved key. NLT/NIV service plans save references and load the words when presented.';
}
$('btnSaveApiBible')?.addEventListener('click', () => {
  saveApiBibleKey($('apiBibleKey').value);
  renderLicensedControls();
  rebuildConnectedOptions();
  flash($('btnSaveApiBible'), 'Key saved on this device ✓');
});
$('apiBibleChoices')?.addEventListener('change', e => {
  const box = e.target.closest('input[data-licensed]');
  if (!box) return;
  const cfg = apiBibleConfig();
  const list = box.checked ? [...new Set([...cfg.versions, box.dataset.licensed])] : cfg.versions.filter(a => a !== box.dataset.licensed);
  if (list.length > 3) {
    alert('The free API.Bible Starter plan licenses three copyrighted versions at a time. Untick one first, or upgrade with American Bible Society.');
    box.checked = false;
    return;
  }
  saveApiBibleVersions(list);
  renderLicensedControls();
  rebuildConnectedOptions();
});

/* ---------- custom Bible versions — "Add versions" (Sync / Local modes) ---------- */
function customVersions() { return LS.get(K.settings, {}).customVersions || []; }
function rebuildCustomOptions() {
  const list = customVersions();
  const group = $('customVersionsGroup'),selected=$('translationSelect').value;
  group.hidden = !list.length;
  group.innerHTML = list.map(v => `<option value="idb:${v.assetId}">${esc(v.name)}</option>`).join('');
  if(selected&&[...$('translationSelect').options].some(o=>o.value===selected))$('translationSelect').value=selected;
  $('bibleList').innerHTML = list.length
    ? list.map(v => `<div class="ver-row"><span>📗 ${esc(v.name)}</span><button data-delver="${esc(v.assetId)}" class="danger" title="Remove this version from this device">✕</button></div>`).join('')
    : '<span class="dim">No added versions yet.</span>';
  renderVersionChips();
  updateAddVersionsGate();
}
function updateAddVersionsGate() {
  const m = workMode();
  const note = $('addVersionsModeNote');
  if (!note) return;
  if (m === 'base') note.textContent = 'Base includes KJV, BSB, KJV Strong’s and the full Ibibio Bible. More Bibles downloads extra editions only when you choose them; compatible Bible files can also be added locally.';
  else if (m === 'sync') note.textContent = 'Added versions stay on this device (the cloud library keeps songs/themes/plans).';
  else note.textContent = 'Added versions stay on this device.';
  const btn = $('btnAddBible');
  if (btn) { btn.disabled = false; btn.title = 'Add a compatible Bible file on this device'; }
}
const bibleImports=new Set();
async function addCustomBible(data,fallbackName) {
  if(!window.KOGGScripture.bibleData(data))throw Error('Choose a KOGG Bible JSON with 66 canonical book entries and verse lists.');
  const name=String(data.translation||fallbackName).trim().slice(0,40);
  if(bibleImports.has(name)||customVersions().some(version=>version.name===name))throw Error('“'+name+'” is already in My versions.');
  bibleImports.add(name);
  try{
    const assetId='bible-'+uid();
    if(!await window.KOGGAssets?.put(assetId,JSON.stringify(data)))throw Error('Could not save the Bible on this device.');
    const settings=LS.get(K.settings,{});
    settings.customVersions=(settings.customVersions||[]).concat([{name,assetId,scope:data.metadata?.scope||'Bible'}]);
    try{LS.set(K.settings,settings);}catch(error){await window.KOGGAssets.del(assetId);throw error;}
    rebuildCustomOptions();return name;
  }finally{bibleImports.delete(name);}
}
function openBibleImport(){
  $('extraBiblePanel').hidden=true;
  $('bibleImportDialog').showModal();
}
$('openBibleImport').addEventListener('click',openBibleImport);
$('toolsBibleImport').addEventListener('click',openBibleImport);
$('closeBibleImport').addEventListener('click',()=>$('bibleImportDialog').close());
$('bibleFile').addEventListener('change',()=>{
  const files=$('bibleFile').files;
  $('bibleNameRow').hidden=!files.length||files.length===1&&/\.json$/i.test(files[0].name);
  $('bibleImportName').value='';
  $('bibleImportStatus').textContent=files.length>1?files.length+' book files selected. Choose a single edition.':'The file stays on this device.';
});
$('btnAddBible').addEventListener('click', async () => {
  const files=Array.from($('bibleFile').files);
  const status=$('bibleImportStatus');
  if(!files.length){status.textContent='Choose the Bible files first.';return;}
  const controls=[$('btnAddBible'),$('bibleFile'),$('bibleImportName')];
  controls.forEach(c=>c.disabled=true);
  status.textContent='Checking books and chapters…';
  try{
    const data=await window.KOGGBibleImport.read(files,$('bibleImportName').value,window.KOGGBibles);
    const name=await addCustomBible(data,data.translation);
    $('bibleFile').value='';$('bibleImportName').value='';$('bibleNameRow').hidden=true;
    status.textContent=name+' added. Choose it in Scripture → My versions. Live output is unchanged.';
  }catch(error){
    status.textContent=error instanceof SyntaxError?'Choose a readable KOGG Bible JSON file.':error.message;
  }finally{controls.forEach(c=>c.disabled=false);}
});
$('bibleList').addEventListener('click', async e => {
  const b = e.target.closest('button[data-delver]');
  if (!b) return;
  if (!confirm('Remove this version from this device?')) return;
  const id = b.dataset.delver;
  const wasSelected = $('translationSelect').value === 'idb:' + id;
  const s = LS.get(K.settings, {});
  s.customVersions = (s.customVersions || []).filter(v => v.assetId !== id);
  LS.set(K.settings, s);
  try { if (window.KOGGAssets) await window.KOGGAssets.del(id); } catch {}
  rebuildCustomOptions();
  if (wasSelected) {
    $('translationSelect').value = 'data/kjv.json';
    LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { currentTranslation: 'data/kjv.json' }));
    loadBible('data/kjv.json');
  }
});

/* ---------- church logo (Logo screen + countdown) ---------- */
let logoPreviewToken=0,logoUploadToken=0;
function selectedLogoStyle(settings){return ['combination','wordmark','mark','custom'].includes(settings.logoStyle)?settings.logoStyle:(settings.logoId||settings.logoImage?'custom':'combination');}
async function refreshLogoStatus(){const token=++logoPreviewToken,s=LS.get(K.settings,{}),style=selectedLogoStyle(s);$('logoStyle').value=style;$('btnLogoClear').disabled=!(s.logoId||s.logoImage);$('logoStatus').textContent=style==='custom'?'Your uploaded logo is selected.':'KOGG '+style+' selected.';
 ['Combination','Wordmark','Mark'].forEach(name=>$("btnLogo"+name).setAttribute('aria-pressed',String(style===name.toLowerCase())));
 let src=s.logoImage||'';if(style==='custom'&&s.logoId&&window.KOGGAssets){try{src=await window.KOGGAssets.get(s.logoId)||'';}catch{src='';}}if(token!==logoPreviewToken)return;
 $('logoPreview').className='logo-design-preview logo-'+style;
 $('logoPreview').innerHTML=style==='custom'?(src?`<img class="custom-logo-preview" src="${esc(src)}" alt="Your logo">`:'<span>Upload a logo below to use this style.</span>'):`${style!=='wordmark'?'<img class="preset-symbol" src="icons/kogg-symbol-light.svg" alt="">':''}${style!=='mark'?'<div><img class="preset-wordmark" src="icons/kogg-wordmark.svg" alt="KOGG"><span>Presenter</span></div>':''}`;
}
function chooseLogoStyle(style){const settings=LS.get(K.settings,{});if(style==='custom'&&!settings.logoId&&!settings.logoImage){refreshLogoStatus();$('logoStatus').textContent='Upload your logo below first.';return;}logoUploadToken++;settings.logoStyle=style;LS.set(K.settings,settings);markDirty();refreshLogoStatus();pushLive({});}
['Combination','Wordmark','Mark'].forEach(name=>$('btnLogo'+name).addEventListener('click',()=>chooseLogoStyle(name.toLowerCase())));
$('logoStyle').addEventListener('change',()=>chooseLogoStyle($('logoStyle').value));
$('btnCycleLogo').addEventListener('click',()=>{const styles=['combination','wordmark','mark'];chooseLogoStyle(styles[(styles.indexOf(selectedLogoStyle(LS.get(K.settings,{})))+1)%3]);});
$('btnPreviewLogo').addEventListener('click',()=>pushLive({mode:'logo'}));
$('logoFile').addEventListener('change',async()=>{const file=$('logoFile').files[0];if(!file)return;const token=++logoUploadToken;$('logoStatus').textContent='Preparing logo…';try{const data=await readPresentationImage(file,true);if(token!==logoUploadToken)return;const stored=await storeImage(data,'logo');if(token!==logoUploadToken)return;const settings=LS.get(K.settings,{});if(typeof stored==='string'){settings.logoImage=stored;settings.logoId='';}else{settings.logoId=stored.id;settings.logoImage='';}settings.logoName='';settings.logoStyle='custom';LS.set(K.settings,settings);markDirty();pushLive({});refreshLogoStatus();}catch(error){$('logoStatus').textContent=error.message;}finally{$('logoFile').value='';}});
$('btnLogoClear').addEventListener('click',()=>{logoUploadToken++;const settings=LS.get(K.settings,{});settings.logoImage='';settings.logoId='';settings.logoName='';settings.logoStyle='combination';LS.set(K.settings,settings);markDirty();refreshLogoStatus();pushLive({});});
refreshLogoStatus();

/* ---------- bundled traditional hymnary and optional expansion ---------- */
async function addHymnPack(file) {
  const pack=await window.KOGGContent.readPack(file);
  const merged=window.KOGGContent.mergeHymns(songs,pack);
  if(merged.added){songs=merged.songs;LS.set(K.songs,songs);}
  const settings=LS.get(K.settings,{});
  settings.hymnPacks=[...new Set([...(settings.hymnPacks || []),pack.pack])];
  if(pack.pack==='traditional-basic-v1')settings.hymnPackVersion=pack.pack;
  LS.set(K.settings,settings);renderSongList();return merged.added;
}
async function addStarterHymns() {
  try {return await addHymnPack('data/hymns.json');}
  catch(err) {$('hymnPackStatus').textContent='Basic hymnary not saved yet. Reconnect and choose Basic Hymnary to retry.';return 0;}
}
$('btnStarterHymns').addEventListener('click',async()=>{
  $('btnStarterHymns').disabled=true;
  try {const n=await addHymnPack('data/hymns.json');flash($('btnStarterHymns'),n ? `+${n} hymns ✓` : 'Basic hymns already saved');}
  catch(err){$('hymnPackStatus').textContent=err.message;}
  finally{$('btnStarterHymns').disabled=false;}
});
$('btnMoreHymns').addEventListener('click',async()=>{
  const panel=$('extraHymnPacks');panel.hidden=!panel.hidden;if(panel.hidden)return;
  try {
    const response=await fetch('data/content-catalog.json');if(!response.ok)throw new Error('Connect to load the extra hymn catalogue');
    const catalogue=await response.json();
    panel.innerHTML=(catalogue.hymnPacks || []).filter(p=>typeof p.name==='string'&&/^data\/[a-z0-9-]+\.json$/.test(p.file)).map(p=>`<button data-hymn-pack="${esc(p.file)}">Add ${esc(p.name)} (${Number(p.count)||0})</button>`).join('');
    $('hymnPackStatus').textContent='Download a pack once; its added hymns remain available offline.';
  }catch(err){$('hymnPackStatus').textContent=err.message;}
});
$('extraHymnPacks').addEventListener('click',async event=>{
  const button=event.target.closest('button[data-hymn-pack]');if(!button)return;button.disabled=true;
  try{const n=await addHymnPack(button.dataset.hymnPack);$('hymnPackStatus').textContent=n ? `${n} hymns added and saved for offline use.` : 'These hymns are already saved.';}
  catch(err){$('hymnPackStatus').textContent=err.message;}
  finally{button.disabled=false;}
});
function positionExtraBiblePanel(){
 const panel=$('extraBiblePanel');if(panel.hidden)return;
 const anchor=$('btnMoreBibles').getBoundingClientRect(),width=Math.min(380,window.innerWidth-24),below=window.innerHeight-anchor.bottom-20,above=anchor.top-20;
 const upwards=below<180&&above>below,space=Math.max(100,upwards?above:below);
 panel.style.position='fixed';panel.style.width=width+'px';panel.style.minWidth='0';panel.style.maxHeight=Math.min(560,space)+'px';panel.style.right='auto';panel.style.left=Math.max(12,Math.min(window.innerWidth-width-12,anchor.left))+'px';
 panel.style.top=(upwards?Math.max(12,anchor.top-Math.min(panel.scrollHeight||space,space)-8):anchor.bottom+8)+'px';
}
window.addEventListener('resize',positionExtraBiblePanel);
window.addEventListener('scroll',event=>{if(!$('extraBiblePanel').contains?.(event.target))positionExtraBiblePanel();},true);
document.addEventListener('click',event=>{if(!event.target.closest?.('#extraBiblePanel, #btnMoreBibles'))$('extraBiblePanel').hidden=true;});
let extraBibleCatalogue=null,catalogueRequest=null,extraBibleBusy=false,extraBibleRenderToken=0;
function renderFreeEditions(){
  const group=$('freeVersionsGroup'), select=$('translationSelect'), selected=select.value;
  const existing=new Set([...select.options].filter(o=>o.parentElement!==group).map(o=>o.value));
  const bundled=window.KOGGOfflineBibles?.bundled;
  if(bundled)group.label='Also in this app';
  const available=bundled?[...window.KOGGOfflineBibles.entries.values()]:(extraBibleCatalogue?.bibles||[]);
  const editions=navigator.onLine===false&&!bundled?[]:available.filter(b=>!existing.has(b.file));
  group.hidden=!editions.length;
  group.innerHTML=editions.map(b=>'<option value="'+esc(b.file)+'">'+esc(bundled?b.name+" — "+b.short:b.short||b.name)+'</option>').join('');
  select.value=selected;
  renderVersionChips();
}
async function loadFreeEditions(){
  if(!extraBibleCatalogue){
    catalogueRequest ||= fetch('data/content-catalog.json').then(response=>{
      if(!response.ok)throw Error('Connect to load the Bible catalogue');
      return response.json();
    }).then(catalogue=>{
      extraBibleCatalogue={...catalogue,bibles:(catalogue.bibles||[]).filter(b=>typeof b.name==='string'&&/^data\/[a-z0-9-]+\.json$/.test(b.file))};
    }).finally(()=>{catalogueRequest=null;});
    await catalogueRequest;
  }
  renderFreeEditions();
}
function offerFreeEditions(){
  if(navigator.onLine!==false||window.KOGGOfflineBibles?.bundled)loadFreeEditions().catch(()=>{});
  else renderFreeEditions();
}
window.addEventListener('online',offerFreeEditions);
window.addEventListener('offline',renderFreeEditions);
function bibleDownloadStore(){
  let cacheStorage;try{cacheStorage=window.caches;}catch{}
  return window.KOGGBibleDownloads.create({caches:cacheStorage,href:location.href,files:(extraBibleCatalogue?.bibles || []).map(b=>b.file)});
}
function setBibleDownloadBusy(busy){
  extraBibleBusy=busy;
  $('extraBiblePanel').setAttribute('aria-busy',String(busy));
  $('extraBibleProgress').hidden=!busy;
  $('extraBibleButtons').querySelectorAll('button').forEach(button=>button.disabled=busy||button.dataset.bibleRemove===loadedBibleFile);
}
async function renderExtraBibles(){
  if(!extraBibleCatalogue)return;
  const token=++extraBibleRenderToken,status=await bibleDownloadStore().status();
  if(token!==extraBibleRenderToken)return;
  const bundled=window.KOGGOfflineBibles?.bundled;
  const buttons=extraBibleCatalogue.bibles.map(b=>{
    const saved=bundled||status.get(b.file),active=b.file===loadedBibleFile;
    const details=[b.language || b.name,b.bytes ? (b.bytes/1000000).toFixed(1)+' MB' : '',bundled?'In APK':saved===true?'Saved offline':saved===null?'Offline storage unavailable':'Not saved on this device',b.license || ''].filter(Boolean).join(' · ');
    return `<div class="bible-download-item"><button class="bible-menu-row" data-bible-file="${esc(b.file)}" ${extraBibleBusy?'disabled':''}><span class="bible-menu-copy"><b>${esc(b.short || b.name)}</b><small>${esc(details)}</small></span><span class="bible-menu-badge">${saved===true?'Open':'Download ↓'}</span></button>${saved===true&&!bundled?`<button class="bible-download-remove" data-bible-remove="${esc(b.file)}" ${extraBibleBusy||active?'disabled':''} aria-label="Remove ${esc(b.name)} download" title="${active?'Switch to another Bible before removing this download':'Remove from this browser; saved schedules and current projection stay unchanged'}">${active?'In use':'Remove download'}</button>`:''}</div>`;
  }).join('');
  const requested=(extraBibleCatalogue.requestedBibles || []).filter(b=>b.name!=='Efik').map(b=>`<div class="bible-menu-row bible-menu-pending"><span class="bible-menu-copy"><b>${esc(b.name)}</b><small>${esc(b.status || 'Access enquiry pending')}</small></span><span class="bible-menu-badge">${esc(b.badge || 'Pending')}</span></div>`).join('');
  $('extraBibleButtons').innerHTML='<p><a href="community.html?upload=bible" target="_blank" rel="noopener">Upload a Bible to Community ↗</a></p><h3 class="bible-menu-heading">'+(bundled?'Included in the Android app':'Optional Bible downloads')+'</h3><p class="bible-download-note">Open a Bible here or use Offline Bibles to choose your list and default.</p>'+buttons+'<p><a href="landing.html#bible-credits" target="_blank" rel="noopener">Bible sources &amp; licences ↗</a></p><h3 class="bible-menu-heading">Other editions</h3>'+requested;
  positionExtraBiblePanel();
}
$('btnMoreBibles').addEventListener('click',async()=>{
  const panel=$('extraBiblePanel');panel.hidden=!panel.hidden;if(panel.hidden)return;document.body.appendChild(panel);positionExtraBiblePanel();
  $('bibleMenuScroll').scrollTop=0;
  checkEnaAccess();
  try {
    await loadFreeEditions();
    await renderExtraBibles();
    if(!extraBibleBusy)$('extraBibleStatus').textContent='KJV, BSB, KJV Strong’s and Ibibio are included in Base. Extra downloads stay on this device, in any work mode.';
  }catch(err){$('extraBibleStatus').textContent=err.message;}
});
$('extraBiblePanel').addEventListener('click',async event=>{
  if(extraBibleBusy)return;
  const remove=event.target.closest('button[data-bible-remove]');
  if(remove){
    const file=remove.dataset.bibleRemove;if(file===loadedBibleFile)return;
    setBibleDownloadBusy(true);
    try{
      const registration=await navigator.serviceWorker?.getRegistration?.();
      if(registration?.installing||registration?.waiting)throw new Error('An app update is being prepared. Close and reopen KOGG after service, then remove this download.');
      await bibleDownloadStore().remove(file);
      window.KOGGOfflineBibles?.forget(file);
      const settings=LS.get(K.settings,{});settings.downloadedBibles=previouslyOpenedBibles().filter(v=>v.file!==file);LS.set(K.settings,settings);
      rebuildDownloadedOptions();renderVersionChips();
      $('extraBibleStatus').textContent='Download removed from this browser. Your schedules and current output are unchanged.';
    }catch(err){$('extraBibleStatus').textContent=err.message;}
    finally{setBibleDownloadBusy(false);await renderExtraBibles();}
    return;
  }
  const button=event.target.closest('button[data-bible-file]');if(!button)return;
  const reference=live.mode==='normal' ? currentLiveReference() : null;
  const expectedLive=live;
  setBibleDownloadBusy(true);
  $('extraBibleStatus').textContent='Loading Bible… Your current output stays visible while this loads.';
  try{
    if(await loadBible(button.dataset.bibleFile)){
      const displayed=reference && live===expectedLive && await goLiveScripture(reference);
      const cached=window.KOGGOfflineBibles?.bundled||(await bibleDownloadStore().status()).get(button.dataset.bibleFile)===true;
      $('extraBibleStatus').textContent=cached?'Ready. Saved on this browser for offline use.':'Ready to use. Offline saving is not confirmed yet — finish offline setup, then reopen this version while connected.';
      if(bible.metadata?.scope==='NT')$('extraBibleStatus').textContent+=' New Testament only: Matthew–Revelation.'+(!displayed?' Current output kept.':'');
    }else $('extraBibleStatus').textContent='Could not load this version. Reconnect and retry; your current display has been kept.';
  }
  catch(err){$('extraBibleStatus').textContent='Could not complete this download. Reconnect and retry.';}
  finally{setBibleDownloadBusy(false);await renderExtraBibles();}
});

/* Backup / restore */
$('btnExport').addEventListener('click', async () => {
  try {
    const data = { version: 2, exported: new Date().toISOString(), songs, themes, service:service.filter(s=>!s.sessionOnly),
      plans: LS.get(K.plans, {}), mediaAssets:LS.get('cp_media_cloud',{}), settings: LS.get(K.settings, {}), assets: {} };
    delete data.settings.dirtyLibrary;
    delete data.settings.libraryRevision;
    for (const id of window.KOGGLibrary.assetIds(data)) {
      const asset = await window.KOGGAssets?.get(id);
      if (!asset) throw new Error('Missing asset: ' + id + '. Re-add it before making a full backup.');
      data.assets[id] = asset;
    }
    const blob = new Blob([JSON.stringify(window.KOGGLicensed.portable(data), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'kogg-presenter-backup.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (err) { alert('Backup failed: ' + err.message); }
});
$('btnImport').addEventListener('click', () => $('importFile').click());
$('importFile').addEventListener('change', async () => {
  const file = $('importFile').files[0];
  if (!file) return;
  try {
    if (file.size > 80 * 1024 * 1024) throw new Error('Backup exceeds 80 MB');
    const lib = window.KOGGLibrary;
    const d = lib.validate(JSON.parse(await file.text()));
    for (const id of lib.assetIds(d)) {
      if (!d.assets?.[id] && !await window.KOGGAssets?.get(id)) throw new Error('Backup is missing asset ' + id);
    }
    if (!confirm('Restore this backup? Matching songs, themes and named plans will be replaced by the backup versions. The current service and saved settings will also be restored when present.')) return;
    for (const [id, value] of Object.entries(d.assets || {})) {
      if (!await window.KOGGAssets?.put(id, value)) throw new Error('Could not save asset: ' + id);
    }
    const restored = {
      [K.songs]: d.songs ? lib.mergeRecords(songs, d.songs) : songs,
      [K.themes]: d.themes?.length ? lib.mergeRecords(themes, d.themes) : themes,
      [K.service]: d.service || service,
      [K.plans]: Object.assign({}, LS.get(K.plans, {}), d.plans || {}),
      cp_media_cloud:Object.assign({},LS.get('cp_media_cloud',{}),d.mediaAssets||{}),
      [K.settings]: Object.assign({}, LS.get(K.settings, {}), d.settings || {}, { dirtyLibrary: true }),
    };
    const before = Object.fromEntries(Object.keys(restored).map(k => [k, localStorage.getItem(k)]));
    try {
      for (const [key, value] of Object.entries(restored)) localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      for (const [key, value] of Object.entries(before)) { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value); }
      throw err;
    }
    songs = restored[K.songs]; themes = restored[K.themes]; service = restored[K.service];
    currentThemeId = restored[K.settings].currentThemeId || themes[0].id;
    rebuildCustomOptions(); renderSongList(); renderService(); renderPlans(); renderThemesTab();
    refreshLogoStatus(); refreshStrongsBtn(); refreshModeChip(); markDirty();
    const translation = restored[K.settings].currentTranslation;
    if (translation) await loadBible(translation);
    pushLive({});
    alert('Backup restored. Reopen the app to apply all saved layout preferences.');
  } catch (err) { alert('Import failed: ' + err.message); }
  finally { $('importFile').value = ''; }
});

/* ---------- misc ---------- */
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function flash(btn, msg) {
  if (btn === $('quickGo')) {
    const status = $('quickGoStatus');
    clearTimeout(status.timer);
    status.textContent = msg;
    status.timer = setTimeout(() => { status.textContent=''; }, 4000);
    return;
  }
  const old = btn.textContent;
  btn.textContent = msg;
  setTimeout(() => { btn.textContent = old; }, 1200);
}

/* ---------- init ---------- */
window.__koggBoot = false;   // mutation watcher (auto-sync) engages after boot
/* one-time layout migration — old saved sizes predate the balanced default
   layout; clear them once so everyone sees the intended arrangement */
(function migrateLayout() {
  const s = LS.get(K.settings, {});
  if (s.layoutVer !== 'v7') {
    delete s.dockOrder; delete s.dockSizes; delete s.hiddenDocks; delete s.panesLocked;
    s.layoutVer = 'v7';
    dockSizes={};
    LS.set(K.settings, s);
  }
})();
const savedSettings = LS.get(K.settings, {});
rebuildDownloadedOptions();  // optional downloads remain selectable after reopening
offerFreeEditions();
rebuildCustomOptions();      // custom versions must exist in the select before restore
rebuildConnectedOptions();   // licensed connected versions (NLT/NIV managed; other API.Bible editions with your key)
renderLicensedControls();
window.KOGGOfflineBibles?.init({
  current:()=>loadedBibleFile,
  changed:removed=>{
    if(removed.length){
      const settings=LS.get(K.settings,{});
      settings.downloadedBibles=previouslyOpenedBibles().filter(v=>!removed.includes(v.file));
      LS.set(K.settings,settings);
    }
    rebuildDownloadedOptions();
    if(!$('extraBiblePanel').hidden)renderExtraBibles();
  }
});
const startupBible=window.KOGGOfflineBibles?.prefs().defaultFile||savedSettings.currentTranslation;
if (startupBible && [...$('translationSelect').options].some(o => o.value === startupBible)) $('translationSelect').value = startupBible;

/* first run: quietly add the bundled public-domain starter hymns */
(async function seedStarterHymns() {
  if (savedSettings.hymnPackVersion === 'traditional-basic-v1') return;
  const n = await addStarterHymns();
  if (n || songs.length) LS.set(K.settings, Object.assign(LS.get(K.settings, {}), { starterSeeded: true }));
  if (n) refreshSyncBadge();
})();

renderSongList();
renderService();
renderPlans();
renderPreview();
renderMemory();
initDockFit();
fitDockContents();
window.__koggBoot = true;
refreshSyncBadge();
window.KOGGOffline?.start();
window.KOGGBibles.configure({fetchImpl:window.fetch.bind(window),getSettings:()=>LS.get(K.settings,{}),managedNlt:true,managedNiv:true,managedEndpoint:window.KOGGLicensed.endpoint(location)});
loadBible($('translationSelect').value,true);
setVerseMode(savedSettings.verseMode || 'verse');
applyDocks();
initSplitters();
initDockDrag();
refreshLock();
applyFloatPreview();
applyFloatNav();
if (LS.get(K.settings, {}).fpFold) $('fpCollapse').textContent = '▸';
applyFloatEdit();

let authObserved = false;
function startAuthObserver() {
if (authObserved || !window.KOGGSync?.configured) return;
  authObserved = true;
  window.KOGGSync.getClient().then(client => {
  client.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY') $('passwordRecovery').hidden = false;
    if (event === 'SIGNED_OUT') { invalidateCloudWork(); window._koggUser = null; LS.set('cp_cloud_enabled',false);LS.set('cp_account_profile',null);syncUI();refreshModeChip(); }
    if(event==='SIGNED_IN' || event==='TOKEN_REFRESHED')setTimeout(()=>refreshUser(),0);
  });
  if (new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery') $('passwordRecovery').hidden = false;
}).catch(() => { authObserved = false; });
}
if ((cloudEnabled() && navigator.onLine) || new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery') startAuthObserver();
$('btnSavePassword').addEventListener('click', async () => {
  const password = $('recoveryPassword').value;
  if (password.length < 6 || password !== $('recoveryConfirm').value) { $('recoveryStatus').textContent = 'Use at least six characters and enter the same password twice.'; return; }
  $('btnSavePassword').disabled = true;
  try {
    await window.KOGGSync.updatePassword(password);
    $('recoveryPassword').value = ''; $('recoveryConfirm').value = '';
    $('passwordRecovery').hidden = true;
    history.replaceState(null, '', location.pathname + location.search);
    await refreshUser();
    alert('Password updated.');
  } catch (err) { $('recoveryStatus').textContent = 'Password update failed: ' + err.message; }
  finally { $('btnSavePassword').disabled = false; }
});

refreshUser();

// Keep Scripture searches separate from credential forms and prevent accidental navigation.
$('quickJumpForm').addEventListener('submit', event=>event.preventDefault());
$("authForm").addEventListener("submit",event=>event.preventDefault());
$("gateSignin").addEventListener("submit",event=>event.preventDefault());

$("providerKeyForm").addEventListener("submit",event=>{event.preventDefault();$("btnSaveApiBible").click();});
$("recoveryForm").addEventListener("submit",event=>{event.preventDefault();$("btnSavePassword").click();});
openCommunityLink();
