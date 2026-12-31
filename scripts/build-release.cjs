/* Build and verify all release artifacts from the same clean Windows checkout. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { stage } = require('./stage-web.cjs');

const root = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const iscc = args.length === 2 && args[0] === '--iscc' ? path.resolve(args[1]) : null;
const hostOnly = args.length === 1 && args[0] === '--host-only';
if (process.platform !== 'win32' || (!hostOnly && (!iscc || !fs.existsSync(iscc)))) {
  throw Error('On Windows, use node scripts/build-release.cjs --iscc <ISCC.exe> or --host-only for a build without the installer.');
}

const git = (...args) => execFileSync('git', args, {cwd:root,encoding:'utf8'}).trim();
const run = (exe, ...args) => execFileSync(exe, args, {cwd:root,stdio:'inherit'});
const node = (...args) => run(process.execPath, ...args);
const assertClean = () => { if (git('status','--porcelain')) throw Error('Commit the release inputs before building.'); };
assertClean();
const commit = git('rev-parse','HEAD');
const destination = path.join(root,'work','release-' + commit.slice(0,12) + '-' + Date.now());
const web = path.join(destination,'web');
const windows = path.join(destination,'windows');
const obs = path.join(destination,'obs');

if (stage(root,web).commit !== commit) throw Error('The checkout changed during the build.');
node('scripts/verify-release.cjs',web);
run('python','plugins/obs-kogg/build.py','--dist',obs);
run('python','desktop/windows/build.py',...(iscc ? ['--iscc',iscc] : []));
run('python','desktop/windows/test_host.py');
node('--test','tests/*.cjs');
node('scripts/smoke-release.cjs',web);
node('scripts/smoke-mobile.cjs',web);
node('scripts/smoke-offline-bibles.cjs',web);
node('scripts/smoke-vmix.cjs');

fs.mkdirSync(windows);
const desktop = path.join(root,'work','desktop-build');
if (iscc) {
  run('python','desktop/windows/test_installer.py');
  const release = path.join(desktop,'release');
  const metadata = JSON.parse(fs.readFileSync(path.join(release,'desktop-release.json'),'utf8'));
  for (const name of [...Object.keys(metadata.files),'desktop-release.json','SHA256SUMS.txt']) {
    fs.copyFileSync(path.join(release,name),path.join(windows,name));
  }
} else fs.cpSync(path.join(desktop,'package'),windows,{recursive:true});

assertClean();
if (git('rev-parse','HEAD') !== commit) throw Error('The checkout changed during the build.');
const metadata = {commit,windows:hostOnly?'host only':'installer tested',checks:['asset hashes','browser output, pairing and offline relaunch','automated test suite','Windows host',...(iscc?['Windows operator window launch']:[])]};
fs.writeFileSync(path.join(destination,'release.json'),JSON.stringify(metadata,null,2)+'\n');
if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT,`directory=${destination}\n`);
console.log(`Verified ${commit}. Release artifacts: ${destination}`);
