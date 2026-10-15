# Atea wireless controller updates

This change adds an installer-triggered Wi-Fi updater for the current 30-pin
ESP32-C6 Nano with BTS7960 and 16 MB flash. It is a source update, not an
already-installed feature or a tested firmware release.

## How you will use it

1. Open Installer Mode in the updated Android app and connect by Bluetooth.
2. In Controller firmware, enter the existing six-digit installer PIN and tap
   Update controller. The roof stops and normal controls pause.
3. Connect your phone to the temporary ATEA-Update Wi-Fi shown in the app.
   Use its displayed password and accept staying connected without internet.
4. Tap Open firmware updater. Select the supplied .atea package, then Install.
   The controller page shows upload progress and the verification result.
5. Keep power on through restart. Rejoin your usual Wi-Fi, reconnect Bluetooth,
   and confirm the firmware version in Live controller diagnostics.

No internet or store router is needed. The temporary hotspot closes on restart,
cancel, or after ten minutes. An individual upload has a five-minute limit.
The updater also accepts its one-session token over the normal LAN while the
session is open; the app uses the hotspot so it does not need IP discovery.
Tokens and hotspot passwords are generated for each session and are not logged
or saved by the app. Update files are selected locally, not fetched from URLs.

The existing @capacitor/browser plugin opens the controller page outside the
app WebView. Transfer progress appears there. Android BLE negotiates a 512-byte
MTU through the existing Bluetooth plugin; the app checks this before starting.
iOS and browser use have not been device-tested.

## One initial USB installation

The earlier huge_app partition scheme did not have an inactive OTA slot.
The Nano environment now has two 6 MiB application slots and OTA metadata within
its 16 MB flash. NVS stays at its previous offset; do not erase the entire chip.
Confirm the actual installed board has 16 MB before using this Nano profile.
Old XIAO environments retain a 4 MB-compatible dual-slot table.

Copy these changes into your existing master checkout, keeping its ignored
firmware/include/secrets.device.h and .env files. Do not replace credentials
with example values. The firmware installer PIN must be exactly six digits.
The platform is pinned to pioarduino 55.03.312-1 (Arduino ESP32 3.3.12);
the previous standard PlatformIO Arduino framework lacks current C6 support.
Because this changes the framework version, treat it as a bench release.

From the master checkout:

```powershell
python -m platformio run -d firmware -e esp32c6_nano_hbridge
python firmware/scripts/package_ota.py
npm.cmd ci
npm.cmd run build:master
npm.cmd run cap:sync:android
```

Build the APK using the existing Android/JDK build process. Do not install the
web dist alone as an Android app. The one-time USB upload writes the matching
bootloader, partition table and application:

```powershell
python -m platformio run -d firmware -e esp32c6_nano_hbridge -t upload --upload-port COM12
```

COM12 is an example: use the controller's verified port. Keep actuator and LED
load power disconnected for this first flash and GPIO checks. Verify USB logs,
switch reads and correct PWM polarity before reconnecting loads.

Subsequent updates use firmware/Atea-C6-Nano-v1.1.0-ota.atea (or the newly built
version), made from .pio/build/esp32c6_nano_hbridge/firmware.bin. Never upload a
merged factory binary or a partition/bootloader image wirelessly. Increment
FIRMWARE_VERSION for each release so the installed version can be confirmed.
The package script rejects wrong-chip and factory-image inputs. The updater
checks package hardware ID, size, SHA-256 and ESP image validity before selecting
the new boot partition. SHA-256 detects corruption; it is not release signing.
Use packages built from your trusted master.

## Failure handling and rollback

An interrupted, truncated or invalid upload leaves the active firmware selected.
Normal controls remain paused until cancel or timeout; release OPEN and CLOSE
before using the roof again. The update mode also stops the heater.
App, Bluetooth, wall and scheduled movement are inhibited during an update.

Automatic rollback of a successfully uploaded but faulty firmware is a separate
bootloader feature. This change reports whether
CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE is compiled in and confirms a new image
after the control loop runs for ten seconds with the motor safety timer present.
The stock Arduino bootloader must not be assumed to enable rollback.
No compile flag here falsely claims to change a precompiled bootloader.
The initial USB build must contain a matching rollback-enabled bootloader before
automatic crash recovery can be claimed. Until that is built and tested, USB
recovery may still be required for a faulty application.

## Required bench verification

With motor/LED loads disconnected, verify the first USB build boots, accepts
Bluetooth commands and exposes the correct pins. Run a valid OTA update, check
the reported version after reboot, interrupt another upload, reject a corrupt
package and reject a wrong-board package. Confirm the running image remains
bootable after each rejected/interrupted transfer. Confirm wall controls stay
paused during update mode, then work after cancel with buttons released and
with Wi-Fi off. Test session timeout and reconnect after a phone disconnect.
If rollback is enabled in a custom bootloader, deliberately test a crashing
candidate before relying on it at the store.

The pre-existing synchronous MQTT connection can delay normal switch polling
when Wi-Fi is up but the broker stalls. This OTA change does not fix that
separate issue. Update mode suspends MQTT work altogether.
