# Whole ATEA repository review

Reviewed 22 October 2026 (New Zealand).

## Which copy is current?

GitHub `main` is the complete project at `3be222121ff5e10d8169b32582064f538276cd92`, the October 15 merge of PR #5. Its firmware is v1.1.0-ota. The locally built and physically flashed v1.2.1-local repair plus matching app fixes happened later and had not been pushed. The working state therefore requires both the complete GitHub tree and those later local changes; neither older main alone nor a firmware-only ZIP is the whole installation baseline.

The Windows path believed to be the master is `C:\Users\mgboo\Documents\Projects\Atea Automation Master`. It cannot be inspected from this workspace. `scripts/review-local-checkout.ps1` provides a read-only report; promotion remains pending that comparison so unknown uncommitted work is not overwritten.

## GitHub branch comparison against main

| Branch | Relationship | Unique commits | Behind main | Treatment |
|---|---|---:|---:|---|
| `codex/bts7960-home-show-control` | diverged | 9 | 8 | Preserved; no automatic merge/delete |
| `codex/home-show-showcase` | diverged | 1 | 12 | Preserved; no automatic merge/delete |
| `copilot/create-home-show-apk-build` | behind | 0 | 9 | Preserved; no automatic merge/delete |
| `feat/ultimate-showcase-safe-merge` | diverged | 3 | 8 | Preserved; no automatic merge/delete |
| `feature/local-wall-control-priority-20261008` | diverged | 4 | 5 | Preserved; no automatic merge/delete |

The diverged branches include older BTS7960 tests, workflow changes, showcase experiments and wall-priority work. They are not wholesale replacements for main. Unique commits remain accessible on their original branches. No branch was deleted, reset or merged by the cleanup.

## Scope checked and preserved

The complete GitHub tree contains 337 tracked files (about 103 MB). Text/source review covered 270 tracked UTF-8 files and hash-verified the 22 available public media assets against the existing APK. Native binary assets were preserved by the original Git tree references, not reconstructed or replaced. Android, iOS, brand/audio assets, showcase, previews, documentation and existing archive directories stay in the repository.

One shared source provides MASTER and DEMO. The older XIAO release notes were copied to `docs/archive/releases/BUILD_INFO-2026-09-09.md` before replacing misleading root instructions. No test APK, device secrets, settings, build caches, full repository ZIP or device binary was committed.

## Changes in this baseline review

- Bring the corrected v1.2.1 C6 runtime, network worker, OTA interaction and real-library queue regression check into the complete project. Runtime files match the locally confirmed firmware source; no further firmware behavior is introduced by this review.
- Bring the existing live dimmer/Bluetooth/local handoff and build-PIN checks into the complete app. Preserve current UI, branding, show/demo behavior and assets.
- Correct the current board/profile/pin instructions, build commands and release-state records. Preserve the older build note explicitly as history.
- Replace a developer-specific Gradle JDK path with the Java 21 environment requirement.
- Verify MASTER and DEMO in CI using test-only configuration without publishing those test APKs. Publish installable APKs only from a manual, configured workflow.
- Validate installer/cloud distribution settings without logging their values; cloud-less packaging is explicit local-only operation.
- Add one `npm test` command, four distribution-config checks, generated-Python/device-package ignore rules and the read-only laptop audit helper.

## Validation and limits

Local results: 24 JavaScript checks pass; MASTER and DEMO TypeScript/Vite builds pass with test-only PIN configuration; lint exits successfully with 13 pre-existing warnings; wall-control host test, four OTA tests and actual-library network dispatch regression test pass. YAML parses and `git diff --check` passes. The ArduinoJson host check uses real 6.21.5; the previously successful device build reported 6.21.6.

Native Android compilation and full ESP32 compilation are requested by the draft PR workflows, not claimed from the local web/host checks. iOS build/signing has not been tested. Native build verification is not a phone installation or controller bench test. Current lint warnings include unused UI code, preview hot-reload warnings and an existing hook dependency warning; these were not hidden or rewritten as part of the installation freeze.

Outstanding: laptop source comparison, exact installed APK/binary hash capture, site load/network-failure acceptance, MQTT deployment configuration, physical OTA cancel/reboot/interruption behavior, and automatic rollback. C6 rain/wind/heater/feedback hardware is disabled. Demo party tempo is currently 123 BPM; the requested later music rotation/132 BPM/music-on-off loop work is not claimed as complete.

## Promotion

Use this draft branch as the reviewable whole-repository candidate. Resolve laptop drift and required CI/site checks, then merge and tag the accepted commit as the Stoke installation baseline. Until then main and the physical controller stay unchanged. Keep future development separate from the accepted installation commit.

