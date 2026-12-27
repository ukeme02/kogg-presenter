# KOGG Connect for OBS — Windows preview

A native OBS source that starts its connection with OBS and bundles KOGG's existing display renderer. No Node installation, terminal, cloud account or separate bridge process is needed for this OBS path.

## Setup

1. Close OBS and run the supplied Windows installer. Restart OBS.
2. Sources → + → **KOGG Presenter**. Reuse **Add existing** across scenes.
3. Click **Output** in KOGG Presenter and approve the first connection in OBS. Allow browser local-network access if prompted. Later clicks send to the source using the saved connection.
4. Send a verse and inspect OBS's preview. Use **Display layout** in KOGG to choose full screen, transparency, or lower thirds. Choose **Source content** in OBS to receive the presentation, the separate broadcast feed, or name tags and notices only. Fit the 1920 × 1080 source to your scene.

Place **KOGG Presenter** above your camera source. **Full screen transparent** and **Lower thirds transparent** leave the canvas clear behind the text. **Lower thirds background** draws one fully opaque panel behind the slide and reference. The rest of the scene stays clear. The Stream layout tab controls opacity for the separate broadcast default.

Adjust **Space below** in **Display layout** to move the slide band. The **Name tag** controls set its text, edge, and alignment. Blank clears the entire source, including full-screen backgrounds. Keep the camera below the KOGG Presenter source. Resume restores the slide and layout. For manual pairing, open the OBS source properties and click **Copy pairing code**. Paste it under **Stream → KOGG Connect** in KOGG. Copy gives you a fresh code if the previous one expired or was used. Disconnect in KOGG to blank the feed, or choose **Disconnect and forget all presenters** in OBS to revoke every saved pairing.

The paired browser remembers the connection and retries after OBS restarts. Only one presenter tab can hold the ten-second renewable connection lease. Reusing the source in other scenes does not create another presenter window. Multiple source types can intentionally receive the same presentation.

Choose **Canvas resolution** in the source properties for Full HD, HD, vertical or 4K. Adjust the scene transform to fit your canvas.

## KOGG Live Dock

Choose **Docks → KOGG Live** in OBS or **Open KOGG Live** in KOGG Presenter source properties. On a fresh installation the dock opens once. Drag its title bar to place it and resize the panel. OBS remembers the layout. Keep Presenter open on the same PC with Output connected.

The built-in dock uses a temporary connection. If you already have a custom KOGG browser dock, it is preserved. Use only one panel. Opening the built-in panel gives it priority. If OBS cannot load the built-in panel, source Properties offers **Copy control dock URL** as a fallback for **Docks → Custom Browser Docks**. Keep that URL private. Revoking pairing invalidates it.

- Pick a deck and cue. Click **Go live** after reviewing, or double-click a cue. **Blank** clears the source. Layout changes take effect immediately.
- **Shared** follows the projector. **Broadcast only** holds an independent cue on all native KOGG sources. **Rejoin** immediately restores the room cue. Browser Source links follow the Presenter room output. Bible version and library selection use Presenter. Song edits last for the staged cue only. Local images and video are limited to 10 MB each. For larger files use OBS Media Source.
- Select the microphone icon and an unmuted OBS speech source. Sound is processed locally by the bundled Windows speech helper. An installed Windows English speech recognizer is required. Listen once or keep suggesting, then review each reference. Try “John chapter three verse sixteen”. Experimental Auto live requires explicit confirmation and both chapter and verse at 92% confidence or higher. Recognition can still be wrong. Test off air. Stop listening before leaving the console.
- Test the camera underneath the source, Preview, Go live, Blank and Resume before service. If the controls disconnect, use Presenter. The dock URL without a private key provides connection status only.

If Presenter loses its connection for ten seconds, the source clears the last slide. Click Output to reconnect if needed.

KOGG Connect checks for a newer published version when OBS starts. You can keep presenting and use Check for updates in source properties when ready. Close OBS before installing. For manual installations, the prompt downloads the matching ZIP. When the update service is unreachable, the plugin can start offline.

## Offline and scope

The plugin serves its bundled HTML, JavaScript, fonts and logos exclusively on `127.0.0.1:8767`. Presentation data and referenced uploaded images are sent from KOGG; Bibles, libraries and account credentials are not copied. Load KOGG's offline essentials before disconnecting from the internet. OBS and the presenter must run on the same computer. The plugin does not implement the separate Wi-Fi phone server; online phone remote works without a Sync account but requires internet on both devices. Direct browser Wi-Fi pairing is experimental and needs a return exchange; this plugin is not a phone-remote server.

The preview targets Windows x64 with OBS 32 and 33. macOS, Linux, Windows ARM and older OBS versions are not yet supported. The browser's permission/security policy must allow the loopback connection; Window Capture remains the fallback. No claim of hardware acceptance until the manual checklist passes.

## Validation checklist

- [ ] Native source renders in OBS 32 and 33 on Windows (Chrome and Edge).
- [ ] Clicking Output from the hosted app connects after browser permission and first approval in OBS.
- [ ] Restart OBS and confirm saved pairing reconnects.
- [ ] Disconnect internet after offline readiness; text and uploaded backgrounds still render.
- [ ] Full, transparent, lower-third and graphics-only modes; Blank clears all.
- [ ] Reuse source in several scenes without extra presenter windows.
- [ ] Expired/wrong codes, revoked pairing and competing tabs fail clearly.
- [ ] Installer and uninstall tested on a clean standard-user Windows account.

Build/package instructions and validation evidence are maintained with the project progress log. Native source is GPL-2.0-or-later; OBS is separately licensed by its authors. No OBS binaries are redistributed.

## Build and remove

In a checkout of https://github.com/ukeme02/kogg-presenter, run `python plugins/obs-kogg/build.py` on Windows. Install Visual Studio C++ Build Tools with the x64 Windows SDK first. The build downloads SHA-256-pinned OBS and browser headers, Qt development files and the portable Zig compiler into ignored `work/obs-build`, compiles the plugin and native harnesses, and creates the installer, manual/source ZIP and checksum manifest in `downloads/`. These are build tools only; church operators do not need them.

This preview installer is unsigned and installs the OBS plugin layout at `C:\ProgramData\obs-studio\plugins\kogg-connect`. Windows asks for administrator permission. Portable OBS is not supported by this installer; use the manual ZIP and your OBS version's plugin directory. To remove the preview, close OBS and delete only that `kogg-connect` plugin folder. Saved browser libraries are unaffected.
