# Atea installation baseline — whole repository

Date: 22 October 2026, New Zealand. Site: Stoke Fireplaces Newmarket display.

- Repository starting point: `main` at `3be222121ff5e10d8169b32582064f538276cd92`.
- Review branch carries subsequent local fixes; see `docs/REPOSITORY-REVIEW.md`.
- Firmware runtime: **v1.2.1-local**, hardware `atea-c6-nano-hbridge-v1`.
- Build environment: **esp32c6_nano_hbridge**; 30-pin C6 Nano, physical 16 MB flash.
- Two app variants only: MASTER (`android` Vite mode) and DEMO (`demo` Vite mode).
- Android currently declares versionName `1.4`, versionCode `5`; DEMO adds
  `-homeShow` and the `.homeshow` application ID suffix. Existing filenames
  containing `v1.2` are artifact labels, not Android version metadata.

| Current C6 function | GPIO |
|---|---:|
| Actuator RPWM / OPEN | 19 |
| Actuator LPWM / CLOSE | 20 |
| Wall OPEN / CLOSE / LIGHTS inputs to GND | 21 / 22 / 1 |
| LED PWM outputs | 6 / 7 |
| GPIO18 | unused |

One motor zone is mapped. Rain/wind/heater/actuator-feedback hardware is disabled
in this profile. External bridge enables are not driven by the firmware; retain
the tested logic-supply/enable/common-ground wiring and actual LED calibration.

## Evidence and release limits

Matty reported successful compilation, verified USB upload and restored Bluetooth
verification for v1.2.1 on 17 October. Later app/dimmer behavior checks and host
firmware tests are in source; site load/network-loss/OTA recovery results still
need commissioning records. GitHub's previous main stopped at the earlier OTA
merge, so the October 17 local fixes were not yet represented there.

The source baseline contains no private device settings, real environment values,
deployed binaries or APK signing keys. Capture the actual matching laptop APK,
application/factory/partition binaries, `.atea` package and SHA-256 hashes before
final deployment promotion. Dependency ranges alone do not produce a reproducible
binary. The observed successful firmware build used Arduino core 3.3.12,
PubSubClient 2.8.0 and ArduinoJson 6.21.6 on platform 55.3.312.

No automatic main merge, branch deletion, cloud setup, phone install or controller
flash is part of this repository cleanup. Preserve the frozen firmware-only
snapshot as a historical backup, not as a substitute for this whole-repo review.

September's old board/release notes were retained at
`docs/archive/releases/BUILD_INFO-2026-09-09.md`.
