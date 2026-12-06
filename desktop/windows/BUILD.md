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

The launcher targets baseline x64 so a builder's newer CPU instructions cannot reach the installer. Edge app mode opens a dedicated window and uses a separate profile and fixed local origin to retain IndexedDB and local storage across upgrades. Regular browser windows can stay closed. Edge sync and first-run UI are disabled for the dedicated profile.

`test_host.py --serve` runs the real executable with online proxying disabled and holds it for browser acceptance. `test_installer.py` refuses to replace a user installation outside its exact workspace test directory. It verifies installation and upgrade byte-for-byte, opens the actual operator window with an isolated profile, and removes the test registration using the generated uninstaller. Neither check imports a user's library.

Release checklist: refresh asset manifest, pass suite/native tests, inspect real Edge launch and output, verify final installer after rebuilding, commit/push the exact source, upload installer/checksums as a prerelease, check GitHub asset digests, then deploy landing download links. Do not claim physical OBS/projector/mobile acceptance from simulated or automated checks.
