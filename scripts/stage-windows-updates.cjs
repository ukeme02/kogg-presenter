/* Stage update feeds from the actual published release assets. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const directory = path.resolve(process.argv[2] || '');
const workspace = path.resolve(__dirname, '..', 'work') + path.sep;
if (!directory.startsWith(workspace) || !fs.existsSync(path.join(directory, 'sw.js')))
  throw Error('Supply a staged web release directory in work.');
const setup = fs.readFileSync(path.join(directory, 'setup.html'), 'utf8');
const presenter = /releases\/download\/desktop-v(\d+\.\d+\.\d+-preview)\//.exec(setup)?.[1];
const connect = /releases\/tag\/kogg-connect-v(\d+\.\d+\.\d+-preview)/.exec(setup)?.[1];
if (!presenter || !connect) throw Error('The setup page must point to both Windows releases.');

function published(tag) {
  const release = JSON.parse(execFileSync('gh', [
    'release', 'view', tag, '--repo', 'ukeme02/kogg-presenter', '--json', 'tagName,isDraft,assets',
  ], { encoding: 'utf8' }));
  if (release.isDraft || release.tagName !== tag) throw Error('Publish ' + tag + ' first.');
  return release.assets;
}

const presenterAssets = published('desktop-v' + presenter);
const connectAssets = published('kogg-connect-v' + connect);
const entries = [
  ['presenter', presenter, presenterAssets, `kogg-presenter-${presenter}-windows-x64-setup.exe`],
  ['connect', connect, connectAssets, `kogg-connect-${connect}-windows-x64.exe`],
  ['connect-manual', connect, connectAssets, `kogg-connect-${connect}-windows-x64.zip`],
];
const feeds = entries.map(([product, version, assets, filename]) => {
  const asset = assets.find(item => item.name === filename && item.state === 'uploaded');
  if (!asset || !/^sha256:[0-9a-f]{64}$/.test(asset.digest) || asset.size < 1024 || asset.size > 512 * 1024 * 1024)
    throw Error('Missing verified GitHub release asset ' + filename);
  return [product, `${version}\n${asset.size}\n${asset.digest.slice(7)}\n`];
});
const destination = path.join(directory, 'downloads', 'windows-updates');
fs.mkdirSync(destination, { recursive: true });
for (const [product, feed] of feeds) fs.writeFileSync(path.join(destination, product + '.txt'), feed);
console.log('Staged Windows update feeds from published Presenter ' + presenter + ' and KOGG Connect ' + connect);

// Publish the same metadata as plain data on a separate origin. Never publish
// staging directories, executable code, user data or arbitrary download URLs.
if (process.argv.includes('--publish-mirror')) {
  const android = JSON.parse(fs.readFileSync(path.join(directory, 'mobile/android.json'), 'utf8'));
  const web = Number(/const CACHE = 'kogg-presenter-v(\d+)'/.exec(fs.readFileSync(path.join(directory, 'sw.js'), 'utf8'))?.[1]);
  if (!Number.isSafeInteger(web) || web < 1 || !Number.isSafeInteger(android.code) || android.code < 1 ||
      !/^\d+\.\d+\.\d+-preview$/.test(android.version)) throw Error('Missing Android or web version.');
  for (const [tag, name] of [
    ['android-v' + android.version, 'kogg-presenter-' + android.version + '.apk'],
    ['v' + web, 'kogg-presenter-v' + web + '-web.zip'],
  ]) {
    if (!published(tag).some(a => a.name === name && a.state === 'uploaded' && a.size > 1024 &&
        /^sha256:[a-f0-9]{64}$/.test(a.digest))) throw Error('Missing verified release asset ' + name);
  }

  const git = (args, input) => execFileSync('git', args, {encoding:'utf8', input}).trim();
  const ref = 'refs/heads/update-feeds';
  if (!/^(https:\/\/github\.com\/|git@github\.com:)ukeme02\/kogg-presenter(?:\.git)?$/i.test(git(['remote','get-url','--push','origin'])))
    throw Error('The release mirror belongs to ukeme02/kogg-presenter.');
  const previous = git(['ls-remote','origin',ref]).split(/\s/)[0];
  if (previous) {
    git(['fetch','--quiet','--no-tags','origin',ref]);
    if (git(['rev-parse','FETCH_HEAD']) !== previous) throw Error('Update feed changed. Check the release again.');
    const prior = name => JSON.parse(git(['show', previous + ':' + name]));
    if (prior('web.json').version > web || prior('android.json').code > android.code)
      throw Error('Refusing to roll back the update mirror.');
    for (const [product, data] of feeds) {
      const old = git(['show',previous + ':' + product + '.txt']).split('\n')[0];
      if (old.localeCompare(data.split('\n')[0], 'en', {numeric:true}) > 0)
        throw Error('Refusing to roll back ' + product);
    }
  }
  const files = feeds.map(([product, data]) => [product + '.txt',data]);
  files.push(['android.json',JSON.stringify({code:android.code,version:android.version}) + '\n'],
             ['web.json',JSON.stringify({version:web}) + '\n']);
  const entries = files.map(([name, data]) => '100644 blob ' + git(['hash-object','-w','--stdin'],data) + '\t' + name + '\n');
  const tree = git(['mktree'], entries.join(''));
  if (!previous || git(['rev-parse',previous + '^{tree}']) !== tree) {
    const commit = git(['commit-tree',tree,...(previous ? ['-p',previous] : []),'-m','Publish verified update feeds for Presenter v' + web]);
    git(['push','origin',commit + ':' + ref]);
  }
  console.log('Published matching Android, Windows, Connect and web update feeds.');
}
