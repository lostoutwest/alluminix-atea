# NodeMCU-32S controller profile

Verified board: ESP32-D0WD-V3 revision 3.1, 4 MB flash, COM21.
Build: `platformio run -d firmware -e nodemcu_32s`.
Package: `python firmware/scripts/package_node32.py`.

| Function | GPIO |
| --- | --- |
| BTS7960 RPWM | 25 |
| BTS7960 LPWM | 26 |
| LED module 1 PWM | 27 |
| LED module 2 PWM | 14 |
| OPEN momentary switch to ground | 32 |
| CLOSE momentary switch to ground | 33 |
| LIGHTS momentary switch to ground | 13 |
| Heater relay input, active LOW | 23 |

Only roof zone 1 is mapped. OPEN/CLOSE are hold-to-run, release/conflict stops.
LIGHTS toggles on each debounced press. Switches work without Wi-Fi.
Movement uses timed estimates with the existing independent FreeRTOS stop timer;
no position feedback is assigned. Calibrate travel before normal roof use.
Heater GPIO starts HIGH/OFF and operates only when the heater is marked installed.
Heater and lighting state start OFF on boot. Verify LED-module PWM polarity with
loads disconnected; existing per-output off/full duty calibration is retained.
Rain, wind and feedback inputs are unassigned. No automatic rain/wind protection
is provided by this profile until sensors are assigned and implemented.

OTA hardware ID: `atea-nodemcu32s-hbridge-v1`. C6 and prior network-only Node32
packages are rejected. Two 0x1e0000-byte OTA application slots fit within 4 MB.
Device credentials remain in ignored secrets.device.h. USB app-only updates
preserve commissioning/calibration in NVS. Physical OTA/rollback remains unverified.
