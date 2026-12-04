const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

const setupScript = fs.readFileSync('js/landing-setup.js', 'utf8');

test('setup links open the matching guide and leave unrelated sections collapsed', () => {
  const page = fs.readFileSync('setup.html', 'utf8');
  const summaries = new Map([...page.matchAll(/<details id="([^"]+)">/g)].map(([, id]) => [id, { tagName: 'DETAILS', open: false }]));
  assert.deepEqual([...summaries.keys()], ['display', 'phone-remote', 'obs', 'downloads']);
  let onHashChange;
  const location = { hash: '#obs' };
  vm.runInNewContext(setupScript, {
    location,
    document: { getElementById: id => summaries.get(id), body: { classList: { contains: () => false } } },
    window: { addEventListener: (name, handler) => { assert.equal(name, 'hashchange'); onHashChange = handler; } }
  });
  assert.equal(summaries.get('obs').open, true);
  assert.equal(summaries.get('display').open, false);
  location.hash = '#downloads';
  onHashChange();
  assert.equal(summaries.get('downloads').open, true);
  location.hash = '#main';
  assert.doesNotThrow(onHashChange);
  assert.match(page, /href="tour\.html#demo"/);
});

test('old setup bookmarks redirect and the home demo opens in place', () => {
  const calls = [];
  const location = { hash: '#display', replace: destination => calls.push(destination) };
  let onHashChange;
  vm.runInNewContext(setupScript, {
    location,
    document: { getElementById: id => id === 'demo' ? { tagName: 'SECTION' } : null, body: { classList: { contains: () => true } } },
    window: { addEventListener: (_, handler) => { onHashChange = handler; } }
  });
  location.hash = '#demo';
  onHashChange();
  location.hash = '#main';
  onHashChange();
  assert.deepEqual(calls, ['setup.html#display']);
  assert.match(fs.readFileSync('landing.html', 'utf8'), /<section id="demo"/);
});
