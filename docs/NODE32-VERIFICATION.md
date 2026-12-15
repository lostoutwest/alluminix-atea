# Node32 configuration and verification

Audit: 15 December 2026 (New Zealand).

## Confirmed omissions corrected
- Android installer PIN restored from the private controller configuration.
- MQTT secure WebSocket URL, Android-specific credentials, tenant, user and device IDs restored from the earlier working Android configuration. Broker authentication and subscriptions accepted. Exact firmware root CA also verified against the broker.
- Android explicitly refreshes GATT services before subscribing after firmware changes. Phone verified encrypted BLE connection and normal reconnect.
- Required phone build configuration is stored in repository Actions secrets. Phone workflow rejects missing settings before packaging.
- Removed stale C6-only updater and HC-160A hardware labels.

## Confirmed outstanding defects
- v1.2.3 was flashed; Wi-Fi and MQTT connected, then stack canary crashes were recorded in both NimBLE host and Arduino loopTask. v1.2.4 candidate addresses both; build and bench verification remain release gates. See [v1.2.4 stability checkpoint](NODE32-v1.2.4-STABILITY.md).
- Saved Supabase project is INACTIVE. Cloud account configuration was absent from the new APK; old endpoint does not resolve. Public configuration is restored for future builds, but the inactive backend still blocks account access. No account-service recovery is claimed.

## Hardware and settings retained
- NodeMCU-32S, classic ESP32, 4 MB flash; dual OTA partitions.
- Motor 25/26; lighting 27/14; wall open/close/lights 32/33/13; active-low heater 23.
- Firmware starts heater output HIGH/off; host regression and physical boot log previously checked.
- Controller NVS provisioning is retained during application-only updates; Wi-Fi connected in boot diagnostics.
- Assigned wall switches operate locally without Wi-Fi; Node32 supports one motor zone.

## Limits still requiring physical validation
- Actuator, LED and heater loads have not been proven in this session.
- Node32 has no assigned rain, wind or actuator position-feedback inputs; displayed position is an estimate.
- End-to-end wireless OTA upload, restart and version verification have not been proven on this board.
- Simultaneous encrypted BLE and MQTT must be verified after the memory correction.
- Cloud login, Google login and password recovery depend on recovering and checking the account backend.
- Standard homeowner and voice commands currently use MQTT; BLE installer connection alone does not establish those controls.
