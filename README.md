# Atea Automation / Alluminix

One source repository, **two maintained app variants**:

| Variant | Web build | Android target | Purpose |
|---|---|---|---|
| MASTER | `npm run build:master` | `:app:assembleDebug` | Full current app and installer |
| DEMO | `npm run build:demo` | `:app:assembleHomeShow` | Store/Home Show guest entry and showcase |

Both use the same app source, assets, installer and firmware. Do not maintain
separate copied app trees. Old prototypes are reference material under
`docs/archive/`; the Git branches listed in `docs/REPOSITORY-REVIEW.md` remain
preserved experiments, not additional release variants.

## Stoke Fireplaces Newmarket baseline

Firmware **v1.2.1-local**, 30-pin **ESP32-C6 Nano**, environment
`esp32c6_nano_hbridge`. GPIO19/20 drive the IBT-2/BTS7960 direction inputs;
GPIO21/22/1 are the OPEN/CLOSE/LIGHTS wall inputs; GPIO6/7 are LED PWM outputs.
Use GPIO numbers, not old XIAO D labels. The profile maps one motor zone and two
light outputs; rain/wind/heater/position-feedback hardware is disabled.

The baseline carries the locally tested October 17 firmware/Bluetooth fix and
matching app improvements onto the complete GitHub project. See
[BUILD_INFO.md](BUILD_INFO.md), [site commissioning](docs/STOKE-INSTALLATION.md),
and [whole-repository review](docs/REPOSITORY-REVIEW.md).
A code baseline is not completed site acceptance. The laptop checkout and exact
installed APK/binary hashes still need local comparison before final promotion.

## Local app builds

Use Node 24 and JDK 21. On Windows, use `npm.cmd` and `npx.cmd` if plain `npx`
opens the wrong program. Set `JAVA_HOME` locally; no developer-specific JDK path
is committed to Gradle.

1. `npm ci`
2. Copy `.env.example` to ignored `.env.local` and configure a six-digit
   `VITE_INSTALLER_ACCESS_PIN`. Never commit the real file.
3. Configure MQTT values only when cloud access is required. The app's secure
   WebSocket endpoint/identity must match the controller's broker/topic identity.
   Local setup and supported Bluetooth lighting do not require cloud access.
4. `npm test`
5. `npm run build:master` **or** `npm run build:demo`
6. `npx cap sync android`
7. From `android/`, run `./gradlew :app:assembleDebug` (MASTER) or
   `./gradlew :app:assembleHomeShow` (DEMO); Windows uses `gradlew.bat`.

Each web build replaces `dist/`; always sync Capacitor after the chosen build.
The two Android application IDs differ by the DEMO `.homeshow` suffix. APK
filenames such as `...v1.2.apk` do not define Android's internal version; inspect
`android/app/build.gradle` and record the actual artifact hash.

## CI and installable APKs

The Android workflow verifies MASTER and DEMO on pull requests and pushes using
a **test-only PIN**. Those APKs are not uploaded. To generate an installable APK,
run the workflow manually and choose one variant. Set repository secret
`VITE_INSTALLER_ACCESS_PIN` first. For cloud access, also set the MQTT secrets
listed in `.env.example`; partial cloud configuration fails validation without
printing values. No default installer PIN is published as a release artifact.
Optional account settings use publishable client configuration only.

A debug-signed APK can be used for the display; preserve its signing identity for
later updates. If Android rejects a signature, investigate before uninstalling
and losing local app state. iOS is retained with separate macOS/signing notes;
this cleanup does not claim an iOS release.

## Firmware builds and updates

Use the existing private `firmware/include/secrets.device.h`, never the example
credentials for a live controller. From the repository root on the build laptop:

```powershell
$py = "$env:USERPROFILE\.platformio\penv\Scripts\python.exe"
& $py -m platformio run -d firmware -e esp32c6_nano_hbridge
& $py -X utf8 firmware\scripts\package_ota.py
```

The current partition layout is for physically verified 16 MB C6 flash, with two
6 MiB application slots. Use `.atea` for the local wireless updater, not the
factory image. USB recovery requires the matching bootloader, partitions and app.
Keep load power isolated during maintenance and verify the actual board/COM port
before flashing. Automatic boot rollback has not been physically verified.

Wall switches run locally without app/network/cloud requirements during normal
operation. Networking owns its TLS/MQTT client in a separate task, and STOP has a
priority queue. Update mode deliberately stops movement and pauses controls.
Position is time-estimated: calibrate on the actual roof and test release STOP,
endpoints and network failure behavior before site acceptance.

## Check the laptop without changing it

Run `scripts/review-local-checkout.ps1` on the laptop. It reports branch/HEAD,
changed paths and selected source hashes without pulling, resetting, cleaning,
flashing, uploading or displaying private environment/device settings. Review
that result before replacing the existing master or claiming a final repo freeze.
