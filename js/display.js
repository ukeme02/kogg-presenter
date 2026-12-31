/* KOGG Presenter — output/display logic */
'use strict';

const $ = id => document.getElementById(id);
const screenEl = $('screen');
const textEl = $('slideText');
const contentEl = $('slideContent');
const labelEl = $('slideLabel');
const displayOptions = new URLSearchParams(location.search);
const DESIGN_PREVIEW = displayOptions.has('preview') && window.parent!==window;
const EMBEDDED = DESIGN_PREVIEW || displayOptions.has('obsconnect');
const OVERLAY = displayOptions.has('overlay'); // OBS transparent mode
const BROADCAST = displayOptions.get('feed')==='broadcast';
const OVERLAYS_ONLY = OVERLAY && displayOptions.get('layers')==='overlays';
if (!EMBEDDED && displayOptions.get('capture') === 'kogg-audio') {
  document.documentElement.classList.add('kogg-audio-capture');
  document.title = 'KOGG Presenter — Transparent output';
}
let publishedThemes=null;
// OBS browser sources may share the operator's origin with a projector.
// They must never compete for its screen, lock, or fullscreen permission.
const OBS_OUTPUT = OVERLAY || displayOptions.has('obsconnect') || displayOptions.has('obs') ||
  displayOptions.get('capture')==='kogg-audio' || !!window.obsstudio;
const PROJECTOR = !EMBEDDED && !OBS_OUTPUT && !displayOptions.has('native');
let licenseExpiryTimer=null;
const usageReporter=DESIGN_PREVIEW?null:window.KOGGLicensed?.create({storage:localStorage,fetch:window.fetch.bind(window),url:window.KOGGLicensed.endpoint(location),crypto:window.crypto,locks:navigator.locks});
usageReporter?.flush();
window.addEventListener('online',()=>usageReporter?.flush());

function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function plain(s) { return String(s).replace(/\[(?:G|H)\d{1,5}]/g, '').replace(/ {2,}/g, ' '); }

function themeById(themes, id) { return themes.find(t => t.id === id) || themes[0]; }
function getThemes() {
  if(publishedThemes)return publishedThemes;
  try { const t = JSON.parse(localStorage.getItem('cp_themes')); if (t && t.length) return t; } catch {}
  return [{ id: 't1', name: 'Black', bg: '#000000', bgImage: '', textColor: '#fff', font: "'Nunito Sans Expanded', Georgia, serif", fontSize: 15, fillScreen:true, margin:4, lineHeight:1.18, weight: '700' }];
}
function getLive() {
  if(EMBEDDED)return window.KOGGOBSState?.live||{mode:"blank",slides:[],index:0,outputLayout:'full-transparent'};
  try { return JSON.parse(localStorage.getItem('cp_live')) || { mode: 'blank', slides: [], index: 0 }; }
  catch { return { mode: 'logo', slides: [], index: 0 }; }
}
function getSettings() {
  if(EMBEDDED)return window.KOGGOBSState?.settings||{};
  try { return JSON.parse(localStorage.getItem('cp_settings')) || {}; }
  catch { return {}; }
}

/* Big images (church logo, theme backgrounds) live in IndexedDB via js/idb.js;
   the theme/settings keys only carry an asset id. Cache + re-apply when resolved. */
const bgCache = new Map();   // assetId -> dataURL
function themeBgUrl(t) {
  if (t.bgImageId) {
    if (bgCache.has(t.bgImageId)) return bgCache.get(t.bgImageId);
    preloadBg(t.bgImageId);
    return '';
  }
  return t.bgImage;
}
async function preloadBg(id) {
  if (!window.KOGGAssets || bgCache.has(id)) return;
  let v;try{v=await window.KOGGAssets.get(id);}catch{return;}
  if (v) {
    bgCache.set(id, v);
    render(getLive());
  }
}

function displayNumber(value,fallback,min,max){const n=Number(value);return value!==undefined&&value!==null&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;}
function themeBackground(t){const src=themeBgUrl(t),dim=displayNumber(t.dim,0,0,100)/100,shade=`linear-gradient(rgba(0,0,0,${dim}),rgba(0,0,0,${dim}))`;
 return src?`${shade},url("${src}") center/${t.imageFit==='contain'?'contain':'cover'} no-repeat ${t.bg?.startsWith('#')?t.bg:'#000'}`:`${shade},${t.bg?.startsWith('#')?`linear-gradient(${t.bg},${t.bg})`:t.bg||'#000'}`;
}
function outputLayout(state){
  // An OBS blank removes the entire source. The projector keeps its blackout.
  if(OVERLAYS_ONLY||state.mode==='blank'&&OBS_OUTPUT)return 'full-transparent';
  return window.KOGGStream?.displayLayout(state,{broadcast:BROADCAST,overlay:OVERLAY})
    || (OVERLAY?'full-transparent':'full-background');
}
function applyTheme(state,clear=OVERLAY) {
  const t = themeById(getThemes(), state.themeId);
  if (clear) {
    screenEl.style.background = 'transparent';   // OBS composites over video
  } else {
    screenEl.style.background=themeBackground(t);
  }
  screenEl.style.color = t.textColor;
  screenEl.style.setProperty?.('--kogg-hl', /^#[0-9a-fA-F]{6}$/.test(t.hlColor || '') ? t.hlColor : '#ffd83d');   // word-emphasis colour, default yellow
  textEl.style.fontFamily = t.font;
  labelEl.style.fontFamily = t.font;
  textEl.style.fontSize = t.fontSize + 'vh';
  textEl.style.textAlign = t.align || 'center';
  textEl.style.fontWeight = t.weight || '700';
  textEl.style.lineHeight=displayNumber(t.lineHeight,1.18,1,2);
  textEl.style.letterSpacing=displayNumber(t.spacing,0,0,.15)+'em';
  textEl.style.padding=`4vh ${displayNumber(t.margin,4,2,18)}vw`;
  textEl.style.alignItems=t.vertical==='top'?'flex-start':t.vertical==='bottom'?'flex-end':'center';
  textEl.style.textShadow=t.shadow===false?'none':'0 2px 10px rgba(0,0,0,.55)';
  labelEl.style.fontSize=displayNumber(t.labelSize,3,1.5,5)+'vh';
  labelEl.style.visibility=t.showLabel===false?'hidden':'visible';
  return t;
}

function fitText(enlargeScripture = false, fillScreen = true, scale = 1, minimum = 8) {
  if (textEl.style.display === 'none') return;
  const style=getComputedStyle(textEl);
  const base = parseFloat(style.fontSize) || 24;
  // All content maximizes the usable area by default; manual mode keeps its ceiling.
  const availableHeight=textEl.clientHeight-(parseFloat(style.paddingTop)||0)-(parseFloat(style.paddingBottom)||0);
  const availableWidth=textEl.clientWidth-(parseFloat(style.paddingLeft)||0)-(parseFloat(style.paddingRight)||0);
  const maximum=fillScreen?Math.max(base,availableHeight):base;
  let low = 1, high = Math.max(minimum, maximum);
  const fits = () => contentEl.scrollHeight <= availableHeight + .5 && contentEl.scrollWidth <= availableWidth + 1;
  // Preserve whole words. Allow emergency breaks only for oversized tokens at small sizes.
  if(contentEl.style){
    contentEl.style.overflowWrap='normal';
    textEl.style.fontSize=Math.min(maximum,Math.max(minimum,availableHeight*.06))+'px';
    if(contentEl.scrollWidth>availableWidth+1)contentEl.style.overflowWrap='anywhere';
  }
  for (let i = 0; i < 12; i++) {
    const size = (low + high) / 2;
    textEl.style.fontSize = size + 'px';
    if (fits()) low = size; else high = size;
  }
  textEl.style.fontSize = (low * (Number.isFinite(Number(scale))?Math.max(.2,Math.min(1,Number(scale))):1)) + 'px';
}

function render(state) {
  if(typeof countdownState!=='undefined')countdownState.current=state.mode==='countdown'?state:null;
  if(typeof window!=='undefined'&&window.KOGGLicensed){
    clearTimeout(licenseExpiryTimer);
    const slide=state.slides?.[state.index];
    if(window.KOGGLicensed.edition(slide?.scriptureRef?.translation)){
      if(!window.KOGGLicensed.current(slide))state={...state,mode:'blank',slides:[]};
      else if(state.mode==='normal')licenseExpiryTimer=setTimeout(()=>render(state),Math.min(2147483647,Math.max(1,slide.license.expiresAt-Date.now()+50)));
    }
  }
  const broadcast=typeof BROADCAST!=='undefined'&&BROADCAST;
  if(typeof window!=='undefined'&&window.KOGGStream?.route)state=window.KOGGStream.route(state,broadcast);
  const layout=outputLayout(state),lower=layout.startsWith('lower-'),clear=layout!=='full-background';
  const lowerSettings=typeof window!=='undefined'&&window.KOGGStream?.lowerThirdSettings(state.lowerThirdSettings);
  if(typeof document!=='undefined'){
    document.body.classList.toggle('reference-above',false);
    document.body.classList.toggle('broadcast-lower',layout==='broadcast-lower');
    document.body.classList.toggle('output-lower',lower);
    document.body.classList.toggle('output-lower-background',layout==='lower-background');
    document.body.classList.toggle('output-lower-transparent',layout==='lower-transparent');
    document.documentElement.classList.toggle('output-clear',clear);
    document.body.classList.toggle('output-clear',clear);
    document.documentElement.classList.toggle('overlay',OVERLAY&&clear);
    document.body.classList.toggle('overlay',OVERLAY&&clear);
    if(lowerSettings){
      const p=window.KOGGStream.panel(lowerSettings,layout);
      const root=document.documentElement.style;
      for(const [name,value] of Object.entries({
        x:p.left+'vw',w:p.width+'vw',color:lowerSettings.panelColor,ink:p.ink,
        accent:lowerSettings.accent,alpha:p.alpha,fill:p.background,
      }))root?.setProperty?.('--panel-'+name,String(value));
      document.body.setAttribute?.('data-panel',lowerSettings.design);
      document.body.setAttribute?.('data-edge',lowerSettings.edge);
      contentEl.style.whiteSpace=lowerSettings.wrap==='flow'?'normal':'pre-wrap';
      contentEl.style.textWrap=lowerSettings.wrap==='balance'?'balance':'wrap';
      document.documentElement.style?.setProperty?.('--lower-slide-inset',lowerSettings.slideInset+'vh');
      document.documentElement.style?.setProperty?.('--lower-tag-inset',lowerSettings.tagInset+'vh');
      document.documentElement.style?.setProperty?.('--lower-slide-scale',String(lowerSettings.slideScale/100));
      document.documentElement.style?.setProperty?.('--lower-slide-opacity',String(lowerSettings.slideOpacity/100));
      document.documentElement.style?.setProperty?.('--lower-tag-opacity',String(lowerSettings.tagOpacity/100));
    }
  }
  renderNotesAlert(state.mode === 'blank' ? null : state.alert);
  const placed=renderLowerThird(state.mode === 'blank' ? null : state.lowerThird,lowerSettings);
  const shared=(lower||layout==='broadcast-lower')&&placed
    ?window.KOGGStream.fitPanel(lowerSettings,placed,window.innerWidth):null;
  if(typeof document!=='undefined')document.documentElement.classList.toggle('side-by-side',shared!=null);
  if(shared!=null)document.documentElement.style.setProperty('--panel-x',shared+'vw');
  const blankOn = state.mode === 'blank' && !clear;
  $('countdown').classList.toggle('on', state.mode === 'countdown' && !OVERLAY);
  renderLogo(state);
  $('blankScreen').classList.toggle('on', blankOn);
  const mediaOn=typeof window!=='undefined'&&window.KOGGMediaDisplay?.render(state,{overlaysOnly:OVERLAYS_ONLY})||false;
  const showSlide = !mediaOn && !OVERLAYS_ONLY && state.mode === 'normal' && state.slides.length > 0;
  const credit=typeof document!=='undefined'&&document.getElementById('scriptureCredit');
  const activeSlide=state.slides?.[state.index];
  const licence=activeSlide?.license;
  const edition=licence&&window.KOGGLicensed?.edition(activeSlide.scriptureRef?.translation);
  if(credit){
    // Managed editions use the linked translation in the reference line (API.Bible §7).
    // Preserve the supplied notice for any other license with different requirements.
    credit.hidden=!showSlide||!licence||!!edition||!!state.strongsShowing;
    credit.textContent=credit.hidden?'':licence.copyright;
  }
  const card = !OVERLAYS_ONLY && state.mode === 'normal' && state.strongsShowing && state.strongsCard ? state.strongsCard : null;
  if(typeof document!=='undefined')document.body.classList.toggle('output-slide',showSlide&&!card);
  if(typeof document!=='undefined')document.body.classList.toggle('output-definition',!!card);
  $('strongsCard').classList.toggle('on', !!card);
  textEl.style.display = showSlide && !card ? '' : 'none';
  labelEl.style.display = showSlide && !card ? '' : 'none';
  if (state.mode === 'normal' && !mediaOn) {
    const t = applyTheme(state,clear);
    if (card) {
      renderStrongsCard(card, t);   // the projector shows the word meaning — the verse stays queued
    } else {
      const slide = state.slides[state.index] || { text: '', label: '' };
      contentEl.innerHTML = renderSlideText(slide, state);
      if(lowerSettings&&lowerSettings.align!=='theme')textEl.style.textAlign=lowerSettings.align;
      labelEl.style.textAlign=lowerSettings?.align==='theme'?'':lowerSettings?.align||'';
      if(slide.bullets)textEl.style.textAlign='left';   // always clean text — numbers live only in the operator preview
      labelEl.style.translate='';
      const band=lower||layout==='broadcast-lower';
      const lowerScale=band?(lowerSettings?.slideScale??100)/100:1;
      if(lowerSettings){
        const caption=window.KOGGStream.caption(state,slide,t,lowerSettings,band);
        const showCaption=caption.visible||!!edition;
        const above=caption.above&&showSlide&&showCaption;
        document.body.classList.toggle('reference-above',above);
        labelEl.style.color=caption.color||'';
        labelEl.style.fontWeight=caption.weight?String(caption.weight):'';
        if(caption.align)labelEl.style.textAlign=caption.align;
        labelEl.textContent=plain(caption.text);
        if(edition){
          const link=document.createElement('a');
          link.href=window.KOGGLicensed.creditUrl(edition,location);
          link.target='_blank';link.rel='noopener noreferrer';
          link.title=edition+' Bible credits';
          link.textContent=edition;
          if(caption.versionColor)link.style.color=caption.versionColor;
          labelEl.replaceChildren(caption.visible&&slide.label?plain(slide.label)+' • ':'',link);
        }else if(caption.scripture&&caption.version&&caption.versionColor){
          const code=document.createElement('span');
          code.style.color=caption.versionColor;code.textContent=plain(caption.version);
          labelEl.replaceChildren(slide.label?plain(slide.label)+' • ':'',code);
        }
        labelEl.classList.toggle('scripture-reference',caption.scripture);
        labelEl.style.display=showSlide&&showCaption?'':'none';
        labelEl.style.visibility=showCaption?'visible':'hidden';
        labelEl.style.fontSize=(caption.visible?caption.size:2)+'vh';

        // The full-screen verse already has 4vh of bottom padding. Let a larger
        // reference use that margin while the verse keeps its original fit area.
        const fixedSlot=caption.scripture&&!band;
        const slot=caption.base*1.25;
        if(showCaption){
          const maxHeight=window.innerHeight*(fixedSlot?Math.min(8,slot+3.5):8)/100;
          if(labelEl.offsetHeight>maxHeight){
            // Find the largest size that fits after wrapping, including translation names.
            let low=0.5,high=caption.size;
            for(let i=0;i<9;i++){
              const size=(low+high)/2;
              labelEl.style.fontSize=size+'vh';
              if(labelEl.offsetHeight<=maxHeight)low=size;else high=size;
            }
            labelEl.style.fontSize=low+'vh';
          }
          if(caption.scripture){
            const ink=getComputedStyle(labelEl).color?.match(/\d+/g);
            const dark=ink&&(+ink[0]*.21+ink[1]*.72+ink[2]*.07)<130;
            labelEl.style.setProperty?.('--reference-edge',dark?'#ffffffb3':'#000000b8');
          }
        }
        const root=document.documentElement.style;
        const space=fixedSlot?slot+'vh':(labelEl.offsetHeight||0)+'px';
        root?.setProperty?.('--lower-label-space',showCaption?'calc('+space+' + 0.5vh)':'0px');
        root?.setProperty?.('--lower-credit-space',credit&&!credit.hidden?`calc(${credit.offsetHeight || 0}px + 0.8vh)`:'0px');
      }else labelEl.textContent=plain(slide.label||'');
      textEl.style.fontSize = t.fontSize * lowerScale + 'vh';
      fitText(false,t.fillScreen!==false,displayNumber(t.fontScale,1,.2,1),Math.max(2,8*lowerScale));
      // Aim for the 5% projector safe area. Preserve the verse and any live graphics.
      if(!band&&showSlide&&labelEl.style.display!=='none'&&labelEl.classList.contains?.('scripture-reference')){
        const label=labelEl.getBoundingClientRect();
        const above=document.body.classList.contains('reference-above'),verse=contentEl.getBoundingClientRect();
        const gap=above?verse.top-label.bottom:label.top-verse.bottom;
        const lift=Math.min(above?window.innerHeight*.05-label.top:label.bottom-window.innerHeight*.95,gap-window.innerHeight*.008);
        if(lift>0)labelEl.style.translate='0 '+(above?lift:-lift)+'px';
      }
    }
  } else if (!OVERLAY) {
    applyBackdrops(state,clear);
  }
  if(typeof usageReporter!=='undefined')usageReporter?.view(showSlide&&!card?state:{mode:'blank'});
}


/* word highlight — the operator drags over words in the preview; the matching
   verse (label ends "…:<verse>") gets those words marked, live, on screen. */
function renderSlideText(slide, state) {
  const hlKey = state.notesKey || state.lyricsKey;   // Notes and Lyrics emphasis share one mechanism
  if(hlKey){const hl=state.textHighlight,active=hl&&hl.key===hlKey&&hl.index===state.index&&hl.text===slide.text;let word=0;const annotate=line=>plain(line).split(/(\s+)/).map(token=>{if(!token.trim())return esc(token);word++;return active&&word>=hl.from&&word<=hl.to?'<mark class="whl">'+esc(token)+'</mark>':esc(token);}).join('');return slide.bullets?'<ul class="notes-bullet-list">'+slide.text.split('\n').filter(line=>line.trim()).map(line=>'<li>'+annotate(line.replace(/^•\s*/,''))+'</li>').join('')+'</ul>':annotate(slide.text);}
  if(slide.bullets)return '<ul class="notes-bullet-list">'+plain(slide.text).split('\n').filter(line=>line.trim()).map(line=>'<li>'+esc(line.replace(/^•\s*/,''))+'</li>').join('')+'</ul>';
  const words = plain(slide.text).trim().split(/([\r\n]+)/).flatMap(part => /^[\r\n]+$/.test(part) ? [part] : part.split(/[^\S\r\n]+/).filter(Boolean));
  let hl = null;
  if (state.highlight) {
    const m = /:(\d+)$/.exec(slide.label || '');
    if (m && +m[1] === state.highlight.v) hl = state.highlight;
  }
  let wordIndex = 0;
  return words.map(w => {
    if (/^[\r\n]+$/.test(w)) return w;
    wordIndex++;
    return hl && wordIndex >= hl.wFrom && wordIndex <= hl.wTo ? `<mark class="whl">${esc(w)}</mark>` : esc(w);
  }).join(' ').replace(/ *\n */g, '\n');
}

/* Strong's word card — shown when the operator taps a word number in the
   "On the projector" preview. Styled with the live theme. */
function renderStrongsCard(card,t) {
  const box=$('strongsCard');
  box.style.color=t.textColor;
  box.style.fontFamily=t.font;
  const pages=window.KOGGStream.strongsPages(card);
  const page=pages[card.page]||pages[0];
  const heading=[card.sn,card.lang,card.translit].filter(Boolean).join(' · ');
  const reference=[card.ref,pages.length>1?(pages.indexOf(page)+1)+' / '+pages.length:''].filter(Boolean).join('  ·  ');
  box.innerHTML='<div class="sc-top"><bdi>'+esc(heading)+'</bdi><bdi class="sc-word">'+esc(card.word||'')+'</bdi></div>'+
    '<div class="sc-def">'+esc(page)+'</div><div class="sc-ref">'+esc(reference)+'</div>';
  // Fit each line independently. A long transliteration must not shrink the meaning.
  const head=box.querySelector('.sc-top'),meaning=box.querySelector('.sc-def'),ref=box.querySelector('.sc-ref');
  const height=box.clientHeight-parseFloat(getComputedStyle(box).paddingTop)-parseFloat(getComputedStyle(box).paddingBottom);
  const fit=(el,ceiling,limit)=>{
    let lo=1,hi=ceiling;
    for(let i=0;i<10;i++){
      const mid=(lo+hi)/2;el.style.fontSize=mid+'px';
      if(el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=limit+.5)lo=mid;else hi=mid;
    }
    el.style.fontSize=lo+'px';
  };
  fit(head,window.innerHeight*.056,height*.2);
  fit(ref,window.innerHeight*.036,height*.13);
  fit(meaning,Math.min(window.innerHeight*.135,height*.42),height-head.offsetHeight-ref.offsetHeight-2);
}

/* church logo screen — custom logo image if the operator uploaded one */
let logoToken = 0;
async function renderLogo(state) {
 const token=++logoToken,on=state.mode==='logo'&&!OVERLAY;$('logoScreen').classList.toggle('on',on);if(!on)return;
 const s=getSettings();let style=['combination','wordmark','mark','custom'].includes(s.logoStyle)?s.logoStyle:(s.logoId||s.logoImage?'custom':'combination'),src='';
 const img=$('logoImg'),svg=$('logoSvg'),name=$('logoName');img.hidden=true;svg.hidden=true;name.hidden=true;
 if(style==='custom'){try{if(s.logoId&&window.KOGGAssets)src=await window.KOGGAssets.get(s.logoId)||'';}catch{}if(!src&&s.logoImage)src=s.logoImage;if(!src)style='combination';}
 if(token!==logoToken)return;
 $('logoScreen').className='on logo-'+style;
 if(src){img.src=src;img.hidden=false;name.textContent=s.logoName||'';name.hidden=!s.logoName;}
 else{svg.hidden=style==='wordmark';name.hidden=style==='mark';name.innerHTML='<span class="output-kogg-wordmark" role="img" aria-label="KOGG"></span><span class="output-presenter">Presenter</span>';}
 const tagline=$('logoTagline');if(tagline)tagline.hidden=style==='custom'||style==='mark';
}

function renderNotesAlert(alert){
 const el=$('notesAlert'),track=$('notesAlertTrack');if(!el||!track)return;
 const on=!!(alert?.on&&typeof alert.text==='string'&&alert.text.trim());el.hidden=!on;document.body.classList.toggle('has-notes-alert',on);
 if(!on)return;
 const text=alert.text.slice(0,2000),moving=alert.motion!=='static';
 const markup='<span>'+esc(text)+'</span>'+(moving?'<span aria-hidden="true">'+esc(text)+'</span>':'');
 // Keep the track node and animation alive when scripture/lyrics change below it.
 if(track.innerHTML!==markup)track.innerHTML=markup;
 track.classList.toggle('alert-moving',moving);track.style.animationDuration=Math.max(15,Math.min(90,Number(alert.duration)||30))+'s';
 if(track.style){
   track.style.fontSize='';
   if(!moving&&track.scrollHeight>track.clientHeight){
     let lo=1,hi=parseFloat(getComputedStyle(track).fontSize);
     for(let i=0;i<9;i++){
       const mid=(lo+hi)/2;track.style.fontSize=mid+'px';
       if(track.scrollHeight>track.clientHeight)hi=mid;else lo=mid;
     }
     track.style.fontSize=lo+'px';
   }
 }
 if(el.offsetHeight)document.documentElement?.style?.setProperty('--notes-alert-height',el.offsetHeight+'px');
}

function renderLowerThird(lt,settings) {
  const on = !!(lt && lt.on && (lt.l1 || lt.l2));
  const el = $('lowerThird');
  const entering=el.classList.contains?.('lt-hidden')!==false;
  el.classList.toggle('lt-hidden', !on);
  document.documentElement.classList.toggle('has-live-tag',on);
  const edge=settings?.tagEdge||'bottom';
  document.documentElement.classList.toggle('live-tag-top',on&&edge==='top');
  if (on) {
    let placement;
    const look=window.KOGGStream?.look(lt);
    if(look){for(const k of ['style','position','size'])el.setAttribute('data-'+k,look[k]);el.style.setProperty('--lt-accent',look.accent);}
    el.setAttribute('data-edge',edge);
    $('ltLine1').textContent = lt.l1 || '';
    $('ltLine2').textContent = lt.l2 || '';
    $('ltLine2').style.display = lt.l2 ? '' : 'none';
    const box=$('ltBox');
    if(box?.dataset&&look&&window.KOGGStream.placeTag){
      const root=document.documentElement;
      const alert=document.body.classList.contains('has-notes-alert')?parseFloat(getComputedStyle(root).getPropertyValue('--notes-alert-height'))||0:0;
      placement=window.KOGGStream.placeTag(box,look,settings,window.innerWidth,window.innerHeight,alert);
      root.classList.toggle('live-tag-top',placement.atTop);
      root.style.setProperty('--live-tag-clearance',placement.clearance+'px');
    }else if(el.offsetHeight){
      const clearance=el.offsetHeight+(parseFloat(getComputedStyle(el)[edge])||0)+window.innerHeight*.025;
      document.documentElement.style.setProperty('--live-tag-clearance',clearance+'px');
    }
    if(entering&&!DESIGN_PREVIEW){el.classList.remove('lt-animate');void el.offsetWidth;el.classList.add('lt-animate');}
    return placement;
  }
}

function applyBackdrops(state,clear=OVERLAY) {
  const t = themeById(getThemes(), state.themeId);
  if (OVERLAY) return;
  if(state.mode==='countdown'||state.mode==='logo'){const el=$(state.mode==='logo'?'logoScreen':'countdown');el.style.background=clear?'transparent':themeBackground(t);el.style.color=state.mode==='logo'?'#f3f7ff':t.textColor;}
}

/* countdown ticker */
const countdownState={current:null};
let lastSec = -1;
setInterval(() => {
  const state = countdownState.current;
  if (!state) return;
  const remain = Math.max(0, Math.floor(((state.until || 0) - Date.now()) / 1000));
  if (remain !== lastSec) {
    lastSec = remain;
    const m = String(Math.floor(remain / 60)).padStart(2, '0');
    const s = String(remain % 60).padStart(2, '0');
    $('countdownTime').textContent = `${m}:${s}`;
  }
  $('clock').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}, 500);

/* sync */
// Storage events and BroadcastChannel race. Accept the first copy, and
// never let a slower copy replace a newer slide or undo Blank.
const deliveries=new Map();
function receiveCue(state){
  const d=state?.delivery;
  if(typeof d?.run==='string'&&Number.isSafeInteger(d.sequence)){
    if((deliveries.get(d.run)||0)>=d.sequence)return;
    if(deliveries.size>=16&&!deliveries.has(d.run))deliveries.delete(deliveries.keys().next().value);
    deliveries.set(d.run,d.sequence);
  }
  render(state);
}
const channel = (!EMBEDDED && 'BroadcastChannel' in window) ? new BroadcastChannel('kogg-presenter') : null;
if (channel) {
  channel.onmessage = e => {
    if(e.data?.type==='themes-update'){if(Array.isArray(e.data.themes)&&e.data.themes.length){publishedThemes=e.data.themes;render(getLive());}return;}
    if (e.data && e.data.type) return;   // messages from other displays, not state
    receiveCue(e.data);
  };
}
window.addEventListener('storage', e => {if(EMBEDDED)return;if(e.key==='cp_themes'){try{const value=JSON.parse(e.newValue);if(Array.isArray(value)&&value.length)publishedThemes=value;}catch{}}if(e.key==='cp_live')receiveCue(getLive());else if(e.key==='cp_themes')render(getLive());});

// The operator owns popup placement. A standalone output can manage itself.
let duplicateOutput = false;
let outputScreensDetails = null, outputScreensHooked = false;
let standaloneHome = null, standaloneTarget = null, standalonePlacement = '';
const managedOutput = !!window.opener;
function chooseStandaloneScreen() {
  if (!outputScreensDetails) return null;
  const screens = outputScreensDetails.screens;
  const same = (a,b) => a && b && a.left === b.left && a.top === b.top;
  const existing = screens.find(s => same(s, standaloneTarget));
  if (screens.length < 2) { standaloneTarget = null; standalonePlacement = ''; return null; }
  standaloneTarget = existing
    || screens.find(s => !same(s, standaloneHome) && s.isInternal === false)   // prefer an external display
    || screens.find(s => !same(s, standaloneHome)) || null;
  return standaloneTarget;
}
async function placeStandaloneOutput() {
  const target = chooseStandaloneScreen();
  if (!target) return;
  const key = [target.left,target.top,target.width,target.height].join(':');
  if (key === standalonePlacement) return;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    window.moveTo(target.left,target.top);
    window.resizeTo(target.width,target.height);
    standalonePlacement = key;
  } catch {}
}
async function hookOutputScreens() {
  if (outputScreensHooked || !PROJECTOR || managedOutput || !('getScreenDetails' in window)) return;
  try {
    outputScreensDetails = await window.getScreenDetails();
    const current = outputScreensDetails.currentScreen;
    standaloneHome = {left:current.left,top:current.top};
    // A standalone output already on a secondary screen should stay there.
    if (current.isPrimary === false) standaloneTarget = {left:current.left,top:current.top};
    outputScreensHooked = true;
    outputScreensDetails.addEventListener('screenschange', placeStandaloneOutput);
    outputScreensDetails.screens.forEach(screen => screen.addEventListener?.('change', placeStandaloneOutput));
    await placeStandaloneOutput();
  } catch {}
}
let fullscreenRequested=false, fullscreenPending=false;
async function enterOutputFullscreen() {
  if (!PROJECTOR || document.fullscreenElement || fullscreenPending) return;
  if (duplicateOutput) {fullscreenRequested=true;return;}
  fullscreenRequested=false;
  fullscreenPending=true;
  try { await document.documentElement.requestFullscreen(); }
  catch { reportOutputFullscreen(); }
  finally { fullscreenPending=false; }
}
if (PROJECTOR) document.addEventListener('click', async event => {
  if(event?.target?.closest?.('#slideLabel a'))return;
  if (document.fullscreenElement || duplicateOutput) return;
  // Calling during a click allows the browser to ask for screen permission.
  if (!managedOutput) await hookOutputScreens();
  const target = !managedOutput && chooseStandaloneScreen();
  try { await document.documentElement.requestFullscreen(target ? {screen:target} : undefined); } catch {}
  void requestOutputWakeLock();
});
// Reuse an existing grant on a directly opened display, without an unsolicited prompt.
if (PROJECTOR && !managedOutput && navigator.permissions?.query) {
  navigator.permissions.query({name:'window-management'}).then(permission => {
    if (permission.state === 'granted') void hookOutputScreens();
  }).catch(() => {});
}

if (OVERLAY) { document.documentElement.classList.add('overlay'); document.body.classList.add('overlay'); }
render(getLive());

window.addEventListener('resize', () => render(getLive()));
if(DESIGN_PREVIEW)window.renderLayoutPreview=(live,theme)=>{
  publishedThemes=[theme];
  window.KOGGOBSState={live};
  render(live);
  const root=document.documentElement,box=$('ltBox');
  if(!root.classList.contains('has-live-tag'))return null;
  const inset=document.body.classList.contains('has-notes-alert')?$('notesAlert').offsetHeight:0;
  return {x:box.offsetLeft,y:box.offsetTop,w:box.offsetWidth,h:box.offsetHeight,
    dx:innerWidth-box.offsetWidth,dy:innerHeight-inset-box.offsetHeight,
    side:root.classList.contains('side-by-side')};
};

// Tell the operator this document actually loaded, including when its screen is intentionally blank.
if (channel) channel.postMessage({type:'display-ready'});
try { window.opener?.postMessage({type:'display-ready'}, location.origin); } catch {}
window.addEventListener('message', event => {
  if (event.origin !== location.origin || event.source !== window.opener) return;
  if (event.data?.type === 'output-state') render(event.data.live);
  if (event.data?.type === 'output-fullscreen') void enterOutputFullscreen();
});

/* Report fullscreen changes so the operator console can warn when the output
   dropped out of fullscreen (e.g. after Esc) before the congregation notices. */
function reportOutputFullscreen() {
  const message = { type: 'output-fullscreen-state', fullscreen: !!document.fullscreenElement };
  try { window.opener?.postMessage(message, location.origin); } catch {}
}
document.addEventListener('fullscreenchange', reportOutputFullscreen);

/* Keep the projector screen awake during a service (Screen Wake Lock API —
   Chrome/Edge/Android; silently skipped where unsupported). */
let outputWakeLock = null;
async function requestOutputWakeLock() {
  if (!PROJECTOR || outputWakeLock || duplicateOutput || !navigator.wakeLock) return;
  try {
    outputWakeLock = await navigator.wakeLock.request('screen');
    outputWakeLock.addEventListener?.('release', () => { outputWakeLock = null; });
  } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !outputWakeLock) void requestOutputWakeLock();
});

// Web Locks arbitrate across presenter tabs without timer-based leader races.
if (PROJECTOR && navigator.locks?.request) {
  // Extra output windows opened by the operator carry ?out=<n> and claim their own
  // lock, so several screens can mirror the operator without counting as duplicates.
  const outputId = String(new URLSearchParams(location.search).get('out') || '').match(/^[1-9][0-9]{0,3}$/)?.[0] || '';
  const outputLock = 'kogg-presentation-output' + (outputId ? '-' + outputId : '');
  duplicateOutput = true;
  screenEl.style.visibility = 'hidden';
  navigator.locks.request(outputLock,{ifAvailable:true},async lock => {
    if (!lock) {
      duplicateOutput = true;
      try { window.opener?.postMessage({type:'output-duplicate'},location.origin); } catch {}
      const notice=document.createElement('p');
      notice.textContent='KOGG Output is already open. Return to the existing output window. You can close this duplicate tab.';
      notice.style.cssText='color:#fff;background:#111827;padding:24px;font:18px sans-serif;position:fixed;inset:0;margin:0;z-index:100';
      document.body.appendChild(notice);
      if (window.opener) window.close();
      return;
    }
    duplicateOutput = false;
    screenEl.style.visibility = 'visible';
    render(getLive());
    void requestOutputWakeLock();
    // Succeeds automatically only where browser permission/settings allow it.
    if (fullscreenRequested||(window.opener&&!displayOptions.has('managed')&&!displayOptions.has('windowed'))) void enterOutputFullscreen();
    await new Promise(resolve=>window.addEventListener('pagehide',()=>{screenEl.style.visibility='hidden';resolve();},{once:true}));
  }).catch(()=>{duplicateOutput=false;screenEl.style.visibility='visible';});
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
}

// Background/OBS windows may throttle animation frames; fit immediately on render
// and once again when the bundled projection font finishes loading.
document.fonts?.ready?.then(()=>render(getLive())).catch(()=>{});
document.fonts?.addEventListener?.('loadingdone',()=>render(getLive()));
