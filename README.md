# Atea Outdoor Automation

A React/Capacitor controller for the Atea ESP32 outdoor automation firmware. The active app communicates with the controller through MQTT over secure WebSockets and receives retained device state plus live sensor telemetry.

## Run the app

```powershell
npm install
Copy-Item .env.example .env.local
# Fill in the MQTT broker and matching topic identity first.
npm run dev
```

The app reports `ESP32 offline` until it receives state from the controller. It never claims a simulated device is online.

## Build Android

```powershell
npm run build
npx cap sync android
npx cap open android
```

Android has internet and BLE scan/connect permissions. BLE is used only for encrypted installer commissioning and recovery; device control uses MQTT over WSS.

Native Android compilation requires JDK 21 and an installed Android SDK. Java 25 is currently incompatible with this project's Gradle toolchain.

## Home Show demo APK (GitHub Actions)

Use the `Home Show Android APK` workflow in Actions:

1. Run it manually with **Run workflow**, or push to `main`.
2. Open the completed run and download artifact `app-homeShow.apk`.
3. Install the APK from the artifact ZIP for demo/testing.

The workflow builds `:app:assembleHomeShow` (output under `android/app/build/outputs/apk/homeShow/`).
No release signing secrets are required; this is an installable debug-key build for demo use.

## Firmware

The active PlatformIO firmware is [firmware/src/main.ino](firmware/src/main.ino). Configure the ignored per-device secrets header before compiling. First-run Wi-Fi and MQTT identity are normally commissioned from Installer Mode over BLE.

After the first flash, open Serial Monitor at 115200 baud and provision the same tenant, user, and device identity used in `.env.local`:

```text
PROVISION:t1:u1:HVN-00001:YourWiFiSSID:YourWiFiPassword
```

The controller restarts, subscribes to `atea/t1/u1/HVN-00001/cmd`, and publishes state and sensors below the same device-scoped topic.

See [docs/ESP32_CONNECTIVITY.md](docs/ESP32_CONNECTIVITY.md) for the protocol and production security notes.

## Validation

```powershell
npm run lint
npm run build
```
