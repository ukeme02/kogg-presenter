/* Local homepage examples. These controls never connect to a live service. */
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.getElementById('room');
  const replay = document.getElementById('room-replay');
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

  if (!reducedMotion.matches) hero.dataset.heroMotion = 'auto';
  replay.hidden = false;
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
      roomTransition = projectionContent.animate([{ opacity: .25 }, { opacity: 1 }], {
        duration: 340,
        easing: 'ease-out'
      });
    }
  }));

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
          { opacity: .65, transform: 'translateY(18px)' },
          { opacity: 1, transform: 'translateY(0)' }
        ], { duration: 570, easing: 'cubic-bezier(.22, .72, .22, 1)' });
      });
    }, { threshold: .18 });
    chapterElements.forEach(element => reveal.observe(element));
  }

  reducedMotion.addEventListener('change', () => {
    if (!reducedMotion.matches) return;
    delete hero.dataset.heroMotion;
    roomTransition?.cancel();
    broadcastTransition?.cancel();
    chapterElements.forEach(element => element.getAnimations?.().forEach(animation => animation.cancel()));
  });

  for (const stage of document.querySelectorAll('[data-pointer-stage]')) {
    let frame = 0;
    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      stage.style.removeProperty('--media-x');
      stage.style.removeProperty('--media-y');
    };
    stage.addEventListener('pointermove', event => {
      if (reducedMotion.matches || event.pointerType !== 'mouse' || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bounds = stage.getBoundingClientRect();
        const horizontal = (event.clientX - bounds.left) / bounds.width - .5;
        const vertical = (event.clientY - bounds.top) / bounds.height - .5;
        stage.style.setProperty('--media-x', `${horizontal * 1.4}%`);
        stage.style.setProperty('--media-y', `${vertical * 1.4}%`);
      });
    });
    stage.addEventListener('pointerleave', reset);
    reducedMotion.addEventListener('change', () => { if (reducedMotion.matches) reset(); });
  }
})();
