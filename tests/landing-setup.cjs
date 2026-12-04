const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');

test('landing overview opens setup links from the operator and leaves other sections collapsed', () => {
  const page = fs.readFileSync('landing.html', 'utf8');
  const summaries = new Map([...page.matchAll(/<details id="([^"]+)">/g)].map(([, id]) => [id, { tagName: 'DETAILS', open: false }]));
  assert.deepEqual([...summaries.keys()], ['display', 'phone-remote', 'obs', 'downloads']);
  let onHashChange;
  const location = { hash: '#obs' };
  vm.runInNewContext(fs.readFileSync('js/landing-setup.js', 'utf8'), {
    location,
    document: { getElementById: id => summaries.get(id) },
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
