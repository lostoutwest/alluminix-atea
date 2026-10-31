# Atea standalone MP3 showroom: experimental build

This feature is based on the newer v1.2.1-local Stoke baseline (PR #6) and lives on a separate branch. **Not flashed or hardware-tested. Do not merge into the installation candidate without review.**

## What it does

In the opt-in PlatformIO environment **esp32c6_nano_showroom_mp3**, the ESP32-C6 will start a six-scene, 16-second-per-scene showroom loop about 7 seconds after boot and repeat every 96 seconds. It plays one MP3 per scene from an XC3748 microSD card over UART and operates the existing two LED PWM channels. It does not require a tablet or Wi-Fi for the audio and lighting sequence.

The **normal build and tablet app are unchanged**. Automatic motor movement is compile-time **disabled** (ATEA_SHOWCASE_ALLOW_MOTOR=0). There is no automated rain/wind/obstruction protection on the current C6 prototype. Do not enable programmed roof motion without commissioning independent stop, calibrated travel, and risk assessment.

## Proposed wiring (power off; check actual pinout)

The experimental build proposes **ESP32 GPIO2 as TX** and **GPIO3 as RX**. Those numbers are GPIO numbers, not physical header positions. Verify that the GPIOs are accessible and free on your particular 30-pin C6 Nano before connecting anything.

| XC3748 label | Connect to | Precaution |
|---|---|---|
| G | ESP32/buck common GND | A shared low-voltage ground |
| V | Regulated **5V** buck output | Supply capability at least 1A; NEVER 24V |
| RX | ESP32 GPIO2 (TX) | ESP transmit to module receive |
| TX | ESP32 GPIO3 (RX) | Use 3.3V level shifting or verified divider to protect ESP32 RX from potentially 5V serial |
| 3.5 mm | Amplified speaker or amplifier line input | Module plays audio here |
| S-OUT | Optional small speaker (not used) | Verify actual speaker connections first |

Keep the 24V motor power disconnected for the initial UART/MP3 test. GPIO4/5/8/9/15 are boot straps and 12/13 belong to USB; they are excluded by build-time checks. The GPIO2/3 selection is proposed, **not verified on this particular board**.

## Card preparation

Use a freshly FAT32-formatted microSD (32GB maximum); put six MP3s in directory **01**. Copy in numerical order, since YX5300 modules may use filesystem copy order.

| Number | File example | Audio |
|---|---|---|
| 001 | 01/001-morning.mp3 | Morning Garden, birdsong |
| 002 | 01/002-cicadas.mp3 | Summer Shade, cicadas |
| 003 | 01/003-crickets.mp3 | Sunset Drinks, crickets |
| 004 | 01/004-lounge.mp3 | Dinner Party, lounge |
| 005 | 01/005-party.mp3 | Party Mode, chosen party song |
| 006 | 01/006-rain-thunder.mp3 | Rain Safe, premixed rain and thunder |

The repo has reference audio in public/audio/showcase, including morning, cicadas, crickets, lounge, party, funky-house, rain and thunder. The MP3 player can output **only one track at once**, so rain and thunder need pre-mixing. Crossfades and beat-synced lighting currently used or planned in the app are **not reproduced** in this proof of concept. No audio files are transferred to the module automatically.

## Bench procedure

1. Confirm all six MP3s play from the module buttons through an amplified speaker, before wiring the ESP32.
2. Check your C6 Nano physical header mapping, then connect regulated 5V, ground and UART through appropriate level protection.
3. On a SEPARATE bench controller, not the installed Stoke unit, compile using: pio run -d firmware -e esp32c6_nano_showroom_mp3. Do not override the normal PlatformIO default.
4. With roof motor supply disconnected, flash the bench board deliberately and monitor USB serial at 115200. Allow ~7 seconds after boot; verify the six audio and LED scenes and the 96-second wrap.
5. Test manual wall OPEN/CLOSE/LIGHTS, app-command override, and OTA stop. Verify no automatic motor output occurs. Independently disconnect Wi-Fi: music and lights should continue.
6. Existing command topic accepts the MQTT payload {"cmd":"showcase","action":"stop"} or {"cmd":"showcase","action":"start"}. The encrypted BLE channel accepts {"op":"showcase","action":"stop"}; starting over BLE requires {"op":"showcase","action":"start","pin":"YOUR_INSTALLER_PIN"}. Do not publish private credentials.
7. Desktop timeline test: g++ -std=c++17 -Wall -Wextra -Werror -Ifirmware/include firmware/test/test_showcase_sequence.cpp -o atea_showcase_test && ./atea_showcase_test.

## Outstanding release checks

**Not yet done:** PlatformIO C6 compile, electrical levels, microSD/playback confirmation, command acknowledgement, actual GPIO access, amplifier level check, OTA/wall tests, Wi-Fi-outage test, audio vs. lighting synchronization, scene duration accuracy, and on-site commissioning. Firmware UART opening is not evidence that a song plays. This experimental branch contains no firmware binary or APK and changes nothing on your physical controller.

**No automatic roof movement** until site-specific engineering and motor safety acceptance. The stop button and wall controls must remain usable even without Wi-Fi.
