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
    broadcastWord.textContent = text.replace('\n', ' ');
    broadcastReference.textContent = reference;
    roomAnnouncement.textContent = `${broadcastWord.textContent} ${reference}`;
    setSelection(roomCues, button);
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

  const broadcastLayouts = document.querySelectorAll('[data-broadcast-layout]');
  const broadcastFrame = document.getElementById('broadcast-frame');
  const broadcastCaption = document.getElementById('broadcast-caption');
  const formatStatus = document.getElementById('format-status');
  const layoutDescriptions = {
    lower: 'The words sit over the camera feed.',
    full: 'The words fill the broadcast frame.',
    camera: 'The camera feed appears on its own.'
  };

  let broadcastTransition;
  broadcastLayouts.forEach(button => button.addEventListener('click', () => {
    const layout = button.dataset.broadcastLayout;
    const previousLayout = broadcastFrame.dataset.layout;
    if (layout === previousLayout) return;
    const animate = !reducedMotion.matches && broadcastCaption.animate;
    const before = animate ? broadcastCaption.getBoundingClientRect() : null;
    broadcastTransition?.cancel();
    broadcastFrame.dataset.layout = layout;
    broadcastCaption.setAttribute('aria-hidden', String(layout === 'camera'));
    formatStatus.textContent = layoutDescriptions[layout];
    setSelection(broadcastLayouts, button);
    if (!animate || layout === 'camera') return;

    const after = broadcastCaption.getBoundingClientRect();
    const start = previousLayout === 'camera'
      ? { opacity: .15, transform: 'translateY(12px)' }
      : {
          opacity: .55,
          transform: `translate(${before.left - after.left}px, ${before.top - after.top}px) scale(${before.width / after.width}, ${before.height / after.height})`
        };
    broadcastTransition = broadcastCaption.animate([start, { opacity: 1, transform: 'none' }], {
      duration: 420,
      easing: 'cubic-bezier(.22, .72, .22, 1)'
    });
  }));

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
    if(!['#bible-credits','#credit-nlt','#credit-niv'].includes(location.hash))return;
    document.getElementById('bible-credits').open=true;
    document.getElementById(location.hash.slice(1)).scrollIntoView({behavior:'instant'});
  }
  window.addEventListener('hashchange',revealCredit);
  window.addEventListener('load',revealCredit);
  revealCredit();
})();
