/* The landing preview has its own state and only loads the KJV on demand. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const reference = $('previewReference'), song = $('previewSong'), status = $('previewStatus');
  const screen = $('previewScreen'), slide = $('previewSlide'), previous = $('previewPrevious'), next = $('previewNext');
  const modes = [...document.querySelectorAll('[data-preview-mode]')];
  const sampleSong = '[Verse 1]\nAmazing grace, how sweet the sound\nThat saved a wretch like me\n\n[Verse 2]\n’Twas grace that taught my heart to fear\nAnd grace my fears relieved';
  const sampleBooks = [
    { index: 18, name: 'Psalms', chapters: { 23: {
      1: 'The LORD is my shepherd; I shall not want.',
      2: 'He maketh me to lie down in green pastures: he leadeth me beside the still waters.',
      3: 'He restoreth my soul: he leadeth me in the paths of righteousness for his name’s sake.'
    } } },
    { index: 42, name: 'John', chapters: { 3: {
      16: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
      17: 'For God sent not his Son into the world to condemn the world; but that the world through him might be saved.'
    } } }
  ];
  const aliases = { ps: 'psalms', psa: 'psalms', psalm: 'psalms', jn: 'john', jhn: 'john' };
  const normalize = name => name.toLowerCase().replace(/[.\s]/g, '');
  const label = (book, ch, from, to) => `${book === 'Psalms' ? 'Psalm' : book} ${ch}:${from}${to > from ? '–' + to : ''}`;
  let bible, bibleRequest, mode = 'scripture', reading = false, version = 0, lyricIndex = 0, animation;
  let lyricSlides = KOGGLyrics.slides({ title: 'Amazing Grace', lyrics: sampleSong });
  let passage = { r: { bookIdx: 18, ch: 23, vFrom: 1, vTo: 1 }, text: sampleBooks[0].chapters[23][1], label: 'Psalm 23:1' };
  song.value = sampleSong;

  function parse(input) {
    const match = input.trim().match(/^([1-3]?\s*[a-z.]+(?:\s+[a-z.]+)*)\s*(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/i);
    if (!match) return null;
    const key = normalize(match[1]), ch = Number(match[2]), vFrom = Number(match[3]), vTo = Number(match[4] || match[3]);
    return ch && vFrom && vTo >= vFrom ? { book: Object.hasOwn(aliases, key) ? aliases[key] : key, ch, vFrom, vTo } : null;
  }

  function getSample(book, ch, vFrom, vTo) {
    const chapter = book?.chapters[ch];
    if (!chapter) return null;
    const lines = [];
    for (let verse = vFrom; verse <= vTo; verse++) {
      if (!chapter[verse]) return null;
      lines.push(chapter[verse]);
    }
    return { r: { bookIdx: book.index, ch, vFrom, vTo }, label: label(book.name, ch, vFrom, vTo), text: lines.join(' ') };
  }

  function getPassage(r) {
    const book = bible.books[r.bookIdx], chapter = book?.chapters[r.ch - 1];
    if (!chapter || r.vTo > chapter.length) return null;
    return { r, label: label(book.name, r.ch, r.vFrom, r.vTo), text: chapter.slice(r.vFrom - 1, r.vTo).join(' ') };
  }

  function findBook(key) {
    const names = bible.books.map(book => normalize(book.name));
    const exact = names.indexOf(key);
    if (exact !== -1 || key.length < 2) return exact;
    const matches = names.map((name, index) => name.startsWith(key) ? index : -1).filter(index => index !== -1);
    return matches.length === 1 ? matches[0] : -1;
  }

  function loadBible() {
    if (!bibleRequest) {
      bibleRequest = fetch('data/kjv.json').then(async response => {
        if (!response.ok) throw Error('Bible unavailable');
        const data = await response.json();
        if (!KOGGScripture.bibleData(data)) throw Error('Invalid Bible data');
        bible = data;
      }).catch(error => { bibleRequest = null; throw error; });
    }
    return bibleRequest;
  }

  function message(text) {
    status.textContent = text;
    status.hidden = !text;
  }

  function updateButtons() {
    if (mode === 'lyrics') {
      previous.disabled = lyricIndex === 0;
      next.disabled = lyricIndex >= lyricSlides.length - 1;
      return;
    }
    const r = passage.r;
    previous.disabled = reading || r.bookIdx === 0 && r.ch === 1 && r.vFrom === 1;
    next.disabled = reading || (!!bible && !KOGGScripture.adjacent(bible.books, r, 1));
  }

  function render() {
    const selected = mode === 'scripture' ? passage : lyricSlides[lyricIndex];
    $('previewText').textContent = selected.text;
    $('previewLabel').textContent = mode === 'scripture' ? `${selected.label} · KJV` : `${selected.label} · ${lyricIndex + 1} / ${lyricSlides.length}`;
    slide.scrollTop = 0;
    if (slide.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      animation?.cancel();
      animation = slide.animate([{ opacity: .55 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
    }
    updateButtons();
  }

  async function showScripture(resolve) {
    const request = ++version;
    try {
      let result = resolve();
      if (!result && !bible) {
        reading = true;
        updateButtons();
        message('Loading KJV…');
        await loadBible();
        result = resolve();
      }
      if (request !== version) return;
      if (!result) { message('Try a valid reference such as John 3:16.'); return; }
      passage = result;
      reference.value = result.label;
      message('');
      render();
    } catch {
      if (request === version) message('KJV could not load. Try Psalm 23:1 or John 3:16.');
    } finally {
      if (request === version) { reading = false; updateButtons(); }
    }
  }

  function move(direction) {
    if (mode === 'lyrics') { lyricIndex += direction; render(); return; }
    const r = passage.r;
    showScripture(() => {
      if (bible) {
        const adjacent = KOGGScripture.adjacent(bible.books, r, direction);
        return adjacent && getPassage(adjacent);
      }
      const book = sampleBooks.find(item => item.index === r.bookIdx);
      const verse = direction > 0 ? r.vTo + 1 : r.vFrom - 1;
      return getSample(book, r.ch, verse, verse);
    });
  }

  $('previewScripture').addEventListener('submit', event => {
    event.preventDefault();
    const input = parse(reference.value);
    if (!input) {
      version++;
      reading = false;
      updateButtons();
      message('Enter a Bible reference such as John 3:16.');
      return;
    }
    showScripture(() => {
      const { book, ch, vFrom, vTo } = input;
      if (bible) return getPassage({ bookIdx: findBook(book), ch, vFrom, vTo });
      return getSample(sampleBooks.find(item => normalize(item.name) === book), ch, vFrom, vTo);
    });
  });

  $('previewLyrics').addEventListener('submit', event => {
    event.preventDefault();
    const title = song.value === sampleSong ? 'Amazing Grace' : 'Your lyrics';
    const slides = KOGGLyrics.slides({ title, lyrics: song.value });
    if (!slides.length) { message('Paste lyrics first. Use a blank line to start another slide.'); return; }
    lyricSlides = slides;
    lyricIndex = 0;
    message('');
    render();
  });

  modes.forEach(button => button.addEventListener('click', () => {
    const selected = button.dataset.previewMode;
    if (mode === selected) return;
    mode = selected;
    version++;
    reading = false;
    modes.forEach(option => option.setAttribute('aria-pressed', String(option === button)));
    $('previewScripture').hidden = mode !== 'scripture';
    $('previewLyrics').hidden = mode !== 'lyrics';
    message('');
    render();
  }));
  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  $('previewLayout').addEventListener('click', event => {
    const lower = screen.classList.toggle('is-lower');
    event.currentTarget.setAttribute('aria-pressed', String(lower));
  });
  document.querySelector('.preview-modes').hidden = false;
  $('previewControls').hidden = false;
})();
