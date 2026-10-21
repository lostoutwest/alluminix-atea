# Stoke Fireplaces Newmarket — installation/commissioning record

Date: __________  Installer: __________  Display/location: __________
Controller/device ID: __________  Roof/actuator ID: __________
Firmware reported by device: __________ (baseline v1.2.1-local)
Captured binary/OTA/APK SHA-256: attach local snapshot manifest.
Phone APK actually installed/version: __________

## Already evidenced in this project

- USB build and verified upload of v1.2.1-local succeeded on 17 October 2026.
- Matty confirmed Bluetooth verification succeeds after the fix.
- Host tests cover switch logic, OTA upload behavior and queued-command dispatch.
- App behavior checks passed. These do not substitute for the tests below.

## Before load power

- [ ] Compare physical board labels and wiring with WIRING.md; photo both ends.
- [ ] Confirm the display uses one motor zone and the intended LED outputs.
- [ ] Confirm 24 V supplies, logic supply, grounding, fusing, cable retention and enclosure closure.
- [ ] Verify motor direction signals and inactive outputs before connecting motor power.
- [ ] Record bridge enables and actual LED module type/polarity/calibration.
- [ ] Record actual roof travel time, endpoints and lighting OFF/FULL calibration.
- [ ] Confirm power loss and restart do not cause uncommanded movement.

## Powered functional acceptance

- [ ] OPEN moves the correct way while held; release stops promptly.
- [ ] CLOSE moves the correct way while held; release stops promptly.
- [ ] Both wall directions pressed results in STOP.
- [ ] App STOP works; a queued move does not restart the roof afterward.
- [ ] Wall lights ON/OFF and both installed LED outputs behave correctly.
- [ ] Dimmer follows dragging and settles at the final level without backlog.
- [ ] Test physical switch behavior after app light changes and after reboot.
- [ ] Verify travel endpoints, calibration, runtime cutoff and a full power cycle.
- [ ] Repeat with the phone app closed and phone absent.

## Network independence and recovery

- [ ] Router/SSID unavailable: wall movement and release STOP still respond.
- [ ] Wi-Fi available but internet unavailable: repeat movement, STOP and lights.
- [ ] Wi-Fi/internet available but broker unreachable: repeat and watch for periodic stalls.
- [ ] Restore network: no stale motion runs and no unsafe output transition occurs.
- [ ] Record Wi-Fi and cloud status separately. Do not call cloud verified from Wi-Fi alone.
- [ ] If cloud is required: validate correct device identity, authentication and actual commands.

## Updates, deployment and handoff

- [ ] Confirm USB recovery files/port and access method are retained locally.
- [ ] If wireless updates will be used: with load power isolated, test upload, cancel,
      reboot and reconnect. Treat interruption recovery as a separate controlled bench test.
- [ ] Leave firmware update mode; verify the controller resumes normal operation.
- [ ] Finish local handoff over Bluetooth. Mark cloud unavailable if not commissioned.
- [ ] Configure desired store demo behavior; prove it stops/interrupts for controls.
- [ ] Record volume/music schedule and staff access procedure separately from firmware.
- [ ] Demonstrate staff STOP, wall controls, power isolation and support contact.
- [ ] Attach as-built wiring photos, parts list, settings and local snapshot hashes.

Weather sensing/heater control are outside this C6 profile. Automatic boot rollback
is unverified. Do not tick either as a delivered function.

Site result: [ ] Accepted  [ ] Accepted with recorded limitations  [ ] Further work
Open items: ______________________________________________________________
Installer/date: __________________  Site contact/date: __________________
