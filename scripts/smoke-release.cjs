/* Exercise the staged web release in Chromium without external services. */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const smokeCommunity = require('./smoke-community.cjs');

const types = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json', '.svg':'image/svg+xml', '.webmanifest':'application/manifest+json' };
const lazyScripts = [
  'community', 'media-deck', 'obs-connect', 'cloud-transport', 'cloud-remote-session', 'cloud-remote-operator',
  'wifi-transport', 'wifi-pairing', 'wifi-remote-operator',
];

async function pixels(page,points){
  const png=(await page.screenshot({omitBackground:true})).toString('base64');
  return page.evaluate(async ({png,points})=>{
    const image=await createImageBitmap(await (await fetch('data:image/png;base64,'+png)).blob());
    const canvas=new OffscreenCanvas(image.width,image.height);
    const ctx=canvas.getContext('2d');
    ctx.drawImage(image,0,0);
    return points.map(([x,y])=>Array.from(ctx.getImageData(Math.floor(x),Math.floor(y),1,1).data));
  },{png,points});
}

// Verify hit targets and text at responsive breakpoints with the actual shipped font.
async function checkLayouts(browser, origin) {
  const context = await browser.newContext({serviceWorkers:'block', reducedMotion:'reduce'});
  const page = await context.newPage();
  try {
    const assertFit = async selector => {
      const failures = await page.locator(selector).evaluateAll(elements => {
        const problems=[];
        for (const el of elements) {
          const r=el.getBoundingClientRect();
          if (!r.width || !r.height || r.left < -1 || r.right > innerWidth + 1 || el.scrollWidth > el.clientWidth + 2)
            problems.push(el.id || el.className || el.textContent.trim());
        }
        return problems;
      });
      assert.deepEqual(failures, [], selector+' at '+page.viewportSize().width+'px: '+failures.join(', '));
    };
    await page.goto(origin+'/landing.html');
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    assert.equal(await page.locator('.github-button').getAttribute('href'),'https://github.com/ukeme02/kogg-presenter');
    assert.equal(await page.locator('.site-credits a').getAttribute('href'),'https://www.ukeme02.com/');
    assert.equal(await page.locator('.site-credits a').innerText(),'Ukeme Emmanuel Inyang-otu');
    assert.match(await page.locator('.site-credits').innerText(),/KOGG Media Africa Labs \(KMAL\)/);
    assert.equal(await page.locator('.installer-links a[download][href$=".exe"]').count(),2);
    assert.equal(await page.locator('.story-footer a[download][href$="-web.zip"]').count(),1);
    for (const width of [320,390,430,520,600,741,760,768,1024,1366]) {
      await page.setViewportSize({width,height:768});
      assert.ok(await page.locator('.preview-phone').evaluate(el=>{
        const f=el.getBoundingClientRect(),box=el.parentElement.getBoundingClientRect();
        return f.height>=1.95*f.width&&f.top>=box.top&&f.bottom<=box.bottom&&f.left>=box.left&&f.right<=box.right;
      }), 'Keep the entire remote in its frame at '+width);
      await assertFit('.story-brand, .story-nav a, .header-action, .site-theme-toggle, .room-actions a, .dock-demo button, .studio-switch button, .mobile-downloads a');
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth), 'Page overflows at '+width);
      const links=page.locator('.installer-links a');
      assert.equal(await links.count(),8);
      assert.equal(await links.locator('small').count(),8);
      assert.ok(await links.evaluateAll(items=>items.every(el=>{
        const r=el.getBoundingClientRect();
        return r.height>=44 && el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      })), 'Download buttons must be easy to tap at '+width);
      assert.ok(await page.evaluate(()=>{
        const logo=document.querySelector('.story-brand').getBoundingClientRect();
        const nav=document.querySelector('.story-nav').getBoundingClientRect();
        return logo.bottom<=nav.top+1 || logo.right<=nav.left+1;
      }), 'Logo overlaps navigation at '+width);
    }
    await page.locator('.story-nav a[href="#broadcast"]').click();
    await page.locator('[data-dock-deck="lyrics"]').click();
    assert.match(await page.locator('#dock-words').textContent(), /Amazing grace/);
    assert.match(await page.locator('#broadcast-word').textContent(), /shepherd/);
    await page.locator('#dock-take').click();
    assert.match(await page.locator('#broadcast-word').textContent(), /Amazing grace/);
    await page.locator('[data-broadcast-layout="full"]').click();
    await page.locator('#dock-surface').selectOption('clear');
    assert.equal(await page.locator('#broadcast-frame').getAttribute('data-surface'), 'clear');
    const blank = page.locator('[data-broadcast-layout="camera"]');
    await blank.click();
    assert.equal(await page.locator('#broadcast-caption').getAttribute('aria-hidden'), 'true');
    await page.locator('[data-dock-deck="slides"]').click();
    await page.locator('#dock-next').click();
    await blank.click();
    assert.equal(await page.locator('#broadcast-frame').getAttribute('data-layout'), 'full');
    assert.match(await page.locator('#broadcast-word').textContent(), /Amazing grace/);
    await page.locator('#dock-take').click();
    assert.match(await page.locator('#broadcast-word').textContent(), /Prayer meeting/);
    assert.ok(await page.locator('#reference-sample').isVisible());
    assert.ok(await page.locator('#tag-sample').isHidden());
    const measure = selector => page.locator(selector).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
    const verseSize = await measure('#reference-sample strong'), referenceSize = await measure('#reference-sample span');
    await page.locator('#ref-size').press('End');
    assert.ok(await measure('#reference-sample span') > referenceSize);
    assert.equal(await measure('#reference-sample strong'), verseSize);
    await page.locator('#ref-place').selectOption('above');
    assert.ok(await page.locator('#reference-sample').evaluate(el => el.querySelector('span').offsetTop < el.querySelector('strong').offsetTop));
    await page.locator('[data-studio="song"]').click();
    await page.locator('#song-next').click();
    assert.match(await page.locator('#song-sample').textContent(), /I once was lost/);
    await page.locator('#song-lines').selectOption('4');
    assert.equal(await page.locator('#song-page').textContent(), 'Slide 1 of 1');
    await page.locator('[data-studio="tag"]').click();
    assert.ok(await page.locator('#tag-sample').isVisible());
    await page.locator('#tag-place').selectOption('right');
    assert.equal(await page.locator('#tag-sample').getAttribute('data-position'), 'right');
    console.log('PASS homepage dock review, take, blank, resume, theme sizing, slide breaks and name tags');
    for(const [width,shot] of [[1366,'operator'],[390,'remote']]){
      await page.setViewportSize({width,height:820});
      await page.locator('.'+shot+'-shot').click();
      const viewer=page.locator('#shot-viewer');
      await viewer.waitFor();
      await viewer.locator('img').evaluate(img=>img.decode());
      assert.ok(await viewer.locator('img').evaluate(img=>img.naturalWidth>0));
      await page.locator('#shot-zoom').click();
      assert.ok(await viewer.locator('.shot-content').evaluate(el=>el.scrollWidth>el.clientWidth));
      await page.keyboard.press('Escape');
      await viewer.waitFor({state:'hidden'});
    }
    console.log('PASS real operator and paired phone previews, zoom and Escape');
    await page.locator('[data-demo-deck="2"]').click();
    assert.equal(await page.locator('#demo-label').innerText(),'Opening slide');
    await page.locator('[data-demo-deck="0"]').click();
    await page.locator('#demo-next').click();
    assert.match(await page.locator('#demo-words').innerText(),/Amazing grace/);
    await page.locator('#demo-blank').click();
    assert.equal(await page.locator('#demo-words').innerText(),'');
    await page.locator('#demo-blank').click();
    await page.locator('#demo-prev').click();
    assert.match(await page.locator('#demo-words').innerText(),/shepherd/);
    await page.setViewportSize({width:320,height:568});
    await page.goto(origin+'/index.html');
    await page.locator('#gateModes').waitFor();
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    assert.ok((await page.locator('#gateModes').boundingBox()).y >= 0);
    await assertFit('.gate-mode');
    await page.locator('[data-mode=base]').click();
    await page.waitForFunction(()=>!!bible);
    await page.locator('#compactMore').click();
    const aboutReady=page.waitForEvent('popup');
    await page.locator('#btnAbout').click();
    const about=await aboutReady;
    await about.locator('.github-button').waitFor();
    assert.equal(new URL(about.url()).pathname,'/landing.html');
    await about.close();
    assert.ok(await page.evaluate(()=>!!bible));
    for (const width of [320,390,768,1280]) {
      await page.setViewportSize({width,height:800});
      if(width<=760){
        await page.locator('#compactMore').waitFor();
        await assertFit('#quickGo, #btnBlank, #btnOpenDisplay, #compactMore');
        assert.ok(await page.locator('.topbar').evaluate(el=>el.offsetHeight<80));
        await page.click('#compactMore');
        await assertFit('#compactMenu > button:not([hidden]), #compactMenu > a');
        await page.keyboard.press('Escape');
        assert.ok(await page.locator('#compactMenu').isHidden());
        await page.click('#deckGrid');
        await assertFit('.tabs .tab');
        assert.equal(await page.locator('.tabs .tab:visible').count(),8);
      }else{
        await page.locator('#compactMore').waitFor({state:'detached'});
        await assertFit('.quick-actions .ctrl, .brand .mode-chip, .tabs .tab');
      }
      await page.locator('[data-tab=tools]').click();
      await assertFit('[data-tools-page]');
      await page.locator('[data-tab=themes]').click();
      await assertFit('.theme-studio-tabs button');
      await page.locator('[data-tab=songs]').click();
      await assertFit('.lyrics-source-tabs button');
      await page.locator('[data-tab=scripture]').click();
    }
    await page.click('[data-tab=tools]');
    await page.click('[data-tools-page=help]');
    await page.selectOption('#studioSurface','glass');
    assert.equal(await page.locator('body.studio-glass').count(),1);
    await page.click('#studioTheme');
    assert.equal(await page.locator('body.light').count(),0);
    await page.click('#studioTheme');
    await page.selectOption('#studioSurface','solid');
    assert.equal(await page.locator('body.studio-solid').count(),1);
    await page.click('[data-tab=scripture]');
    const input=page.locator('#quickGo');
    await input.fill('love');
    await page.locator('#quickResult-4').waitFor();
    assert.ok(await page.locator('#quickResult-3').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left+10,r.top+5));
    }), 'Search results must be above the docks');
    await input.press('ArrowUp');
    await page.locator('.quickgo-item.selected').click({trial:true});
    await input.press('Escape');
    assert.equal(await input.getAttribute('aria-expanded'),'false');
    await page.locator('#btnScreens').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('#btnScreens').getAttribute('aria-expanded'),'false');
    assert.equal(await page.locator('#btnBlank').getAttribute('aria-pressed'),'true');
    console.log('PASS landing navigation, first launch, deck controls, search and safe screen dismissal');
  } finally { await context.close(); }
}

async function smoke(directory) {
  const root = path.resolve(directory);
  const server = http.createServer((request, response) => {
    let route = new URL(request.url, 'http://localhost').pathname;
    if (route.endsWith('/')) route += 'index.html';
    else if (!path.extname(route)) route += '.html';
    const file = path.resolve(root, '.' + route);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    if (request.method === 'HEAD') response.end();
    else fs.createReadStream(file).pipe(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch({executablePath:process.env.KOGG_CHROMIUM_PATH || undefined});
    const context = await browser.newContext();
    const errors = [];
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    context.setDefaultTimeout(20000);
    const operator = await context.newPage();
    await operator.goto(origin + '/index.html');
    await operator.locator('#startGate [data-mode=base]').click();
    await operator.waitForFunction(() => window.KOGGOffline.status().ready && !!navigator.serviceWorker.controller && !!bible, null, {timeout:90000});

    const ready = await operator.evaluate(async () => {
      const scripts = performance.getEntriesByType('resource').filter(entry => entry.initiatorType === 'script');
      const cache = await caches.open((await caches.keys()).find(name => name.startsWith('kogg-presenter-')));
      const files = ['kjv','bsb','kjvs','ibibio','strongs','hymns'];
      const sizes = await Promise.all(files.map(async name => {
        const url = '/data/' + name + '.json';
        const [packed, plain] = await Promise.all([cache.match(url), fetch(url)]);
        assertPacked(packed);
        return [(await packed.arrayBuffer()).byteLength, (await plain.arrayBuffer()).byteLength];
      }));
      function assertPacked(response) {
        if (response?.headers.get('X-Kogg-Offline-Encoding') !== 'gzip') throw Error('Base text was not compressed');
      }
      return {
        scripts:scripts.map(entry => new URL(entry.name).pathname),
        scriptBytes:scripts.reduce((sum, entry) => sum + entry.decodedBodySize, 0),
        packedBytes:sizes.reduce((sum, pair) => sum + pair[0], 0),
        plainBytes:sizes.reduce((sum, pair) => sum + pair[1], 0),
        indexed:searchIndex !== null,
      };
    });
    for (const name of lazyScripts) assert.ok(!ready.scripts.includes('/js/' + name + '.js'), name + ' loaded during startup');
    assert.equal(ready.indexed, false);
    assert.ok(ready.packedBytes < ready.plainBytes * 0.5);
    console.log(`PASS startup (${ready.scripts.length} scripts, ${ready.scriptBytes} bytes) and offline compression (${ready.plainBytes} → ${ready.packedBytes} bytes)`);

    await operator.evaluate(()=>{
      const currentScreen={label:'Console',left:0,top:0,width:1280,height:720,isPrimary:true};
      window.getScreenDetails=async()=>({
        currentScreen,
        screens:[currentScreen,{label:'Projector',left:1280,top:0,width:1280,height:720,isInternal:false}]
      });
    });
    const screenPicker=operator.getByRole('button',{name:'Send to screen'});
    await screenPicker.click();
    const projector=operator.locator('#screenPickerList button').filter({hasText:'Projector'});
    const [output] = await Promise.all([operator.waitForEvent('popup'),projector.click()]);
    await screenPicker.click();
    await output.locator('#slideContent').waitFor({state:'attached'});
    await operator.locator('#quickGo').fill('John 3:16');
    await operator.locator('#quickGo').press('Enter');
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('John 3:16') && document.querySelector('#slideContent').textContent.includes('God so loved'));
    await operator.locator('#bibleSearch').fill('God so loved the world');
    await operator.waitForFunction(() => !!searchIndex?.length);
    const hiddenPreview = await operator.locator('#notesLiveLabel').textContent();
    assert.ok(!hiddenPreview.includes('John 3:16'));
    await operator.locator('[data-tab=notes]').click();
    await operator.waitForFunction(() => document.querySelector('#notesLiveLabel').textContent.includes('John 3:16'));
    console.log('PASS live output, on-demand text search, and preview refresh when a deck opens');

    await operator.locator('[data-tab=songs]').click();
    await operator.locator('#btnNewSong').click();
    await operator.locator('#songTitle').fill('Rehearsal song');
    const lyrics = operator.locator('#songLyrics');
    await lyrics.fill('First line');
    await lyrics.press('End');
    await lyrics.press('Shift+Enter');
    await operator.keyboard.insertText('A second line');
    await lyrics.press('Enter');
    await operator.keyboard.insertText('A new slide');
    assert.equal(await lyrics.inputValue(), 'First line\nA second line\n\nA new slide');
    assert.equal(await operator.locator('#lyricsSheetCount').textContent(), '2 slides');
    await operator.locator('#btnApplyLyricsSheet').click();
    assert.equal(await operator.locator('#songSlidesPreview [data-take]').count(), 2);
    assert.match(await output.locator('#slideLabel').textContent(), /John 3:16/);
    await operator.locator('#songSlidesPreview [data-take="1"]').click();
    await output.waitForFunction(() => document.querySelector('#slideContent').textContent === 'A new slide');
    await operator.setViewportSize({width:390,height:844});
    await operator.locator('#btnFullLyricsEdit').click();
    const sheet = await operator.locator('#lyricsFullEdit').boundingBox();
    assert.ok(sheet.x >= 0 && sheet.x + sheet.width <= 390 && sheet.y >= 0 && sheet.y + sheet.height <= 844);
    await operator.locator('#btnLyricsSheetSlide').click();
    await operator.keyboard.insertText('A third slide');
    assert.equal(await operator.locator('#lyricsSheetCount').textContent(), '3 slides');
    await operator.locator('#btnCloseLyricsSheet').click();
    assert.equal(await operator.locator('#songSlidesPreview [data-take]').count(), 2);
    await operator.setViewportSize({width:1280,height:720});

    const onlineFixture={title:'Online review fixture',author:'Fixture Writer',pending:true,provider:'hymnary',source:{name:'Hymnary.org',url:'https://hymnary.org/text/review_fixture'}};
    await context.route('**/api/lyrics?**',route=>{
      const query=new URL(route.request().url()).searchParams;
      if(query.get('provider')==='ovh')return route.fulfill({json:{items:[{...onlineFixture,provider:'lyrics.ovh',source:{name:'lyrics.ovh',url:'https://api.lyrics.ovh/v1/Fixture%20Writer/Online%20review%20fixture'}}]}});
      if(query.get('action')==='lookup')return route.fulfill({json:{song:{title:query.get('title'),author:query.get('artist'),lyrics:'Opening online line\n\nNext online slide',source:{name:'Fixture'}}}});
      if(query.get('action')==='import')return route.fulfill({json:{song:{...onlineFixture,pending:false,lyrics:'Opening online line\n\nNext online slide',source:{...onlineFixture.source,credits:'Fixture credit'}}}});
      return route.fulfill({json:{items:query.get('provider')==='hymnary'||query.get('action')==='search'?[onlineFixture]:[],available:true}});
    });
    await operator.locator('#lyricsOnlineTab').click();
    await operator.locator('#lyricsSearchScope').selectOption('christian');
    await operator.locator('#songSearch').fill('Online review fixture');
    await operator.locator('#btnSearchLyricsOnline').click();
    await operator.getByRole('button',{name:'Review Online review fixture',exact:true}).click();
    await operator.locator('#lyricsFullEdit').waitFor();
    assert.match(await lyrics.inputValue(),/Opening online line/);
    await lyrics.fill('Online edit kept private\n\nAnother slide');
    await operator.locator('#btnApplyLyricsSheet').click();
    assert.equal(await output.locator('#slideContent').textContent(),'A new slide');
    await operator.locator('#songSlidesPreview [data-take="0"]').click();
    await output.waitForFunction(() => document.querySelector('#slideContent').textContent === 'Online edit kept private');

    const pack={format:'kogg-song-pack',version:1,name:'Community browser fixture',contributor:'Fixture Church',permission:'Original fixture lyrics',permissionConfirmed:true,songs:[{title:'Community hymn fixture',author:'Fixture Writer',lyrics:'First community slide\n\nSecond community slide',linesPerSlide:4,order:[1,0]}]};
    const row={id:'5beb2473-85e7-41b9-af1c-1d4ad94a451e',title:pack.name,contributor:pack.contributor,language:'English',status:'approved',song_count:1,rights_basis:'original'};
    await context.route('**/rest/v1/community_packs?**',route=>{
      const url=new URL(route.request().url());
      assert.equal(url.searchParams.get('status'),'eq.approved');
      assert.equal(route.request().headers().authorization,undefined);
      return route.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey'},json:[url.searchParams.has('id')?{pack}:row]});
    });
    // Chromium may send keepalive requests outside Playwright's interception.
    // Stub the Sync boundary so no rehearsal activity reaches a real catalog.
    await operator.evaluate(id=>{
      const request=window.KOGGSync.request;
      window.KOGGSync.request=(input,options)=>{
        const path=new URL(input,location.href).pathname;
        if(path.endsWith('/rpc/community_activity')){
          const body=JSON.parse(options.body);
          window.testDownload=window.testDownload||!!body.download_id;
          return Promise.resolve(Response.json([{pack_ref:'hymns:'+id,downloads:12}]));
        }
        if(path.endsWith('/rpc/submit_guest_pack')){
          window.testGuestSubmission=JSON.parse(options.body);
          return Promise.resolve(Response.json(id));
        }
        return request(input,options);
      };
    },row.id);
    await operator.locator('#lyricsCommunityTab').click();
    await operator.locator('#communityPacks [data-count]').filter({hasText:'12'}).waitFor();
    await operator.getByRole('button',{name:/Community browser fixture/}).click();
    await operator.getByRole('button',{name:'Add pack to library'}).click();
    assert.match(await operator.locator('#communityPack [role=status]').textContent(),/1 song added/);
    assert.equal(await output.locator('#slideContent').textContent(),'Online edit kept private');
    await operator.getByText('Community hymn fixture',{exact:true}).click();
    await operator.getByRole('button',{name:'Review Community hymn fixture'}).click();
    await operator.locator('#lyricsFullEdit').waitFor();
    assert.match(await lyrics.inputValue(),/First community slide/);
    await operator.locator('#btnCloseLyricsSheet').click();
    assert.match(await operator.locator('#songSlidesPreview [data-take="0"]').textContent(),/Second community slide/);
    console.log('PASS online lyrics review and guest community download into the private library with slide order');
    await operator.locator('#lyricsCommunityTab').click();
    await operator.locator('#communityContribute summary').click();
    const contribution=operator.locator('#communitySubmit');
    for(const [key,value] of Object.entries({title:'Fixture pack',contributor:'Fixture choir',language:'English',permission:'Fixture rights'}))
      await contribution.locator('[name='+key+']').fill(value);
    await contribution.locator('[name=basis]').selectOption('original');
    await contribution.locator('#communityCurrent').check();
    await contribution.locator('[name=confirmed]').check();
    await contribution.locator('[type=submit]').click();
    await operator.locator('#communityMemberStatus').filter({hasText:'Submitted for review'}).waitFor();
    const guest=await operator.evaluate(()=>[window.testDownload,window.testGuestSubmission.category,window.testGuestSubmission.submission.pack.contributor]);
    assert.deepEqual(guest,[true,'hymns','Fixture choir']);
    console.log('PASS direct guest sharing and download counts in the Lyrics deck');

    await operator.locator('[data-tab=scripture]').click();
    await operator.locator('#quickGo').fill('John 3:16');
    await operator.locator('#quickGo').press('Enter');
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('John 3:16'));
    console.log('PASS full lyrics editor, physical keyboard, phone-size controls, and private edits');
    await output.evaluate(()=>document.fonts.ready);
    const verseMetrics=()=>output.evaluate(()=>['slideText','slideLabel'].map(id=>parseFloat(getComputedStyle(document.getElementById(id)).fontSize)));
    const originalVerse=await verseMetrics();
    await operator.locator('#btnDisplayLayout').click();
    await operator.locator('#displayDraft').check();
    await operator.locator('#displayReferenceScale').fill('175');
    await operator.frameLocator('#displayPreview').locator('#slideLabel.scripture-reference').waitFor();
    assert.deepEqual(await verseMetrics(),originalVerse);
    await operator.locator('#displayApply').click();
    await output.waitForFunction(size=>parseFloat(getComputedStyle(document.querySelector('#slideLabel')).fontSize)>size,originalVerse[1]);
    await operator.locator('#btnCloseDisplayLayout').click();
    const resizedVerse=await verseMetrics();
    assert.equal(resizedVerse[0],originalVerse[0]);
    assert.ok(await output.evaluate(()=>document.querySelector('#slideContent').getBoundingClientRect().bottom<=document.querySelector('#slideLabel').getBoundingClientRect().top));
    console.log('PASS Scripture reference resizing preserves the verse and stays private until Apply');
    const beforeImport=await operator.evaluate(()=>[document.querySelector('#translationSelect').value,localStorage.cp_live]);
    await operator.route('**/api/scripture?edition=ENA&availability=1',route=>route.fulfill({json:{available:false}}));
    await operator.locator('#btnMoreBibles').click();
    await operator.locator('#enaStatus').filter({hasText:'Awaiting publisher access'}).waitFor({timeout:6000});
    assert.equal(await operator.locator('a[href*="bible.com/versions/2570"]').count(),0);
    await operator.locator('#openBibleImport').click();
    const canon=await operator.evaluate(()=>({codes:KOGGBibles.USFM,counts:KOGGBibles.CHAPTERS}));
    const books=canon.codes.map((code,i)=>({
      name:code+'.usx',mimeType:'application/xml',
      buffer:Buffer.from('<usx version="3.0"><book code="'+code+'"/>'+Array.from({length:canon.counts[i]},(_,j)=>
        '<chapter number="'+(j+1)+'"/><para style="s1">Heading</para><para style="p"><verse number="1"/>Ñwed <char style="it">Abasi</char><note style="f">Footnote</note> '+code+' '+(j+1)+'<verse eid="end"/></para>').join('')+'</usx>')
    }));
    await operator.locator('#bibleFile').setInputFiles(books);
    await operator.locator('#bibleImportName').fill('USX test');
    await operator.locator('#btnAddBible').click();
    await operator.locator('#bibleImportStatus').filter({hasText:'USX test added'}).waitFor({timeout:10000});
    await operator.locator('#closeBibleImport').click();
    assert.deepEqual(await operator.evaluate(()=>[document.querySelector('#translationSelect').value,localStorage.cp_live]),beforeImport);
    const savedBible=await operator.evaluate(async()=>{
      const version=customVersions().find(v=>v.name==='USX test');
      const pack=JSON.parse(await KOGGAssets.get(version.assetId));
      return [pack.books[0].chapters[0][0],pack.books[65].chapters[21][0]];
    });
    assert.deepEqual(savedBible,['Ñwed Abasi GEN 1','Ñwed Abasi REV 22']);
    console.log('PASS in-app Bible access and 66-book USX import without changing the live passage');


    await operator.locator('[data-tab=stream]').click();
    for(const method of ['Capture','Browser','Plugin']){
      await operator.locator('#method'+method).click();
      assert.equal(await operator.locator('#method'+method).getAttribute('aria-pressed'),'true');
      assert.equal(await operator.locator('.stream-connect-panel:visible').count(),1);
      assert.ok(await operator.locator('#stream'+method).isVisible());
    }
    await operator.locator('[data-tab=scripture]').click();
    await operator.evaluate(()=>openPhoneDialog());
    await operator.locator('#phoneLocal').click();
    await operator.locator('#wifiStart').click();
    await operator.waitForFunction(() => document.querySelector('#wifiOffer').value.length > 0);
    const offer = new URL(await operator.locator('#wifiOffer').inputValue());
    assert.equal(offer.hostname, 'kogg-presenter.pages.dev');
    const phone = await context.newPage();
    await phone.setViewportSize({width:390,height:844});
    await phone.addInitScript(()=>{
      window.SpeechRecognition=class{
        start(){
          this.onresult({results:[[
            {transcript:'Romans chapter ate verse twenty eight'},
            {transcript:'Romans chapter eight verse twenty eight'}
          ]]});
        }
        abort(){}
      };
    });
    await phone.goto(origin + '/wifi-remote/' + offer.hash);
    await phone.waitForFunction(() => document.querySelector('#wifiReply').value.length > 0);
    await operator.locator('#wifiManual').evaluate(details => { details.open = true; });
    await operator.locator('#wifiReply').fill(await phone.locator('#wifiReply').inputValue());
    await operator.locator('#wifiUseReply').click();
    await phone.waitForFunction(() => document.querySelector('#remoteConnection').dataset.connected === 'true');
    const layoutButton=key=>phone.locator('#remoteLayout [data-layout='+key+']');
    await layoutButton('lower').click();
    await output.waitForFunction(()=>document.body.classList.contains('output-lower-background'));
    await layoutButton('transparent').click();
    await output.waitForFunction(()=>document.body.classList.contains('output-lower-transparent'));
    await layoutButton('full').click();
    await output.waitForFunction(()=>document.body.classList.contains('output-clear')&&!document.body.classList.contains('output-lower'));
    await layoutButton('transparent').click();
    await output.waitForFunction(()=>!document.body.classList.contains('output-clear'));
    // An OBS browser source and the room projector may share one operator.
    const browserSource=await context.newPage();
    await browserSource.goto(origin+'/display.html?obs=1');
    await browserSource.locator('#slideText').waitFor({state:'visible'});
    await phone.locator('[data-command=blank]').click();
    await output.waitForFunction(() => document.querySelector('#slideText').style.display === 'none');
    await browserSource.waitForFunction(()=>document.body.classList.contains('output-clear'));
    assert.deepEqual((await pixels(output,[[5,5]]))[0],[0,0,0,255]);
    assert.deepEqual((await pixels(browserSource,[[5,5]]))[0],[0,0,0,0]);
    await phone.locator('[data-command=resume]').click();
    await browserSource.waitForFunction(()=>!document.body.classList.contains('output-clear'));
    assert.equal((await pixels(browserSource,[[5,5]]))[0][3],255);
    await browserSource.close();
    console.log('PASS phone Blank keeps projector black and clears simultaneous OBS browser output');
    await output.waitForFunction(() => document.querySelector('#slideText').style.display !== 'none');
    await layoutButton('auto').click();
    await operator.waitForFunction(()=>JSON.parse(localStorage.cp_live).outputLayout===null);
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await operator.evaluate(()=>{
      pushLive({strongsShowing:true,strongsCard:{sn:'H430',word:'אֱלֹהִים',lang:'Hebrew',ref:'Genesis 1:1',def:'First part of the definition. '.repeat(5)+'Second part is also visible without shrinking the whole card.'}});
    });
    await phone.locator('[data-part=next]').click();
    await output.waitForFunction(()=>document.querySelector('.sc-def')?.textContent.includes('whole card.'));
    await phone.locator('[data-part=verse]').click();
    await output.waitForFunction(()=>!document.querySelector('#strongsCard').classList.contains('on'));
    console.log('PASS remote layouts, transparency, blank, resume and Strong’s reading controls');
    await phone.locator('#remoteJumpInput').fill('Jo');
    const john = phone.getByRole('button',{name:'See chapters in John',exact:true});
    await john.waitFor();
    assert.match(await output.locator('#slideLabel').textContent(),/John 3:16/);
    await john.click();
    await phone.getByRole('button',{name:'Chapter 3',exact:true}).click();
    await phone.getByRole('button',{name:'Verse 17',exact:true}).click();
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('John 3:17'));
    await phone.locator('[data-workspace=quick]').click();
    await phone.locator('#remoteJumpInput').fill('jn 3');
    await phone.getByRole('button',{name:'See verses in John 3',exact:true}).click();
    await phone.getByRole('button',{name:'Verse 17',exact:true}).waitFor();
    await phone.locator('[data-workspace=quick]').click();
    await phone.locator('#remoteSpeak').click();
    await phone.locator('#remoteQuickResults').getByText('Romans 8:28',{exact:true}).waitFor();
    assert.equal(await phone.locator('#remoteJumpInput').inputValue(),'Romans 8:28');
    assert.match(await output.locator('#slideLabel').textContent(),/John 3:17/);
    await phone.locator('#remoteJumpButton').click();
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('Romans 8:28'));
    await phone.locator('#remoteJumpInput').fill('God so loved the world');
    await phone.locator('#remoteQuickResults').getByText('John 3:16',{exact:true}).click();
    assert.match(await output.locator('#slideLabel').textContent(),/Romans 8:28/);
    await phone.locator('#remoteJumpButton').click();
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('John 3:16'));

    await phone.locator('[data-workspace=bible]').click();
    const bibleSearch = phone.locator('#remoteBibleSearch');
    await bibleSearch.fill('"the Lord"');
    await phone.locator('#remoteBibleMore').click();
    await phone.locator('#remoteWorkspaceStatus').getByText('Matches 13–24',{exact:true}).waitFor();
    await phone.locator('#remoteBiblePrev').click();
    await phone.locator('#remoteWorkspaceStatus').getByText('Matches 1–12',{exact:true}).waitFor();
    await operator.evaluate(() => loadBible('nlt:NLT'));
    await bibleSearch.fill('"in the beginning"');
    await phone.waitForFunction(() => document.querySelector('#remoteBibleCoverage').textContent.includes('Go live uses KJV'));
    await phone.locator('#remoteBibleResults').getByText('Genesis 1:1',{exact:true}).click();
    assert.equal(await operator.evaluate(() => loadedBibleFile),'nlt:NLT');
    assert.match(await output.locator('#slideLabel').textContent(),/John 3:16/);
    await phone.locator('#remoteBibleLive').click();
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('Genesis 1:1'));
    assert.equal(await operator.evaluate(() => loadedBibleFile),'data/kjv.json');
    await phone.locator('[data-workspace=quick]').click();
    await phone.locator('#remoteJumpInput').fill('jn 3:16');
    await phone.locator('#remoteQuickResults').getByText('John 3:16',{exact:true}).waitFor();
    await phone.locator('#remoteJumpButton').click();
    await output.waitForFunction(() => document.querySelector('#slideLabel').textContent.includes('John 3:16'));

    await phone.locator('[data-workspace=lyrics]').click();
    await phone.locator('#remoteLyricsSearch').fill('Online review fixture');
    await phone.locator('#remoteLyricsOnline').click();
    await phone.locator('#remoteLyricsResults').getByText(/Lyrics ready/).first().waitFor();
    await phone.locator('#remoteLyricsResults').getByRole('button',{name:'Edit Online review fixture'}).click();
    await phone.locator('#remoteLyricsEdit').waitFor();
    assert.match(await phone.locator('#remoteEditText').inputValue(),/Opening online line/);
    await phone.locator('#remoteLyricsEdit').getByRole('button',{name:'Cancel'}).click();
    assert.match(await output.locator('#slideLabel').textContent(),/John 3:16/);
    await phone.locator('#remoteLyricsSearch').fill('Community hymn fixture');
    await phone.locator('#remoteLyricsResults').getByRole('button',{name:'Edit Community hymn fixture'}).first().click();
    await phone.locator('#remoteEditText').fill('Phone edit stays private\n\nSecond phone slide');
    await phone.locator('#remoteApplyLyrics').click();
    await phone.locator('#remoteLyricsEdit').waitFor({state:'hidden'});
    assert.match(await output.locator('#slideLabel').textContent(),/John 3:16/);
    await phone.locator('#remoteLyricsSearch').fill('Phone edit stays private');
    await phone.locator('#remoteLyricsResults').getByRole('button',{name:'Edit Community hymn fixture'}).click();
    await phone.locator('#remoteDisplayLyrics').click();
    await output.waitForFunction(() => document.querySelector('#slideContent').textContent.includes('Second phone slide'));
    await phone.locator('[data-command=next]:enabled').click();
    await output.waitForFunction(() => document.querySelector('#slideContent').textContent.includes('Phone edit stays private'));
    assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await operator.locator('#wifiStop').click();
    await phone.waitForFunction(() => document.querySelector('#remoteConnection').dataset.connected === 'false');
    await phone.waitForFunction(() => document.querySelector('#wifiOfflineStatus').textContent.includes('Phone ready offline'));
    await operator.locator('#btnClosePhoneRemote').click();
    console.log('PASS real WebRTC phone pairing, book suggestions, three-tap Scripture, reviewed voice matches, whole Bible search, lyric edits and live controls');

    await operator.locator('#btnDisplayLayout').click();
    await operator.locator('#displayLowerBackground').click();
    assert.ok(await operator.locator('#displayDraft').isChecked());
    await operator.locator('#displayApply').click();
    await output.waitForFunction(() => document.body.classList.contains('output-lower-background'));
    const initialLower=await output.locator('#slideText').boundingBox();
    await operator.locator('#displayDraft').check();
    await operator.locator('[data-panel-look=studio]').click();
    await operator.locator('#displayWidth').fill('70');
    await operator.locator('#displayEdge').selectOption('top');
    await operator.frameLocator('#displayPreview').locator('body[data-panel=studio][data-edge=top] #slideContent').waitFor();
    assert.deepEqual(await output.locator('#slideText').boundingBox(),initialLower,'no staged changes may reach the projector');
    await operator.locator('#displayApply').click();
    await output.waitForFunction(()=>document.body.dataset.panel==='studio'&&document.body.dataset.edge==='top');
    const staged=await output.locator('#slideText').boundingBox();
    assert.ok(staged.y<initialLower.y&&staged.width<initialLower.width);
    console.log('PASS private layout preview and one-step promotion to Output');
    await operator.locator('#displayDraft').uncheck();
    await operator.locator('#displaySlideScale').fill('10');
    await output.waitForFunction(() => document.documentElement.style.getPropertyValue('--lower-slide-scale')==='0.1');
    const compactLower=await output.locator('#slideText').boundingBox();
    assert.ok(compactLower.height<initialLower.height*.2);
    assert.equal(await output.locator('#slideContent').textContent(),'Phone edit stays private');
    await operator.locator('#displayLowerTransparent').click();
    await output.waitForFunction(() => document.body.classList.contains('output-lower-transparent')
      && getComputedStyle(document.querySelector('#slideText')).backgroundColor==='rgba(0, 0, 0, 0)');
    const useSlide=operator.locator('#displayUseSlide');
    await useSlide.click();
    assert.ok(await operator.locator('#displayLayoutDialog').isVisible());
    assert.equal(await useSlide.getAttribute('aria-pressed'),'true');
    assert.equal(await operator.evaluate(()=>JSON.parse(localStorage.cp_live).outputLayout),null);
    await operator.locator('#displayWrap').selectOption('lines');
    await output.waitForFunction(()=>getComputedStyle(document.querySelector('#slideContent')).textWrapStyle==='auto');
    assert.equal(await output.locator('#slideContent').textContent(),'Phone edit stays private');
    await operator.locator('#displayDesignTag').click();
    await operator.locator('#displayTagOpacity').fill('30');
    await operator.locator('#streamPreset').selectOption('minister');
    assert.equal(await operator.locator('#tagRole').inputValue(),'Now ministering');
    await operator.locator('#tagName').fill('Sunday reader');
    await operator.locator('#tagSizePreset').selectOption('tiny');
    await operator.locator('#tagTake').click();
    await output.waitForFunction(() => document.querySelector('#lowerThird').dataset.size==='tiny'
      && getComputedStyle(document.querySelector('#ltBox')).backgroundImage.includes('rgba(0, 0, 0, 0.3)'));
    await operator.locator('#displayDesignTag').click();
    await operator.locator('#tagStyles button[data-style="studio"]').click();
    await operator.locator('#tagScale').fill('128');
    await operator.locator('#tagSnap [aria-label="Top right"]').click();
    assert.equal(await output.locator('#lowerThird').getAttribute('data-size'),'tiny');
    assert.notEqual(await output.locator('#ltBox').getAttribute('data-style'),'studio');
    await operator.locator('#tagTake').click();
    await output.waitForFunction(()=>document.querySelector('#ltBox').dataset.style==='studio'
      &&parseFloat(document.querySelector('#ltBox').style.top)<innerHeight*.1);
    assert.ok(await operator.locator('#displayLayoutDialog').isVisible());
    await operator.locator('#displayAlerts').click();
    await operator.locator('#streamAlert').fill('Welcome to worship');
    await operator.locator('#streamMotion').selectOption('static');
    assert.ok(await output.locator('#notesAlert').isHidden());
    await operator.locator('#alertTake').click();
    await output.locator('#notesAlert').waitFor();
    assert.equal(await output.locator('#ltLine1').textContent(),'Sunday reader');
    const originalSize=operator.viewportSize();
    for(const width of [320,390,850]){
      await operator.setViewportSize({width,height:740});
      assert.ok(await operator.locator('.live-layers').evaluate(row=>{
        const buttons=[...row.querySelectorAll('button:not([hidden])')];
        return buttons.length===3 && buttons.every(b=>b.offsetTop===buttons[0].offsetTop && b.scrollWidth<=b.clientWidth+1);
      }), 'Live actions fit at '+width);
    }
    await operator.setViewportSize(originalSize);
    await operator.locator('#btnDisplayHideTag').click();
    await output.locator('#lowerThird').waitFor({state:'hidden'});
    assert.equal(await output.locator('#notesAlert').textContent(),'Welcome to worship');
    await operator.locator('#btnDisplayStopAlert').click();
    await output.locator('#notesAlert').waitFor({state:'hidden'});
    assert.equal(await output.locator('#slideContent').textContent(),'Phone edit stays private');
    await operator.locator('#btnCloseDisplayLayout').click();
    console.log('PASS 10% lower thirds, transparent output and adjustable name tags');

    const obsContext=await browser.newContext({viewport:{width:640,height:360},serviceWorkers:'block'});
    const obs=await obsContext.newPage();
    let revision=0,live={mode:'normal',index:0,slides:[{text:'Light',label:'John 1:5'}],lowerThirdSettings:{slideOpacity:0}};
    await obs.route(/\/v1\/state\?/,route=>route.fulfill({json:{revision,snapshot:{live,themes:[],settings:{}}}}));
    await obs.goto(origin+'/display.html?obsconnect=1#'+'a'.repeat(64));
    for(const layout of ['full-transparent','lower-transparent','lower-background','full-background']){
      live={...live,outputLayout:layout};revision++;
      await obs.waitForFunction(value=>window.KOGGOBSState?.live.outputLayout===value,layout);
      const text=await obs.locator('#slideText').boundingBox(),label=await obs.locator('#slideLabel').boundingBox();
      const points=layout.startsWith('lower-')
        ? [[10,10],[text.x+18,text.y+text.height/2],[text.x+18,(text.y+text.height+label.y)/2]]
        : [[10,10],[10,180],[10,340]];
      const sampled=await pixels(obs,points);
      if(layout==='lower-background'){
        assert.deepEqual(sampled,[[0,0,0,0],[5,14,30,255],[5,14,30,255]]);
      }else{
        assert.deepEqual(sampled.map(p=>p[3]),Array(3).fill(layout==='full-background'?255:0),layout);
      }
    }
    live={...live,mode:'blank',outputLayout:'full-background',alert:{on:true,text:'Private'},lowerThird:{on:true,l1:'Presenter'}};
    revision++;
    await obs.waitForFunction(()=>window.KOGGOBSState?.live.mode==='blank');
    assert.deepEqual(await pixels(obs,[[10,10],[320,180],[30,315],[320,355]]),Array.from({length:4},()=>[0,0,0,0]));
    live={...live,mode:'normal',alert:null,lowerThird:null};revision++;
    await obs.waitForFunction(()=>window.KOGGOBSState?.live.mode==='normal');
    assert.equal((await pixels(obs,[[10,10]]))[0][3],255);
    live={...live,strongsShowing:true,strongsCard:{sn:'G26',word:'ἀγάπη',lang:'Greek',translit:'agape',def:'affection or benevolence',ref:'John 3:16',verse:'Extra study notes '.repeat(30)}};
    revision++;
    await obs.locator('#strongsCard .sc-def').waitFor({state:'visible'});
    assert.ok(await obs.locator('.sc-def').evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>innerHeight*.07));
    assert.ok(await obs.locator('#strongsCard').evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
    console.log('PASS transparent OBS Blank, background restoration and large Strong’s meaning');
    live=undefined;revision++;
    await obs.waitForFunction(()=>window.KOGGOBSState?.live.mode==='blank');
    assert.deepEqual(await pixels(obs,[[10,10],[320,180],[30,315]]),Array.from({length:3},()=>[0,0,0,0]));
    await obsContext.close();
    console.log('PASS embedded OBS output alpha: invisible canvas, continuous opaque lower panel, and fully clear disconnected feed');

    await context.setOffline(true);
    await operator.goto(origin + '/index.html');
    await operator.waitForFunction(() => !!bible && workMode() === 'base');
    await operator.locator('[data-tab=slides]').click();
    await operator.locator('#slidesShowMedia').click();
    await operator.locator('#mediaWorkspace').waitFor({state:'visible'});
    await operator.locator('#mediaFiles').setInputFiles(path.join(root, 'icons/apple-touch-icon.png'));
    await operator.locator('#mediaDisplay').click();
    await output.waitForFunction(() => document.querySelector('#mediaScreen img')?.naturalWidth > 0);
    await phone.goto(origin + '/wifi-remote/');
    await phone.locator('#wifiOfflineStatus').waitFor();
    await operator.goto(origin + '/try');
    assert.equal(await operator.locator('main').count(), 1);
    assert.deepEqual(errors, []);
    console.log('PASS offline relaunch, lazily loaded media on Output, phone page and rehearsal');
    await require('./smoke-service-flow.cjs')(browser,origin);
    await smokeCommunity(browser,origin);
    await checkLayouts(browser,origin);
    return {...ready, scripts:ready.scripts.length};
  } finally {
    await browser?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

if (require.main === module) {
  if (!process.argv[2]) throw Error('Usage: node scripts/smoke-release.cjs <staged web directory>');
  smoke(process.argv[2]).catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = { smoke };
