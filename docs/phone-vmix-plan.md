# KOGG Presenter without a PC

**Start with a phone that owns the whole service.** The existing remote sends commands to a computer. In this design the phone stores the Bible, prepares the order of service and decides what the audience sees. A connected display only needs the current slide.

## Test the working preview

Read the [v198 beta test results](beta-v198-results.md) for the device checks that still need a rehearsal. To repeat the hosted checks against the current source, run `node scripts/smoke-mobile.cjs . --hosted` for a normal disconnect and `node scripts/smoke-mobile.cjs . --hosted --drop` for a lost connection and reuse of an old pairing code. Each run creates a temporary phone and TV session on the test site.

1. Open [KOGG Presenter Mobile](https://mobile-test.kogg-presenter.pages.dev/mobile/) in Chrome on Android or Safari on iPhone. Install from the browser menu or Share → Add to Home Screen. Open the installed copy once online. Wait for **Ready offline**, then test in airplane mode. The web app includes KJV, BSB and 300 hymns. The Android test APK bundles the same files.
2. Tap **John → 3 → 16**, then **Go live**. Try **Next**, **Blank** and **Resume**. Add a verse, a hymn slide and an announcement with **+ Queue**, then go live from Queue. The arrows now move through the saved order. Switching to a new reading leaves the queue intact.
3. For mirroring, connect your phone to the screen using its system controls. Choose **Display → Start mirror mode** and turn the phone sideways. Tap the **‹** halfway down the right edge or tap the verse once. Choose **Books** for a new book, **Chapters** for the current book, or **Verses** for the current chapter. Pick a verse, check the preview and tap **Go live**. The mic lets you suggest a passage by voice. **Exit** returns to the operator. Drag the dots to move the bar. Tap the dots or hold the verse for the full controls. The bar hides after five seconds. Swipe left or right to move through verses. Double-tap to blank or resume. A connected keyboard or clicker can use Page Up and Page Down. Press B to blank. Mirroring exposes open controls and alerts to everyone. Choose the paired TV instead to keep selections private.
4. To keep controls private, open [the TV screen](https://mobile-test.kogg-presenter.pages.dev/tv) on a second device using a modern browser. Scan the code with the phone camera or **Display → Scan TV code** in the APK. Wait for **TV linked**. Use Go live after pairing. On the TV, Enter requests fullscreen and R makes a new pairing code. The QR code grants control and expires in three minutes. Keep it out of public view. Both devices need internet for pairing and for sending changes.
5. Android phones with a compatible secondary display can use the APK's native Presentation output. Check for **HDMI linked**. The display opens black and needs a fresh cue. Adapters that only mirror the phone show the controls. Check a real device before relying on HDMI, camera scanning or system speech. The APK is locally signed for testing, separate from a Play Store release.

The separate web TV path was tested with two browser pages over Supabase. Mobile checks run with `node scripts/smoke-mobile.cjs .` locally or `node scripts/smoke-mobile.cjs . --online` for a temporary live pairing. The installed mobile service worker caches its own small library. Device storage clearing removes the local queue.

Google Cast is disabled in this build. Register `mobile/receiver.html` as a [custom Web Receiver](https://developers.google.com/cast/docs/registration), configure the returned ID in `mobile/cast.js`, regenerate the offline manifest and test on a registered Chromecast. The Android WebView uses Android external displays and TV QR pairing. The Cast sender is for compatible web browsers.

## Try the earlier simulation

Open the [interactive prototype](mobile-presenter-prototype.html) locally. It has 36 sample KJV verses, two simulated devices and no connection to any real screen.

1. In **Separate display**, tap **Romans → 8 → 28**. Check that John 3:16 stays on the congregation screen while you review the new verse. Tap **Go live**. Try **Next**, **Blank** and **Resume**.
2. Choose **Screen mirroring**. Drag the picker by its handle. Both screens show the controls. Close it, swipe left for the next verse, right for the previous one, and double tap to blank or resume. Hold to bring the picker back. On a keyboard, focus the phone and use Enter, the arrow keys and B. The earlier simulation predates the right-edge arrow in the working preview.
3. Decide which mode fits the church. A smart TV with its own receiver is preferable for impromptu scripture changes. Basic mirroring is enough for a prepared sequence.

## Build order

| Phase | What the team should build | Acceptance check |
| --- | --- | --- |
| 1. Offline phone presenter | Share the existing Scripture selector, text fitting and licensed offline library across Android and an iPhone web app. Include three-tap selection, explicit Go live, a reading queue, undo and emergency Blank. | After preparing once, reopen in airplane mode, pick a passage and navigate the queue. Clearly mark editions that require internet. Verify full chapters, long verses and large text on a low-memory handset. |
| 2. Mirror mode | Prepare readings before connecting. Use a landscape verse, draggable picker, gestures and optional Bluetooth clicker. Warn the operator about screen notifications. Offer visible buttons for accessibility. | Test orientation, accidental touches, incoming calls, long presses, sleep and resuming after interruptions. A blank screen must never resume on its own. |
| 3. Independent TV | Put a pairing QR code on a supported TV browser. The phone scans it and sends confirmed slides only. Show connected, disconnected and waiting states on the phone. | Confirm that no controls, drafts, searches or private notes reach the TV. Test expired pairing, guest Wi-Fi isolation and reconnection. Require a new Take after reconnect. Start with online pairing and label it clearly. |
| 4. Android outputs | Use Android Presentation for compatible secondary displays and a dedicated Google Cast Web Receiver for compatible Cast devices. Reuse the same phone UI and slide format. | Test real HDMI adapters and Cast receivers separately. Verify which combinations work without internet before advertising offline casting. |

On iPhone, install the [Safari web app](https://support.apple.com/guide/iphone/turn-a-website-into-an-app-iph42ab2f3a7/ios) and use a TV browser for private editing. [AirPlay screen mirroring](https://support.apple.com/en-us/102661) duplicates the screen, including open controls. Enable Focus before mirroring and check what the congregation can see. A floating panel cannot guarantee privacy on a mirrored screen.

Android implementation references include [Presentation](https://developer.android.com/reference/android/app/Presentation) and [Cast Web Receiver messaging](https://developers.google.com/cast/docs/web_receiver/core_features).

## Test the Windows vMix preview

Open the Windows preview, select **Stream → vMix · Windows → Start vMix output** and copy the input URL. Keep Presenter running. On this PC, open **vMix → Add Input → Web Browser**, paste the address and match the production resolution. Check the input preview before taking it to a live overlay. A fresh input starts clear. If the room already has a slide, use **Send room slide**.

Select **Open KOGG Live** to open the resizable companion. Under **Shared**, choose **Broadcast only** to leave the room unchanged. Stage a verse and tap **Go live**. Test the lower third, full screen, graphics, Blank, reconnect and Rejoin. The companion does not capture the vMix audio bus. Use the main Presenter microphone where supported.

Optional overlay buttons need vMix Web Controller on loopback port 8088. Choose **Find browser inputs**, select the KOGG input by name and choose a free overlay. The app checks the input key, type and overlay occupancy before issuing a command. Keep this disabled until tested with your vMix edition. The browser feed itself does not need the API. No API command starts streaming, records, or switches program.

The packaged UI and real loopback feed passed `node scripts/smoke-vmix.cjs` with a simulated Electron IPC boundary. Tests for the optional API use fixture responses. Live vMix and real hardware acceptance are still pending.

## vMix design

1. Reuse KOGG Live's deck controls in a small resizable Windows companion beside vMix. Share the same operator session so the second window does not load another Bible library or compete for control.
2. Give the operator a **Copy vMix input URL** action. Serve a read-only, transparent feed on the same computer. Add it once as a [vMix Web Browser input with alpha](https://www.vmix.com/help29/WebBrowser.html) at the actual production resolution. Keep the control token out of the input URL.
3. Apply the same clear-on-connect rule to the relay before enabling the feed. Inspect the first frame on every connection. Test full screen, lower thirds, isolated camera feed on Blank, graphics, reconnects and slow media loads over a recorded camera shot. Keep the projector independent.
4. Add optional [vMix HTTP API](https://www.vmix.com/help29/DeveloperAPI.html) controls after validation. Bind them to the chosen input key and overlay channel. Leave switching, recording and streaming under the producer's control.

The companion runs beside vMix. The browser input reads a local, one-way event stream. Stopping the feed closes that server.

## Rehearsal before release

**Unrequested content.** Rehearse off air with a disposable OBS scene. Put a verse, tag and alert in Presenter. Connect OBS and confirm the camera is clear. Send the current slide and confirm only the verse appears. Show a fresh tag. Blank, resume and check that the tag stays gone. Repeat with a saved pairing and after restarting OBS. Test Shared and Broadcast only independently.

**Small PC.** Record the same camera and slide sequence for five minutes per run with the same canvas and encoder. Measure a baseline with no source, then the source alone, the open dock at rest, active cue changes, then voice assist. Log CPU and memory, missed render frames and skipped encoding frames from OBS Stats. Repeat at the venue's normal resolution and at 720p30 if the machine struggles. Close duplicate custom docks and turn off the microphone between uses. Slower polling alone cannot establish CPU savings.

**Voice.** Use the operator setting under **Tools → Backup & voice → Voice control**. Begin with English (Nigeria) and confirmation enabled. Test a list of 30 passages with several speakers on the church microphone, first in a quiet room, then with music. Include numbered books, ranges, Psalms, Acts and similar-sounding numbers. Compare first-choice accuracy, whether the correct choice appears in the suggestions, response time and unintended takes. Include unrelated speech. Require zero unconfirmed takes with confirmation enabled. Record counts without retaining audio.

The browser may provide fewer than the [requested alternatives](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/maxAlternatives). OBS voice assist uses a separate Windows recognition engine and needs its own rehearsal.
