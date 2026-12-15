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
