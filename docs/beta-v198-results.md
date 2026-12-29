# KOGG Presenter v198 beta test

**Preview scope.** The 0.1.5 Android build passed 13 checks on the connected MEL-LX2, including landscape controls and reconnecting a virtual 720p display. Phone, TV and vMix remain previews for rehearsal. The earlier results below describe the builds tested at each stage.

## Phone and TV

### Android 16 · MEL-LX2 · 0.1.4-preview · 29 December 2026

Installed version code 5 in place. The signed package matched the APK on the phone. All 13 on-device checks passed. The landscape test used the right-edge arrow, Chapters, Verses, Books, Go live, Blank, Resume and Exit. The Android runner was removed and the app reopened. Speech checks used transcripts and secondary display checks used an Android virtual display. The operator had confirmed rotation and swiping on the previous build. Physical casting with this new toolbar and live microphone recognition still need a rehearsal.

The browser tests also exercised dragging, rotation, the five-second timeout, long passages, private staging with the separate TV receiver and a real Supabase session on the test site. The 489 automated tests passed. The phone preview is updated. Public downloads are unchanged.

### Chromebook rehearsal

In [Chromebook display settings](https://support.google.com/chromebook/answer/1060909?hl=en), turn off **Mirror Built-in Display**. In Presenter use **Output** and **Send to screen**. If screen permission is unavailable, focus the separate Output window and use [Launcher + Alt + M](https://support.google.com/chromebook/answer/183101?hl=en) or drag it to the projector. Click the output for fullscreen if needed.

The deployed web app ran in Chromium with simulated Chromebook identification and two screen coordinates. The picker targeted the second screen when permitted. With or without permission, the independent output showed John 3:16 and responded to Blank. Actual ChromeOS display routing and fullscreen remain hardware checks.

### Earlier Android 16 · MEL-LX2 · 0.1.2-preview · 29 December 2026

Installed KOGG Presenter 0.1.2-preview (version code 3) and verified its SHA-256 against the local package. The temporary Android test runner was removed. Presenter reopened in the foreground.

- **12 on-device checks passed.** The tests covered 66 books, a reload with network access blocked for the app's WebView, KJV navigation, staged voice transcripts, hymn playback, phone mirror controls, landscape rotation and native presentation output. Esther 8:9 in BSB matched the entire phone verse on a private Android virtual display at 1280 × 720. The app required a fresh cue on reconnect.
- **4 additional checks passed with a separate PC receiver.** The installed app decoded the test site's QR image supplied in software. The receiver started clear, displayed John 3:16, kept a staged Romans 8:28 private, advanced to John 3:17, cleared, resumed and returned to pairing on disconnect.
- **Two bugs fixed.** The original build treated a powered-off 240 × 296 panel as a projector. The app now selects an active display at least 480 pixels along its longer edge. A second test caught the phone closing its connection before sending the final disconnect message. The app now waits for that send to finish, with a bounded cleanup timeout.
- These checks used no camera or microphone. No physical HDMI adapter, TV casting receiver or projector was attached. The QR fixture used an in-memory camera substitute in the test process. The phone's own network settings were unchanged.

### Browser and package checks

- The [phone preview](https://mobile-test.kogg-presenter.pages.dev/mobile/) and [TV](https://mobile-test.kogg-presenter.pages.dev/tv) ran in separate browser sessions on one PC over Supabase. The test decoded the displayed QR in software. A selected verse stayed private until Go live. Next twice, Blank and Resume showed the correct verse. Cutting the phone connection cleared the TV. After refreshing the receiver, the old QR could no longer take control.
- The web app reopened offline with KJV and BSB. The test exercised hymn search, an announcement, queue persistence, mirror controls and Esther 8:9 at widths from 320 to 1024 pixels.
- Moving a hymn above Romans 8:28 and undoing a cue could make Next jump to an announcement. Undo now tracks the original entry and Next follows the revised order. The corrected sequence passed.
- TV confirmation timers end on acknowledgement, replacement or disconnect. The suite also exercises delayed and stalled disconnects. The full suite passed 489 tests with none skipped.
- The rebuilt Android test package passed v2 and v3 signature verification. The mobile scripts in the APK, preview folder and web package matched.

## OBS and KOGG Connect

OBS Studio 33.0.3 ran in a disposable portable profile with KOGG Connect 0.1.21-preview and the native Live dock. The scene contained a solid background and the KOGG source. No stream was started. The operator test used the project's connection code with synthetic saved state.

- Saved scripture, name tag and notice stayed off air after connecting and after a layout change. Fresh tags, notices and verses appeared on command. Removing graphics, clicking Blank and disconnecting each restored all 921,600 background pixels. Resume restored the newly sent scripture.
- All four full-screen and lower-third background combinations produced visible output.
- In two short preview runs, the source alone used 419 MiB and the open dock with the source used 564 MiB. OBS reported 25 and 11 missed render frames respectively out of 960 in each run.

### Recording comparison

The test PC had an Intel Core i5-8265U, 16 GB of memory and a Radeon Pro WX3200. The recordings used 1280 × 720 at 30 fps and x264 ultrafast at 2,200 kbps. Both runs with a KOGG source used 30 cue changes in one minute. CPU includes OBS and its child processes as a share of all eight logical CPUs. Memory is the median sum of working sets and may count shared pages twice. The lag columns use the complete OBS recording logs, including start and stop.

| Scene | Average CPU | Memory | Render lag | Encoding lag |
| --- | ---: | ---: | ---: | ---: |
| Test background, no KOGG source or dock | 4.21% | 225 MiB | 5.8% | 0.1% |
| KOGG source, dock disabled | 3.81% | 538 MiB | 3.1% | None reported |
| KOGG source, dock open | 4.13% | 666 MiB | None reported | 1.1% |

The dock run used about 128 MiB and 0.32 percentage points more CPU than the source-only run. OBS logged 57 delayed render frames in the source-only recording and 21 skipped encoding frames with the dock open. The background alone had 108 delayed render frames and two skipped encoding frames. The plugin was loaded in all three runs. A single run of each configuration on a shared PC cannot isolate the cause. Test the intended camera and encoder before using the new dock on a small PC.

The harness stopped each recording before terminating its own hidden OBS process. Normal interactive shutdown remains untested.

## Speech and vMix

The packaged OBS speech helper received synthetic English audio from two Windows voices. Nineteen of 20 readings returned the intended reference, counting Psalm and Psalms as equivalent. One voice missed Romans eight twenty-eight. All eight unrelated sentences produced no match. This small check cannot establish accuracy for Nigerian accents or live room noise.

The phone test separately supplied speech transcripts. “John chapter tree verse sixteen” staged John 3:16 without changing the live verse. When two possible references were supplied, the phone required a choice.

The Windows vMix companion passed browser input, independent control, Go live, Blank, reload and room-isolation checks. The feed ran on the real local server with a simulated Electron connection. vMix itself was unavailable.

## Before relying on these previews during a service

1. Rehearse on an iPhone Home Screen installation. Check screen lock, backgrounding, physical HDMI and wireless mirroring. Scan a fresh code with the phone camera. Google Cast requires a registered receiver.
2. Have several speakers read the same references through the intended microphones with normal room noise. Include numbered books and unrelated speech. Keep manual confirmation enabled.
3. Add the browser input inside vMix. Confirm transparency over a camera, disconnect, Blank and room independence. Test the optional controls on an unused overlay.
4. Run five-minute recordings on a target low-end PC with the same camera and encoder. Compare the camera alone, source alone, dock idle, cue changes and voice enabled. Inspect render and encoder lag separately.
