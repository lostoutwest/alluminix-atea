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
