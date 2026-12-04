const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const kjv = require('../data/kjv.json');
const script = fs.readFileSync('js/landing-preview.js', 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));

function boot(fetchBible = async () => ({ ok: true, json: async () => kjv })) {
  const nodes = new Map();
  let requests = 0;
  function node(id) {
    if (nodes.has(id)) return nodes.get(id);
    const events = {}, attributes = {}, classes = new Set();
    const element = {
      value: '', attributes,
      setAttribute(name, value) { attributes[name] = value; },
      addEventListener(name, fn) { events[name] = fn; },
      fire(name) { events[name]({ currentTarget: this, preventDefault() {} }); },
      classList: { toggle(name) { if (classes.delete(name)) return false; classes.add(name); return true; }, contains: name => classes.has(name) }
    };
    nodes.set(id, element);
    return element;
  }
  const modes = ['scripture', 'lyrics'].map(mode => Object.assign(node(mode), { dataset: { previewMode: mode } }));
  vm.runInNewContext(script, {
    document: { getElementById: node, querySelector: node, querySelectorAll: () => modes },
    KOGGScripture: require('../js/scripture-tools.js'), KOGGLyrics: require('../js/lyrics.js'),
    fetch: url => { assert.equal(url, 'data/kjv.json'); requests++; return fetchBible(); }
  });
  return { node, requests: () => requests };
}

test('home preview changes real sample passages instantly and fetches KJV only once when needed', async () => {
  const { node, requests } = boot();
  node('previewNext').fire('click');
  assert.equal(node('previewLabel').textContent, 'Psalm 23:2 · KJV');
  assert.equal(node('previewText').textContent, kjv.books[18].chapters[22][1]);
  node('previewReference').value = 'John 3:16';
  node('previewScripture').fire('submit');
  assert.equal(node('previewLabel').textContent, 'John 3:16 · KJV');
  assert.equal(requests(), 0);
  node('previewReference').value = '2 John 1:2';
  node('previewScripture').fire('submit');
  await tick();
  assert.equal(node('previewText').textContent, kjv.books[62].chapters[0][1]);
  assert.equal(node('previewLabel').textContent, '2 John 1:2 · KJV');
  node('previewNext').fire('click');
  assert.equal(node('previewLabel').textContent, '2 John 1:3 · KJV');
  node('previewReference').value = 'John 99:1';
  node('previewScripture').fire('submit');
  assert.match(node('previewStatus').textContent, /valid reference/);
  assert.equal(node('previewLabel').textContent, '2 John 1:3 · KJV');
  assert.equal(requests(), 1);
});

test('lyric preview splits pasted lyrics, navigates slides and keeps late Scripture results out', async () => {
  let finish;
  const { node } = boot(() => new Promise(resolve => { finish = resolve; }));
  node('previewReference').value = 'Romans 8:1';
  node('previewScripture').fire('submit');
  node('lyrics').fire('click');
  node('previewNext').fire('click');
  assert.match(node('previewText').textContent, /grace that taught/);
  node('previewSong').value = 'First line\n\nSecond slide';
  node('previewLyrics').fire('submit');
  node('previewNext').fire('click');
  node('previewLayout').fire('click');
  finish({ ok: true, json: async () => kjv });
  await tick();
  assert.equal(node('previewText').textContent, 'Second slide');
  assert.equal(node('previewNext').disabled, true);
  assert.equal(node('previewScreen').classList.contains('is-lower'), true);
  node('scripture').fire('click');
  assert.equal(node('previewLabel').textContent, 'Psalm 23:1 · KJV');
});
