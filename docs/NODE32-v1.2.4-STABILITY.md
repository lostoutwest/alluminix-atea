# NodeMCU-32S stability checkpoint ? v1.2.4
Date: 15 December 2026 (NZ). Status: candidate, NOT hardware validated.

## Evidence and root cause
- v1.2.2: Wi-Fi joined, MQTT TLS X509 allocation failed.
- v1.2.3: NimBLE migration reduced memory pressure; physical serial log confirms MQTT connected.
- v1.2.3 crash log shows two stack canary failures: nimble_host during command response / CCCD persistence, and loopTask during publishState -> MQTT -> TLS write immediately after broker connection.
- Installer configuration save is a suspected trigger; a failed configuration write itself has not been proven to cause the crash.

## Candidate changes
- Classic Node32: encrypted BLE writes enqueue bounded commands; loopTask processes them after validating connection and session. Queue depth 3, maximum payload 512 bytes, 5-second expiry; disconnect invalidates queued commands. Queue-full or invalid writes may time out on phone.
- Arduino loop stack 12 KiB; NimBLE host stack requested at 6 KiB. Verify actual stack headroom on hardware and TLS heap after these changes.
- Reuse 3 KiB JSON document and 3 KiB output buffer outside call stack, check serialization and MQTT publish result.
- Check Preferences namespace opening and individual configuration writes before reporting success. Wi-Fi values are read back and reboot is scheduled only on success. Multi-key writes are not transactional: partial writes and in-memory mutations remain possible on NVS failure.
- Configuration/zone changes request state publication. Wi-Fi provisioning still intentionally restarts; hardware configuration saves should not.
- Existing GPIO mappings, MQTT TLS certificate verification, encrypted BLE, OTA authorization and local wall control behavior are retained by design; verify regressions before deployment.

## Hardware baseline (do not silently change)
NodeMCU-32S classic ESP32, 4 MB flash, dual OTA partitions. Motor GPIO 25/26, light PWM 27/14, wall open/close/lights 32/33/13, heater 23 active LOW (HIGH off at boot). Only one motor zone is physically mapped. Rain, wind and motor feedback inputs are not assigned. Keep external loads disconnected for bench tests.

## Release gate
- [x] Changes saved in local source; three Node32 package unit tests passed.
- [ ] Final clean/incremental v1.2.4 compile and package verified; correct PlatformIO Core 6.2.0 required.
- [ ] Full host regressions and GitHub CI pass. Local Windows run lacked native g++ and one test requires UTF-8.
- [ ] Record current NVS backup and board identity, flash application only (no erase / no factory reset).
- [ ] Confirm serial version, heater OFF and motor stopped, Wi-Fi and MQTT online, retained state published.
- [ ] Pair phone, save installer blocks repeatedly (at least 10 times), verify positive acknowledgements, no reset and MQTT remains online.
- [ ] Reconnect BLE, restart controller, verify persisted settings and local controls; repeat with network disconnected.
- [ ] Verify Wi-Fi save/restart/handoff, OTA cancellation and end-to-end OTA, voice commands and homeowner MQTT controls.
- [ ] Record stack high-water marks, heap and any panics; perform supervised hardware checks before reconnecting real loads.
- [ ] Recover inactive Supabase backend separately; account login still blocked.

## Rollback and local recovery
Previous source checkpoint: dcf7c3f (v1.2.3, known crashes, not a stable release). Prior NVS backups and crash log are under Documents/Atea-Node32-Backup on the bench PC; do not commit raw NVS, firmware secrets, phone env files or unredacted logs. Restore only an explicitly verified compatible image and preserve provisioning. Use this source checkpoint as a candidate, not production approval.

Build from the local Atea-NodeMCU32S project:
```powershell
& "$HOME\Documents\Atea-OTA-Rebuild-Tools\Scripts\pio.exe" run -d firmware -e nodemcu_32s
python firmware/scripts/package_node32.py
```
Only package after successful build of the current source. The private device header is required locally and intentionally excluded from Git. CI uses its example header and therefore does not validate live credentials.

## COM21 follow-up, 15 December 2026 NZ

Base d384786 and the subsequent Node32 diagnostic build both compiled with PlatformIO Core 6.2.0. Incremental build and packaging succeeded. Diagnostic build uses 66,944 bytes static RAM and 1,366,501 bytes reported flash. Local application SHA-256 is ae6a5d591b01c6bdde65de07dc22d47bcdd62abe32a4c7215acf1e6bc52fe980. Keep provisioned images local. Three package tests passed. Native boot and wall tests require g++ which was unavailable. Clean build and CI remain unverified.

COM21 at 115200 showed six v1.2.3 panics in 65 seconds. A second capture twice showed MQTT connected then a Core 1 loopTask stack canary panic and restart. Windows detected one ATEA service advertisement. Resets interrupt BLE even without installer writes. Discovery alone cannot verify pairing or the phone handshake.

The Node32 loop now reports cumulative links, authentication events, latest encryption flag, MTU, disconnect count and raw reason every ten seconds when serviced. hostFree is the host stack low-water mark sampled on authentication or write (zero before sampling). loopFree is the loop stack low-water mark. Heap and MQTT connection state are included. These are independent snapshots, not a synchronized event trace. No payloads or peer identifiers are logged by this diagnostic.

Automatic download entry returned normal boot 0x13. No fresh NVS backup or flash completed during these attempts. Enter download mode manually, verify board, partition layout and active slot, back up and hash current NVS, then write only the application. All hardware release gates above remain open.

### Manual download-mode retry

COM21 identified an ESP32-D0WD-V3 rev 3.1. The on-device partition table matched the build. OTA sequence 1 had valid CRC and state 2, selecting ota_0 at 0x10000. Saved 20,480 bytes from 0x9000 to Documents/Atea-Node32-Backup/d384786-pre-nvs.bin with SHA-256 sidecar. Local MD5 matched the device NVS digest. Raw backups remain outside Git.

A later pre-write check did not pass and Windows subsequently returned error 31 opening COM21. No application write began. Re-read and verify current NVS and OTA metadata on reconnection before writing. Hardware tests remain pending.

### Successful application flash and Windows bench follow-up

Manual BOOT assist and 115200 baud succeeded. Immediately before writing, rechecked board identity, partition table and OTA records. Saved and verified 20,480 bytes in Documents/Atea-Node32-Backup/976cc75-46fe948b779e-nvs.bin with SHA-256 sidecar. Wrote only the 1,384,640-byte diagnostic application from 976cc75 at 0x10000. Verified device image digest and unchanged 0x8000 through 0xffff before reset. No bulk erase. Backup indicated rain enabled despite no assigned rain GPIO. Setting preserved, sensor operation unverified.

Windows unpaired command received GATT error 5. Explicit pairing succeeded. Some reconnects returned a 20-byte status prefix, sometimes followed by a complete response. Reading the encrypted status characteristic recovered 247 bytes. Client-reported MTU 23 at connection and firmware last MTU 512 were sampled at different times. This does not establish the phone failure cause. App source now checks a matching readback for a pending status request only. No command replay. Run node test/ble-status.mjs and tsc -b. Both passed locally. No phone deployment.

Windows BLE test repeated the existing hardware block flags ten consecutive times with positive acknowledgements. MQTT was online in serial samples and status after reconnect. Observed host and loop stack low-water samples reached 3520 and 7360 bytes respectively. A separate reset booted v1.2.4, joined Wi-Fi and MQTT and returned valid cloud-connected status on two Windows connections. No panic observed in these samples.

Still a candidate. Verify phone pairing and installer flow, persisted settings independently after restart, retained MQTT state, offline recovery, physical outputs and other release gates above. Same-value saves cannot prove a changed setting persists.
