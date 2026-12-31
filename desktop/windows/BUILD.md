# Windows presenter build

Build locally on Windows with Python 3, Zig **0.14.1** and Inno Setup **7.1.1 x64**. The presenter itself needs none of these tools.

Official build tools:

- Zig: https://ziglang.org/download/0.14.1/zig-x86_64-windows-0.14.1.zip — SHA-256 `554f5378228923ffd558eac35e21af020c73789d87afeabf4bfd16f2e6feed2c`.
- Inno Setup: https://github.com/jrsoftware/issrc/releases/download/is-7_1_1/innosetup-7.1.1-x64.exe — SHA-256 `8a5a6711c3766a6e5fb74f280ba0e3551e719ce94538d901fdbd1f8f9920b3f0`; valid Authenticode publisher **Pyrsys B.V.**. Upstream download/verification guidance: https://jrsoftware.org/isdl.php.

```powershell
node scripts/update-asset-manifest.cjs
python desktop/windows/build.py --zig path/to/zig.exe --iscc path/to/ISCC.exe
python desktop/windows/test_host.py
python desktop/windows/test_installer.py
node --test tests/*.cjs
```

`build.py` stages the tracked offline manifest, including the four core Bibles, Strong’s lexicon and basic hymnary, plus the app and remote entry points. The optional Bible and hymn packs are whitelisted and fetched when requested online. Output is under ignored `work/desktop-build/release/`.

The native host binds **127.0.0.1:8768 only**, with an exclusive socket and one-process mutex. Its static allowlist rejects traversal, unexpected Host/Origin values and request bodies. It supports bounded parallel reads and only proxies GET requests to the fixed production lyrics endpoint or whitelisted optional packs, using normal WinHTTP TLS verification. No cookies, authorization or arbitrary destination URLs are forwarded.

The launcher targets baseline x64. The installer includes the SHA-256-pinned Electron runtime from the official Electron release. It opens the packaged console in a sandboxed window with a dedicated profile. The fixed local origin preserves IndexedDB and local storage across upgrades. On first launch, the app copies the library databases from the earlier dedicated Edge profile when present.

`test_host.py --serve` runs the real executable with online proxying disabled and holds it for browser acceptance. `test_installer.py` refuses to replace a user installation outside its exact workspace test directory. It verifies installation and upgrade byte-for-byte, opens the actual operator window with an isolated profile, and removes the test registration using the generated uninstaller. Neither check imports a user's library.

Publish the tested artifacts and checksums, then run `node scripts/stage-windows-updates.cjs <staged-web-directory> --publish-mirror` before deploying. The command verifies published assets before pushing the five metadata files to the update-feeds branch. Run it from the release checkout with the official GitHub origin. If the main site is unreachable, the apps read the same version information from raw.githubusercontent.com. Rerunning the command with identical data leaves the branch unchanged. The native updaters read these feeds over HTTPS and verify the downloaded installer size and SHA-256 before opening it.

### Cloud client

Phone pairing and Sync load the bundled client on demand. The file `js/vendor/supabase.min.js` is the unmodified `package/dist/umd/supabase.js` from `@supabase/supabase-js@2.119.0` (MIT, see `js/vendor/supabase-LICENSE.txt`). When upgrading, verify the registry tarball integrity, extract both files, update the checksum in `tests/cloud-remote.cjs` and run `node scripts/update-asset-manifest.cjs` before testing. The separate Wi-Fi phone cache excludes the cloud client.
