# Atea Automation

## Selected controller

ATEA app and firmware: ESP32-C6 Nano. Default firmware environment esp32c6_nano_hbridge; generic esp32-c6-devkitc-1 build variant with explicit GPIO assignments. The 16 MB flash setting must be verified on the actual device before flashing. XIAO profiles are older alternatives, not the selected Nano carrier.

Hardware allocation: L200 → NodeMCU-32S; ATEA → ESP32-C6 Nano. Apps are project-specific; neither board nor APK is interchangeable with the other project. Verify chip identity and wiring before writing firmware.

This repository has two maintained build variants only:

- MASTER: the current complete Atea app and firmware.
- DEMO: the Home Show build derived from MASTER, guest-only and limited to the demo wiring.

Old APKs, zips, alternate board experiments, and direction-test firmware are not maintained from this tree. Use Git history if an old experiment needs to be reconstructed.

## Current Hardware

- Selected board: ESP32-C6 Nano. See firmware/platformio.ini and the CONFIG_IDF_TARGET_ESP32C6 GPIO map in firmware/src/main.ino; legacy XIAO/S3 references do not define the selected carrier.
- Firmware project: `firmware/src/main.ino`.
- PlatformIO default environment: `esp32c6_nano_hbridge`.
- Driver: BTS7960-style H-bridge with separate RPWM/LPWM inputs.
- Actuator open: D8 / GPIO19 to RPWM.
- Actuator close: D9 / GPIO20 to LPWM.
- D10 / GPIO18: unused for the BTS7960 build.
- Wall open: D3 / GPIO21, momentary switch to GND.
- Wall close: D4 / GPIO22, momentary switch to GND.
- Wall lights: D1 / GPIO1, maintained switch to GND.
- LED PWM 1: GPIO6, active-low.
- LED PWM 2: GPIO7, active-low.

## Command Contract

The app and firmware both use the same JSON command contract on `atea/{tenantId}/{userId}/{deviceId}/cmd`.

```json
{"cmd":"louver","zone":1,"open":true,"angle":85}
{"cmd":"stop","zone":1}
{"cmd":"led","zone":1,"on":true,"brightness":153}
{"cmd":"scene","sceneId":"storm"}
```

Open and close controls are hold-to-run in the installer flow; release sends `stop`. Timed travel calibration is saved from Installer Mode using Set 0% and Set 100%.

## Build App

Use the `.cmd` wrappers on Windows. A stray `C:\Windows\System32\npx` file can make plain `npx` ask which app to open.

```powershell
npm.cmd install
npm.cmd run lint
npm.cmd run build:master
npm.cmd run build:demo
npm.cmd run cap:sync:android
```

Native Android compilation requires JDK 21. This repo pins `C:/Program Files/Microsoft/jdk-21.0.12.101-hotspot` in `android/gradle.properties`.

## Home Show APK From GitHub

Use the `Home Show Android APK` workflow in Actions:

1. Run it manually with **Run workflow**, or push to `main`.
2. Open the completed run and download artifact `app-homeShow.apk`.
3. Install the APK from the artifact ZIP for demo/testing.

The workflow runs `npm run build:demo`, syncs Capacitor, and builds `:app:assembleHomeShow`. No release signing secrets are required; this is an installable debug-key build for demo use.

## Build Firmware

```powershell
C:\Users\mgboo\.platformio\penv\Scripts\platformio.exe run -d firmware
```

Flash only after confirming the board on the intended COM port and keeping motor/LED loads disconnected until the pin map is physically verified.

```powershell
C:\Users\mgboo\.platformio\penv\Scripts\platformio.exe run -d firmware -e seeed_xiao_esp32c6_hbridge -t upload --upload-port COM12
```

A flash is only verified when PlatformIO reports `Hash of data verified` and `SUCCESS`.

The controller is commissioned from Installer Mode over encrypted BLE. The app reads its MQTT broker and matching tenant/user/device topic identity from `.env.local`; it shows the controller online only after receiving device state.

## Run the App

```powershell
npm.cmd install
Copy-Item .env.example .env.local
# Fill in the MQTT broker and matching topic identity first.
npm.cmd run dev
```

Use the `.cmd` wrappers on Windows; a stray `C:\Windows\System32\npx` file can make plain `npx` ask which app to open. Native Android compilation requires JDK 21.

## Release Output

Current release bundles should be named:

- `ATEA_MASTER_2026-09-09`
- `ATEA_HOME_SHOW_DEMO_2026-09-09`

Each release folder must contain its APK, matching `firmware.factory.bin`, and `BUILD_INFO.md`. Do not reuse old APK names such as `v1.1`, `v1.2`, `v1.3`, or `v1.4` for new demos.
