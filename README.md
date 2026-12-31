# KOGG Presenter

A lightweight browser presentation app for Scripture, lyrics, notes, service slides and media.
Built with plain HTML/CSS/JS, IndexedDB/localStorage and a service worker. Prepare the core online
once for offline presenting. Connected searches, cloud Sync and online remote control need internet.
Native Android/iOS apps remain planned; compatible desktop and mobile browsers work today.

## Official releases and downloads

- **[Open KOGG Presenter](https://kogg-presenter.pages.dev/index.html)** — start without an account; optionally install through your browser.
- **[Windows presenter 0.2.26 preview](https://github.com/ukeme02/kogg-presenter/releases/tag/desktop-v0.2.26-preview)** — includes KJV, BSB, KJV Strong’s, the full Ibibio Bible and 300 hymns. For Windows 10/11 x64 with an included rendering engine. Unsigned preview. [Build and acceptance](desktop/windows/BUILD.md).
- **[Downloads and device setup](https://kogg-presenter.pages.dev/setup#downloads)** — choose the Windows presenter, browser app, Windows OBS plugin or self-hosting package.
- **[KOGG Presenter v206](https://github.com/ukeme02/kogg-presenter/releases/tag/v206)** — current self-hosted web ZIP, source and checksum. Includes the phone remote, updated operator interface and setup guides.
- **[KOGG Connect 0.1.24 Windows preview](https://github.com/ukeme02/kogg-presenter/releases/tag/kogg-connect-v0.1.24-preview)** — optional OBS 32–33 plugin, installer and manual/source ZIP. Unsigned preview.
- **[All releases](https://github.com/ukeme02/kogg-presenter/releases)** — version history and release notes.

The web ZIP needs HTTPS or localhost hosting; it is not a desktop installer. The OBS installer
installs only the OBS plugin. Follow each release's setup instructions and compatibility notes.

## What's inside

| Feature | Details |
|---|---|
| Scripture display | **Four core Bibles** — KJV, BSB (Berean Standard), **KJV with Strong’s numbers**, and the complete **Open Ibibio Contemporary Bible (2025)**, prepared offline with the Strong’s lexicon. Additional editions download only when chosen. Licensed translations (NIV, ESV…) can be imported per device in Sync/Local mode. One-page dock layout: Books, Chapters, Verses and Memory on screen at once — tap numbers to go live instantly, with prev/next verse buttons that walk the Bible book by book |
| Add versions | Tools tab → **Scripture versions**: import your own Bible JSON in Sync/Local Mode; it is stored in the device (IndexedDB) and appears in the translation list everywhere |
| Strong's tap-to-define | In the KJV Strong's Bible, word numbers appear in the **"On the projector" preview only** — the congregation never sees them. Tap a number and the word's Hebrew/Greek meaning (original word, transliteration, definition, KJV usage) takes the projector screen; tap the same number again to flip back to the verse. Toggle off in Tools → Strong's numbers |
| Quick jump | Its own resizable dock: type `jn 3:16` / `jn 3 16` / `1sam 2` — a unique book completes after three letters, then Right Arrow/Tab advances chapter to verse; Enter displays |
| Whole-Bible search | Its own resizable dock: find verses by remembered words/phrase across the loaded translation |
| Word emphasis | On any "On the projector" preview — Scripture, Lyrics or Notes — press and drag across words (or tap one) and the projector highlights them live in yellow; tap the background to clear. The Lyrics and Notes previews are WYSIWYG: they mirror the live theme (background image or gradient, colours, font, size, alignment) so what you see is what the room sees |
| Screen startup | The projector starts **plain black** in Nunito Sans Expanded Bold — blank until you put something live; Blank/Logo buttons are one tap |
| Slide switcher (float) | The floating ◀ ▶ crew widget bottom-right is toggleable from the 🧩 Docks menu |
| Floating quick edit | A− / A+ / ⬌ text size + alignment in a small draggable floating window — toggle from the ⋯ menu ("Floating quick edit") |
| Version chips | A row of translation chips under the projector preview — switch the Bible mid-show with one tap and the current verses go live in the new translation |
| Memory dock | Scripture history and bookmarks persist on this device — tap a passage to display it |
| Lyrics deck | Find → Paste/Edit → Display. One empty line splits slides; headings label them. Click any slide to display, reuse sections in song order, split/merge/reorder/duplicate/delete, Undo, and optional four-line split. Drag across words in the preview to emphasise them on the output |
| Hymnary | 300 traditional hymns bundled; optional 262-hymn expansion. Download once for offline use; source credits included |
| Church logo | Tools tab → upload once; it shows on the Logo screen and follows your sync account |
| Online lyrics | LRCLIB title/artist search with source credits; choose a result and its first slide goes live immediately (results that need a second fetch chain lyrics.ovh → LRCLIB and retry briefly-busy sources automatically). Import downloaded SongSelect/plain-text files or paste lyrics. No generic webpage scraping or automatic SongSelect account connection |
| Voice control | One tap: speak commands — "next", "previous", "blank", "logo", or "John three sixteen" — the console obeys (Web Speech API, Chrome/Edge, online) |
| Quick Go | Type `jn 3:16-17`, `ps 23` or a song name in the top bar, hit Enter — it's live. Press `/` to focus from anywhere |
| Extended screen | In Windows, press Win + P and select Extend. Use the monitor button next to Output to choose a projector. The Windows app remembers that display and automatically opens it fullscreen. Restore window and Fullscreen work on the operator and the paired phone. In a browser, allow pop-ups and screen management. If needed, use Alt + Tab to select Output, then F11. |
| Awake screens | The console and the projector output hold a Screen Wake Lock (Chrome/Edge/Android) so neither the laptop nor the projector sleeps mid-service; the output also reports if it drops out of fullscreen so you can click it back before anyone notices |
| Work modes | Choose on first load: **Base Mode** (basics once, offline scripture display, no cloud), **Sync Mode** (sign in — library follows the account), **Local Mode** (everything saved on this device — Windows/Android/macOS/iOS/Linux) |
| Cloud sync | Free Supabase account: songs, themes, plans, **your current service schedule** and your logo/background images follow you to any PC or phone — every queue item carries the theme it was prepared with, so it fires looking the same on your other device. Changes auto-push when signed in online, and **other devices update live** (no manual pull needed); the Account tab shows synced/unsynced status |
| Typography | **Nunito Sans Expanded Bold** by default; font, size (+/− live in the top bar), weight and text alignment per theme |
| Light/dark | Operator console has light and dark modes |
| Landing page | `landing.html` — public page explaining the app with install/download steps |
| Service plan | Ordered queue of songs + scriptures, named plans save/load, whole-service live mode |
| Live output | `display.html` — clean full-screen projector view, synced instantly with the operator |
| Themes | 14 gradient backgrounds + custom background images, text color, font, font size |
| Docks | Seven movable/resizable docks over a 12×12 grid — drag the title grip to reposition, corner handle to size. Desktop defaults to four docks above three; compact displays reflow. **🧩 Docks menu** in the Scripture toolbar picks which docks are visible; layout locks with 🔒 |
| Lower thirds | Animated name/title banner — ideal as an OBS overlay over video |
| OBS pairing | `display.html?overlay=1` gives a transparent browser source for OBS Studio |
| Blank / Logo | One-tap blank screen and logo screen |
| Countdown | Pre-service countdown timer with clock |
| Backup | Export/import the whole library as JSON |
| Keyboard | ←/→ or space = slides, `B` = blank, `L` = logo |

## Run it locally (required — the app needs http://, not file://)

Any of these free options:

```bash
# Python (already on your machine)
cd kogg-presenter
python -m http.server 8080
# then open http://localhost:8080

# or Node
npx serve .
```

**Using it in a service (two common setups):**

1. **Phone/tablet + projector** — install the app on Android (below), connect the device to the
   projector with an HDMI adapter or cast it (Chromecast/Miracast), tap **Output** for the clean
   full-screen view, and operate from the main screen.
2. **Laptop + projector** — open `display.html` in a Chrome window dragged to the projector screen
   and `index.html` on your laptop screen. Both windows stay in sync automatically (same browser).
   Press F11 on the display window.

## Enable cloud sync (5 minutes, free)

Accounts and library sync use [Supabase](https://supabase.com)'s free tier (no credit card):

1. Create a project at supabase.com (any name, e.g. `kogg-presenter`).
2. In the SQL Editor run:

   ```sql
   create table if not exists libraries (
     user_id uuid primary key references auth.users on delete cascade,
     data jsonb not null default '{}'::jsonb,
     updated_at timestamptz not null default now()
   );
   alter table libraries enable row level security;
   drop policy if exists "own library" on libraries;
   create policy "own library" on libraries
     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
   -- live multi-device updates (optional but recommended):
   alter publication supabase_realtime add table libraries;
   ```
   Run the whole block — without the table, sign-in works but every push/pull fails.

3. **Authentication → Sign In / Providers → Email**: turn **"Confirm email" OFF**. Accounts
   are confirmed by the double-typed password at creation, so signups need no email at all
   (no rate limits, no delay).
4. **Password-reset emails** (optional but recommended): connect your own SMTP —
   Project Settings → Authentication → SMTP Settings → Enable Custom SMTP. With a Gmail
   sender: enable 2-Step Verification, create an **App password** (Security → App passwords),
   then set Host `smtp.gmail.com`, Port `587`, Username/ Sender = your Gmail address,
   Password = the app password. ~500 reset emails/day — far more than a church team ever sends.
5. In Project Settings → API copy the **Project URL** and the **anon public key**.
6. Paste both into `js/supabase-config.js`, deploy, done. The Account tab (and the signup card on
   the landing page) come alive: sign up, sign in on any device, **Push/Pull** your library.
   Data is protected by row-level security — only you can read or write your row. The anon key
   is safe to ship publicly.

Everything else in the app works without any of this — sync is purely optional.

## Pair with OBS Studio

In **Stream**, choose **KOGG Connect** for the Windows plugin, **Window capture** to share Output, or **Local bridge** for an OBS Browser Source. Only the plugin needs OBS pairing. Use **Connect to OBS** for approval or expand **Use a pairing code**.

**KOGG Connect for Windows.** Install the plugin, restart OBS, and add **KOGG Presenter** from Sources. Click **Output** in KOGG and approve the first connection in OBS. Allow local-network access if your browser asks. KOGG remembers the pairing on that browser. The plugin starts with OBS and bundles its offline renderer. It supports full presentation, transparent text, separate broadcast/lower thirds and graphics-only output. The preview supports Windows x64 and OBS 32. [Setup, build and acceptance notes](plugins/obs-kogg/README.md)

**Advanced fallback:** the original bridge remains available. OBS and the operator use separate browser storage, so a plain hosted display URL does not carry live updates:


1. From this repository folder, run `node tools/obs-relay.cjs` (Node.js 18 or newer).
2. Open `http://127.0.0.1:8766/` in Chrome or Edge as the operator. This origin has its own local storage; export/import a backup to transfer your existing library.
3. In OBS, add a Browser Source using `http://127.0.0.1:8766/display.html?overlay=1` at 1920×1080, 30 FPS.
4. Keep the local bridge running. Use Blank to hide both slide text and lower thirds. Omit `?overlay=1` for an opaque slide scene.

The bridge binds only to loopback, rejects unrelated web origins, and transmits output state and referenced images, not sign-in tokens. It is intended for OBS on the same computer; remote phones do not connect to this loopback URL. The bridge transport has simulated HTTP/SSE regression coverage; actual OBS and projector verification is still required.

## How KOGG Presenter compares

Competitors and where KOGG fits (researched Oct 2026):

| App | Model | Weakness KOGG addresses |
|---|---|---|
| ProPresenter | ~$29/mo subscription | Free; runs on any phone/laptop browser, no install |
| EasyWorship | ~$299 license | Free; zero install, works offline |
| OpenLP | Free, desktop app | No install at all — a URL; modern touch-first UI; phone-operable |
| Quelea | Free, Java desktop | No Java/desktop install; OBS-transparent overlay built in |

KOGG's niche: **free + offline-first + phone-operable + OBS-ready overlay + lower thirds** in
~20 KB of code with no dependencies.

## How to get it on each platform (all free)

### 1. Web / "internet version" (works everywhere, incl. Chrome)

Deploy the `church-presenter` folder to any free static host:

- **GitHub Pages** — push the folder to a repo, enable Pages. Free HTTPS URL forever.
- **Cloudflare Pages / Netlify** — drag-and-drop the folder. Free HTTPS + global CDN.

Because of the service worker, the site is **installable and works offline** after the first visit:
Chrome/Edge shows an "Install app" prompt. That installed web app *is* the Windows app (step 2).

### 2. Windows

- **Easiest:** open the deployed URL in Edge or Chrome → menu → *Install* / *Apps → Install this
  site as an app*. You get a standalone window, Start-menu icon, offline support. Zero extra code.
- **Optional (MSIX package):** [PWABuilder.com](https://www.pwabuilder.com) → paste your URL →
  download the Windows package. Free.

### 3. Android

Open [Mobile](https://kogg-presenter.pages.dev/mobile/) or download the [Android 8+ preview APK](https://github.com/ukeme02/kogg-presenter/releases/download/android-v0.1.13-preview/kogg-presenter-0.1.13-preview.apk). The APK includes the eight-deck console. Tap Full Presenter to start in Local Mode on a fresh installation. Return with Phone after saving edits. In the phone view, Lyrics searches local songs as you type. Tap Online or press Search for a title or artist, review the words and select a slide before Go live. The Android package contains the offline runtime. Online lookups, cloud services and remote pairing need connectivity. Windows plugins and vMix still run on a PC. The browser app needs one online visit to prepare the offline library.

Mirroring shows the controls when you open them. Swipe to change verses, or tap the edge arrow to change the book, chapter or verse. For private controls, open the [TV display](https://kogg-presenter.pages.dev/tv) on a second device and scan its code. Both devices must stay online.

### 4. iPhone / iPad

- **Free (no App Store):** open the URL in Safari → Share → *Add to Home Screen*. It runs
  full-screen, offline, and looks like a native app.
- **App Store (optional):** PWABuilder can generate an iOS package, but publishing requires an
  Apple Developer account ($99/yr) — only needed for store distribution.

### 5. macOS / Linux

Same as Windows: install the PWA from Chrome/Edge/Brave. PWABuilder can also emit packaged builds.

> **Note for a multi-device setup:** operator on your phone + display on the laptop sync over the
> same browser. Cross-device sync (phone controls the laptop's Chrome) needs a tiny relay server —
> see the roadmap. Everything else works offline with no server at all.

## Project structure

```
kogg-presenter/
├── index.html          operator console
├── display.html        projector output screen
├── css/                app.css (operator), display.css (output)
├── js/                 app.js (operator), display.js (output), sync.js, idb.js (image assets)
├── data/               offline Bibles: kjv.json, bsb.json, kjvs.json (Strong's), niv.json, nlt.json, web.json, asv.json + hymns.json, strongs.json (lexicon)
├── fonts/              Nunito Sans variable font (local, works offline)
├── icons/              SVG app icons
├── manifest.webmanifest  PWA manifest
└── sw.js               service worker (offline cache)
```

## Roadmap ideas

- Cross-device remote control (phone → laptop display) via a small WebRTC/WebSocket relay
- Quick full-text Bible search; bookmarks; verse-of-the-day
- Announcement slides with auto-rotation
- Stage/confidence view showing the worship team what's next
- OpenLyrics import; import songs in bulk from CSV/text
- Native dual-display (different content on phone screen vs HDMI) would require the native
  Kotlin route — current design keeps one codebase instead

## Licensing notes

- KJV, WEB, ASV, YLT (Young's Literal 1898), Darby (1885), AKJV, Webster (1833), Geneva 1599
  texts: public domain. Optional versions download once on selection (Not bundled into the offline
  core). Sources encoded from the public-domain vol. 1 set distributed through the Scrollmapper
  Bible databases project; verse placement verified against the canonical 66-book slot template,
  with known source gaps kept explicitly empty.
- BSB (Berean Standard Bible): free to use and redistribute.
- Strong's lexicon data: public domain (OpenScriptures).
- **NIV**, **NLT**, **ESV** and similar modern translations are NOT bundled — their full texts are
  copyrighted and may not be redistributed in an open-source repo. If your church has a license,
  import the text per device (Tools → Scripture versions); it stays local to that device.
- Bundled hymn texts: all in the public domain (authors died well before 1930) — safe to distribute.
- All code here: yours — no dependencies, no licenses to track.
- Adding any further translations (ESV, etc.) requires permission from their publishers — they
  grant free church-use licenses.

## Stabilisation and regression checks

Run `node --test tests/*.cjs` with Node.js 18 or newer. These tests use synthetic DOM/client objects and in-memory HTTP requests; they do not claim a real browser, Supabase, or hardware pass.

- Backups use a versioned JSON format containing songs, themes, the current service, named plans, settings, and referenced image/custom-Bible assets. Import validates before applying and asks before replacing matching records. Keep a backup before switching devices or accounts.
- Sync uses three-way comparisons against a per-account baseline, detects conflicting edits, and conditionally writes the cloud row. Independent additions/edits and deletions can merge; conflicting edits stop rather than overwrite either device. The recovery UI requires the deployed Supabase project to allow the app's `index.html` redirect URL.
- Device work mode, layout and local custom-Bible selections are not synced. Switching to another account is blocked while this device library is associated with its prior account; back up before resetting app data to change accounts.
- Empty Bible array slots preserve verse numbers absent from the bundled source. They are skipped during projection, and an absent single verse leaves the current slide unchanged. No wording is copied from another translation. The bundled WEB source is missing Romans 16:25–27; these positions remain explicitly empty pending source verification. This is not a certification of source text/encoding quality.
- Offline readiness requires a completed successful cache installation. Test an offline restart before relying on it during a service.

See `REPAIR_PROGRESS.md` for the current repair status and remaining validation.

## Three modes and browser offline readiness

| Mode | Account | Where work lives | Offline preparation |
|---|---|---|---|
| Base | None | This browser/device | Open once online and wait for **Ready offline • 4 Bibles + basic hymnary**. No installation is needed. |
| Sync | Required for cloud transfer | Local copy plus the account’s songs, named plans, themes and logo | Pull the required library and prepare this browser before disconnecting. Conflicts remain explicit. |
| Local | None | This device | Same offline browser core, with an optional installed app icon. A new laptop with no prior internet still needs a separately transferred offline distribution. |

**WhatsApp support** opens a chat with Ukeme. Use Support in the operator bar, Tools → Output & help, Settings in Quick View, or More in Android Full Presenter. Phone remotes have a support link below the controls. In KOGG Live or vMix Live open the output selector. OBS also has a WhatsApp button in KOGG Presenter source properties. Edit the greeting and send your question in WhatsApp. Keep private pairing links and codes out of messages.

Use **Scripture → Offline Bibles**, or **Offline** in Quick View, to choose editions and set a startup default. Choose **Last Bible used** to resume your previous choice. Preferences stay on this device and are shared by views using the same app storage. Changing these settings leaves live output alone. Android includes all 19 editions in the APK, so unchecking one only removes it from the preferred list. On the web or Windows, finish offline setup before disconnecting. Online licensed editions stay online.

The initial browser core downloads four Bibles (KJV, BSB, KJV with Strong’s and full Ibibio), the Strong’s lexicon, the operator/output pages, scripts, font and 300 hymns. Other Bible editions and the 262-hymn expansion download only when selected. Ibibio adds 4.54 MB of uncompressed text; only the selected Bible is indexed in memory. The published Windows preview remains v127 with its original three Bibles; the next installer build includes Ibibio. Reopening a cached Bible does not re-download it in the background. Older cached optional Bible data from v28 is preserved during this update.

Output opens its page before asking for Window Management permission. On a compatible Chrome/Edge browser, allow the request to place the output on an extended screen. If permission is denied, the browser lacks the API, or no second screen is detected, the output stays usable and the operator gives a manual-placement instruction. The congregation’s screen can intentionally be black while Blank is active; the operator’s **Output connected** status distinguishes this from a page that never loaded.

Cloudflare’s canonical `/display` and `/display.html` map to the same offline output. Redirected cached responses are normalised so they do not fail navigation with `ERR_FAILED`.

## Lyrics storage and session behaviour

Base songs/drafts and temporary Service items use the current tab's session storage. Refresh preserves that workspace; **End session** clears its songs, draft and Service items and blanks any session lyrics on output, without deleting saved libraries or hymn packs. A new session cannot resume expired Base lyrics. Temporary queue entries cannot be saved into permanent named plans or exported/synced. Switching modes does not silently promote session songs: save them explicitly in Local/Sync.

Local saves songs, order and source credits on the device; Sync uses that local copy and the existing account sync when connected. Unsaved Local/Sync drafts remain on the device until a song is saved. Bundled hymn texts and saved songs work offline. Online search and account operations need a connection. LRCLIB is a community provider; results can vary or be unavailable. Source attribution does not itself grant performance or redistribution rights. SongSelect imports keep supplied credit text outside the projected lyrics.

No audio playback, media library or extra runtime dependencies were added.

## Wider lyrics search and supported links

Online search combines LRCLIB plain-lyrics records with lyrics.ovh/Deezer song suggestions. A suggestion fetches lyrics only when selected. Either source may fail independently; saved songs, paste and import remain usable. The Google link opens an ordinary search in a new tab; Kogg does not scrape Google or require a paid search account.

The existing Cloudflare Pages site runs a small `functions/api/lyrics.js` endpoint for source requests and supported-page imports. Import accepts only fixed source hosts: Hymnary `/text/` pages explicitly marking the **text** Public Domain, LRCLIB API song links, and lyrics.ovh API song links. Unsupported pages use copy/paste. Page imports discard page furniture and keep stanza boundaries and credits. Redirects, custom ports and credential-bearing URLs are rejected. Responses are `no-store`; the offline worker bypasses API routes so temporary Base lyrics do not become offline cache entries. Hymnary imports are spaced at least five seconds apart per running server instance. All other source requests have timeouts and size bounds.

Deploy the committed website and `functions/` together with Wrangler Pages. Static-only hosting keeps browser source search and Google links, but supported-page imports need the Cloudflare endpoint. No Brave account or API key was created; its card-backed credits did not meet the requested fully-free fallback.


## Notes deck

Notes sits between Lyrics and Service. Choose a template or type plain text. In Point by point mode, one empty line creates the next point; tap a card to project it. Full-screen mode sends the whole text as one slide. Now ministering/tag and scrolling-alert modes overlay the current output; if the screen was blank, they start without resuming the old passage. Hide notes output removes Notes content while keeping unrelated Scripture/lyrics and overlays.

Editing is preview-only until Display. Enable Live typing to update an already-live Notes item as you type; presenting another Scripture/song stops that item from taking over. Saved Notes are device-local in Local/Sync mode and tab-session-only in Base. Notes are not yet included in cloud sync or library backups.

Lyrics search checks saved songs first, then automatically searches the connected sources after a short pause when there is no match and the device is online. Selecting an online result fetches its lyrics and displays its first slide. Saved song titles also display immediately; Edit remains a separate review action.


### Independent broadcast layout

**Scripture reference size** in Display layout adjusts Bible references from 75% to 200% of the theme’s base label size. It starts at 140% and stays independent of the lower-third and verse size. Choose **Preview first** to check it before going live. NLT and NIV link directly to the publisher notices under **Bible credits**. Hiding slide labels leaves the edition code visible for licensed Scripture.

**Scripture → More Bibles** checks whether our API.Bible account can supply ENA (Efik, both Testaments). The Bible Society of Nigeria has been contacted for access. ELNT covers Matthew through Revelation only. No external reader opens.

**Add a Bible from this device** accepts a KOGG JSON file or a set of USX or USFM text files from one authorised edition, one book per file. Select all 66 books or the 27 New Testament books together. Enter the edition name for USX or USFM. Check the confirmation, then select the edition under **My versions**. Files stay on this device and importing leaves the live passage alone. Check verse numbering, wording and licence requirements before presenting. This importer supports standard chapter numbering and rejects unsupported verse markers.

Use **Display layout** beside **Output** to set the format for room displays and OBS, move the lower-third slide band, and edit a name tag. In **Stream → Feeds**, set the optional theme and layout defaults for a separate broadcast feed. Choose **Separate broadcast** as the source content in OBS to receive that feed. With the advanced bridge, copy the **Browser Source → Separate broadcast** URL and keep the local operator running.

### Phone remote

1. Choose **Connect phone** in the top toolbar. Select **Online** if you were using local Wi-Fi.
2. Scan the QR code with the phone camera or open the copied pairing link. Both devices need internet. No account or installation is required.
3. Tap **Choose deck** to browse the laptop’s current service, saved plans, slides, songs and hymns. Selecting a deck sends it live. Use **Previous**, **Next**, **Show logo**, **Blank screen**, and **Resume slides**. The jump field accepts a Scripture reference or a slide number. Video controls appear when a video is live.
4. Tap **Speak** in a supported phone browser to say one command, such as “Next”, “Find deck Amazing Grace”, “Slide three” or “John three sixteen”. Your browser may need internet to recognise speech. You can type a reference or use the buttons whenever speech is unavailable.
5. Keep the laptop console open and choose **Disconnect phone** when finished. The private link grants control until the session ends or expires.

The online remote uses Supabase Realtime Broadcast. Each session has a random channel and AES-GCM key. Commands and current-slide snapshots travel encrypted between the devices without being saved to your library. The phone waits for the laptop to confirm each command.

For direct Wi-Fi, choose **Connect phone → Local Wi-Fi**. Open the console and phone setup page online once and wait for both offline-ready messages. With both devices on the same Wi-Fi, start pairing and scan the laptop's code with the phone, then scan the phone's reply with the laptop. You can also copy and paste the reply code. Keep both pages open. Deck selection, typing and presentation buttons work offline. Guest networks with client isolation can prevent pairing.

To use the optional local bridge, run `node tools/obs-relay.cjs --remote` on the laptop and open `http://127.0.0.1:8766/`. Open **Connect phone → Local bridge**, create a pairing link, and open it on a phone on the same trusted network. **Disconnect phones** or stopping the bridge revokes access. The bridge uses local HTTP and may need firewall permission on the private network.


### Private service rehearsal

Use **Service → Rehearse & check**. It takes a private snapshot of the current service and its theme choices. Previous/Next and the slide list affect only the rehearsal preview. Refresh after editing your service. Checks report empty/crowded slides, unavailable theme images, offline-core readiness and whether this operator has an Output window open. They do not certify a physical projector, audio, phone connection or OBS broadcast; inspect those directly before the service.

## Live Dock for OBS

Install KOGG Connect for Windows x64, add the **KOGG Presenter** source if needed, and select **Output** in Presenter. Choose **Docks → KOGG Live** in OBS. You can also select **Open KOGG Live** in the source properties. Keep Presenter running on this computer.

The new native connection starts clear. If a passage is already on the projector, choose **Stream → Send current slide to OBS** to share it, or take a new cue live. Show each name tag and notice explicitly. **Blank** clears the OBS picture and disarms both graphics.

Use Scriptures, Lyrics or Slides to preview a cue, then select **Go live**. **Shared** controls the room and OBS. **Broadcast only** leaves the room cue alone. Select **Rejoin** in Presenter to return to the room. For microphone setup, limitations and preflight checks see the [Live Dock guide](plugins/obs-kogg/README.md#kogg-live-dock).

## Service controls and Community uploads

In **Tools → Backup & voice → Voice control**, choose the closest supported English region. Turn on **Confirm every spoken passage before showing it** to review a reference even when the browser returns a single match. This preference applies to the Presenter operator microphone. The OBS microphone uses its own speech engine.

Try the [phone app](https://kogg-presenter.pages.dev/mobile/) and [TV screen](https://kogg-presenter.pages.dev/tv). The [phone and vMix guide](docs/phone-vmix-plan.md) covers testing, limitations and the release checklist. Build the locally signed Android preview with `python android/build.py` using JDK 17, Android platform 35 and build tools 35.0.0. Keep test keys and build output in the ignored work directory.

Open **Stream → Name tag → Create name tag** (or **Edit name tag** for a draft) or expand **Name tag** in **Display layout**. Choose a style and drag the label or either lower corner. Arrow keys nudge the selection. Use **Save draft** to leave Output untouched or **Show live** to take it on air. Install KOGG Connect 0.1.24 for the same placement in OBS.

Online, the translation selector lists 15 additional Bible editions. Only the selected edition loads. Check **More Bibles** for offline status. Click the star beside any pinned passage to unpin it without recalling it. Voice control accepts direct commands and complete passages such as “John chapter three verses sixteen through eighteen”. Use phone Speak and review the match before tapping **Go live**.

[Community](https://kogg-presenter.pages.dev/community.html) accepts song TXT, song pack JSON and Bible JSON with a public uploader name and sharing rights. Guests can submit without signing in. Signed-in users get a suggested credit from their profile or last submission. A reviewer approves material before publication. **My submissions** shows counts for published packs. Guest receipts stay in the submitting browser. File downloads and successful Presenter imports share one count per pack per browser per UTC day.

## Stage a verified web release

Commit the intended release, then run `node scripts/stage-web.cjs`. This stages only committed web runtime files into a new ignored `work/web-release-*` directory and verifies every offline asset hash. Untracked files, credentials, tests, audit evidence and native build tools are excluded. Deploy this directory to the existing Cloudflare Pages project. Windows and OBS installers have separate build and hardware checks; do not point public download links at draft releases.

Use the **Release check** workflow for a release candidate. It builds the web archive, Windows installer and OBS preview from one commit. It runs the native host and OBS transport checks, tests Windows install and upgrade, and uses Chromium to test projection, direct phone pairing, and offline relaunch. Passing runs attach the three packages and a `release.json` identifying the source commit. For every live app update, bump the Windows installer version and update the download links in the release commit. Publish the tested assets before deploying the website. Run `node scripts/stage-windows-updates.cjs <staged-web-directory> --publish-mirror` after publishing to write the update feeds from the installer digests on GitHub.

To run the same check locally on Windows, install the pinned tools in [Windows presenter build](desktop/windows/BUILD.md) and run the following commands from a clean checkout.

```powershell
npm.cmd install --no-save --no-package-lock --ignore-scripts playwright@1.58.2
npx.cmd --no-install playwright install chromium --only-shell
node scripts/build-release.cjs --iscc path/to/ISCC.exe
```

Use `--host-only` to exercise the same check with the Windows host package when Inno Setup is unavailable. The OBS transport check uses OBS Studio 32's runtime. Set `KOGG_OBS_BIN` to its `bin/64bit` folder if OBS is outside the default installation path. Set `KOGG_CHROMIUM_PATH` to use an existing Chromium executable for the smoke tests.

### Scripture references

Open **Themes → Reference** to set the size, weight, position above or below the verse, alignment and colors for the reference and Bible code. The theme preview shows edits before you apply them. **Display layout → Scripture reference size** scales the references across themes. Long labels shrink to fit their safe area. The verse uses its own text scale. To edit a copy of an active theme, use **Manage → Duplicate**.

### Bible shortcuts

In **Scripture → On the projector → Edit shortcuts**, select just the editions you need. **Clear all** and then tick versions in your preferred order. **This session** overrides the row until you close Presenter or restart Base. **This device** remembers the selection between services. **Automatic** follows installed and connected versions again. Click **Save shortcuts** to update the buttons without changing the current passage, deleting files or removing editions from the translation dropdown. Online-only shortcuts require internet.
