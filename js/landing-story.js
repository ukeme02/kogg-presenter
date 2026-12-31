/* Local homepage examples. These controls never connect to a live service. */
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const hoverInput = matchMedia('(any-hover: hover) and (any-pointer: fine)');
  // An explicit preview link can enable hover zoom while the other motion stays reduced.
  if (new URLSearchParams(location.search).get('photo-zoom') === 'on') {
    document.documentElement.dataset.previewPhotoZoom = '';
  }
  const hero = document.getElementById('room');
  const replay = document.getElementById('room-replay');
  const roomImage = document.getElementById('room-image');
  const roomLoader = document.getElementById('room-loader');
  const landscape = document.querySelector('.room-landscape');
  const projector = document.getElementById('room-projector');
  const projectionContent = document.getElementById('projection-content');
  const roomWord = document.getElementById('room-word');
  const roomReference = document.getElementById('room-reference');
  const roomAnnouncement = document.getElementById('room-announcement');
  const roomCues = document.querySelectorAll('[data-room-cue]');
  const broadcastWord = document.getElementById('broadcast-word');
  const broadcastReference = document.getElementById('broadcast-reference');
  const roomContent = {
    scripture: ['The LORD is my shepherd;\nI shall not want.', 'Psalm 23:1 · KJV'],
    lyrics: ['Amazing grace,\nhow sweet the sound', 'Amazing Grace · Verse 1'],
    slides: ['Welcome to worship.', 'Opening slide']
  };

  function fitProjection() {
    // The photo and the screen plane share the same 1536-pixel design width.
    projector.style.setProperty('--projection-scale', landscape.clientWidth / 1536);
  }

  fitProjection();
  if ('ResizeObserver' in window) new ResizeObserver(fitProjection).observe(landscape);
  else window.addEventListener('resize', fitProjection, { passive: true });

  if (!reducedMotion.matches) hero.dataset.heroEntry = '';
  replay.disabled = true;
  replay.hidden = false;
  async function prepareRoom() {
    if (!roomImage.complete) {
      hero.dataset.roomLoading = '';
      roomLoader.hidden = false;
      await new Promise(resolve => {
        roomImage.addEventListener('load', resolve, { once: true });
        roomImage.addEventListener('error', resolve, { once: true });
      });
    }
    if (roomImage.naturalWidth) await roomImage.decode?.().catch(() => {});
    delete hero.dataset.roomLoading;
    roomLoader.hidden = true;
    if (!roomImage.naturalWidth) {
      hero.dataset.roomUnavailable = '';
      replay.hidden = true;
      return;
    }
    replay.disabled = false;
    if (!reducedMotion.matches) hero.dataset.heroMotion = 'auto';
  }
  prepareRoom();

  replay.addEventListener('click', () => {
    delete hero.dataset.heroMotion;
    // Commit the style reset so the same CSS animations can play again.
    void landscape.offsetWidth;
    hero.dataset.heroMotion = 'replay';
  });

  function setSelection(choices, selected) {
    choices.forEach(choice => choice.setAttribute('aria-pressed', String(choice === selected)));
  }

  let roomTransition;
  roomCues.forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed') === 'true') return;
    const [text, reference] = roomContent[button.dataset.roomCue];
    roomWord.textContent = text;
    roomReference.textContent = reference;
    roomAnnouncement.textContent = text.replace('\n', ' ') + ' ' + reference;
    setSelection(roomCues, button);
    stageCue(button.dataset.roomCue);
    takeCue();
    roomTransition?.cancel();
    if (!reducedMotion.matches && projectionContent.animate) {
      roomTransition = projectionContent.animate([
        { opacity: .25, transform: 'translateY(12px)' },
        { opacity: 1, transform: 'none' }
      ], {
        duration: 340,
        easing: 'ease-out'
      });
    }
  }));

  // A local rehearsal. The demo has no control connection to the operator.
  const demoSlides = [roomContent.scripture, roomContent.lyrics, roomContent.slides];
  const demoDecks = document.querySelectorAll('[data-demo-deck]');
  const demoLabel = document.getElementById('demo-label');
  const demoWords = document.getElementById('demo-words');
  const blank = document.getElementById('demo-blank');
  let slide = 0;
  let blanked = false;
  function previewSlide(step) {
    slide = (slide + demoSlides.length + step) % demoSlides.length;
    if (step) blanked = false;
    setSelection(demoDecks, demoDecks[slide]);
    const [text, label] = demoSlides[slide];
    demoWords.textContent = blanked ? '' : text;
    demoLabel.textContent = blanked ? 'Screen blanked' : label;
    blank.textContent = blanked ? 'Resume' : 'Blank';
  }
  demoDecks.forEach(button => button.addEventListener('click', () => {
    blanked = false;
    previewSlide(Number(button.dataset.demoDeck) - slide);
  }));
  document.getElementById('demo-prev').addEventListener('click', () => previewSlide(-1));
  document.getElementById('demo-next').addEventListener('click', () => previewSlide(1));
  blank.addEventListener('click', () => { blanked = !blanked; previewSlide(0); });
  previewSlide(0);

  // Keep the staged cue separate from the stream. Blank conceals the last
  // take and Resume restores it, even if a different cue is being prepared.
  const byId = id => document.getElementById(id);
  const dockDecks = document.querySelectorAll('[data-dock-deck]');
  const dockSamples = {
    scripture: [roomContent.scripture,
      ['Let every thing that hath breath praise the LORD. Praise ye the LORD.', 'Psalm 150:6 · KJV'],
      ['We love him, because he first loved us.', '1 John 4:19 · KJV']],
    lyrics: [roomContent.lyrics,
      ['That saved a wretch like me', 'Amazing Grace · Verse 1'],
      ['I once was lost, but now am found', 'Amazing Grace · Verse 1']],
    slides: [roomContent.slides,
      ['Prayer meeting · Wednesday, 6 pm', 'This week'],
      ['See you next Sunday.', 'Closing slide']]
  };
  const broadcastLayouts = document.querySelectorAll('[data-broadcast-layout]');
  const broadcastFrame = byId('broadcast-frame');
  const broadcastCaption = byId('broadcast-caption');
  const camera = document.querySelector('[data-broadcast-layout="camera"]');
  let previewDeck = 'scripture';
  let position = 0;
  let shape = 'lower';
  let cameraOnly = false;
  let broadcastTransition;

  function cue() { return dockSamples[previewDeck][position]; }
  function stageCue(deck, index = 0) {
    previewDeck = deck;
    const count = dockSamples[deck].length;
    position = (index + count) % count;
    setSelection(dockDecks, document.querySelector('[data-dock-deck="' + deck + '"]'));
    const [words, title] = cue();
    byId('dock-words').textContent = words.replace('\n', ' ');
    byId('dock-title').textContent = title;
    byId('dock-count').textContent = (position + 1) + ' / ' + count;
  }
  function showBroadcast(animate = true) {
    const previous = broadcastFrame.dataset.layout;
    const layout = cameraOnly ? 'camera' : shape;
    const clear = byId('dock-surface').value === 'clear';
    broadcastTransition?.cancel();
    broadcastFrame.dataset.layout = layout;
    broadcastFrame.dataset.surface = clear ? 'clear' : 'solid';
    broadcastCaption.setAttribute('aria-hidden', String(cameraOnly));
    camera.textContent = cameraOnly ? 'Resume' : 'Blank';
    for (const button of broadcastLayouts) {
      const selected = button === camera ? cameraOnly : button.dataset.broadcastLayout === shape;
      button.setAttribute('aria-pressed', String(selected));
    }
    byId('format-status').textContent = cameraOnly ? 'Camera only · Resume to restore the last cue' :
      [broadcastReference.textContent, shape === 'full' ? 'Full screen' : 'Lower third', clear ? 'Clear' : 'Solid'].join(' · ');
    if (!animate || cameraOnly || reducedMotion.matches) return;
    broadcastTransition = broadcastCaption.animate?.([
      { opacity: .25, transform: previous === 'full' ? 'scale(.97)' : 'translateY(10px)' },
      { opacity: 1, transform: 'none' }
    ], { duration: 330, easing: 'cubic-bezier(.22,.72,.22,1)' });
  }
  function takeCue() {
    const [words, title] = cue();
    broadcastWord.textContent = words.replace('\n', ' ');
    broadcastReference.textContent = title;
    cameraOnly = false;
    showBroadcast();
  }
  dockDecks.forEach(button => button.addEventListener('click', () => stageCue(button.dataset.dockDeck)));
  byId('dock-back').addEventListener('click', () => stageCue(previewDeck, position - 1));
  byId('dock-next').addEventListener('click', () => stageCue(previewDeck, position + 1));
  byId('dock-take').addEventListener('click', takeCue);
  byId('dock-surface').addEventListener('change', () => showBroadcast());
  broadcastLayouts.forEach(button => button.addEventListener('click', () => {
    if (button === camera) cameraOnly = !cameraOnly;
    else shape = button.dataset.broadcastLayout;
    showBroadcast();
  }));
  stageCue('scripture');
  showBroadcast(false);

  // These are short, fixed examples. No operator state, media or permissions.
  const examples = document.querySelectorAll('[data-studio]');
  const studio = document.querySelector('.studio-stage');
  examples.forEach(button => button.addEventListener('click', () => {
    const selected = button.dataset.studio;
    studio.dataset.feature = selected;
    setSelection(examples, button);
    for (const item of examples) {
      const feature = item.dataset.studio;
      byId(feature + '-tools').hidden = byId(feature + '-sample').hidden = selected !== feature;
    }
  }));

  function updateReference() {
    const sample = byId('reference-sample');
    const size = byId('ref-size').value;
    byId('ref-size-value').value = size + '%';
    sample.style.setProperty('--ref-height', size);
    sample.dataset.position = byId('ref-place').value;
    sample.style.setProperty('--ref-color', byId('ref-ink').value);
    sample.style.setProperty('--version-color', byId('ref-version').value);
  }
  function updateTag() {
    const size = byId('tag-size').value;
    byId('tag-size-value').value = size + '%';
    byId('tag-sample').style.setProperty('--tag-factor', Number(size) / 100);
    byId('tag-sample').dataset.position = byId('tag-place').value;
  }
  byId('reference-tools').addEventListener('input', updateReference);
  byId('tag-tools').addEventListener('input', updateTag);
  updateReference();
  updateTag();

  const verse = ['Amazing grace, how sweet the sound', 'That saved a wretch like me',
    'I once was lost, but now am found', 'Was blind, but now I see.'];
  let songPage = 0;
  function renderSong(page) {
    const limit = Number(byId('song-lines').value);
    const total = Math.ceil(verse.length / limit);
    songPage = page % total;
    byId('song-sample').querySelector('strong').textContent =
      verse.slice(songPage * limit, (songPage + 1) * limit).join('\n');
    byId('song-page').textContent = 'Slide ' + (songPage + 1) + ' of ' + total;
    byId('song-next').disabled = total === 1;
  }
  byId('song-lines').addEventListener('change', () => renderSong(0));
  byId('song-next').addEventListener('click', () => renderSong(songPage + 1));
  renderSong(0);

  const chapterElements = document.querySelectorAll('[data-chapter-reveal]');
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver((entries, observer) => {
      entries.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        observer.unobserve(target);
        if (reducedMotion.matches) return;
        target.animate?.([
          { opacity: .5, transform: 'translateY(25px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 640, easing: 'cubic-bezier(.22, .72, .22, 1)' });
      });
    }, { threshold: .18 });
    chapterElements.forEach(element => reveal.observe(element));
  }

  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    delete hero.dataset.heroMotion;
    delete hero.dataset.heroEntry;
    roomTransition?.cancel();
    broadcastTransition?.cancel();
    chapterElements.forEach(element => element.getAnimations?.().forEach(animation => animation.cancel()));
  });

  for (const stage of document.querySelectorAll('[data-depth-stage]')) {
    let frame = 0;
    let pointer;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete stage.dataset.pointed;
      stage.style.removeProperty('--pointer-x');
      stage.style.removeProperty('--pointer-y');
    };
    stage.addEventListener('pointermove', event => {
      if (!hoverInput.matches || reducedMotion.matches || event.pointerType !== 'mouse') return;
      pointer = event;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bounds = stage.getBoundingClientRect();
        const horizontal = Math.max(-1, Math.min(1, 2 * (pointer.clientX - bounds.left) / bounds.width - 1));
        const vertical = Math.max(-1, Math.min(1, 2 * (pointer.clientY - bounds.top) / bounds.height - 1));
        stage.style.setProperty('--pointer-x', horizontal.toFixed(3));
        stage.style.setProperty('--pointer-y', vertical.toFixed(3));
        stage.dataset.pointed = '';
      });
    }, { passive: true });
    stage.addEventListener('pointerleave', reset);
    stage.addEventListener('pointercancel', reset);
    reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) reset(); });
    hoverInput.addEventListener('change', () => { if (!hoverInput.matches) reset(); });
  }
})();

(() => {
  const viewer = document.getElementById('shot-viewer');
  if (!viewer) return;
  const content = viewer.querySelector('.shot-content');
  const image = content.querySelector('img');
  const zoom = document.getElementById('shot-zoom');
  function setZoom(on) {
    viewer.toggleAttribute('data-zoom', on);
    zoom.setAttribute('aria-pressed', String(on));
    zoom.textContent = on ? 'Fit screen' : 'Zoom in';
    content.scrollTo(0, 0);
  }
  for (const button of document.querySelectorAll('[data-shot]')) {
    button.addEventListener('click', () => {
      const shot = button.querySelector('img');
      if (!viewer.showModal) { window.open(shot.src, '_blank', 'noopener'); return; }
      document.getElementById('shot-title').textContent = button.dataset.shot;
      viewer.toggleAttribute('data-phone', button.classList.contains('remote-shot'));
      viewer.style.setProperty('--shot-width', shot.getAttribute('width') + 'px');
      image.alt = shot.alt;
      image.src = shot.src;
      setZoom(false);
      viewer.showModal();
    });
  }
  zoom.addEventListener('click', () => setZoom(!viewer.hasAttribute('data-zoom')));
  document.getElementById('shot-close').addEventListener('click', () => viewer.close());
  viewer.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
})();

/* A reference on Output can open the exact edition without taking over the projection. */
(()=>{
  function revealCredit(){
    if(!['#bible-credits','#credit-nlt','#credit-niv','#credit-ena'].includes(location.hash))return;
    document.getElementById('bible-credits').open=true;
    document.getElementById(location.hash.slice(1)).scrollIntoView({behavior:'instant'});
  }
  window.addEventListener('hashchange',revealCredit);
  window.addEventListener('load',revealCredit);
  revealCredit();
})();

// All feature groups remain readable without scripting.
(() => {
  const section = document.querySelector('.feature-index');
  if (!section) return;
  const search = section.querySelector('.feature-search');
  const field = search.querySelector('input');
  const clear = search.querySelector('button');
  const groups = [...section.querySelectorAll('article')];
  function update() {
    const query = field.value.toLowerCase().trim().split(/\s+/);
    let count = 0;
    for (const card of groups) {
      const text = card.textContent.toLowerCase();
      card.hidden = !query.every(term => text.includes(term));
      if (!card.hidden) count++;
    }
    clear.hidden = !field.value;
    search.querySelector('[role="status"]').textContent = count
      ? count + (count === 1 ? ' category' : ' categories') : 'No matches. Try another word.';
  }
  field.addEventListener('input', update);
  clear.addEventListener('click', () => { field.value = ''; update(); field.focus(); });
  search.hidden = false;
  update();
})();

// Use packaged screenshots. Leave video and subtitle requests until a visitor presses Play.
(() => {
 const panel = document.getElementById('android');
 if (!panel) return;
 const screen = document.getElementById('pocket-screen');
 const rear = panel.querySelector('.pocket-rear img');
 const choices = document.getElementById('pocket-choices');
 const buttons = [...choices.querySelectorAll('button')];
 const description = document.getElementById('pocket-copy');
 const screens = {
  verse: [screen.alt, description.textContent],
  edit: ['Editing Amazing Grace while Psalm 23 stays on screen', 'Find saved lyrics offline or search online. Fix a line and save a copy while the current verse stays on screen.'],
  studio: ['Full Presenter in Local mode with eight decks along the bottom', 'Swipe along the decks or tap the grid to see all eight. Use More for display controls and support. Local mode saves work on the phone.']
 };
 const reduced = matchMedia('(prefers-reduced-motion: reduce)');
 let sequence = 0;
 for (const button of buttons) button.addEventListener('click', async () => {
  const key = button.dataset.screen;
  const ticket = ++sequence;
  if (button.getAttribute('aria-pressed') === 'true') return;
  const image = new Image();
  image.src = 'images/landing/android-' + key + '.webp';
  try { await image.decode(); }
  catch {
   if (ticket === sequence) description.textContent = 'This screen could not load. Check your connection and try again.';
   return;
  }
  if (ticket !== sequence) return;
  for (const pick of buttons) pick.setAttribute('aria-pressed', String(button === pick));
  screen.src = image.src;
  rear.src = 'images/landing/android-' + (key === 'studio' ? 'verse' : 'studio') + '.webp';
  [screen.alt, description.textContent] = screens[key];
  if (!reduced.matches && screen.animate) {
   screen.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'translateY(0)'}],{duration:250});
  }
 });
 choices.hidden = false;
 const film = document.getElementById('pocket-film');
 const watch = document.getElementById('pocket-watch');
 const video = film.querySelector('video');
 const captions = video.querySelector('track');
 if (!film.showModal || !video.canPlayType('video/mp4')) return;
 let opener = watch;
 for (const link of [watch, document.getElementById('android-play')]) link.addEventListener('click', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  event.preventDefault();
  opener = link;
  film.showModal();
  if (!video.hasAttribute('src')) {
   video.poster = 'images/landing/android-poster.webp';
   captions.src = captions.dataset.url;
   video.src = watch.href;
  }
  video.play().catch(() => { /* Native controls stay available if playback needs a second tap. */ });
 });
 film.querySelector('button').addEventListener('click', () => film.close());
 film.addEventListener('click', event => { if (event.target === film) film.close(); });
 film.addEventListener('close', () => {
  video.pause();
  video.currentTime = 0;
  opener.focus({preventScroll:true});
 });
})();
