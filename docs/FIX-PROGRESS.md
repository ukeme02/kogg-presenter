# Repair progress - 3 November 2026

## Whole-presenter audit and release preparation — 3 December 2026

- Preserved production: the saved main checkout was v139, but production was v140. Fetched and merged the existing NIV branch; its 95 asset hashes exactly match the current production manifest. Release candidate is v141.
- Audited the existing automated coverage for Scripture/providers, lyrics, Notes, Slides, Service/rehearsal, themes, Stream/OBS/relay, offline upgrades, library backup/Sync, media and phone connections. Reviewed server origin/edition restrictions and desktop/OBS packaging. This is a bounded audit, not proof of a bug-free system.
- Fixed song layout being lost through Quick Go/voice entry points; both now use the same song presentation function as the Lyrics deck. Added layout-aware previews, including a checkerboard for transparency, and kept broadcast preview precedence consistent with output.
- Removed repeated full-cache scans from offline progress updates and limited setup downloads to six at a time. Verified linear cache-read count, bounded concurrency and monotonic progress. Failed downloads stop queueing further work; installed releases and optional-pack migration remain protected.
- Added scripts/stage-web.cjs: stages only the pinned Git commit's web runtime into a new work folder, verifies asset hashes, excludes developer material, local credentials and untracked assets, and refuses to overwrite an existing output folder. No new dependencies.
- Python Bible converters: 11 tests passed. Focused audit fixes: 4 tests passed. Browser checks for the original three output modes/Strong’s passed earlier; the later local browser attachment failed, so the new preview changes are covered by automated tests but require visual acceptance. Native OBS test executable is absent; physical device and authenticated cross-device Sync remain acceptance items.
- Final suite: 389 Node checks passed, zero failures, one native OBS test skipped; all 11 Python converter checks passed.
- Found broken public download links: v140 web ZIP name mismatch and unpublished 0.1.3 native drafts. Restored links to published v139 web and 0.1.2 native releases; no draft installer was published without rebuilding. README download descriptions were corrected.
- Cloudflare publication is blocked: current CLI OAuth belongs to thekoggmedia@gmail.com and cannot access the existing project's account ee2d895f323e34cfb43ac02dfb0ab4ae (error 10000). Owner login to the existing account is required; no replacement project or account was created.

## Phone connection audit — 3 December 2026 (local changes)

- Restored the missing chat workspace as branch `codex/phone-lyrics-simplify` from the verified saved main checkout, without modifying the other saved copies. Not deployed.
- Consolidated online/direct-Wi-Fi preview snapshots and command/timing constants in the shared session engine. Kept encrypted online pairing, direct Wi-Fi pairing, acknowledgements, duplicate suppression and stale-preview protection.
- Fixed overlapping wake-triggered heartbeats, stale checks stalled behind a send, old connections left open by a hanging final message, startup continuing after Stop, and expiry checks delayed by background timers. No new dependencies.
- Full Node suite: 380 passed, zero failures, one native OBS transport check skipped. Added saved-layout compatibility coverage then passed all 25 lyrics/offline checks. The 95 offline asset hashes verify. Physical phone/projector and live hosted transport acceptance remain separate.

## Strong’s display — 3 December 2026

- Word and number weight increased to 900; definition to 800; supporting text to 700 with improved contrast. Real Edge rendering verified.

## Lyrics display choices — 3 December 2026

- Added Full screen, Lower third with background, and Transparent lower third in the lyrics editor. Changes update the current live song without resetting its slide; drafts/songs and Service frames retain the choice. Older songs use full screen.
- Lower thirds use the existing text renderer and auto-fit, with a transparent surrounding canvas for video compositing. Switching back to Scripture removes the lyrics layout. Blank hides the overlay.
- Isolated Edge checks passed for all three modes, text fit, label spacing, return to Scripture, live selector changes and bolder Strong’s rendering, with no browser exceptions. Evidence: `work/browser-phone-lyrics.json`, `work/lyrics-*.png`, `work/strongs-bold.png`.
- Refreshed the presenter and standalone Wi-Fi phone cache versions and integrity hashes.

## NIV through the shared connection — 20 November 2026 (v140, prepared)

- [x] Inspect the current API.Bible account and catalogue: free Starter now selects NLT, AMP and MSG. NIV11 edition ID is `78a9f6124f344018-01`; an actual authenticated chapter request returns 403 until an edition slot changes.
- [x] Extend the secure fixed-edition gateway to NIV, isolate edition caches, reuse signed anonymous reporting and preserve NLT's existing URLs. No new dependencies or offline packs.
- [x] Add NIV to the default connected picker without a personal-key prompt or duplicate saved option. Apply attribution, expiry, reference-only Sync/backups and on-demand service replay to both editions.
- [x] Pass 381 automated checks, including NIV cache separation, fetch deduplication, search attribution, service replay, expiry and delayed-request protection. Real NLT browser regression passes; live NIV testing is still pending account access.
- [x] Build 0.1.3-preview Windows/OBS packages; native host and isolated installer checks pass. Windows setup stays approximately 8.4 MB.
- [ ] Owner chooses which currently selected, unused KOGG edition NIV should replace: The Message (recommended) or Amplified. Keep NLT and the free plan. Question is pending; no account changes or paid upgrades made.
- [ ] Activate the chosen free-plan swap, verify real NIV text/copyright/reporting, publish packages and deploy v140. Production remains on verified v139 until then.

## Secure NLT connection — 20 November 2026 (v139)

- [x] Finalize API.Bible setup, confirm standard NLT on the free plan, and provision the key only as a Cloudflare production secret.
- [x] Add a fixed-edition chapter gateway, response/time bounds, origin checks, per-instance request limits and a 14-day edge cache. No new runtime dependencies or offline Bible packs.
- [x] Initialize the connected provider; prevent stale request takeover and redundant chapter-one fetching. Preserve current output when a request fails.
- [x] Display publisher attribution, reject expired output/search text, and report actual views anonymously with signed receipts and a bounded persistent retry queue.
- [x] Save references in services, named plans, backups and Sync. Load licensed words when presented; identify online NLT items in rehearsal.
- [x] Pass 376 automated checks with zero failures/skips, including Cloudflare redirect compatibility. Real isolated Edge checks cover Quick Jump, output sizing/credit, reload/replay, expiry and acknowledged reporting at phone/tablet/desktop widths. Real Psalm 119 parses all 176 verses.
- [x] Refresh Windows and OBS packages to 0.1.2-preview; native host and isolated installer checks pass. Physical projector/OBS acceptance remains separate.
- [x] Publish verified Windows/OBS 0.1.2-preview downloads and v139 web release. Deploy implementation `668802f` plus server compatibility fix `c25f3be` to https://324363bf.kogg-presenter.pages.dev. Public-site check: 12 matching assets, NLT chapter requests 200, Quick Jump/projector attribution correct, two reporting acknowledgements 204, desktop CORS allowed, unrelated origin rejected, zero browser errors. Evidence: `verification/v139-production.json`.

## Lightweight installer refresh and NLT migration — 20 November 2026 (v138)

- [x] Locate the NLT replacement route in API.Bible's official catalogue and send the authorised edition/projection/Windows licensing follow-up from KOGG Gmail. Receipt and exact body are in LYRICS-PARTNERSHIP-REQUESTS.md.
- [x] Fill KOGG's signup organization and email on the $0 Starter flow. Owner handled password/CAPTCHA; verification code retrieved on request. Remaining application configuration is pending; no managed API key is installed and replacement NLT is not active.
- [x] Fix OBS packaging omissions for media.js and media-display.js; fail builds with missing renderer dependencies. Refresh package/version metadata to 0.1.1-preview.
- [x] Refresh Windows installer metadata, current-release checksum selection and installer acceptance script. Include the full Ibibio Base Bible, keep other Bible packs optional and preserve the existing upgrade identity/profile. No new runtime dependencies.
- [x] Add an NLT retirement guard and actionable notice. Keep connected text out of installer packs. Track server key handling, FUMS, attribution, cache expiry and schedule/export requirements in NLT-MIGRATION.md.
- [x] Finish native builds, full tests, host and installer acceptance: 365 Node checks passed, no skips. Real native offline host, install, upgrade and uninstall checks passed. OBS compiled transport/renderer subset passed 3/3. An initial UI-test failure from an unguarded provider reference was corrected before release.
- [x] Commit/push implementation 85bd640. Publish desktop-v0.1.1-preview, kogg-connect-v0.1.1-preview and v138 on GitHub; each uploaded asset matched size and SHA-256. Deploy the clean archive to https://21675253.kogg-presenter.pages.dev. All 13 canonical live comparisons passed, including landing markup/style/motion, 4K and responsive artwork, operator/provider code and Ibibio. Evidence: work/v138-github-releases-published.json and work/v138-live-verification.json.

Physical projector/phone/OBS acceptance remains separate from automated verification. The user's untracked data/hymns-basic.json is excluded.

### Landing visual revamp — same release

- [x] Preserve KOGG wordmarks, Nunito Sans Expanded and blue theme; replace the repeated narrow layout with a wide artwork-backed hero, atmospheric service section and clearer visual hierarchy.
- [x] Generate original sanctuary and blue-light artwork using the built-in image tool. Supply responsive WebP assets and 4K resized exports; document prompts, original resolution and file sizes in LANDING-ART-2026-11.md. Images do not enter mandatory Base precache. No new app runtime dependencies.
- [x] Replace major demo/navigation glyphs with consistent SVG line icons. Remove the Enable motion prompt and footer toggle; motion begins automatically, respecting OS reduced-motion and existing focus/offscreen protections.
- [x] Real isolated Edge checks passed at widths 360, 390, 768, 1024 and 1440 without page overflow. All eight deck tabs, service bullet projection, light/dark themes and automatic/reduced motion passed; no script or HTTP resource errors. Evidence: work/landing-v138-browser.json and work/landing-v138-{desktop,phone,dark,service}.png.
- [x] Rebuild Windows package with artwork and current runtime: 8,409,016 bytes; native upgrade identity and saved profile retained. Full checksum is in the release manifest. OBS setup is 574,464 bytes.
- [x] Fresh 390px/2x phone check also passed with the full Scripture tour open and no horizontal overflow; browser selected the 39 KB 1280px hero image instead of the 4K file. Final local verification uses isolated headless Edge, not the owner's signed-in browser/profile.
- [ ] Fill remaining API.Bible application fields when the owner brings that tab to the front. The visible desktop is on an unrelated chat; no unrelated account fields changed.

## Full functionality audit — 20 November 2026 (v137)

- [x] Read current code, compare production, check KOGG provider replies and audit all eight decks at desktop, phone and tablet viewport sizes.
- [x] Repair connected verse numbering, documented API.Bible parsing, incomplete NLT chapter caching, delayed Strong’s overlays and delayed translation changes overwriting newer output.
- [x] Correct remaining three-Bible landing copy and provider access claims; add the official NLT retirement date (1 January 2027). Keep blue styling, fonts and motion intact; no new runtime dependencies or mandatory downloads. Fix the reduced-motion prompt covering header navigation. Final landing/worker checks: 34 passed.
- [x] Validate 364 Node tests (zero failures/skips), 11 converter tests and 93 offline hashes. Real browser checks include hymn projection, Notes bullets/splitting, title slides into Service and running landing motion. Compiled OBS transport test passed.
- [x] Record scope, evidence, open findings and recommended next steps in AUDIT-2026-11-20.md. Check three new provider replies; no outbound mail this audit.
- [x] Restore original KOGG Supabase project: owner signed into ukeme02@gmail.com; dashboard confirmed the project was paused. Resumed it, verified restoration complete and DNS recovery. Hosted remote connected to the Base operator; Next and Blank reached it. Physical-phone and authenticated media Sync rehearsal still pending.
- [x] Commit/push 67dbeb4. Reconnect the correct Cloudflare owner and refresh Wrangler with limited Pages permissions after owner approval. Deploy clean v137 archive to existing project: https://317d3a59.kogg-presenter.pages.dev. All ten canonical production comparisons passed, including Ibibio. Live lyric endpoint returned 16 ready results for Amazing Grace. Windows/web download packages still lag and need a separate release.

## Full Ibibio in Base and provider replies — 17 November 2026 (v136)

- [x] Send authorised replies from KOGG Gmail to API.Bible (offline view reporting) and Bible Brain (full Ibibio bundling/download terms and full Efik route). Sent receipts and exact message bodies are recorded in LYRICS-PARTNERSHIP-REQUESTS.md. No provider account or paid agreement activated.
- [x] Verify official Biblica Open Ibibio Contemporary Bible 2025, revision 2, including its archive's explicit CC BY-SA 4.0 licence. Pin archive hash, retain original licence, source metadata, attribution and adaptation notice. Full Efik remains separate and pending.
- [x] Import all 66 books, 1,189 chapters and 31,103 verses. Validate Unicode and verse numbering; no replacement/control characters or absent verse slots. Text is 4,541,097 bytes, 1,250,090 bytes with local gzip compression (not a measured network transfer).
- [x] Per the owner's updated requirement, include Ibibio as the fourth Base Bible. Cache during initial offline setup, protect it from optional removal, expose it in the picker/version chips and keep KJV as the initial selection. Other editions remain optional. Only the selected Bible is indexed in memory; no runtime dependency/audio added.
- [x] Update landing, offline readiness copy, product requirements and next Windows build's core-file allowlist. Published Windows preview remains v127; it is not rebuilt or replaced by this browser release.
- [x] Validate 359 app regression tests, 11 converter tests, 93 offline asset hashes, and 112 focused operator/cache tests. Real browser verified Ibibio Genesis projection, Ready offline, then both operator and output reload after the local server was stopped. Evidence: work/ibibio-v136-full-tests.txt, work/ibibio-focused-tests.txt, work/ibibio-v136-browser.png, work/ibibio-v136-offline-output.png.
- [x] Commit and push implementation `1c141bd` to main. Verify all 93 offline hashes in the clean Git archive; user's untracked hymn file excluded.
- [ ] Publish production: blocked by Cloudflare account mismatch. Current CLI OAuth and browser both expose only thekoggmedia@gmail.com's account (`69a29a79ce290a0dbe78e51542c37e4c`); the existing project belongs to recorded account `ee2d895f323e34cfb43ac02dfb0ab4ae`. Default deployment returned project not found; explicit correct-account deployment returned authentication failure. Browser account switcher confirmed only the other account and the KOGG project page denied access. Do not create a replacement project or claim this release live.
- [x] Check production after the GitHub push: all eight changed runtime files still differ from v136; the Ibibio path falls back to HTML rather than Bible JSON. Evidence: work/v136-live-verification.json. Ready-to-deploy clean package: work/publish-v136. Resume deployment after the owner reconnects the Cloudflare login that can access the existing project.


## Lightweight optional Bible management — 12 November 2026 (v135)

- [x] Show actual cache-backed offline status in More Bibles, rather than treating a remembered picker entry as proof of a stored text. Distinguish unavailable browser storage from a saved download. Opening the menu inspects storage without fetching any Bible text.
- [x] Show the actual uncompressed file size for all 15 optional Bible packs. Add a small native loading indicator and keep status visible beneath the scrolling list. Prevent duplicate menu actions while a download/removal is running; failed downloads retain current projection.
- [x] Add Remove download for cached optional editions. Protect the currently selected edition and the Base Bible/lexicon/hymn files. Remove only the exact optional file from KOGG release caches and its remembered picker entry, leaving schedules and projection intact. Delay removal while a service-worker update is installing/waiting to avoid copying the file back during migration.
- [x] Update pending-edition wording: full Efik has been located but permission/text delivery is pending. Preserve the separate existing NLT online connection label; this is not a new API.Bible activation or offline NLT pack.
- [x] Keep every optional Bible out of Base preparation. No new text packs, third-party dependencies, audio or provider requests added. New storage helper is under 2 KB before compression. No accounts, payments or licences activated.
- [x] Validate: 356 app tests passed after rerunning the full suite with loopback access for the OBS test (initial sandbox-only run blocked that test). Fresh browser verified Efik download, cache-backed status, selected-edition removal protection, switching to KJV and removal. Final browser layout keeps feedback visible; screenshot `work/bible-downloads-v135.png`. Focused final catalogue checks and packaged hash verification are recorded with release completion below.
- [x] Committed and pushed `835aa09`; published v135 at https://a428e429.kogg-presenter.pages.dev/. All 92 packaged offline asset hashes passed; all six changed canonical production files matched the archive byte-for-byte. Final focused checks passed 110/110 (including the added all-pack size/Base-exclusion regression). Evidence: `work/bible-v135-full-tests.txt`, `work/bible-v135-final-tests.txt`, `work/v135-live-verification.json`. Temporary preview servers stopped.

Full Efik and new licensed editions still await provider responses. Windows preview installer remains v127. User's untracked `data/hymns-basic.json` remains untouched.

## Full Efik and provider reply review — 12 November 2026

- [x] Verify full Efik ENA, including Old Testament, on YouVersion and the Digital Bible Society catalogue. Identify BSN as publisher and distinguish DBL text entry `f8930f5c215d1607` from the full audio entry. No openly licensed full text verified; optional ELNT remains NT-only.
- [x] Check KOGG Gmail: substantive API.Bible and eBible replies; automated Biblica and Bible Brain acknowledgements; no BSN, YouVersion or AO Lab reply found. Record evidence and next actions in LYRICS-PARTNERSHIP-REQUESTS.md.
- [x] Reply to API.Bible under the owner's existing outreach authorisation, asking about one centrally managed KOGG account, per-device offline caches/reporting and full Efik availability. Sent message `1a1d11bd9ba9e9f4`; no account, contract or paid plan activated.
- [ ] Obtain BSN permission and approved full-Efik machine-readable text, including optional offline-pack distribution terms. Original request sent 11 November; avoid a duplicate immediate follow-up.
- [ ] After approval, validate the complete edition and add it as a separate optional text-only download. Preserve the lightweight Base download and distinguish editions accurately.

Research/outreach documentation only. Browser release remains v134; no runtime files changed and no additional deployment required. User's untracked hymn file remains untouched.

## Optional Efik New Testament — 12 November 2026 (v134)

- [x] Confirm the official [Open.Bible Efik Living New Testament 1995](https://open.bible/bibles/biblica-open-efik-living-new-testament-1995), revision 4, is CC BY-SA 4.0. Download its USX archive and pin its SHA-256. Retain copyright, attribution, source revision and adaptation notices. This does not authorise the separate full Bible Society of Nigeria edition.
- [x] Convert all 27 New Testament books, 260 chapters and 7,958 verses into a 1,234,078-byte optional text pack. Preserve Unicode and verse numbers. Retain canonical book indices with explicitly unavailable, text-free Old Testament slots; no translated, generated or substituted passages. Include reproducible converter and receipt.
- [x] Add ELNT — Efik Living New Testament (1995) to More Bibles with scope, size and licence. Persist the picker choice, cache only after selection, and carry the cached pack through release upgrades. Base remains the existing three Bibles; no runtime dependency or startup text download added.
- [x] Restrict book navigation and Quick Jump suggestions to available books. Stop safely at Matthew/Revelation; search only actual text. If an Old Testament passage is live during selection, keep its original output and explicitly explain that Efik contains the New Testament only. Remove premature “On screen” success feedback on version chips.
- [x] Update landing library copy and offline-readable Bible credits. Full Efik remains tracked separately as awaiting an approved distributable source. Existing Windows preview installer is unchanged.
- [x] Validate every verse for replacement/control characters and preserve the source checksum. 349 app regression tests and 8 converter tests passed. Initial full-suite OBS tests hit sandbox localhost restrictions; the authorised rerun passed completely. Browser verified selecting Efik while KJV Psalm 23:1 remained live, then presenting Efik John 3:16. With the local server stopped, reload restored ELNT and a new Output window displayed the Efik passage. Evidence: `work/efik-full-tests.txt`, `work/efik-offline-output.jpg`.
- [x] Committed and pushed `09e7664`; published v134 at https://8505a321.kogg-presenter.pages.dev/. All 91 packaged offline hashes passed. The seven changed canonical production files, including the complete Efik pack and landing page, matched the committed archive byte-for-byte. Final operator/pack/offline checks passed 106/106 after restoring version-chip labels on failed loads. Evidence: `work/v134-live-verification.json`, `work/efik-release-tests.txt`. Preview servers stopped; unrelated untracked `data/hymns-basic.json` remains untouched and unpublished.

## Optional eBible packs — 12 November 2026 (v133)

- [x] Review each edition's published redistribution terms on eBible.org. Add complete Yoruba Contemporary (OYCB), Hausa Contemporary (BSRK), Igbo Contemporary (BIUO), and Majority Standard Bible (MSB). The first three are CC BY-SA 4.0; MSB is public domain. Nigerian Pidgin is excluded because its listed edition is all rights reserved. Efik remains a separate incomplete integration; correct the stale claim that only scans exist.
- [x] Keep all four packs optional. Base still downloads exactly KJV, BSB and KJV Strong’s plus its lexicon and the existing 300 hymns. No new browser dependency, audio, image or remote request at startup. Text pack sizes: Yoruba 5.39 MB, Hausa 4.00 MB, Igbo 5.11 MB, MSB 3.96 MB, before HTTP compression.
- [x] Add a reproducible Python standard-library USFX converter, pinned archive hashes, source manifest, and import receipts. Preserve 66 canonical books and 1,189 chapters in every pack. Preserve Unicode and verse-number gaps; omit headings/footnotes/lexical markup. Numbered Habakkuk 3:1 is retained even though the source wraps it in a heading. Empty MSB milestones are preserved rather than renumbered.
- [x] Include copyright, original edition names, source links, changes and CC BY-SA attribution in each JSON and an offline-readable credits file linked from More Bibles and the landing page. Adapted pack titles do not use the Biblica trademark; source titles identify the originals. Formatting contributions to the three CC packs use the same licence.
- [x] Show language, size and licence in More Bibles. Retain successfully loaded optional versions in the picker and restore the last selected version after reopening. Loading status confirms offline storage only after a cached copy is found; failure preserves the prior projection. Absent verse buttons are disabled; blank verses do not become search results or shift references.
- [x] Verify all text for replacement/control characters, complete chapters, exact sample wording, expected numbering gaps and source/output hashes. Full app regression suite: 344 passed. Converter tests: 5 passed. Browser verified all four downloads, Yoruba John 3:16, saved selection after reload, and Igbo John 3:16 in a separate Output window with the local server stopped. Evidence: `work/ebible-full-tests.txt`, `work/ebible-offline-output.jpg`.
- [x] Committed and pushed implementation `3dbebbd`; deployed v133 at https://09d788ea.kogg-presenter.pages.dev/. All 90 packaged offline hashes verified. Canonical production operator, landing, app script, service worker, catalogue, credits and all four Bible packs matched the committed archive byte-for-byte (10/10). Landing propagation initially served v132, then matched v133 on a targeted retry. Proof: `work/v133-live-verification.json`. Test server and browser tabs closed.

Sources and exact edition licences: [Yoruba](https://ebible.org/find/details.php?id=yor), [Hausa](https://ebible.org/find/details.php?id=hausa), [Igbo](https://ebible.org/find/details.php?id=ibo), [MSB](https://ebible.org/find/details.php?id=engmsb). This is a tested first batch, not a claim that every eBible edition can be redistributed. The existing Windows preview installer remains v127; its next build will include the updated catalogue and download allowlist while excluding these optional texts from the installer payload. Pre-existing untracked `data/hymns-basic.json` remains untouched and unpublished.

## Outreach completed and replies reviewed — 12 November 2026

- [x] Verified the Gmail connector's Koog account is koggpresenter@gmail.com and checked Sent before sending; the six earlier requests were not duplicated.
- [x] Sent the seven remaining requests: Bible Brain, Open Hymnal, Singing the Faith Plus, Praise Trust, YouVersion Platform, AO Lab and Biblica/Open.Bible. Each send returned a Gmail message ID and SENT label. All 13 initial enquiries have now been sent; delivery and permissions are not implied.
- [x] Read eBible's reply: Michael recommends USFX ZIP imports from the translation finder, subject to each edition's compatible licence; absent/incompatible licences require contacting the copyright owner. Sent a thank-you reply in the same thread (message 1a1d0464c0755dfe).
- [x] Read API.Bible's automated receipt. No substantive approval yet; no reply to the automated notice was needed.
- [x] Read Biblica's automated acknowledgement after sending: allow at least 15 business days; avoid duplicate follow-ups. No content licence granted. All seven new requests plus the eBible reply were independently verified in Sent.
- [ ] Review future provider responses and exact edition permissions before activating additional content.

The earlier connection blocker is resolved by explicitly selecting the Koog Gmail account. No runtime changes, agreements or payments.

## Additional provider outreach — 11 November 2026 (historical)

- [x] Owner authorised writing to all ten additional Bible/hymn candidates.
- [x] Sent tailored requests from koggpresenter@gmail.com to API.Bible, Bible Society of Nigeria and eBible.org. All three appeared in Gmail Sent at approximately 08:47 WAT. Do not resend.
- [x] Prepared the other seven requests and preserved their full text, verified contacts and statuses in LYRICS-PARTNERSHIP-REQUESTS.md.
- [x] Send Bible Brain, Open Hymnal, Singing the Faith Plus, Praise Trust, YouVersion Platform, AO Lab and Biblica/Open.Bible requests. Completed 12 November; see above.

Former blocker: browser control disconnected and the connector initially exposed only the other mailbox. Resolved 12 November through the explicit Koog account selection; no need to reconnect or resend earlier requests.

## Provider outreach — 10 November 2026

- [x] Sent the three owner-approved requests to Sovereign Grace Music, Worship Start and hymnal.net from koggpresenter@gmail.com; verified all three in Gmail Sent (approximately 20:18 WAT). Evidence: work/kogg-partnership-sent.png.
- [x] Expanded LYRICS-SOURCE-ACCESS.md with Bible and hymn organisations, official contacts, free-access conditions and next steps. Identified an openly licensed Efik New Testament separately from the full BSN Efik Bible, and the current API.Bible free Starter offering.
- [ ] Receive and review partner replies; no permission has yet been granted by these enquiries.
- [x] Select additional candidates; see the 11 November outreach section for sent and remaining requests.
- [ ] Review exact text editions/licences and integration requirements before importing or activating new content.

Documentation/outreach only; browser release remains v132. Existing untracked data/hymns-basic.json remains untouched.

## Christian online sources and automatic imports

Release v104 adds Christian songs & hymns as the default online scope. Hymnary's documented CSV search returns source-labeled hymn candidates; selecting one imports its public-domain text into slides. Supported hymnal.net page links import MusicComposition structured lyric text, preserving stanza breaks and source credits. Existing LRCLIB/lyrics.ovh retrieval stays available under the explicit All music sources scope. A failed Christian search never silently queries general databases.

Google discovery follows the chosen scope: Christian mode restricts its link to Hymnary, hymnal.net and hymnlyrics.org; All music sources uses general search. Google results themselves are not scraped or automatically imported; supported source links are pasted into the importer. This is source-based selection, not a claim to classify every song's theology. Christian-only coverage can miss modern worship songs available in general databases. Musixmatch still requires API access and is not advertised as connected.

Validation: 198 checks pass; 38 relevant checks passed again after updating landing source credits. Verified live Hymnary CSV and public-domain page formats; live hymnal.net import returned Amazing Grace with four stanzas. Local DNS failures intermittently affect Hymnary probes. Imports enforce fixed host/path allowlists, reject redirects, limit responses and time out; structured content is parsed as data and escaped in the operator. User's untracked hymn file remains excluded.

## Responsive Lyrics and Notes repair

Removed fixed viewport heights that collapsed the two projector monitors. Both retain 16:9 frames with fitted text, references and tag/alert placement. Desktop uses three columns; tablets place the monitor above the editor beside the library; phones stack readable controls and a rectangular monitor. Compact Scripture docks discard desktop grid spans. Docks settings now use a native modal dialog with opaque background, focus isolation, Close and Escape.

Bible search is isolated in its own password-free search form with autocomplete/password-manager exclusion hints. Browser verification presented John 10:16 from remembered words without sign-in. Third-party password-manager overlays cannot be universally controlled by site markup; the original reported prompt was not reproduced.

Lyrics search separates local results from online sources, labels offline hymns/session/saved songs, and offers a local filter. Online results distinguish lyrics-ready records from unverified title matches. Fetches have individual deadlines and title lookup races two sources, so one slow source does not block available lyrics. AZLyrics and Musixmatch website links are available for manual copy/paste, not automatic imports; authenticated Musixmatch API integration remains a separate connection requirement.

Every lyric slide has Quick Edit, preserving repeated order and requiring an explicit Display to update output. Notes adds text import/export and Ctrl/Cmd+Enter to display. Notes previews include underlying live Scripture/lyrics when showing a tag or alert. Existing bullets, splitting, live typing and yellow emphasis remain.

Validation: 193 automated checks pass. Browser widths checked: 320, 390, 820 and 1440 pixels. No horizontal page overflow at the measured phone/tablet widths. Verified modal behavior, Bible search, offline hymn display, quick editing, Notes bullets, and 16:9 monitors. Browser console had no warnings/errors in the final local check. Evidence is in docs/deck-evidence-2026-11-03. These are browser viewport tests, not physical iOS/Android tests. Final cross-deck fix moves the modal outside the hidden Scripture tab; 63 relevant checks pass afterward, and opening/closing it from Lyrics was browser-verified. Release cache v103 supersedes v102.

Audit baseline: dec9301. Separate tested commits; no database schema changes.

| Issue | Status |
| --- | --- |
| F01 sync baseline/data overwrite | Fixed; regression tests |
| F04 pending sync after mode change | Fixed; regression tests |
| F02 Bible encoding | Fixed; reversible repairs, structure preserved |
| F03 stale release/data cache | Fixed; content-hash migration and complete release cache |
| F06/F07 service themes | Fixed; shared item-aware presenter |
| F08/F09 live sizing and screen-fill default | Fixed; active-theme controls, automatic maximum fit |
| F12 temporary session output cleanup | Fixed; playback preserves session identity |
| F05 output assignment | Fixed; targeted checks |
| F10 Lyrics tapping | Fixed; targeted checks |
| F11 conditional controls | Fixed; targeted checks |
| F13 install feedback | Fixed; targeted checks |
| F14 paragraph spacing | Fixed; targeted checks |
| F15 landing annotation | Fixed; targeted checks |

Step 1: 176 checks. Sync baseline acceptance and stale-mode cancellation.
Step 2: 179 checks. Repaired 1,863 KJV and 1,953 ASV verses; retained 66 books and 31,102 verses each. Updated files migrate by content hash; no mid-service worker activation.
Step 3: shared item-aware service playback, prepared themes, session cleanup and live-theme adjustment.
Step 4: 182 checks. Projection fills the usable area by default, with safe 4vw/4vh edges and reference space. Quick sizing changes fitted scale, with explicit Maximum fit feedback; manual sizing remains available.

Run node scripts/update-asset-manifest.cjs before tests/deployment after cached-file edits. Physical hardware/two-account gates remain in the audit report.

Step 5: surplus windows retire after hot-unplug; Lyrics taps toggle from pre-gesture state; hidden controls stay hidden; paragraph breaks are preserved; accepted installation feedback resolves the platform in scope; manual hero selection preserves knowledge emphasis.

Step 6: Explorer is now the app quick-settings launcher. It opens circular size, alignment, docks, voice, theme, lock and mode controls; it is draggable, closes outside/Escape, and indicates active microphone listening. It starts closed unless the user explicitly saved it open. Landing features include automatic full-screen fitting and Explorer settings.

Step 7: 187 checks pass. Theme edits broadcast explicitly to existing outputs and also respond to storage events; fitting runs immediately in background/OBS windows and after fonts load. Output placement waits for fullscreen exit before moving; an output deliberately opened on the console screen stays windowed. Release cache: v101.

Browser verification: fresh Base installation, 2 Corinthians 4:6 at maximum fit, live decrease/increase (70.7047px to 67.1695px and back at 1280x720), long Esther 8:9, Lyrics first-tap emphasis, hidden Notes controls, corrected KJV punctuation, and landing sample knowledge emphasis. No warning/error logs on the final projection and landing checks. Previous-release cache migration was exercised locally; updates intentionally wait for all old app and Output clients to close.

Projection proof: docs/repair-evidence-2026-11-03/projection-max-fit.jpg. The old functional audit remains the before-fix record. Hardware, browser-permission, provider-backed content and authenticated two-device gates remain unverified; backend advisory settings are separate review items. The user's untracked data/hymns-basic.json was not changed or included in the release.

Release: seven repair commits, through 3b6783d, pushed to main. Cloudflare Pages reported successful production deployment at https://b736754b.kogg-presenter.pages.dev (v101). First deploy attempt failed DNS; retry completed successfully. Independent public URL smoke testing was blocked by local DNS/navigation failures, so public reachability remains unconfirmed from this machine. Local previous-install upgrade to the final release was confirmed after closing every client: A-minus changed output 63.6342px to 60.099px immediately. For existing users, close every KOGG app and Output window/tab, then reopen online after service.

## 4 November 2026 — Slides deck and bounded desktop Lyrics (v105)

- Added Slides between Notes and Service: service-moment presets, custom titles, ordering, deletion, one-tap display and whole-deck navigation.
- Uniform styling shares background, image, darkening, font, colour and size; free form restores each slide's own saved design. Manual text sizing still shrinks to fit; optional maximise fills available space.
- Design and live monitor views retain 16:9 proportions. Edits do not mutate already-live output or saved Service copies. Uploaded images use the existing resizing/IndexedDB path.
- Drafts persist per tab in Base, per device in Local/Sync. Adding slides to Service includes their theme and background in existing named-plan, backup and cloud-library flows. Extended library validation for text service items. Draft workspaces themselves are not cloud-synced.
- Desktop Lyrics uses main's available height at >=1001px width / >=601px height: search, editor, order and projector panels remain within the screen. Long content scrolls inside panels. Grid rows retain full card height instead of compressing into lines. Smaller screens use responsive flowing layouts.
- Fixed Local mode entry showing an empty overlay: the Local continuation panel is now explicitly revealed.
- Landing update cards describe Slides and the desktop Lyrics layout. Offline cache v105 includes both new scripts and regenerated content hashes.

Validation: 205 automated checks passed. Browser checks covered 1440x900, 1280x720, 1024x640, 768x1024 and 390x844; no horizontal overflow at tablet/phone sizes. Thirty lyric slides stayed within the desktop deck with internal scrolling. Verified preset display, free-form style change, image upload/remove and design/live views. Local-mode entry now opens and closes normally. Output reported connected; physical extended-display placement was not re-tested. Local draft testing used a separate origin; the user's untracked data/hymns-basic.json remains untouched.

Evidence: work/slides-desktop.png and work/lyrics-desktop-fixed.png (local ignored screenshots). Existing installations must close all KOGG app and Output clients and reopen online to activate the update safely.

## 5 November 2026 — Notes repairs and clearer deck controls (v106)

- Notes templates select the correct format immediately, with a 10-step draft undo rather than a blocking native confirmation. Undo never changes live output and clears on a mode switch.
- Visible bullet editing and Enter continuation; empty bullet markers do not create phantom points. One-point-per-slide and grouped splits retain auto-fit and existing emphasis.
- Preview and Output have a continuous, initially visible scrolling alert with slow/normal/fast and explicit static mode. Explicit ticker motion is independent of reduced decorative motion. Track nodes survive unrelated rerenders; alerts reserve room above the reference label.
- Separate Stop alert / Hide name tag / Hide note slides actions preserve the other output layers. Contextual Notes controls and bounded desktop layout reduce clutter.
- Lyrics library and online panes are separate. Search stays visible while results scroll. Display / Save / Service are primary; extra editing and order tools are disclosed on demand.
- Landing release descriptions updated. All-deck recommendations and implemented scope recorded in docs/DECK-USABILITY-2026-11-04.md.
- Validation includes actual Output DOM markers and movement, template switching, tags, split navigation, static/stop behavior and responsive layouts. The user's untracked data/hymns-basic.json remains untouched.

Final validation: 209 automated checks passed. Browser evidence: work/notes-repaired.png and work/lyrics-simplified.png. Live Output checks confirmed semantic bullets, name tags, slide navigation, moving/static/stopped alerts and reference-label clearance.


## 6 November 2026 — Stream deck, typing-to-jump and organized Tools (v107)

- Scripture: letters and numbered-book prefixes focus Quick Jump and reveal it if hidden. Editing fields, IME composition, modal dialogs and command shortcuts are respected. Alt+B / Alt+L retain Blank / Logo access.
- Stream follows Service. Capture guidance for OBS, YouTube, Facebook, StreamYard and other platforms; optional local-bridge Browser Source URLs for full, transparent and graphics-only feeds. This supplies visuals, not an encoder or remote broadcast start/stop control.
- Now-ministering, speaker, welcome and announcement templates; banner/minimal/spotlight designs, position, size and accent controls. Notices have scrolling/static modes and speed. Countdown controls moved here from Tools.
- Draft edits require Show to affect output. Base drafts are session-scoped; Local/Sync drafts stay on this device. Tags and alerts share the Notes output layers. No independent projector/broadcast layout yet.
- Bridge health check supports retry and reports reader count without claiming that readers are necessarily OBS. Fresh installs no longer report an empty bootstrap as a failed connection. Logo style is included in bridge output settings.
- Tools has four selectable categories: Account & Sync, Bible versions, Backup & voice, Output & help. Stream has bounded desktop panels, responsive tablet/phone flow, and a 16:9 preview with resizing observation.
- Active name tags reserve output space above them; the shared preview also keeps passage text above the tag. Countdown input is bounded to 1–120 minutes.
- Landing updates describe the delivered features and next independent broadcast layouts. Offline release v107 includes both Stream scripts.

Validation: 218 automated checks passed, including measured live-tag clearance and reset. Browser checks at 1366x768, 820x1180 and 390x844 covered typing-to-jump, templates, show/hide, scrolling notice, Tools categories and light/dark mode. Local bridge with a separate output reader confirmed transparent background, graphics-only filtering and live notices. Screenshot: work/stream-deck-v107.png. Final browser recheck on 6 November was unavailable because browser use was disabled in Work settings; automated regression and deployed-file checks remain available. Hardware OBS capture and an actual broadcast were not performed.

Next priorities: independent broadcast/projector layouts; a packaged local bridge that avoids a Node setup; then a phone remote and service rehearsal/recovery controls. The user's untracked data/hymns-basic.json remains untouched.


## 6 November 2026 — Browser-first landing story and voice roadmap (v108)

- Reframed the hero around “Your browser. Your worship desk.” and the practical benefits of opening without an account, preparing offline essentials, and carrying a synced library to another device.
- Added an eight-deck feature directory using native expandable cards, including Scripture, Lyrics, Notes, Slides, Service, Stream, Themes and Tools. Condensed release notes avoid repeating the full feature list.
- Prominent current voice-input section explains reference lookup, remembered-word search, commands and microphone on/off feedback. Decorative waveform does not access a microphone.
- Minister-listening AI is explicitly planned, with a proposed suggest/review/display flow, no release claim, and a feedback email link. Added it to the roadmap.
- The “first ever browser presentation tool” claim was not published: GoSlide's own app page confirms an existing browser controller. Marketing emphasizes verified KOGG capabilities instead.
- Preserved the original font, blue palette, existing motion and interactive previews. No new scripts, libraries or external requests; native disclosures work without JavaScript. Tablet navigation collapses earlier to accommodate feature and voice links.
- Validation: 15 targeted landing/offline checks passed; HTML nesting, unique IDs and section anchors checked. Browser-based visual recheck unavailable because local browser use is disabled in Work settings. No current-layout screenshot claimed.


## 6 November 2026 — Interactive eight-deck landing tour (v109)

- Replaced the two-tab demo with a single eight-deck workbench: Scripture, Lyrics, Notes, Slides, Service, Stream, Themes and Tools. Moved it immediately after the hero facts/service flow, with a clear Start presenting action.
- Removed the duplicated eight-card feature directory. Its navigation anchor now opens the tour. Existing blue palette, Nunito wordmark styling, hero motions, ticker, Explorer and voice roadmap remain.
- Scripture retains real lazy-loaded KJV book/chapter/verse and reference lookup. Lyrics retains actual blank-line parsing and selectable slides. Added editable bullet notes, service-moment titles/backgrounds, a three-item service queue, explicit Show/Hide name tags, theme/font/size controls and a guided Tools category explorer.
- Samples are local page state only: no storage, account handling, microphone access or output connection. User-entered text is inserted as text nodes. Keyboard arrows/Home/End move across all eight tabs without resetting edits.
- Responsive tour tabs use four columns on desktop/tablet and two on narrow phones; panels become a single column below 900px. Preview sizing observes its container and font readiness. No extra library dependencies.
- Validation: 20 targeted landing and offline checks passed, including five new behavioral tests. HTML nesting, section anchors and unique IDs validated. Browser visual inspection remains unavailable because local browser use is disabled in Work settings; no claim of a fresh screenshot or rendered-layout verification.


## 6 November 2026 — App-shaped landing previews and shorter copy (v110)

- Scripture tour mirrors the operator's four upper docks (Books, Chapters, Verses, Memory) and three lower docks (Quick jump, Whole-Bible search, On the projector), with bounded dock content and chapter/verse controls. Real KJV searches and recent-passage recall remain isolated from the app's library/output.
- Reworked tour chrome into eight compact deck tabs. Lyrics, Notes and Stream use their corresponding three-part workspace layouts; Lyrics slide cards sit beside the editor, with a separate rectangular output. Added selectable public-domain hymn samples and point templates. The remaining decks retain working previews with compact dock headings.
- Shortened the hero, feature benefits, voice, display, broadcast and partnership copy. Screen setup, OBS instructions, release notes, roadmap and platform details are native expandable disclosures. Preserved blue branding, the Nunito font, animated hero/ticker and floating Explorer.
- Responsive breakpoints rearrange Scripture into two columns on tablets and stack the lower docks on phones; three-part decks reflow without fixed page widths. Existing motion pauses offscreen.
- Validation: 44 targeted automated checks passed, covering all eight tabs, real Scripture lookup/search/history/navigation/retry, hymn switching, note templates, preview controls, JavaScript parsing and offline asset integrity. HTML nesting and section links checked. Browser visual QA was attempted but remains disabled in Work settings; responsive rendering has not been visually verified in this release.
- No added runtime library. The user's untracked data/hymns-basic.json remains untouched.


## 6 November 2026 — Restore visible landing-page sections (v111)

- Corrected v110's overuse of collapsed sections. Screen setup, current improvements, device support and roadmap now have visible cards with concise text.
- OBS now has two illustrated connection cards; detailed instructions expand within each card. Voice input shows its three-step flow immediately. FAQ and technical details retain disclosures.
- Restored section depth with spacious cards, two-column update/broadcast layouts and a responsive roadmap grid. Preserved app-shaped demos, existing animations, font and blue theme.
- Validation: 44 existing targeted checks passed. HTML nesting, anchors, unique IDs and visible main card grids checked. No browser-rendered visual verification: browser access remains disabled. Offline release v111 updates the changed assets.


## 7 November 2026 — Theme studio cleanup (v112)

- Replaced the mixed long form with keyboard-accessible Text, Background, Layout and Logo categories. Existing values and handlers are preserved; category changes do not save, apply or replace a draft.
- Theme selection/New stay above the editor. Destructive theme management is separated from styling controls. Logo remains a picker within its own category, with an explicit Send logo to output action.
- Preview keeps a 16:9 composition and fits sample text to its actual dimensions, including automatic/manual sizing and quick-edit scale. Save/Apply and status remain outside the scrollable editor. Layout reflows for smaller screens.
- Added a lightweight studio script to the offline shell. Landing release card reflects the delivered theme organization.
- Validation: 112 targeted operator, output, theme navigation/sizing, regression and offline checks passed. HTML nesting and retained control IDs checked. Browser visual verification was attempted but remains unavailable because browser use is disabled in Work settings.
- Recommended next: separate congregation/broadcast layouts, then phone remote control and service rehearsal/recovery. Minister-listening AI remains a later exploration.


## 7 November 2026 — Next build sequence

- [x] Stage 1: independent room/broadcast layouts, explicit graphics routing, source URL and preview; implemented and tested; publication tracked below.
- [x] Stage 2: paired phone remote, connection feedback and bounded controls; implemented and tested; publication tracked below.
- [x] Stage 3: private service rehearsal and readiness checks; implemented and tested; publication tracked below.

Preserve the lightweight browser/offline core. Each stage receives a separate commit and release. Browser visual inspection is unavailable until browser use is enabled in Work settings.

### Stage 1 implemented — independent broadcast layout (v113)

Stream → Layouts configures full-canvas or lower-third broadcast styling, a separate theme, and tag/notice routing. The normal projector retains its theme and full-screen composition. Browser Source → Separate broadcast supplies the dedicated transparent URL; the monitor switches between room and broadcast. Both feeds share passage navigation. Existing feeds retain their previous defaults. 117 targeted checks passed, including route isolation and invalid-input fallbacks; physical OBS and browser rendering remain unverified.

### Stage 2 implemented — paired Wi-Fi remote (v114)

Optional `--remote` bridge mode serves a phone controller with acknowledged Previous/Next/Blank/Resume. Pairing is laptop-only; random session links can be revoked. Explicit private-IP Host checks, same-origin checks, authenticated phone APIs, restricted phone assets, revision checks, deduplicated command IDs and a single operator connection bound the control path. Default bridge remains loopback-only. The operator shows network choices when multiple adapters exist. No account/internet is needed, but the laptop must run the optional Node bridge. Automated authorization, command acknowledgement, stale/duplicate rejection and revocation checks passed. Physical phone/firewall testing remains outstanding.

Publication note: v113 upload has twice failed resolving Cloudflare's API. Source commits are saved; publishing is pending retry while the remaining stage is completed.

### Stage 2 extension — online Sync remote (v115)

User requested both connectivity options. Added an explicit online session using existing signed-in Sync and private pairing links. Supabase Broadcast transports AES-GCM packets; the key remains in the pairing link/session and command state never enters the library. Phones sign in and wait for live operator acknowledgements. Session close, sign-out/account change and leaving Sync stop control. No new database schema is required; actual service availability still depends on project Realtime settings. Wi-Fi remote remains available separately. Automated encryption/tamper/session-isolation and authenticated transport lifecycle checks added; a real two-device account test remains outstanding.

### Stage 3 implemented — private rehearsal and readiness (v116)

Service → Rehearse & check snapshots the service without mutating live output or the queue. Its navigable 16:9 preview retains per-item themes and bullets. Checks cover empty/crowded slides, missing theme/background assets, actual offline-worker readiness and Output-window presence. Physical screen/OBS/phone connectivity is not inferred from these checks. The operator smoke test confirms rehearsal navigation leaves cp_live unchanged. Landing updates now explain independent output layouts, both phone-remote paths and rehearsal; delivered items were removed from the future roadmap.

Publication: Cloudflare API DNS now resolves again. Preparing combined release v116 containing the separately committed stages. Browser/hardware and real signed-in two-device verification remain unavailable in this session.

Final validation before publication: all 242 automated checks passed across the repository. Markup nesting and duplicate IDs were checked on the operator, landing and both remote pages. The untracked data/hymns-basic.json remains untouched.

### Publication verified — 7 November 2026

Combined release v116 is live at https://kogg-presenter.pages.dev/ (immutable release: https://74327be3.kogg-presenter.pages.dev/). Production operator, landing page, Wi-Fi remote page, online remote page and service-worker version returned HTTP 200 with the new release markers. A temporary loopback HTTP bridge also served the phone assets and verified pairing/authenticated state successfully; it was stopped after the check.

Implementation commits: 7e0a52c (independent broadcast), 7aa3079 (Wi-Fi remote), 9fbca45 (online remote), 1348392 (private rehearsal and feature notes). All 242 automated checks passed.

- [x] Stage 1 built, tested, committed and published.
- [x] Stage 2 built for both Wi-Fi and online Sync, tested, committed and published.
- [x] Stage 3 built, tested, committed and published.
- [ ] Manual acceptance: physical projector/OBS and a real phone on church Wi-Fi.
- [ ] Manual acceptance: two signed-in devices using the production online remote.
- [ ] Visual browser check: browser use remains disabled in Work settings.

No minister-listening AI was added. Existing offline essentials and the user's untracked hymn file were preserved.


## 7 November 2026 — KOGG Connect for OBS (Windows preview)

Goal: replace the separate OBS bridge process with an optional installed OBS source, while keeping the browser core lightweight. Phone remote paths remain separate.

- [x] Native Windows x64 OBS 32 plugin compiled. Adds KOGG Presenter with full presentation, transparent text, separate broadcast/lower-third, and name-tag/alert feeds. Uses OBS Browser Source internally; no added browser engine.
- [x] Bundled offline renderer, font and logos. Only presentation state, relevant images and portable display settings cross the loopback connection.
- [x] Eight-character expiring, single-use pairing code; persisted pairing; loopback-only server, origin/host checks, rate limits, revocation and competing-tab lease.
- [x] Native server integration tests: authentication, source files, pairing, conflicting tabs, state transfer, disconnect blanking, revocation and restart persistence.
- [x] Module registration and all four output choices verified against the installed OBS 32 library in an isolated harness, without opening/changing the user's OBS session.
- [x] Stream Connect/Disconnect controls, remembered pairing, automatic reconnect and latest-state delivery implemented. Manual bridge moved to Advanced.
- [x] Windows GUI installer, manual/source ZIP and checksum manifest built; embedded renderer matches repository files. Installer is unsigned; interactive installation acceptance is pending.
- [x] Landing page: plugin preview/download, visible phone remote connection cards, separate broadcast and rehearsal.
- [x] All 251 automated checks passed, including compiled native transport, browser connection lifecycle and embedded output isolation. Operator/landing/output markup and package integrity validated.
- [x] Deployment verified: production app, landing, connection script, v117 service worker and release manifest returned HTTP 200. Both published downloads match the final local SHA-256 checksums.
- [ ] Manual acceptance: installed OBS source rendering, hosted Chrome/Edge local-network permission, offline images, scene reuse and clean-account installer.
- [ ] Manual acceptance: actual phones for both existing Wi-Fi and online Sync remote.
- [ ] Later: macOS/Linux native builds after Windows acceptance.

The plugin serves only the bundled renderer on 127.0.0.1:8767; it does not expose the phone remote over LAN or require a Sync account. Same-Wi-Fi phone remote still requires the optional bridge; online remote requires internet and sign-in. Browser visual testing remains unavailable in this session. No user hymn data was changed.

Reconnect checks also cover an OBS restart between heartbeat polls and browser-tab duplication: the latest snapshot is resent when OBS has no state; each presenter page has a fresh writer identity. OBS rendering never claims the room projector lock or opens another output window. The plugin assets are downloaded on demand, not added to the app's offline essentials.

Final native lifecycle check: the bundled browser is now enumerated as an active child, so OBS scene visibility propagates to it. An isolated libobs harness registers a stub browser source, creates the actual KOGG source, and verifies child visibility on show/hide. This exercises source lifecycle without claiming CEF/visual rendering acceptance. Installer/package rebuilt with this correction before final publication verification.

### KOGG Connect publication verified

Release v117 is live at https://kogg-presenter.pages.dev/landing. Final immutable release: https://12892efe.kogg-presenter.pages.dev/. Published code: 53a8089. Windows preview installer: https://kogg-presenter.pages.dev/downloads/kogg-connect-0.1.0-preview-windows-x64.exe (568,832 bytes). The ZIP includes source; downloads are not precached with the browser core.

Completed commits: 966c914 (native plugin), a207db4 (browser pairing/reconnect), cbefdac (landing and distribution), 53a8089 (source child lifecycle). 251 automated checks passed; compiled module registration, feed choices and child visibility were additionally checked against OBS 32. Real CEF rendering, interactive installer, hosted browser permission and actual phone acceptance remain outstanding, explicitly marked as such on the landing page and in the plugin guide.


## 7–8 November 2026 — Landing experience, six improvements (v118)

User confirmed KOGG Presenter now appears in OBS Sources. Actual output rendering has not yet been tested by the user.

- [x] Interactive Scripture hero with immediate sample passages and linked control/output feedback.
- [x] A five-moment service walkthrough; retain the complete eight-deck tour.
- [x] Varied section arrangements while preserving blue branding, Nunito Sans Expanded, wordmarks and continuous scroll.
- [x] Interactive phone/laptop and broadcast illustrations, clearly separate from real device connections.
- [x] Purposeful transitions; visible-only animation work, touch-friendly controls and reduced-motion support.
- [x] Shorter primary journey; practical setup and detailed roadmap remain accessible.
- [x] Desktop, phone/tablet layout and interaction checks: 320, 390, 768 and 1280px; no horizontal overflow or browser errors. Both appearances reviewed.

256 automated checks passed. Hero samples match the bundled KJV without downloading the complete Bible; additional references load it on demand. Service bullets, phone Next/Blank/Resume, broadcast layout switching and guide deep links verified in the browser. These are isolated landing illustrations; actual OBS rendering and physical phone acceptance remain pending.

- [x] Commit, deploy and verify production v118.

Published code: 88dd281. Production: https://kogg-presenter.pages.dev/landing. Immutable deployment: https://c8dcf38f.kogg-presenter.pages.dev/landing. Canonical landing, v118 service worker and both new experience assets returned HTTP 200 and matched the committed release bytes. The immutable live page was also opened and visually verified. Screenshot: work/landing-v118-live.jpg (local verification artifact).

Existing open KOGG tabs may retain an older offline release until all KOGG tabs/windows are closed and reopened; do this between services. No saved presentation data was cleared.


## 8 November 2026 — Text rhythm, Quick Jump autofill and online remote (v119)

- [x] Landing text grouping, readable line lengths and balanced mobile headings.
- [x] Isolate Scripture search from sign-in forms; verify Quick Jump keyboard flow.
- [x] Online pairing QR, clear laptop/phone status and expiring/revocable sessions.
- [x] Confirm commands after completion; prevent duplicate commands and stale session updates.
- [x] Recover connection after network/sleep; show sign-in again when authentication ends.
- [x] Automated lifecycle and responsive browser checks: 269 full-suite checks passed. Final changed-asset checks passed.
- [x] Production v119 deployment and verification.
- [ ] Real signed-in laptop/phone acceptance (requires the user's devices/account).

Verified in browser: Quick Jump Enter displays John 3:16; search and every credential field belong to separate forms; Base mode remote start gives clear Sync sign-in guidance. Landing checked at 1280/390/320px. The remote fits 320px without horizontal overflow and disables actions before a connection. No password-manager credentials were accessed; the user confirmed the issue is suggestions, not a password inserted into the field. Exact third-party password-manager behavior remains user acceptance.

Production Supabase Broadcast reachability was independently verified using two anonymous SDK clients and one synthetic encrypted test packet. No accounts were created, no passwords used and no library data read/written. This proves transport reachability, not signed-in two-device acceptance. User explicitly chose “Build and test what you can first.”

QR encoder qrcode-generator 2.0.4 is vendored with its original copyright/license notice and loads only when pairing starts. Pair keys stay in URL fragments and phone session storage. Documentation: docs/REMOTE-ONLINE.md. User's untracked hymn file is untouched.

Publication verified: runtime commit 17ad508 (text layout commit 277818a), immutable release https://29b261ab.kogg-presenter.pages.dev/. Canonical operator, landing, online phone page, session controller, QR encoder, remote CSS and v119 worker all returned HTTP 200 and matched the committed archive. Live landing and online-remote empty state opened in-browser; screenshot work/landing-v119-live.jpg. Existing open tabs can retain the previous offline release until all KOGG windows are closed and reopened between services. No user data was cleared.


## 8 November 2026 — Account-free online remote in every mode (v120)

- [x] Separate, on-demand guest transport; no Sync identity or library access.
- [x] Remove laptop mode gate and phone sign-in; allow mode changes during pairing.
- [x] Keep encrypted private links, expiry, stale-command checks, deduplication and revocation.
- [x] Update Stream instructions, phone UI, landing page and remote guide.
- [x] Base and Local real-browser pairing and command round trip verified against production Broadcast. Sync-mode gate removal covered by the same adapter tests.
- [x] 275 automated checks passed.
- [x] Commit, deploy and verify production.
- [ ] Physical phone camera/network acceptance by user.

Browser acceptance: started guest pairing from Base, opened the private link in a separate browser tab, and received John 3:16 without login. Next changed the actual operator to John 3:17; Blank, Resume and Previous were confirmed. Changed the laptop to Local while keeping the same pairing; Next still worked. Stop remote delivered revocation and disabled the phone controls. No accounts or credentials were used. The phone URL fragment was removed after opening.

User requested simpler Wi-Fi setup during implementation. The normal remote requires only scan-and-connect on Wi-Fi or mobile data with internet. The existing bridge is now explicitly labelled Advanced/offline. A direct offline browser connection via WebRTC is a potential later task; it requires its own pairing design and is not claimed by this release.

Published runtime: 62cf2a8, release v120. Canonical operator, phone page, guest transport, phone adapter, landing and service worker returned HTTP 200 and matched the committed archive. Immutable release: https://15028c6f.kogg-presenter.pages.dev/.

Live acceptance: a fresh Base-mode operator on the deployed release generated a QR/link; a separate browser tab opened that exact link without login and connected. Next changed the actual laptop passage from Psalms 23:1 to 23:2. Stop revoked that pairing and disabled the phone. Screenshot: work/remote-v120-live.jpg. All test links were revoked afterward. Actual phone camera and a separate physical network remain user acceptance, not an implementation blocker. No user accounts were created or modified, and no saved library was uploaded.


## 8 November 2026 — Landing page: scan-and-connect remote (v121)

- [x] Announce account-free phone remote beside the hero and interactive phone demonstration.
- [x] Show Base, Local and Sync availability, internet requirements and three clear pairing steps.
- [x] Keep offline Wi-Fi bridge instructions under Advanced; update current features, FAQ and sharing metadata.
- [x] Responsive/interaction checks: desktop, tablet and phone layouts; valid anchors and unique IDs; demo Next updates both previews; no console errors. Dark-mode step badges retain accessible blue contrast.
- [x] Landing/offline automated checks: 30 passed.
- [x] Committed and published v121 (64db1dc). Canonical landing, stylesheet and service worker returned HTTP 200 and matched the committed release. Fresh deployed browser preview confirmed the new guide.

Release: https://e9680266.kogg-presenter.pages.dev/landing. Screenshot: work/landing-v121-live.jpg. Existing browser session retained an older cached landing; fresh release verified. No user library data changed.

Blue branding, typography, animation and the existing isolated demonstrations are preserved. The page does not generate real pairing links or connect to an operator; pairing starts inside KOGG.


## 8 November 2026 — Direct offline Wi-Fi remote (v122)

- [x] Confirm browser constraint: WebRTC needs a two-way offer/answer exchange. Without internet or a local server, one QR scan alone is insufficient.
- [x] Build direct encrypted data connection with no STUN, TURN, cloud signaling or bridge.
- [x] Guided two-scan pairing; local camera decoding and paste fallback; stop/revoke controls.
- [x] Save a lightweight phone remote offline and expose readiness clearly.
- [x] Test commands, expiry, stale/duplicate commands, cancellation, invalid pairing and offline assets.
- [x] Browser verification, commit and publish; record physical-device limitations.

Both devices must prepare the pages online before offline use. Guest Wi-Fi isolation can prevent direct connections. Two-scan pairing is the supported offline design; a one-scan/no-internet promise is not made.

Implementation evidence: real browser operator and phone-view tabs paired over a WebRTC data channel with empty ICE-server configuration. Next changed John 3:16 to 3:17; Blank, Resume, Previous and stop/revocation worked. Then the local web server was terminated. Both pages reloaded from their caches, generated a new offer/reply, connected, and Next changed the operator passage. No signaling endpoint or bridge was running. This is a same-computer browser test, not a claim of physical phone/router acceptance or a disconnected OS internet connection.

Phone storage is a small separate cache with no Bible data or cloud SDK. QR scanner jsQR 1.4.0 is bundled under its Apache-2.0 license (js/vendor/jsqr-LICENSE.txt) and loaded only when scanning. Code generation is local. Camera tracks stop after decoding, cancel, tab hiding or page exit. Scanned offers and answers are compressed, size-limited, session-matched and expire after five minutes. Connected sessions expire after twelve hours. The existing command protocol confirms actions, rejects stale revisions and suppresses duplicates.

Physical acceptance remaining: Android/iPhone scanning laptop code, laptop camera reading reply, same-router operation with WAN removed, and restrictive guest-network behavior. Two-way code exchange using the paste fallback was exercised in the browser; live camera capture was not used.

Published v122: runtime commit a4af904; https://6fcd41ee.kogg-presenter.pages.dev/. Canonical phone page, phone worker, transport, landing and main worker returned HTTP 200 and matched the committed archive. Full suite: 282 passed; two additional cancellation tests passed afterward (9/9 Wi-Fi tests). Git excludes the pre-existing untracked data/hymns-basic.json.

Live release acceptance: Base operator and fresh phone page paired by exchanging their actual codes. Next changed John 3:16 to John 3:17. Phone ready-offline badge confirmed; 440px phone viewport had no horizontal overflow. Stopping on the operator disabled the remote. All test pairings were ended and temporary tabs closed. Proof: work/wifi-remote-v122-live.jpg and work/wifi-remote-v122-offline.jpg.


## 9 November 2026 — Sunday feedback: lyrics and media (v123)
- [x] Fix lyric parsing, visible configurable split controls, and out-of-order online selection.
- [x] Expand verified Christian source discovery and text extraction; identify unavailable lyrics honestly.
- [x] Add local image/flyer/video presentation with safe deck transitions and playback controls.
- [x] Run focused regressions, full checks and browser/output verification; publish and record remaining limits.

No exact failed song was available from the team. Reproductions cover title-only results, provider failures, delayed selection and overlong sections.

Implementation: every imported non-hymn section is capped at four lines by default; visible choices are 2/3/4/5/6/8 lines. Explicit whole-song splitting preserves repeated song order; per-card Split is beside Edit. Synced-only LRCLIB text is accepted; title-only results are labelled unconfirmed; late search, link and file imports cannot replace newer selections. Christian discovery now searches both Hymnary and hymnal.net, with partial-source tolerance. Google remains a discovery link, not an AI lyric generator.

Media lives in Slides → Images & video. Images default to uncropped fit; video supports mute, loop, play, pause and restart. Files use device IndexedDB and object URLs, with no added media framework. Limits: 20 MB images, 250 MB video, 40 files. Media is device-local, excluded from Sync/backups and OBS plugin transfer; use Output Window Capture. Browser codec and sound-autoplay support varies.

Validation before release: full suite 293/293 passed; 43 focused tests passed again after final race guards. Browser: 11-line verse split 4/4/3 plus a separate two-line chorus; lyric first slide reached Output. Portrait PNG retained its full border. MP4 played muted, paused, restarted, looped; Blank removed playback; displaying lyrics removed video and restored text. Responsive media styles added; viewport override was ineffective in this browser session, so phone layout acceptance is not claimed. Final deployment verification completed below.

Published v123: runtime commit a763a7a; https://f3223da0.kogg-presenter.pages.dev/. Canonical operator, landing, media output module and service worker returned HTTP 200 and matched the committed release archive. Production Christian search returned 30 results from both Hymnary and hymnal.net (no partial failure); a hymnal.net result imported successfully. In the fresh release browser, selecting Amazing Grace from hymnal.net loaded four four-line slides and its first slide appeared on the separate Output page. Final desktop media Display button was fully visible (bottom 602px in a 720px viewport). Screenshot: work/media-v123-live.png.

Remaining acceptance: exact Sunday song failures cannot be reproduced without titles; provider availability is outside KOGG control. Physical projector/audio and phone layout acceptance are not claimed by these browser checks. Existing untracked data/hymns-basic.json remains untouched and unpublished.


## 9 November 2026 — Mixed media service schedules and roadmap (v124)
- [x] Add selected images/videos to the Service queue with their chosen fit, darkening, mute and loop settings.
- [x] Keep media references in named plans and portable library data; offer missing-file checks and relinking without transferring binary files.
- [x] Add schedule preview, Previous/Next and video controls; restart videos on entry and stop them when leaving.
- [x] Extend private rehearsal and protect files still referenced by schedules/plans.
- [x] Refine and publish clearly planned Service Copilot and Pocket Presenter concepts on the landing page.
- [x] Test mixed schedules, remote command routing, missing-file recovery, saved plans and desktop controls; commit and publish.

Roadmap direction: Service Copilot takes a spoken/typed brief, drafts the run of service, resolves actual library/source content, flags gaps, and presents the plan for operator review. Optional listening suggests the current cue or passage. Manual control remains default; armed automatic cues must have clear scope, confidence checks and instant pause/override. Consent and visible microphone state are required. Base keeps its small offline core; online AI and optional native/on-device modules can be separate, capability-checked features.

Pocket Presenter: the presentation phone is the content authority and output host; the second phone is a paired controller with private UI. The host could show clean output locally or on a compatible receiver. Native Android/iOS apps should explore Cast, AirPlay and wired displays, with same-network discovery/authentication, disconnect recovery, screen-lock/battery handling and physical receiver tests. Offline pairing and prepared content are goals; universal offline casting is not promised. Google Cast requires sender/receiver integration (https://developers.google.com/cast/docs/overview); Apple display routing needs separate platform validation (https://developer.apple.com/airplay/). No native app, AI listener or casting capability ships in v124.


Validation: 298/298 full-suite tests passed. Browser verification built and saved a five-slide queue containing John 3:16, an MP4, a portrait flyer and two lyric slides. Next crossed all item types, Pause stopped the video, and Previous restarted it from zero. Importing a plan with a missing video produced a visible missing-file warning; relinking restored playback. Loading the saved mixed plan restored its entries; private rehearsal included all five slides and checked media availability. Shared paired-remote command handling is covered by an integration test across video entry/exit. No physical casting, native apps, AI or new phone-to-phone feature is claimed. Published and verified below.


Published v124: implementation 739ff78, landing polish 5d389a1; final release https://566491ad.kogg-presenter.pages.dev/. Canonical operator, landing, landing CSS, service-media module and service worker matched the committed archive byte-for-byte. The local resolver briefly failed; checks used a publicly resolved Cloudflare IP with normal HTTPS certificate verification and no system DNS changes. Fresh release browser: uploaded a portrait PNG in Base, added it to Service, started it, and verified the preview and file-ready status. Landing visibly shows both planned concepts in balanced cards. Proof: work/service-v124-live.png and work/roadmap-v124-live.png. Full suite 298 passed; 87 operator/offline tests and 9 final landing/offline checks passed after final refinements. Physical mobile/casting and real-account cross-device Sync acceptance remain outside this release's verification. The pre-existing data/hymns-basic.json remains untouched and unpublished.


## 9–10 November 2026 — Private service media Sync (v125)
- [x] Implement private content-addressed file storage, deduplication and resumable 6 MiB chunk uploads without another runtime dependency.
- [x] Keep only verified metadata in schedule/library JSON; require successful file publication before marking the cloud copy saved.
- [x] Prepare the active service automatically on another signed-in device; cache verified media in IndexedDB for offline output.
- [x] Add cloud/device readiness, explicit retry, account/mode cancellation and a 50 MiB per-file cloud limit. Original local video support stays 250 MiB.
- [x] Activate the private Supabase bucket and owner-scoped restrictive policies; verify access boundaries.
- [x] Complete regression tests, real storage round-trip, UI verification, publication and travel-readiness guidance.

Setup file: supabase/migrations/20261109_private_service_media.sql. Signed-in Supabase dashboard access is pending. No service-role credentials are included in the app. Only files referenced by current/saved service plans upload; other local files stay local. Only the active service downloads automatically. Cloud objects are immutable and not automatically deleted when a queue changes, to protect saved plans/other devices. Initial provider-compatible cloud cap is 50 MiB per file; oversized media fails explicitly instead of silently claiming full Sync.

Checkpoint: 305/305 automated tests passed, including interrupted chunk resume, duplicate upload avoidance, active-service-only downloads, corrupt-file rejection, account mismatch, quota/size errors and preventing library publication before file success. After UI/copy refinements the full 305-test suite passed again. Fresh browser preview at 1280 x 720 verified visible Service controls and Base/Local sign-in guidance; travel instructions collapse to preserve space. Screenshot: work/service-v125-preview.png. Landing travel/media copy is prepared locally. Supabase dashboard remains at sign-in; bucket activation, actual authenticated storage round-trip and deployment are still pending. No production media-sync claim is verified yet.

10 November activation: signed-in Supabase SQL Editor applied 20261109_private_service_media.sql successfully. Read-only verification returned service-media, public=false, 52428800-byte limit, seven allowed image/video MIME types and all five KOGG policies. There were no pre-existing storage.objects policies. Proof: work/media-storage-private-v125.png. Real transfer acceptance awaits KOGG app sign-in (separate from dashboard login); an isolated local test page is ready to exercise image/video uploads, fresh-cache verified downloads, duplicate prevention, offline cache reuse and rejected public/foreign-folder access without writing the service library.

Real authenticated acceptance passed on 10 November: generated PNG and 1.1 MB MP4 uploaded via the production TUS endpoint, confirmed by object info, reused without duplicate creation, downloaded into an empty destination cache and verified by SHA-256. Cached preparation required no storage network request. Anonymous authenticated-route access, public-route access and uploads to a foreign account folder were denied. Downloaded video decoded at 960 x 540 with 5.055-second duration and no media error. Test page never wrote the service library. Proof: work/media-sync-v125-verified.png. This simulates a second device with an empty cache; a physical second-device rehearsal is still recommended.

During app sign-in, found a first-sync conflict between untouched factory themes and the saved cloud theme. Added a factory-theme baseline only for first contact with an existing library; modified local themes still conflict rather than being overwritten. Full suite: 307/307 passed, including both new first-sync regression tests.

Published v125: implementation e7159b3; https://fda3d512.kogg-presenter.pages.dev/. Canonical operator, landing, media-sync module, Sync client and service worker matched the committed deployment archive byte-for-byte (normal HTTPS, following Cloudflare extensionless HTML redirects). Fresh release browser confirmed the updated cross-device media FAQ. The signed-in local app successfully loaded the cloud library after the initial-theme fix and showed Cloud copy is up to date. Final cache/manifest tests: 9/9 passed after changing the release cache name; full suite: 307/307. Proof: work/media-sync-v125-verified.png and work/media-sync-v125-live-guidance.png. Progress and travel guidance updated. The pre-existing data/hymns-basic.json remains untouched and unpublished.

Remaining practical limits: Sync needs internet to upload/prepare each device, files are capped at 50 MiB in cloud storage, browser storage can be cleared/evicted, and codec support varies. Check Ready offline here before disconnecting. Physical travel-device rehearsal and account storage cleanup/retention controls remain future acceptance/work; cloud files are not automatically deleted to avoid breaking saved plans. Base and Local remain device-local.


## 10 November 2026 — GitHub releases and Downloads (v126 landing update)
- [x] Publish KOGG Presenter v125 with a verified self-hosting web ZIP, setup notes and SHA-256 checksum.
- [x] Publish KOGG Connect 0.1.0 Windows OBS preview separately with installer, manual/source ZIP and checksums.
- [x] Add landing Downloads navigation and three clearly labelled cards: browser app, OBS plugin, self-hosting web package.
- [x] Update repository README and keep release notes in docs/releases.
- [x] Verify release asset hashes/sizes, six public download links, desktop/light/dark and 390px/820px responsive layouts.
- [x] Publish the landing update and verify production.

Release tags point to their actual implementations: v125 = e7159b375035701491495a0a96cca21e0eafbb90; kogg-connect-v0.1.0-preview = 53a8089177c620a788b7a15e61c93de4f9610ca6. OBS remains a prerelease; v125 is latest. GitHub returned matching SHA-256 digests and byte counts for every uploaded asset. The 19,000,140-byte web ZIP has setup notes, excludes the untracked hymns-basic file, and is explicitly not a native installer. Existing OBS binary hashes match their manifest.

Validation: 30 landing/offline checks passed; phone cards use one column with 52px primary controls and no internal horizontal overflow; tablet uses two columns without document overflow. Blue theme, official fonts and existing motion remain. Native mobile apps are still marked planned; the unsigned OBS preview is clearly labelled.

Published landing commit 2e8e602: https://60cbedfb.kogg-presenter.pages.dev/. Canonical landing HTML, CSS, JavaScript and service worker matched the deployment archive byte-for-byte. Fresh release browser showed all three cards and their live GitHub destinations; screenshot work/downloads-v126-live.png. Public release downloads all returned HTTP 200. GitHub latest endpoint confirms v125 is published and stable; OBS 0.1.0 remains a prerelease. Links: https://github.com/ukeme02/kogg-presenter/releases/tag/v125 and https://github.com/ukeme02/kogg-presenter/releases/tag/kogg-connect-v0.1.0-preview. Temporary DNS fallbacks used publicly resolved addresses with normal TLS hostname verification and no system configuration change. Untracked data/hymns-basic.json remains untouched and unpublished.


## 10 November 2026 — Windows presenter preview, motion repair and audit (v127)
- [x] Build a native Windows launcher and a proper per-user installer; bundle the three core Bibles, Strong’s lexicon and 300 hymns.
- [x] Verify installation, upgrade, uninstall, exact installed file bytes and core offline delivery. No user-managed server, Node, LAN listener or startup service.
- [x] Reproduce the landing motion failure: reduced-motion preference plus inconsistent CSS/JavaScript overrides disabled several systems at once. Unify the preference and add a persistent explicit opt-in. Keep offscreen pausing.
- [x] Verify real account-free online remote pairing through production Supabase, Next, Blank, Resume and updates from lyrics/notes/service in two browser sessions.
- [x] Verify the real Edge app launch; remove its first-run/sync distraction and suppress redundant PWA install guidance inside the Windows edition.
- [x] Remove the duplicate disabled NLT entry alongside the connected online NLT option.
- [x] Complete final native build checks, responsive proof, release upload and live deployment verification.

Initial/full regression suite: 307/307 passed. Added three installed-mode regressions after the native launch revealed the redundant install prompt. Native acceptance verifies all three bundled Bible files, lexicon, 300 hymns, parallel loads, HEAD, exact content bytes, fixed-origin restrictions and traversal denial with online proxying disabled. Installer checks run in the exact workspace test directory and refuse to overwrite an unrelated user install. Native launch reached Ready offline and the installed-mode screen in the actual Edge app window. Code signing, independent clean-PC acceptance and physical projector/OBS/mobile rehearsal are not claimed.

Browser audit: Scripture Quick Jump displayed John 3:16; paired Next changed it to 3:17; Blank/Resume acknowledged correctly. Six lyric lines split to two slides with a four-line limit, and the phone reflected the live lyric. Notes produced three bullet points. Service slides displayed and appended to a six-slide mixed plan. Theme/Tools inspection and final mobile/landing checks are recorded in the final audit report. Online phone pairing requires internet on both devices; direct offline browser Wi-Fi remains a two-way pairing preview, not a verified one-scan six-digit solution.

Release gate found 15 manifest mismatches in the first Git archive caused by Windows CRLF versus Git LF, despite working-tree tests passing. Added .gitattributes, normalised tracked text (untracked hymns untouched), regenerated offline hashes, and added scripts/verify-release.cjs plus a line-ending regression. Native build now verifies its staged payload. The web archive will be verified after extraction before deployment. This is a release-only offline correctness fix, not a change to saved libraries.


Final v127 acceptance: 311/311 automated checks passed. The extracted Git web archive verified all 85 offline asset hashes; native staging passed its core hash gate. Rebuilt installer passed offline host checks plus installation, upgrade and uninstall with byte-for-byte payload verification. Windows preview published at https://github.com/ukeme02/kogg-presenter/releases/tag/desktop-v0.1.0-preview targeting 9b6104450de02b395738dcd15a43364a69228553. Installer: 6,204,287 bytes; SHA-256 39951bfbc36b00b5223c524a1f30f14388680016bdfae57394970dd28816f29c. All three uploaded assets matched GitHub digests; a fresh public EXE download matched the tested build.

Production v127: https://88d0698e.kogg-presenter.pages.dev/. Canonical index, landing, service worker, app, landing scripts/styles and cloud remote (nine files) matched the committed archive exactly. Fresh production browser showed the Windows download card and correct release link, and Enable motion applied motion-enabled. Desktop width 1265/1265 showed no document overflow. Phone/tablet checks previously passed at 390/820. Screenshot: work/downloads-v127-live.png. Test online pairing was stopped/revoked; browser test tabs and temporary local servers were cleaned up. Pre-existing data/hymns-basic.json remains untouched and unpublished. The Windows installer remains an unsigned preview pending clean-PC, physical phone/projector and OBS rehearsal; no blanket bug-free or fully offline one-scan phone claim is made.


## 10 November 2026 — Simpler connections (v128)
- [x] Separate Stream setup into Broadcast and Phone remote, keeping one task visible at a time.
- [x] Make Connect phone the primary action; hide empty pairing controls and place link-sharing behind Can’t scan? Send a link.
- [x] Keep experimental direct Wi-Fi and bridge setup within Other connection options. Internet requirements remain explicit.
- [x] Preserve active pairing when switching views; clear QR/link controls after disconnecting.
- [x] Correct the Windows app’s advanced OBS URL: its private host at port 8768 is not the OBS bridge at port 8766.
- [x] No new libraries, services or startup network requests. Existing QR loading remains on demand.
- [x] 312/312 automated checks passed. Real anonymous remote generated a QR, survived switching Broadcast/Phone tabs, and was stopped/revoked. No account or user library touched. Document widths fit 1280, 390 and 820 px.
- [x] Publish and verify the browser update. Windows preview 0.1.0 remains the previously verified v127 package; this UI pass does not replace its binary.

Published f026ae4 to https://df34c79f.kogg-presenter.pages.dev/. All five changed production assets matched the committed archive byte-for-byte; archive integrity verified 85 hashes. Screenshot: work/stream-v128-simple.png. Progress and current phone instructions committed. No new dependency or binary download added.


## 10 November 2026 — Base restart and lyrics reliability (v129)
- [x] Add Restart Base beside the mode indicator with an explicit confirmation. Clear temporary lyrics/notes/title slides/media lists/stream drafts/reading history, session Service entries, online/direct Wi-Fi pairings and live output; reload in Base. Saved Local/Sync libraries, plans, settings, themes and cached downloads remain. The advanced bridge's pairing is separate; this action does not clear that server's pairing.
- [x] Correct Scripture Service entries and reading history to use Base session ownership. Local history is restored when switching back.
- [x] Add real indeterminate loading progress and Cancel for online search, selected-result loading and source-link import. Cancelled or stale responses cannot replace the live slide.
- [x] Separate lyrics-ready results from title-only discovery. Reduce explanatory copy and give results their own visible scrolling region.
- [x] After an exact lookup misses, search LRCLIB by normalized title and artist, handling Live/Remastered suffixes while rejecting unrelated songs/artists. Avoid retrying 404/429 and avoid repeating a completed server miss in the browser. Reuse up to 12 successful lyrics in bounded browser-session memory only (200,000 characters maximum).
- [x] No new runtime dependency or source subscription. Christian-only discovery remains restricted to its existing dedicated sources; no silent switch to all-music search. Reference: https://lrclib.net/docs (structured search and exact lookup).
- [x] Real browser all-music search found Way Maker/Sinach lyrics-ready results; selection displayed the first slide. Progress was visibly present during search. Restart returned to Scripture, blank Output, empty editor and empty Base reading memory; Ready offline remained. Widths fit 390, 820 and 1280 pixels.
- [x] Full regression suite: 320 passed. Final targeted suite: 119 passed, including two further regressions for successful session reuse and Base/Local history isolation. Evidence: work/audit-v129-tests.txt, work/lyrics-v129-final.txt, work/lyrics-v129-loading.png.
- [x] Publish and verify v129 browser release. Windows preview remains v127; this pass does not change its installer.

Limit: discovery metadata does not guarantee lyrics availability, and no source offers every song/version. Failed/cancelled imports preserve the current projected slide; saved songs and the included hymnary remain the dependable offline path. No Google AI/generated lyrics or unsupported automatic scraping is introduced.

Published implementation 7c421f5 and label clarification 5a3e1fa. Final deployment: https://768880a1.kogg-presenter.pages.dev/. All six changed public assets matched the committed archive exactly; packaged integrity verified all 85 hashes. Final source/landing/cache checks passed 42/42, followed by 10/10 cache checks after the final wording clarification. The deployed API returned nine lyrics-ready results for Way Maker Sinach; lookup of Way Maker (Live) by Sinach recovered Way Maker from LRCLIB with readable lyric text. Only metadata/availability proof was saved in work/v129-provider-checks.json. Temporary servers and browser test tab closed. Pre-existing untracked data/hymns-basic.json remains untouched and unpublished.

## 10 November 2026 — Free source access and community planning

- [x] Research official access documentation and record an actionable source/permission matrix in `docs/LYRICS-SOURCE-ACCESS.md`.
- [x] Confirm no-key LRCLIB access, optional application registration, and the distinction between lyrics.ovh title suggestions and available lyric text.
- [x] Identify Open Hymnal, Hymnary and hymnal.net as hymn resource routes with item-specific terms; do not describe free reading as permission for bulk app redistribution.
- [x] Verify Brave's current $5 monthly Search credit (approximately 1,000 requests), card requirement and $0-prepay route. No account, key, card or paid plan was created.
- [x] Identify Sovereign Grace Music and Worship Start as permission-request candidates, not active or approved KOGG catalogues. Record what a no-fee partnership request must cover, including offline use, private sync and separate public sharing rights.
- [x] Spot-check three title/artist pairs anonymously: LRCLIB returned lyric-bearing records for all three; lyrics.ovh returned words for one and 404 for two. No lyric text retained. Evidence: `work/free-lyrics-access-2026-11-10.json`. This is not a broad coverage benchmark.
- [ ] Implement the pending progressive search, worship-first ranking, bounded source index and reviewed optional packs. These remain explicitly unchecked in the source access guide.
- [ ] Obtain provider responses before activating restricted catalogues; no outreach has been sent. New SongSelect partner availability and a free Musixmatch production offering remain unconfirmed.
- [ ] Develop the community as an optional online area with deliberate sharing, resource attribution and review/removal controls; keep presentation usable offline and private libraries private.

This pass changes research/progress documentation only. The browser remains on verified v129 and the Windows preview remains v127. No new catalogue or community feature has been deployed. Pre-existing `data/hymns-basic.json` remains untouched.


## 10 November 2026 — Free-source improvements and private song packs (v130)

- [x] Search sources independently through a fixed provider allowlist. Render successful results immediately instead of waiting for the slowest source. Preserve button identity and selected-song indices as results arrive; cancellation and mode changes invalidate stale work.
- [x] Add Worship-first as the default online scope. Known worship artist/title hints rank each batch, without promising classification or hiding wider matches. Christian sources only remains restricted to Hymnary/hymnal.net; no silent general-source fallback.
- [x] Increase individual JSON response time allowance from 4.5 to 8 seconds, identify browser LRCLIB requests, and honour longer server Retry-After values by avoiding an early retry. Proxy requests remain bounded by the 10-second worker deadline.
- [x] Reuse recent successful searches in bounded browser memory (five searches, 300 KB character budget, two-minute lifetime). Remember up to 60 successful source links with a 90-day window; no lyric text in that metadata index. Base uses session storage and clears it on restart/end; Local/Sync use device storage. Stable-ID retrieval checks title and artist before use.
- [x] Add optional song-pack import/export inside the existing import section. Require contributor name and permission statement, show a review confirmation, retain credits, skip exact duplicate content, reject oversized/invalid packs, and discard unrelated fields. Base imports are temporary; Local/Sync imports join the saved library. Imports do not touch the current projection; exports contain only the current song and no account/media data. Nothing is published publicly.
- [x] Update landing library copy to describe these features without promising additional catalogue access. No dependency, audio feature or startup network request added.
- [x] Prepare three specific catalogue enquiry emails in `docs/LYRICS-PARTNERSHIP-REQUESTS.md`. The project owner chose to send these directly from KOGG. No external messages sent by the assistant and no provider approval assumed.
- [x] 335/335 full regression tests passed. After final card/checkbox styling, source/pack/offline checks passed 46/46 and all 85 asset hashes verified. Evidence: `work/audit-v130-tests.txt`, `work/v130-release-checks.txt`.
- [x] Real local API route check: LRCLIB returned 14 lyric-bearing records and lyrics.ovh returned 9 unchecked titles for You Are Great / Steve Crown; an unapproved provider was rejected with HTTP 400. Only metadata retained in `work/v130-api-checks.json`.
- [x] Browser access recovered. Real search showed 8 ready lyrics and 3 unchecked titles, with visible loading progress and a default Worship-first scope. Desktop/phone/tablet document widths matched 1280/390/820 px. Visual review found clipped source controls at desktop height; moved them under Import & more sources. The online panel then reported equal content/client heights (206 px), with no clipped controls. Screenshot: `work/lyrics-v131-desktop.png`. Tablet results also needed the desktop-only flexible-height rule narrowed to desktop dimensions, keeping the normal bounded result list at smaller widths.
- [x] Published initial v130 implementation 4c57eb2 to https://a629667a.kogg-presenter.pages.dev/. Live source API returned 14 lyric-bearing LRCLIB records.
- [x] Published v131 compact-layout correction 88b346c to https://e4889621.kogg-presenter.pages.dev/.
- [x] Published and verified final v132 implementation f1f9a2d at https://aa114101.kogg-presenter.pages.dev/. All seven changed canonical production assets matched the committed archive byte-for-byte; all 85 offline asset hashes verified. Evidence: `work/v132-live-verification.json`. Windows preview remains v127; this pass does not replace its installer.

Outstanding external work: provider permission responses; optional LRCLIB registration; Brave account/key and spending setup if chosen; new reviewed content packs; public community implementation. These are not completed by adding private pack import/export.

Final layout correction passed 132/132 targeted operator/source/pack/offline checks before the tablet CSS scope adjustment. The latter changes only the media condition; offline checks and release integrity are rerun for the final package.

Final v132 review fixed a remembered source becoming ready inside the closed extra-matches group. Its existing button now moves into the visible results only while that group is closed; open results remain stable. Added a regression. Final source/operator/pack/offline suite passed 133/133 (`work/v132-release-checks.txt`).

Release complete: free-source improvements and private pack tools are live. Temporary local preview server and test tabs were closed. KOGG Gmail sign-in was opened at the owner's request and left for their two-step verification; no email was sent. Provider authorisation, new reviewed provider packs and the optional public community remain pending. The pre-existing untracked `data/hymns-basic.json` was not changed or published.
