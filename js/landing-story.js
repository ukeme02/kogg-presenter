/* Local homepage examples. These controls never connect to a live service. */
(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const roomProjection = document.getElementById('room-projection');
  const roomWord = document.getElementById('room-word');
  const roomReference = document.getElementById('room-reference');
  const roomAnnouncement = document.getElementById('room-announcement');
  const roomCues = document.querySelectorAll('[data-room-cue]');
  const roomContent = {
    scripture: ['The LORD is my shepherd;\nI shall not want.', 'Psalm 23:1 · KJV'],
    lyrics: ['Amazing grace,\nhow sweet the sound', 'Amazing Grace · Verse 1'],
    slides: ['Welcome to worship.', 'Opening slide']
  };

  function setSelection(choices, selected) {
    choices.forEach(choice => choice.setAttribute('aria-pressed', String(choice === selected)));
  }

  let roomTransition;
  roomCues.forEach(button => button.addEventListener('click', () => {
    const [text, reference] = roomContent[button.dataset.roomCue];
    roomWord.textContent = text;
    roomReference.textContent = reference;
    roomAnnouncement.textContent = `${text.replace('\n', ' ')} ${reference}`;
    setSelection(roomCues, button);
    roomTransition?.cancel();
    if (!reducedMotion.matches) {
      roomTransition = roomProjection.animate([{ opacity: .18 }, { opacity: 1 }], {
        duration: 260,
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

  broadcastLayouts.forEach(button => button.addEventListener('click', () => {
    const layout = button.dataset.broadcastLayout;
    broadcastFrame.dataset.layout = layout;
    broadcastCaption.setAttribute('aria-hidden', String(layout === 'camera'));
    formatStatus.textContent = layoutDescriptions[layout];
    setSelection(broadcastLayouts, button);
  }));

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
