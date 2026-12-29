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
  assert.match(page, /href="try\.html#demo"/);
});

test('published tour URLs redirect and preserve section links', () => {
  const script = fs.readFileSync('tour.html', 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const destinations = [];
  for (const hash of ['', '#tour-lyrics']) {
    vm.runInNewContext(script, { location: { hash, replace: destination => destinations.push(destination) } });
  }
  assert.deepEqual(destinations, ['try.html#demo', 'try.html#tour-lyrics']);
});

test('previous homepage demo links open Try KOGG and new chapter links stay on the homepage', () => {
  const page = fs.readFileSync('landing.html', 'utf8');
  const script = page.match(/<script>([\s\S]*?)<\/script>/)[1];
  const destinations = [];
  const location = { hash: '#connections', replace: destination => destinations.push(destination) };
  let onHashChange;
  vm.runInNewContext(script, {
    location,
    window: { addEventListener: (event, handler) => { assert.equal(event, 'hashchange'); onHashChange = handler; } }
  });
  location.hash = '#broadcast';
  onHashChange();
  location.hash = '#tour-lyrics';
  onHashChange();
  assert.deepEqual(destinations, ['try.html#connections', 'try.html#tour-lyrics']);
});

test('public Windows downloads match the build versions and the web package matches the worker',()=>{
 const get=file=>fs.readFileSync(file,'utf8');
 const version=file=>get(file).match(/^VERSION = '([^']+)'/m)[1];
 const desktop=version('desktop/windows/build.py'),obs=version('plugins/obs-kogg/build.py');
 assert.ok(get('desktop/windows/setup.iss').includes('InfoBeforeFile={#PackageDir}\\README.txt'));
 assert.ok(!/\d+\.\d+\.\d+/.test(get('desktop/windows/README.txt')), 'Setup guide must use the packaged version');
 const web=get('sw.js').match(/const CACHE = 'kogg-presenter-(v\d+)'/)[1];
 const root='https://github.com/ukeme02/kogg-presenter/releases/';
 const webZip=root+'download/'+web+'/kogg-presenter-'+web+'-web.zip';
 const android=get('android/AndroidManifest.xml').match(/android:versionName="([^"]+)"/)[1];
 const apk=root+'download/android-v'+android+'/kogg-presenter-'+android+'.apk';
 const feed=JSON.parse(get('mobile/android.json'));
 assert.equal(feed.version,android);
 assert.equal(feed.code,Number(get('android/AndroidManifest.xml').match(/android:versionCode="(\d+)"/)[1]));
 const presenter=root+'download/desktop-v'+desktop+'/kogg-presenter-'+desktop+'-windows-x64-setup.exe';
 const connect=root+'download/kogg-connect-v'+obs+'/kogg-connect-'+obs+'-windows-x64.';
 const setup=get('setup.html'),tour=get('try.html'),landing=get('landing.html');
 for(const url of [connect+'zip',root.slice(0,-1),webZip,apk,presenter,connect+'exe'])assert.ok(landing.includes('href="'+url+'"'),url);
 for (const page of [setup,landing]) for(const url of [apk,'mobile/','tv.html'])assert.ok(page.includes('href="'+url+'"'),url);
 assert.match(get('mobile/phone.js'),/addr\.href='https:\/\/kogg-presenter\.pages\.dev\/tv'/);
 const navigation=landing.match(/<nav class="story-nav"[\s\S]*?<\/nav>/)[0];
 assert.ok(landing.includes('href="'+webZip+'" download'), 'The direct web package must match the offline release');
 assert.ok(navigation.includes('href="#downloads"'));
 assert.ok(navigation.includes('href="https://github.com/ukeme02/kogg-presenter"'));
 const downloads=landing.match(/<nav class="release-list" id="downloads"[\s\S]*?<\/nav>/)[0];
 const plugin=downloads.match(/<div class="connect-release">[\s\S]*?<\/div>/)[0];
 const hero=landing.match(/<div class="installer-links"[\s\S]*?<\/div>/)[0];
 for(const url of [presenter,connect+'exe','#vmix',apk,'mobile/','tv.html',webZip,root.slice(0,-1)])assert.ok(hero.includes('href="'+url+'"'),url);
 assert.ok(landing.match(/<aside id="vmix"[\s\S]*?<\/aside>/)[0].includes(presenter));
 assert.ok(plugin.includes(connect+'exe')&&plugin.includes(connect+'zip'));
 assert.match(plugin,/<details>\s*<summary>Manual installation<\/summary>[\s\S]+\.zip"/);
 for(const link of [presenter,connect+'exe'])assert.ok(downloads.includes('href="'+link+'"'),link);
 assert.equal((landing.match(/id="downloads"/g)||[]).length,1);
 for(const link of [presenter,connect+'exe',root+'tag/kogg-connect-v'+obs,root+'tag/'+web]){
  assert.ok(setup.includes('href="'+link+'"'),link);
 }
 for(const ext of ['exe','zip'])assert.ok(tour.includes('href="'+connect+ext+'"'));
 for(const link of (setup+tour+landing+get('index.html')).matchAll(/href="([^"]+\/releases\/download\/[^"]+)"/g))
  assert.ok([presenter,connect+'exe',connect+'zip',webZip,apk].includes(link[1]),'Stale download '+link[1]);
});
