# Stoke Fireplaces Newmarket — whole-repository baseline

22 October 2026, New Zealand. Current installation candidate: firmware
**v1.2.1-local** with the matching app from this repository. This branch restores
local October fixes onto complete GitHub main, preserving both MASTER and DEMO.

## Installation state

USB compilation/upload/hash verification and successful Bluetooth verification
were reported on 17 October. The baseline does not claim final acceptance of
motor/dimmer behavior, every network-loss condition, MQTT configuration, wireless
update recovery or automatic boot rollback. Use the
[commissioning checklist](installations/stoke-newmarket/COMMISSIONING-CHECKLIST.md).

The active hardware profile has one motor zone, two LED PWM outputs and three wall
inputs. GPIOs and maintenance commands are in BUILD_INFO.md and README.md. Heater,
rain, wind and position-feedback hardware are disabled. Roof position is timed,
not measured, and must be calibrated to the actual installation.

## Exact release capture and promotion

Before promoting the branch to the installation master:

1. Run `scripts/review-local-checkout.ps1` on Matty's laptop. Compare current HEAD,
   changed paths and source hashes; the review here cannot inspect that Windows
   folder, its uncommitted work or its ignored private configuration directly.
2. Preserve the exact installed APK, v1.2.1 application/factory/partition binaries,
   matching `.atea`, signing identity and build information locally. Record SHA-256.
   Device binaries can contain credentials; do not upload them to this repository.
3. Match firmware version and APK identity to the physical controller and phone.
4. Complete on-site tests and record limitations, especially physical release STOP
   with the app closed and the router/internet/broker independently unavailable.
5. Review and merge the baseline PR only after resolving source drift and required
   CI/site checks. Create a release tag against that accepted commit, not against
   older main or a standalone firmware ZIP.

No branch deletion, main merge, production credential change, build installation
or controller flash is performed by this cleanup. Future development should use a
separate branch while the accepted installation commit stays fixed.

## Demo limitations retained deliberately

The existing showcase/audio behavior is preserved, not redesigned. Its current
party tempo constant is 123 BPM, with the bundled track/scene map. The requested
roughly 132 BPM multi-track rotation, alternating full music-on/music-off loops
and additional dinner ambience are not established as completed by this review.
Do not describe them as delivered until implemented and physically checked.

## Private app configuration

Configure the installer PIN locally or in GitHub repository secrets. A cloud-less
APK is explicitly local-only. Cloud-enabled packaging additionally validates all
MQTT endpoint, credential and installation-identity fields. Wi-Fi status from the
controller and app-to-cloud state are separate checks. No cloud account/database
configuration is applied by this branch.
