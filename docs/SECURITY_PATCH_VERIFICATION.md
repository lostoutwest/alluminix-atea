# Audit verification and rollout

Repository baseline: `3be2221` (main, 16 December 2026). No live controller,
Supabase project, broker, or mobile device was changed by this patch.

## Confirmed findings and changes

| Finding | Repository change | Remaining integration check |
| --- | --- | --- |
| BLE Just Works / open commissioning | MITM pairing, stack-specific authenticated GATT flags, PIN on every mutation and alias, stop advertising and reject commands after handoff; physical service recovery only | Pair a real Android/iOS device, reject old unauthenticated bonds and wrong PINs, handoff and service-button/USB recovery |
| Client installer authorization | Remove bundled installer PIN; all entries collect the box PIN, retained only in memory; controller validates mutations; no MQTT fallback for installer tests | Local installer screens are not authorization. Test real commissioning with the box PIN |
| Tenant / profile / scene / schedule RLS | Enable tenant RLS, deny self-approval/tenant claims, require current controller membership; provide repeatable transactional migration | Review existing production policies, then apply migration separately |
| Shared client MQTT credentials / identity | Remove all `VITE_MQTT_*` credentials and static identities. Backend checks approved nonanonymous user and controller membership, issues 120-second controller-scoped JWT; app reauthorizes on reconnect/expiry, clears connection on logout | Requires broker JWT validation and exact ACL enforcement plus deployed Edge Function. Existing namespaces need coordinated reprovisioning |
| Unsigned OTA | `ATEAOTA2` signs hardware, version, size and SHA-256 with ECDSA P-256; firmware verifies signature before opening flash slot and verifies binary hash before selecting it | USB-install trusted public key, keep production private key offline, test signed/tampered packages on hardware. No public key means OTA rejected |
| Native permissions | iOS Bluetooth purpose string, Android backups disabled | Native build and real device checks |
| Firmware races / PWM / movement / wind / rollover | BLE queue and main-task state/NVS changes; guarded independent hardware-only cutoffs; one feedback monitor; measured position; duplicate command guard; channel-based PWM; wind critical section; signed deadline comparison | Real motor/ADC/PWM, simultaneous BLE/MQTT/wall controls, sensor cutoffs and rollover soak |
| Schedule write flood | Debounce, coalesce and serialize snapshots, send only changed slots, firmware ignores identical set/clear commands | Broker delivery/disconnect tests and device NVS write measurements |
| Forecast motion / wrong zone / demo password / toast | Forecast display only; preserve physical indices in travel tests; reject unknown/wrong demo login; cancel toast timer; stable zone dependency; guest mode disconnects from device | UI interaction and native device smoke tests |

The audit's claim that `ZONES` is unused is incorrect on this revision: it is
used as HomeScreen's default. Structural refactors, archive deletion and media
re-encoding are intentionally separate from these correctness/security patches.

## Repeatable local checks

- `npm ci && npm test`
- `npm run test:rls` (disposable PGlite PostgreSQL engine, no production connection)
- `npm run build && npm run build:demo && npm run lint`
- `python -m pip install platformio==6.2.0 cryptography`
- `python firmware/test/test_timing.py`
- `python firmware/test/test_wall_controls.py`
- `python firmware/test/test_motor_safety.py`
- `python firmware/test/test_ota.py`
- `python firmware/test/test_ble_authorization.py` (after the C6 build installs ArduinoJson)
- `python firmware/test/test_schedule_persistence.py` (after the C6 build)
- `python firmware/test/test_ota_signature.py` (after the C6 build; requires OpenSSL development headers)
- Copy `firmware/include/secrets.device.example.h` to the ignored device header.
- `python -m platformio run -d firmware -e esp32c6_nano_hbridge -e esp32s3_full`

Host tests exercise actual firmware motor/upload functions with fake hardware.
They do not prove radio security, electrical safety, bootloader recovery or
physical stopping distance. RLS tests cover self-approval and role escalation,
forged tenant claims, cross-controller writes, revoked reads/writes and repeatable
migration. JavaScript tests cover unchanged/overlapping schedules, disconnects,
MQTT namespace/authorization/logout and BLE PIN propagation.

## Deployment prerequisites

### Supabase and MQTT

1. Review and apply `docs/SUPABASE_SECURITY_MIGRATION.sql` against the existing
   schema. Approve legitimate accounts through an admin/service process; create
   controller rows and memberships before commissioning. Anonymous accounts
   cannot receive broker credentials.
2. Deploy `supabase/functions/mqtt-session`. Configure server-only
   `MQTT_WSS_URL` and a random `MQTT_JWT_SECRET` of at least 32 bytes. Do not put
   the signing secret in an app build, firmware, or repository.
3. Configure the broker to verify HS256 with that secret, issuer `atea`,
   audience `atea-mqtt`, and `exp`; require username to match `sub`. Enforce the
   exact `permissions.publish` and `permissions.subscribe` topic lists, reject
   all other topics and wildcard subscriptions, and terminate expired sessions.
   Merely accepting a JWT as a password does not enforce these ACLs.
4. Disable/rotate the old shared app credential. Configure each controller's
   separate device credential with access only to its own namespace (publish
   state/sensors; subscribe cmd). Namespace is
   `atea/<tenant UUID without hyphens>/<controller UUID without hyphens>/<serial>`.
   The middle component is a stable controller identifier, not the current user.
   Recommission existing `t1/u1/...` devices as part of the migration.
5. Test user A vs user B, controller A vs controller B, revoked membership,
   wildcard rejection, expired connections and reconnect. Revocation bounds
   are at most the issued 120-second token lifetime, provided the broker closes
   expired connections; immediate revocation requires broker session eviction.

The app intentionally fails closed if this backend or broker setup is absent.
An account with multiple controllers must explicitly select one (the installer
selects its serial via BLE); automatic first-controller selection is refused.
A homeowner controller-selection screen remains a product follow-up.

### OTA signing

Generate a production P-256 key outside the repository and CI. Embed only its
public PEM as `ATEA_OTA_PUBLIC_KEY_PEM` in the ignored device header during the
initial USB build. Package release binaries with
`ATEA_OTA_SIGNING_KEY=/secure/path/private.pem python firmware/scripts/package_ota.py`.
Keep the private key backed up securely; do not replace it between releases.
CI's ephemeral test signer does not establish production trust. Legacy unsigned
`ATEAOTA1` packages are rejected by this firmware. Signing is not secure boot,
flash encryption, bootloader rollback or anti-downgrade protection.

## Local verification outcome

- 30 JavaScript tests passed, including real Edge Function handler execution
  against mocked identity/database APIs and HMAC signature verification.
- Disposable PostgreSQL RLS checks passed, including applying the migration twice.
- Main and demo web builds passed. Lint passed with existing unused-code/preview
  warnings; the reported zone dependency warning is resolved.
- Seven firmware host test commands passed, including five OTA upload/package
  test cases, actual signature-parser execution with OpenSSL adapters, all BLE
  operation aliases, schedule persistence, C6/S3 motor control, wind capture
  and rollover deadlines.
- ESP32-C6 Nano and ESP32-S3 full hardware targets compiled with example
  credentials. Toolchain installation needed the execution environment's trusted
  proxy CA and disk-backed cache; neither workaround is a repository change.
- Native plist/manifest parsing and the Bluetooth purpose/backup settings passed.

No hardware flash, production migration, broker change, or signing key enrollment
was performed. These results are local code checks, not deployment certification.
